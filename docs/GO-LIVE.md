# Go-Live Runbook

Dependency-ordered production launch checklist for The Blueprint (web + agent-engine). Background and local development live in `web/README.md` and `agent-engine/README.md`; this document only sequences the production steps. Every unchecked box is a human console step unless marked _(workstation)_. Both Vercel projects are GitHub-connected imports of this one repository (see ADR-0008): pushes to `main` auto-deploy Production and pull requests receive Preview deployments.

**Deploy target (verified 2026-10-16).** The import source is `theblueprintnil/my-nil`, branch
`main`. Neither Vercel project currently exists — the CLI-created `blueprint-web` project
(`prj_Az6wHmt8fU6BrVpRVTl6GzHVtwWE`) was deleted, so Phases 3–5 are fresh imports with no
preserved Root Directory or environment history. The launch runs on the **Hobby** plan (300 s
function ceiling — ADR-0010) with **billing disabled** (ADR-0011), against a database created
for the Prisma runtime schema (ADR-0009).

**Status 2026-12-03.** Both projects now exist as GitHub imports in team `my-nil-4647`: `my-nil-web` is live, and `my-nil-agent-engine` is deployed but not yet ready (`GET /ready` returns 503 `PoolTimeout` until its `AGENT_DATABASE_URL` matches the current database — see `plan.md`). The fresh-import notes above are kept for a future re-import.

Run the preflight validator from `web/` between phases:

```bash
npm run preflight              # offline pairing checks (web/.env + ../agent-engine/.env)
npm run preflight -- --connect    # additionally open each configured database connection
npm run preflight -- --probe      # additionally hit the deployed gateway /health + token auth
npm run preflight -- --prod       # enforce live keys (Clerk pk_/sk_live_, https app URL); with every STRIPE_* var unset the billing check reports skip (ADR-0011)
```

## Phase 0 — Local gates _(workstation)_

- [x] `web`: `npm run lint && npm run typecheck && npm run test && npm run build`
- [x] `agent-engine`: `pytest`
- [x] `npm run preflight` reports zero FAIL for the dev environment

## Phase 1 — Provision Supabase Postgres

- [ ] Create the Supabase project (region close to the Vercel deployment)
- [ ] Save the **direct/session** string (`db.<ref>.supabase.co:5432`) — used for schema bootstrap and agent-engine
- [ ] Save the **pooled** string (`...pooler.supabase.com:6543`) — used for web runtime traffic only
- [ ] Set a strong database password

## Phase 2 — Schema + RLS bootstrap _(workstation)_

- [ ] Point `web/.env` `DATABASE_URL` at the **direct** string; choose `APP_DB_PASSWORD` — **not done (2026-12-24): only the pooled `aws-0-us-east-1.pooler.supabase.com:6543` string exists in `web/.env` and `web/.env.local`; no `db.<ref>.supabase.co:5432` direct string has been captured**
- [x] Confirm the data foundation (ADR-0009): this phase bootstraps the **Prisma runtime schema** in `web/prisma/schema.prisma`, which both the web app and `agent_engine/store.py` query — the engine addresses its PascalCase tables (`AgentTaskExecution`, `AuditLog`, `A2AAuditEntry`, `AgentRegistration`) through its own RLS-bound `app_agent` connection. Create the database for this schema; do **not** point the bootstrap at a project that already carries the canonical snake_case schema from `supabase/migrations` — `prisma db push` would add a parallel PascalCase schema beside its tables and policies — **verified 2026-12-24: the target database carries only the Prisma runtime schema (38 PascalCase tables, zero snake_case; `_prisma_migrations` NULL)**
- [x] `npx prisma db push` — applied: 38 PascalCase `public` tables present (verified 2026-12-24; `_prisma_migrations` is NULL, confirming `db push` rather than the migration chain)
- [x] `npm run db:rls` — verified 2026-12-24: live `pg_policies` count is 66, matching the 66 `CREATE POLICY` statements in `web/prisma/rls.sql`, and `app_user` holds the per-table grants
- [x] Confirm the runtime schema is really present on that database: `select to_regclass('"AgentTaskExecution"'), to_regclass('"AgentRegistration"'), to_regclass('"Organization"')` must all be non-NULL, and `select count(*) from pg_policies where tablename = 'AuditLog' and 'app_agent' = any(roles)` must be `2`. A project that only carries the snake_case `supabase/migrations/` schema fails this check and must not be reused (ADR-0009) — verified 2026-12-24: all three `to_regclass` names resolve, `AuditLog` has 2 `app_agent` policies, and the actor role `postgres` is `rolbypassrls = true`
- [ ] Decision: skip `npx prisma db seed` unless the demo tenant (Carter Athletics) is wanted in production — still open; seed skipped so far (2026-12-24)
- [ ] `npm run preflight --connect` — `app_user` connects, database identity confirmed — not run (2026-12-24): needs the direct/session string above and a verified `app_user` password pairing

