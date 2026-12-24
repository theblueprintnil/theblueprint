# ADR-0009 — Production data foundation for the launch

- **Status**: Accepted
- **Date**: 2026-10-16
- **Deciders**: Project owner (with Cline as implementing agent)
- **Affects**: Supabase project provisioning, `web/prisma/schema.prisma`, `prisma/rls.sql`, `web/scripts/db-rls.ts`, `agent_engine/store.py`, `docs/GO-LIVE.md` Phases 1–2, `web/README.md`

## Context

The repository carries two schemas that describe the same domain:

- `prisma/schema.prisma` — the runtime schema (`AgentTaskExecution`, `AuditLog`, `A2AAuditEntry`,
  `AgentRegistration`, billing and organization tables). Every web query goes through Prisma, and
  `agent_engine/store.py` issues raw SQL against the same PascalCase tables.
- `supabase/migrations/` — the canonical SQL foundation: snake_case tables with their own RLS
  policies and tenant-isolation test suites under `supabase/`.

`docs/GO-LIVE.md` Phase 2 already bootstraps `npx prisma db push` followed by `npm run db:rls`
(which creates the `app_user` / `app_agent` roles and applies `prisma/rls.sql`). What was
undecided is *which database* that bootstrap targets. The engine needs two connection classes
(`DATABASE_URL` privileged, for the LangGraph checkpointer and worker; `AGENT_DATABASE_URL`
RLS-bound as `app_agent`, for the gateway request path), and the preflight validator enforces
that web and engine resolve to the **same** database (`checkEngineDbShared` in
`web/src/lib/preflight.ts`), so one database must serve both services.

## Decision

Provision a **dedicated** Supabase project for the launch and bootstrap it with the Prisma
runtime schema. Do not apply `supabase/migrations/` to it.

Mechanics:

- `npx prisma db push` creates or syncs the PascalCase schema against the direct
  (`db.<ref>.supabase.co:5432`, session-mode) connection string.
- `npm run db:rls` creates the `app_user` and `app_agent` roles and applies `prisma/rls.sql`.
- Web runtime traffic uses the pooled connection with the `app_user` login
  (`app_user.<ref>` for the shared regional pooler); `APP_DB_PASSWORD` supplies its password.
- The engine receives the **direct** string as `DATABASE_URL` (privileged: `PostgresSaver`
  DDL, Celery prechecks) plus an RLS-bound `app_agent` string as `AGENT_DATABASE_URL` for
  gateway requests.
- The bootstrap is a workstation step against the production database; `npx prisma db seed` is
  skipped unless the demo tenant is wanted.

## Consequences

### Positive

- One database satisfies the web/engine shared-database invariant that preflight enforces.
- The engine's privileged and RLS-bound paths are separated by connection string, not by code
  branches, so a bug in the request path cannot escalate beyond `app_agent`.
- No change to application code is required to launch; the schema of record for the runtime is
  the one the runtime queries.

### Negative / accepted trade-offs

- Two schema definitions coexist in the repository and can drift. The canonical
  `supabase/migrations/` foundation is not exercised by the launch runtime.
- `prisma db push` produces no reviewable migration files: schema changes are applied directly,
  so there is no migration history to audit or roll back for the launch database.
- The canonical project's RLS policies and the Prisma-side policies in `prisma/rls.sql` encode
  overlapping intent in two dialects.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Reuse a project that already carries the canonical `supabase/migrations/` schema | Its snake_case tables and policies are not what Prisma or `agent_engine/store.py` query, so `prisma db push` would create a parallel PascalCase schema alongside the existing migrations. |
| Migrate the web runtime onto `supabase/migrations/` and retire the Prisma schema | The correct long-term destination, but a cross-cutting refactor of every query and the engine's store layer — out of scope for this launch. |
| Separate databases per service | The preflight shared-database invariant exists because the web server action creates the `AgentTaskExecution` row the worker later transitions; splitting them breaks that contract. |
| Local Docker Postgres for production | Not a hosted, durable target for a deployed Vercel workload. |

