# Supabase provisioning + engine deploy (2026-12-02)

## Outcome

Project `xtirahfgkjmsvasekpyu` is provisioned end to end: schema in sync, RLS applied, app roles rotated, `AgentRegistration` seeded, worker code pushed. Remaining work is Vercel env vars (Phase F) and the resulting `/ready` check (Phase H).

## What was done

- `web/.env` and `agent-engine/.env` resolved (no placeholders). `DATABASE_URL_APP`, `AGENT_DATABASE_URL` and `APP_DB_PASSWORD` all carry the same fresh 32-char password; the project password stays only in the two `postgres.<ref>` DSNs. Secrets live only in gitignored files.
- `npx prisma db push` → `already in sync` (no drift, no data loss).
- `npm run db:rls` → `role app_user already exists, password refreshed`, same for `app_agent`; `applied 133 RLS statements`.
- `AgentRegistration` row `blueprint-web-dispatcher` inserted (`orgId` NULL, `minTier` YOUTH, `maxDepth` 2, scopes `a2a:read` + `a2a:task:execute`, ACTIVE) and verified readable as `app_agent` — the NULL-org branch of `agent_registration_agent_read` works through the transaction pooler.
- Commit `95d504f` pushed to `nil-origin/main`; the engine deploy exposes `/ready`.

## Learnings (reuse these)

- **Pooler username is two-part**: `app_user.<ref>` / `app_agent.<ref>`. The old `app_user.postgres.<ref>` form in `web/.env` was wrong; authentication fails with an invalid tenant.
- **Port decides the mode, not the hostname.** `pooler.supabase.com:5432` is session mode and supports DDL and advisory locks; `:6543` is transaction mode. `prisma db push` must use `:5432` — over `:6543` the advisory lock never returns and the command hangs forever (it had to be killed twice).
- `prisma db execute` also takes advisory locks, so it cannot probe a `:6543` DSN. Use a Prisma Client query, and append `pgbouncer=true` or you get `42P05 prepared statement "s0" already exists`.
- The direct host `db.<ref>.supabase.co` has **no A record** → unreachable. `checkEngineDirectConnection` used to fail any `pooler.` hostname, which made that gate unsatisfiable; it now keys off port 6543 / `pgbouncer=true`.
- The engine pool (`psycopg_pool.ConnectionPool` in `store.py`) does **not** set `prepare_threshold=None`. Under transaction-mode pooling psycopg's default (prepare after 5 executions) can surface the same `42P05` class of error. Worth hardening before load testing.
- `/ready` returns 503 `{"status":"degraded","checks":{"keys":true,"database":false},"detail":"PoolTimeout"}` while Vercel still holds the invalidated `app_agent` password — that is the expected signal until Phase F lands.