## Phase 3 — agent-engine on Vercel

- [ ] In the Vercel dashboard: **Add New… → Project → Import** `theblueprintnil/my-nil`, set **Root Directory** to `agent-engine/`, Production branch `main`. Nothing is preserved from the deleted projects — Root Directory, environment variables, and queue settings are entered from scratch
- [ ] Plan: **Hobby** at launch. Hobby caps function duration at 300 s, so `agent-engine/vercel.json` pins `worker.py` to `maxDuration: 300` and `agent_engine/api.py` to `60`, and `agent_engine/tasks.py` applies `task_time_limit=290` / `task_soft_time_limit=270` when `VERCEL` is set. A 600 s budget requires the Pro plan (ADR-0010)
- [ ] Env vars (Production + Preview): `DATABASE_URL` (checkpointer only — a session-pooler string such as `aws-<region>.pooler.supabase.com:5432`; never the `db.<ref>.supabase.co` direct host, which is IPv6-only and unreachable from Vercel functions), `AGENT_DATABASE_URL` (RLS-bound `app_agent` connection used by the gateway request path **and the worker**; it is opened with psycopg 3, so it must NOT carry Prisma-only parameters such as `?pgbouncer=true` or `?schema=public` — libpq rejects them and every request fails with `PoolTimeout`), `AGENT_PINNED_PEM_DIR=keys`, `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `OMNIROUTE_BASE_URL`, `OMNIROUTE_API_KEY`, optional `AGENT_PUBLISH_ENDPOINT`, `AGENT_PUBLIC_BASE_URL` (the deployed engine URL; `REDIS_URL` is not needed — `tasks.py` switches to Vercel Queues when `VERCEL` is set). For the LLM keys use a funded OpenAI-compatible provider on a conventional host — the default is DeepSeek direct, `OMNIROUTE_BASE_URL=https://api.deepseek.com/v1` with a DeepSeek key, and `OMNIROUTE_ZAI_MODEL` must name a model that same provider serves (`deepseek-chat`), because `OmniRouteClient` holds one endpoint and one key for both slots (ADR-0012). A base URL without `/v1` is the classic misconfiguration; `deepseek-reasoner` is excluded because it rejects `response_format` and `temperature`
- [ ] Web→engine auth (JWT-only since M2; the old `AGENT_API_TOKEN` shared secret no longer exists): register the web dispatcher's RS256 **public** key with the engine via `AGENT_JWKS_PATH` (JWKS document) or `AGENT_PINNED_PEM_DIR` (pinned PEM files) so tokens with `kid=internal-web` verify — each pinned PEM is keyed by its file stem minus an optional `.public` qualifier, so `internal-web.public.pem` answers `kid=internal-web`, and two files that normalize to one `kid` fail the boot; keep `AGENT_JWT_ISSUER` and `AGENT_JWT_AUDIENCE` identical on both sides. Public key material is safe to commit to the repo; private keys are not
- [ ] **Pinned PEMs must live inside the engine build context**: the engine project's Root Directory is `agent-engine/`, so `keys/internal-web.public.pem` at the repository root is never uploaded and the gateway would fail closed (503 on every dispatch). Commit the copy at `agent-engine/keys/internal-web.public.pem` and set `AGENT_PINNED_PEM_DIR=keys`; the path resolves from the project root, and `agent-engine/.vercelignore` does not exclude `keys/`. Confirm with `npm run preflight -- --probe` in Phase 4
- [ ] Deploy and verify `GET <engine-url>/health` returns `{"status":"ok"}` and `GET <engine-url>/ready` returns 200 with `checks.keys` and `checks.database` both `true`. `/ready` answers 503 naming the failing dependency: `PoolTimeout` means the DSN or credentials, `UndefinedTable` means Phase 2 was never applied to this database. `/ready` does not exercise the checkpointer's `DATABASE_URL`, so a bad value there surfaces only in the worker logs (seen live 2026-12-04)
- [ ] **Function duration**: `agent-engine/vercel.json` pins the queue-triggered worker to `maxDuration: 300` and the gateway to `60` — the Hobby ceiling. Raising the budget (or moving to Pro for 600 s) means raising `task_time_limit` / `task_soft_time_limit` in `agent_engine/tasks.py` to match, otherwise the function is killed before the Celery limit fires (ADR-0010)
- [ ] After every engine deploy, confirm `GET <engine-url>/ready` returns 200 before dispatching anything. Dependencies are resolved per build, and a new upstream release can break the gateway before any route runs (2026-12-04: `opentelemetry-api` 1.46.0 against FastAPI 0.165.1 answered 500 on every route; production was restored with `vercel rollback <previous deployment URL> --yes` until `pyproject.toml` pinned `opentelemetry-api<1.46`). A 500 from `/ready` rather than a 503 means the failure is upstream of our routes: read `vercel logs <deployment-url> --since 15m`