## Swap point

The connection strings and the bootstrap commands in `docs/GO-LIVE.md` Phase 2. The runtime
reaches the database only through Prisma Client (`web/src/lib/db.ts`) and
`agent_engine/store.py`, so re-pointing both at the canonical Supabase schema later is a
migration and a connection-string change, not an application rewrite.

## References

- `docs/GO-LIVE.md` — Phases 1–2 (provision, then bootstrap and verify with `--connect`)
- `web/prisma/schema.prisma`, `prisma/rls.sql`, `web/scripts/db-rls.ts` — the launch schema and roles
- `agent_engine/store.py` — engine-side PascalCase queries and the RLS-bound `app_agent` sessions
- `web/src/lib/preflight.ts` — `checkEngineDbShared`, `checkAppConnectionPairing`
- `docs/adr/0008-vercel-deployment-topology.md` — the topology this database serves


## Amendment — 2026-12-02 (what the first deployed request actually hit)

**The decision stands; two of its assumptions were wrong.**

1. **`ntbtiqznrkxgdoxtrswc` is not a launch database under this ADR.** The project
   carries only the canonical snake_case schema from `supabase/migrations/` (22
   tables): `to_regclass('"AgentTaskExecution"')`, `'"AgentRegistration"'`,
   `'"Organization"'`, `'"User"'`, and `'"Membership"'` are all NULL, and no
   `app_agent` policies exist on it. It is exactly the "reuse" alternative this ADR
   rejected, and Phase 2 (`prisma db push` + `db:rls`) has never been run against it.
2. **The "privileged" `DATABASE_URL` is not privileged with respect to RLS.** On
   Supabase, `blueprint_admin` is `rolsuper = false, rolbypassrls = false`; only
   local Docker's `postgres` superuser ever bypassed the `FORCE ROW LEVEL SECURITY`
   tables, which is why the worker appeared to work in local validation. The Celery
   worker and LangGraph nodes therefore use the RLS-bound `app_agent` store with
   `app.current_org_id` set per transaction (the same path as the gateway), and
   `DATABASE_URL` is reserved for the LangGraph checkpointer's own tables. This is
   stricter than the original wording and consistent with the authorization
   sequence rule (no RLS-bypassing role in any request or job path).

Operational consequences recorded the same day: psycopg 3 rejects Prisma-only DSN
parameters (`?pgbouncer=true`), which produced `PoolTimeout` 500s on the deployed
gateway until `agent_engine/config.py` began stripping them; every `Store` statement
now runs inside `org_transaction` so the pool is opened and the tenant GUC is set;
and `web/prisma/rls.sql` gained org-scoped `app_agent` SELECT/INSERT policies on
`"AuditLog"` because the engine dual-writes it.

## Non-applicability note — 2026-12-24 (supabase/migrations chain)

The target launch database (`aws-0-us-east-1.pooler.supabase.com:6543`) is Prisma-only:
38 PascalCase `public` tables, zero snake_case tables, `_prisma_migrations` is NULL (the
schema was created by `prisma db push`, not by the migration chain), and `pg_policies`
holds 66 policies matching the 66 `CREATE POLICY` statements in `web/prisma/rls.sql`
(including the nine Module 2–5 tables and the guardian tables). Only the
`app_user_role_in` helper exists; `is_member`, `member_role`, and `set_updated_at` are
absent.

Therefore the Module 2–6 migrations `supabase/migrations/20261221000000`–`20261221000005`
and `20261222000000` are **not applicable to this database and must not be applied to
it**: they would create parallel snake_case tables beside the Prisma schema — the
rejected "reuse" state in Alternatives considered and the 2026-12-02 amendment. Those
files remain the canonical definition for the Supabase-native swap point above, not the
launch runtime. Runtime changes for these modules live in `prisma/schema.prisma` (applied
with `prisma db push`) plus the grants and policies in `web/prisma/rls.sql`.
