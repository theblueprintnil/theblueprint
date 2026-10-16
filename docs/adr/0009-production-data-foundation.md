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