## Phase 4 — web on Vercel

- [ ] In the Vercel dashboard: **Add New… → Project → Import** `theblueprintnil/my-nil` as a **second** project, set **Root Directory** to `web/`, Production branch `main`. Framework auto-detects as Next.js; Node 22 comes from `package.json` `engines` and `postinstall` runs `prisma generate` during dependency install
- [ ] Leave **Build Command / Output Directory / Install Command on auto** — never set Output Directory to `Next.js`: the Next.js builder writes to `.next`, and a dashboard override (which outranks `web/vercel.json`) makes the deploy fail with "output directory not found" **after** a successful build. `web/vercel.json` pins `"framework": "nextjs"` as a fresh-import guard only
- [ ] Env vars (Production **and** Preview) — set these **before the first deploy**; the build fails fast without the critical tier (`src/lib/env.ts`):
  - Critical: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` (Clerk **production** instance), `DATABASE_URL` + `DATABASE_URL_APP` (pooled strings; `app_user` user + `APP_DB_PASSWORD` password), `APP_DB_PASSWORD`
  - App URLs: `NEXT_PUBLIC_APP_URL=https://app.<apex>` (use the `*.vercel.app` production URL for the very first deploy, then move to `app.<apex>` in Phase 5 — changing it needs a redeploy), `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/login`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/signup`
  - Agent orchestration (Studio dispatch): `AGENT_SERVICE_URL=<engine URL>`, `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `AGENT_INTERNAL_JWT_KEY` (inline RS256 private PEM — Vercel cannot mount key files; paste with newlines intact — the dispatcher normalizes literal `\n` escapes and newline-stripped values since 2026-12-16, but a truncated value still fails) **or** `AGENT_INTERNAL_JWT_KEY_PATH` (workstation/container filesystems only), `AGENT_INTERNAL_JWT_KEY_ID=internal-web`
  - Cron: `CRON_SECRET` — Vercel Cron sends it as `Authorization: Bearer …` to `GET /api/cron/metrics-sync`; while it is unset the route answers 503 and nothing syncs. `web/vercel.json` schedules the route daily at 06:00 UTC because the Hobby plan invokes cron at most once per day; the 6-hour cadence in the Module 6 PRD would need Pro
  - Reserved (app boots without them until billing/Supabase go live): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PRICE_*`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Leave **every** `STRIPE_*` variable unset while billing is disabled (ADR-0011): an entirely unset Stripe set makes the preflight billing check report `skip`, while a partial set (for example only `STRIPE_SECRET_KEY`) turns that `skip` into a `fail` under `--prod`. Until Phase 6, `/api/billing/checkout` returns a 500 configuration error for lack of a configured price, so exclude the upgrade control from the Phase 7 smoke test
