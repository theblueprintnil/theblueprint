# agent-engine Vercel "Internal Server Error" — root cause and fix — 2026-12-02

## Outcome

- User reported "Internal Server Error" from the deployed engine. Root cause reproduced live: `AGENT_DATABASE_URL` carried `?pgbouncer=true` (Prisma-only). psycopg 3 / libpq rejects it -> every pooled connect fails -> `PoolTimeout` after 30 s -> unhandled FastAPI 500 on every authenticated request. The 12-01 live checks only hit `/health`, `/`, `/agent/card`, and the unauthenticated 401, which touch neither the database nor Celery.
- Second, larger blocker found: the live DB `ntbtiqznrkxgdoxtrswc` carries ONLY the snake_case `supabase/migrations` schema. All Prisma PascalCase tables are missing and `app_agent` has no policies. The 11-28 "Phase 2 needs no rework" note verified the wrong schema track. ADR-0009 amendment records both.

## Facts established (live read-only probes)

1. `psycopg_pool.ConnectionPool(open=False)` + `connection()` -> `PoolClosed: the pool 'pool-1' is not open yet` (psycopg_pool 3.3.1). The phase2-m2 note calling `org_transaction` "the single pool consumer" was false; six Store methods bypassed it.
2. `blueprint_admin`, `app_user`, `app_agent` are all `rolsuper=false, rolbypassrls=false`; only `postgres` has `rolbypassrls`. The worker's "privileged" DSN would have been RLS-filtered anyway.
3. Same `app_agent` DSN with `pgbouncer=true` removed connects via pooler 6543 (PostgreSQL 17.11). Through the fixed Store the next error is `UndefinedTable: relation "AgentRegistration" does not exist` -> that is Phase B, not the engine.
4. Vercel Celery docs: the `vercel://` adapter is installed by the build (no `vercel-celery` dependency needed); `task_acks_late=True` is the documented at-least-once setting; a task that raises is acked, not redelivered.
5. `web/prisma/rls.sql` had no `app_agent` policy on `"AuditLog"` although the engine dual-writes it as `app_agent` (grant existed, policy did not).
6. `psycopg.conninfo` has no public parameter list in 3.3.x; `normalize_dsn` uses an explicit blocklist of Prisma-only params.

## Changes

- agent-engine: `config.py` (`normalize_dsn` + `field_validator`), `store.py` (every statement via `org_transaction(organization_id, timeout=None)`), `api.py` (503 mapping for `PoolClosed`/`PoolTimeout`/`psycopg.Error`, guarded `_dispatch`, `GET /ready`, `/` advertises `/ready`), `tasks.py` + `agents_workflow.py` (`Store.request_store`, `task_always_eager`), `requirements.txt` (+`pyjwt[crypto]`, `cryptography`), `.env.example`, `README.md`.
- `web/prisma/rls.sql`: `audit_agent_insert` / `audit_agent_select` policies (org-scoped, `TO app_agent`).
- Tests: `tests/test_config.py` (5), `tests/test_store.py` (12 incl. 1 DB-gated), `tests/test_interop.py` (+5). Engine pytest exit 0 (91 passed / 2 skipped); web offline preflight 9 pass / 3 warn / 0 fail / 1 skip (unchanged).
- Local only: `agent-engine/.env` and `VERCEL-DEPLOYMENT.md` `AGENT_DATABASE_URL` no longer carry `?pgbouncer=true`. Docs: CHANGELOG, GO-LIVE Phase 2/3, ADR-0009 amendment, plan.md, corrections in `phase2-m2.md` and `supabase-restore-2026-11-28.md`.

## Remaining (user, console)

- Database: provision a dedicated project per ADR-0009 -> `npx prisma db push` -> `npm run db:rls` -> seed `AgentRegistration` for `blueprint-web-dispatcher` (`orgId NULL`, `ACTIVE`, scopes `a2a:read` + `a2a:task:execute`, `maxDepth >= 1`, else the gateway answers 403) -> re-point both Vercel projects.
- Vercel: update engine `AGENT_DATABASE_URL` (drop `?pgbouncer=true`; the code now tolerates it, but keep the variable clean), confirm the queue-triggered worker function exists and Vercel Queues is enabled, redeploy, `GET /ready` -> 200.
- Unverified: `blueprint_admin` needs CREATE on schema `public` for `PostgresSaver.setup()` (checkpointer tables) on the new project; the Vercel function logs for the original 500 were not available (CLI token expired), the diagnosis rests on the live reproduction.
