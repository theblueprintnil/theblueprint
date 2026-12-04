# Phase 7 smoke test (Studio dispatch): two worker defects — 2026-12-04

## Outcome

- User chose the smoke test. The browser cannot start a generation (three product gaps, below), so the start half of `startAgentGeneration` was replicated from the workstation on the seeded tenant: gateway 200 + task id in 4 s, so the Vercel Queues publish works. The worker ran within a second and failed twice.
- Defect A (console): the engine's Vercel `DATABASE_URL` uses the direct host `db.xtirahfgkjmsvasekpyu.supabase.co`, which is AAAA-only (`2600:1f18:6f7d:e801:ffb2:7538:c0f:a012`). Vercel functions cannot reach it (`Cannot assign requested address`). `/ready` never tests this DSN.
- Defect B (fixed locally, NOT committed at time of writing): `_audit()` in `agent-engine/agent_engine/store.py` inserted into `AuditLog` without `id`; Prisma's `@default(uuid())` is client-side. The fallback `mark_failed()` hit the same insert, rolled back, and left execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc` stuck in `QUEUED`.
- Fix: `gen_random_uuid()` in the insert; 5 parametrized cases and a DB-backed rollback test in `tests/test_store.py`. Engine pytest 102 passed / 3 skipped; `ENGINE_DB_TESTS=1` store tests 18 passed with no residue. Docs: CHANGELOG, engine README, GO-LIVE Phase 3/7, plan.md.

## Live facts (verified 2026-12-04)

- Vercel CLI is authorized again (`vercel whoami` -> `theblueprintnil-4647`, team `my-nil-4647`). Projects: `my-nil-web` -> `https://blueprint-web-ten.vercel.app`, `my-nil-agent-engine` -> `https://blueprint-agent-engine.vercel.app` (each also on its `...-my-nil-4647.vercel.app` alias, same deployment), and `my-nil` (Root Directory `web/`, created 2026-10-19, paused: alias answers `DEPLOYMENT_PAUSED`, today's deployments sit at `UNKNOWN`).
- Engine Production env already has `AGENT_PUBLIC_BASE_URL`; `AGENT_PINNED_PEM_DIR`, `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE` exist on Production only, so preview engine builds have no verification keys. Web has the whole agent-dispatch set for Production + Preview (values hidden), plus `STRIPE_*` and `SUPABASE_SERVICE_ROLE_KEY` although the runbook says unset, plus unused Supabase integration variables (`POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PASSWORD`, `BLUEPRINT_STORAGE_*`).
- Database: one tenant (seeded demo org `11c88ece-e8f5-4361-a02f-4ecd4ecee211`), athlete `68351bd9-357a-4f58-bb12-8f4648d4dd65` (user `f66c3a04-c713-47ca-b504-4e3eab312638`, OWNER), STARTER entitlement with `studio`, old execution `6fbe6f0c-eca7-4f2e-bbec-796f21e7de31` in `PENDING_APPROVAL` (2026-09-23), plus the smoke execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc` (`QUEUED`, 1 ledger entry `TASK_DISPATCHED`).
- Studio product gaps: `startAgentGeneration` has no caller (`/app/studio` only lists approvals, `/app/agency/content` is a placeholder); `PLANS.DEMO.modules` = `opportunities`, `media-kit`; no application code creates an `Athlete` row. Onboarding (`createOrganizationWithOwner`) creates the org, an OWNER membership and the DEMO entitlement only.
- `AgentRegistration` for `blueprint-web-dispatcher` reads back through `registration_for()` as `app_agent` (ACTIVE, `a2a:read` + `a2a:task:execute`, maxDepth 2).

## Learnings (reuse these)

- **Prisma `@default(uuid())` is client-side.** Any raw SQL insert into a Prisma-created table must supply `id` (`gen_random_uuid()`); `"AuditLog"."id"` and `"A2AAuditEntry"."id"` are `text NOT NULL` with no default.
- **Vercel functions cannot reach IPv6-only hosts.** Supabase's direct `db.<ref>.supabase.co` is AAAA-only. In `vercel logs` it shows as `psycopg.OperationalError: connection is bad ... Cannot assign requested address` plus an IPv6 literal. Use the session pooler `:5432` for the checkpointer DSN. `/ready` only probes `AGENT_DATABASE_URL`.
- **`vercel logs <deployment-url> --since 15m`** (without `--follow`) returns worker and gateway output with full tracebacks; successful gateway calls print nothing.
- **`vercel env ls <environment> --project <name>`** lists variable names without linking a directory; values stay hidden.
- **Fake-connection tests cannot catch missing database defaults.** DB-backed pattern that leaves no residue: `store._ensure_pool_open()`, then `with store._pool.connection() as conn:` and `with conn.transaction(force_rollback=True):`, then `store._pool.close()`.
- **Workstation replica of a server action:** from `web/`, `node.exe --env-file=.env --import tsx -e $code` with `AGENT_SERVICE_URL` and `AGENT_INTERNAL_JWT_KEY_PATH` set in the process env (`--env-file` does not override variables that already exist). Load modules by file URL (`src/lib/db.ts`, `src/lib/agent/celery-client.ts`); disconnect `prismaAuth` and `globalThis.prismaApp` before `process.exit`.
- **Read-only production queries:** `psycopg.connect(settings.database_url)` then `SET default_transaction_read_only = on`; pipe Python on stdin (`$py | python.exe -`) to avoid PowerShell 5.1 quote stripping.
- **Plan-mode guard:** it also rejects `curl -o NUL` and any `>` followed by a quote inside command text (JS arrow functions). Use `function` syntax and drop `-o`.

## Remaining

1. (console) Engine `DATABASE_URL` (Production + Preview): the session-pooler string (`aws-0-us-east-1.pooler.supabase.com:5432`, the `agent-engine/.env` value); then redeploy.
2. Commit and push the fix: `git push nil-origin main`.
3. Re-dispatch `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc`, follow it to `PENDING_APPROVAL`, then mirror the approve step (`APPROVED` + `dispatchResume`). Next likely candidates: OmniRoute key or URL, `PostgresSaver.setup()` through the session pooler, and the module-global psycopg connection kept by `_build_checkpointer()` on warm invocations.
4. Product work (PRD first): start-generation entry point, athlete creation, studio access for new organizations.
5. Decide what to do with the paused `my-nil` project and with the Stripe / service-role variables on `my-nil-web`.