- [x] Deploy and confirm the production URL renders — verified 2026-12-03: `https://my-nil-web-my-nil-4647.vercel.app/` returns 200
- [ ] Mirror the Vercel values into `web/.env` and run `npm run preflight --prod --probe` — zero FAIL

## Phase 5 — Clerk production

- [ ] Create the Clerk production instance (keys landed in Phase 4)
- [ ] Register the production domain: `app.<apex>` for the web app and `agents.<apex>` for the engine (`AGENT_PUBLIC_BASE_URL`); add the two CNAME records Clerk issues, `clerk.<apex>` and `accounts.<apex>`
- [ ] Add `https://app.<apex>/onboarding` (and `https://app.<apex>/app*`) to the Clerk allowed redirect URLs, and set `NEXT_PUBLIC_APP_URL=https://app.<apex>`
- [ ] Redeploy web if keys changed in this phase
- [ ] Confirm external A2A ingress stays disabled — the launch gate below covers internal web→engine dispatch only

## Phase 6 — Stripe production (deferred — billing disabled at launch)

- [ ] **Deferred for the launch deploy.** Run this phase only when billing is switched on; until then every `STRIPE_*` variable stays unset (ADR-0011)
- [ ] Create Starter / Growth / Premium products + prices; copy the `price_…` ids
- [ ] Set `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PRICE_*` in Vercel
- [ ] Create the webhook endpoint `https://<domain>/api/stripe/webhook` with `customer.subscription.created/updated/deleted`, `invoice.payment_failed`, `customer.subscription.trial_will_end`
- [ ] Copy the `whsec_…` signing secret into `STRIPE_WEBHOOK_SECRET` in Vercel
- [ ] Redeploy web; `npm run preflight --prod` passes the Stripe check

## Phase 7 — Smoke test

- [ ] `/signup` → `/onboarding` → organization created, signed in as OWNER, 7-day DEMO entitlement
- [ ] Studio dispatch reaches the engine; execution lands in `PENDING_APPROVAL` with a rendered approval card — unblocked 2026-12-15: `/app/studio` now renders the athlete-profile step (`createAthleteProfile`) and the campaign-brief form calling `startAgentGeneration`, and `PLANS.DEMO` includes the `studio` module (PRD `docs/prd/studio-dispatch.md`); browser smoke test runnable
- [ ] Approve / request revision → resume task transitions the execution (Vercel Queues redelivery-safe) — unblocked 2026-12-15 by the same change; the existing `ApprovalCard` performs the approve/revision leg
- [ ] Guardian gate (2026-12-23): an execution for an athlete under 13, or with a missing date of birth, cannot be approved for publish and writes `AGENT_EXECUTION_APPROVAL_BLOCKED`; a 13–17 athlete needs an approved guardian request from a linked guardian before Approve & publish resumes the task. Request guardian approval from the approval card and decide in `/app/guardian/approvals`
- [ ] Billing-disabled behaviour holds: `/app/settings/billing` renders, and `/api/billing/checkout` returns the configuration error rather than a crash loop
- [ ] _(once billing is enabled — deferred at launch)_ `/app/settings/billing` upgrade → Checkout completes → entitlement updates from the verified webhook only
- [ ] _(once billing is enabled — deferred at launch)_ Stripe dashboard shows webhook deliveries returning 2xx

## Notes

- The preflight script cannot read values stored in Vercel; keep the local `.env` mirrors in sync and use `--probe` to verify the deployed token pairing.
- To run a classic Celery worker off-Vercel against the same queues, switch the broker to `vercel-poll://` (see `agent-engine/README.md`).
- `npx prisma db seed` loads a demo tenant; leaving it out of production is the default.
- Deploy from branch `main`. The `feat/agent-system` branch carries a root `vercel.json` (`services`) and a root `.vercelignore` that are **not** this topology: that ignore file excludes `agent-engine/` from the upload, and the `/api/(.*)` rewrite would shadow the web app's own route handlers (including `/api/stripe/webhook`). Keep both files off `main`; per-project config belongs inside each Root Directory (`agent-engine/vercel.json`).
- Both projects are non-commercial Hobby projects until the plan changes (ADR-0010); Hobby's terms prohibit commercial use.
- `DEPLOYMENT-PREVIEW.md` exists only on `feat/agent-system` and is a superseded CLI-era record containing live-looking credentials; never copy it onto `main`.

## A2A governance — staged major-track release gate

The web product cannot launch until the internal web-to-engine trust boundary and
tenant-isolation controls below are verified. External A2A agents remain disabled until the
external-agent activation gate is complete and evidenced. Internal web dispatch and external
A2A ingress are distinct trust boundaries: the former uses the web dispatcher's short-lived
RS256 JWTs and pinned public verification material; the latter requires separately onboarded
external identities and JWKS verification. Neither path accepts a static bearer token.

### Web launch gate — internal M2 dispatch

- [ ] The engine verifies the web dispatcher's RS256 JWT by `kid`, issuer, audience, expiry,
  required claims, scopes, and registered tenant/org binding; no verification keys configured
  fails closed.
- [ ] Valid JWT dispatch succeeds, while expired, malformed, unsigned, tampered, wrong
  issuer/audience/algorithm, and unknown-`kid` JWTs fail before parameter parsing or dispatch.
- [ ] `AGENT_API_TOKEN` and `AGENT_SERVICE_TOKEN` are absent from deployed configuration and
  cannot authenticate; the engine uses public verification material only.
- [ ] The web Server Action completes the authorization sequence before dispatch: server-side
  user authentication, organization membership and canonical role, entitlement, and
  RLS-bound data access. The engine resolves tenant context only from verified claims and uses
  the RLS-bound `app_agent` request store.
- [ ] The preflight `--probe` validates JWT authentication against the deployed engine, and
  the A2A audit ledger records the authenticated actor, organization, action, target, and
  outcome for dispatch and sensitive state transitions.
- [ ] The evidence links are recorded in `docs/a2a/LAYER-STATUS.md` and ADR-0002 before the
  production launch decision.

### External A2A activation gate

External A2A ingress remains disabled after the web launch until all of the following are
verified: partner identity, issuer, JWKS, registration, scope subset, quota, and depth limits;
age-tier and guardian controls for every in-scope athlete; blocking compliance for automated
publishing; per-task cost breakers and cross-process tenant rate limits; and contract,
cross-tenant, and audit-attribution evidence. These controls are activation-blocking for
external agents, not a reason to weaken or defer the internal M2 launch gate.

### Gates for each milestone

```text
cd web
npm run typecheck && npm run lint && npm run test && npm run build

cd ../agent-engine
.venv\Scripts\python.exe -m pytest

cd ../web
npm run preflight -- --probe
```

A milestone is complete only when all three pass and the corresponding rows in
`docs/a2a/LAYER-STATUS.md` have been updated to reflect verified reality.

See `docs/a2a/README.md` for the full document set and `docs/adr/` for the decision
records.
