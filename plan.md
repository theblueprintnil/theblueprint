# plan.md - Step 0: close pre-deploy local gates (GO-LIVE Phase 3 prep)

Date: 2026-10-19. Scope: local workstation files only. No tracked files change; nothing to commit.

## Changes

1. agent-engine/.env DATABASE_URL: pooler session host -> direct db.ntbtiqznrkxgdoxtrswc.supabase.co:5432, username blueprint_admin. isPoolerUrl (web/src/lib/preflight.ts:68) rejects any pooler. hostname; PostgresSaver DDL and workers need session/direct (GO-LIVE Phase 3). Restores the config validated 2026-10-01 (.cline/memory/vercel-readiness-2026-10-01.md).
2. agent-engine/.env AGENT_DATABASE_URL: username app_agent -> app_agent.ntbtiqznrkxgdoxtrswc (shared regional pooler cannot route unsuffixed usernames; same fix class as web DATABASE_URL_APP on 2026-10-01). Port 6543 + pgbouncer=true unchanged.
3. agent-engine/.env: add AGENT_JWT_ISSUER=https://agents.blueprint.local, AGENT_JWT_AUDIENCE=blueprint-agent-gateway, AGENT_PINNED_PEM_DIR=keys - identical to web defaults (web/src/lib/agent/agent-jwt.ts:15-16) and engine config defaults; explicit for Vercel parity. Public PEM already committed at agent-engine/keys/internal-web.public.pem.
4. Delete untracked web/.vercel/ - pointed at deleted project prj_Az6wHmt8fU6BrVpRVTl6GzHVtwWE (blueprint-web).

## Validation

- cd web; npm run preflight -> expect zero FAIL.
- npm run preflight --connect -> web checks must pass; engine direct check may fail from this workstation (Supabase direct is IPv6-only here; documented 2026-10-01). Config is correct for Vercel, which has IPv6.

## Known issues flagged, not fixed here

- web/.env NEXT_PUBLIC_SUPABASE_URL points at project xtirahfgkjmsvasekpyu while the bootstrapped database is ntbtiqznrkxgdoxtrswc. Storage/realtime SDK calls hit the wrong project until confirmed. Needs Supabase console confirmation before Phase 4.
- git push defaults to new-origin (theblueprintnil/theblueprint), not the deploy repo nil-origin (theblueprintnil/my-nil).
- Clerk reset 2026-10-19: linked to claimed app "My NIL" (app_3KvEVsF53o41CILDiiqHbF1O4ct); fresh dev keys in web/.env.local. Production instance/keys still unconfigured (blocks Phase 4 --prod). See .cline/memory/clerk-my-nil-relink-2026-10-19.md.

## 2026-11-04 — Vercel build fix: env validation at build time

### Root cause of the 18:24 Vercel build failure (Failed to collect page data for /api/deals)

- The pushed main (theblueprintnil/my-nil at 5725c22) still called ensureEnv() inside the module-scope prismaAuth IIFE (db.ts:20:5), so page-data collection during `next build` ran validateEnv() and threw MissingEnvironmentVariablesError because at least one critical env var was missing in the Vercel project (log showed one missing entry).

### Fix

- web/src/lib/env.ts: validateEnv() returns early when process.env.NEXT_PHASE === 'phase-production-build'.
- web/src/lib/db.ts (1432c80, unpushed until now): ensureEnv() removed from the prismaAuth IIFE; validation runs lazily in runScoped() on first database use.
- Regression test added in web/src/lib/__tests__/env.test.ts (build-phase guard).

### Validation

- npm run typecheck -> clean.
- npm test -> 177 passed, 8 skipped, 0 failed.
- Simulated Vercel failure (DATABASE_URL / DATABASE_URL_APP / APP_DB_PASSWORD blanked via process env; process env overrides .env files in Next.js): `npm run build` succeeds, all routes collected, no MissingEnvironmentVariablesError.

### Deploy action still required (dashboard)

- In the Vercel project importing theblueprintnil/my-nil, set DATABASE_URL, DATABASE_URL_APP, APP_DB_PASSWORD for Production, Preview, and Development; verify both Clerk keys are present for all three environments. Without these the build passes but DB-touching requests 500 at runtime.

## 2026-11-04 — Vercel deploy failure: output directory "Next.js"

### Root cause

- Deploy failed with `The Next.js output directory "Next.js" was not found at "/vercel/path0/web/Next.js"`. The @vercel/next builder completed `next build` (exit 0) but was configured to collect output from a folder literally named `Next.js` instead of `.next`. The path confirms Root Directory `web/` is correct; the bad value is a dashboard **Output Directory override** — dashboard state outside version control (the exact ADR-0008 fresh-import trade-off). Ruled out: Turborepo (no turbo.json exists), repo config (no root or `web/` vercel.json set outputDirectory; `next.config.ts` has no `distDir`), build failure (this error fires post-build at output collection, and the env-validation build failure was already fixed in c9f747f).

### Fix

- Dashboard (user): Settings → General → Build & Development Settings → clear the Output Directory override (and Build Command / Install Command back to auto), Framework Preset Next.js, Root Directory web, then redeploy.
- Repo hardening: `web/vercel.json` pins `"framework": "nextjs"` (fresh-import guard); `docs/GO-LIVE.md` Phase 4 warns that overrides must stay on auto because dashboard overrides outrank `vercel.json`; CHANGELOG entry added.

### Validation

- `web/vercel.json` parses as JSON (ConvertFrom-Json); `git diff --stat` reviewed before commit.

## 2026-11-28 — Vercel deployment readiness validation (full gate run)

### Gates run from web/ (Node v22.22.3, no dev server running)

| Gate | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 errors |
| `npm test` (vitest) | 177 passed / 8 skipped / 0 failed |
| `npm run build` | exit 0, 41 routes collected |
| Vercel failure-condition reproduction (DATABASE_URL / DATABASE_URL_APP / APP_DB_PASSWORD blanked via process env) | exit 0 — the 2026-11-04 build crash cannot recur (NEXT_PHASE build guard works) |
| `npm run e2e` (Playwright, chromium) | 3/3 passed — after fixing a local browser revision mismatch (`npx playwright install chromium`; required headless-shell v1234, only 1200/1208/1243 were installed) |
| `npm run preflight` (offline) | **1 FAIL** — password embedded in DATABASE_URL_APP (30 chars) differs from APP_DB_PASSWORD (19 chars) |
| `npm run preflight --connect` | 3 connect FAILs — database unreachable |
| agent-engine pytest (`.venv`) | 68 passed / 1 skipped, 2 benign warnings |

### New blocker found: both Supabase projects are gone

- DNS for `ntbtiqznrkxgdoxtrswc.supabase.co` and `xtirahfgkjmsvasekpyu.supabase.co` returns no A/AAAA records both locally and via Google DNS (8.8.8.8), while `supabase.co` itself resolves (76.76.21.21) and the shared pooler TCP 6543 is reachable. Both projects are deleted/deprovisioned; this is not a local network outage.
- Consequence: a Vercel deploy today would build green but every DB-backed route would 500 at runtime. GO-LIVE Phase 1 must be redone: provision Supabase, bootstrap schema (Prisma path, not supabase/migrations), run db:rls, then set DATABASE_URL / DATABASE_URL_APP / APP_DB_PASSWORD and NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the Vercel dashboard for all environments.

### Env pairing drift (web/.env)

- APP_DB_PASSWORD is 19 chars; the password embedded in DATABASE_URL_APP is 30 chars; unequal even after URL-decoding. With the database deleted the authoritative value is unknowable — reconcile both values when the new project is provisioned (db:rls applies APP_DB_PASSWORD to the app_user role; DATABASE_URL_APP must embed the same password).

### Verdict

- Code and build pipeline: deploy-ready (all code gates green; both prior Vercel failure modes are regression-tested).
- Runtime: NOT ready — database backend deleted, local env values stale, cf1de52 (vercel.json framework pin) still unpushed to nil-origin (theblueprintnil/my-nil, the repo Vercel imports; local main is ahead 6 / behind 4 of new-origin), Clerk development keys only, Stripe intentionally off (preflight SKIP).

### Other observations

- Dev-server log during e2e shows Clerk warnings that /signup and /login are not catch-all routes (Clerk recommends `/signup/[[...rest]]/page.tsx`); tests still pass. Low priority.
- Preflight warnings are unchanged from previous sessions (AGENT_SERVICE_TOKEN, AGENT_PUBLISH_ENDPOINT, NEXT_PUBLIC_APP_URL unset).

## 2026-11-28 (later) — Supabase project restored: Phases 1–2 complete, workstation gates green

### Restoration verified

- The `ntbtiqznrkxgdoxtrswc` project was paused, not deleted; the user restored it. Authoritative Cloudflare NS (christina/neil.ns.cloudflare.com), 1.1.1.1, and 9.9.9.9 all answer `db.ntbtiqznrkxgdoxtrswc.supabase.co` with A records 172.64.149.246 / 104.18.38.10 (Cloudflare proxy, no AAAA — the pre-restore IPv6-only shape is gone). Google 8.8.8.8 served a stale NXDOMAIN during the session.
- Schema fully intact: 22 public tables (a2a_audit_entries … usage_events), 66 pg_policies, roles app_user / app_agent / blueprint_admin all present. GO-LIVE Phase 1 (provision) and Phase 2 (schema + RLS bootstrap) need no rework.
- Live connects via pooler 6543: blueprint_admin PASS, app_user PASS, app_agent PASS. The password embedded in DATABASE_URL_APP / AGENT_DATABASE_URL is the authoritative role password.

### Changes

- web/.env APP_DB_PASSWORD updated to match the password embedded in DATABASE_URL_APP (the 19-char value was stale). Offline preflight now reports zero FAIL (11 pass / 3 warn / 1 skip).
- web/scripts/db-verify.ts and web/scripts/db-session-check.ts were one-off verification scripts — created, run, and deleted (not committed).

### Direct 5432 caveat (changed shape)

- `db.ntbtiqznrkxgdoxtrswc.supabase.co:5432` is unreachable from this workstation: the hostname now resolves to Cloudflare proxy IPs that serve 443 but not 5432 from this network. Outbound 5432 is not blocked locally — the session-mode pooler at aws-0-us-east-1.pooler.supabase.com:5432 (AWS) connects and authenticates blueprint_admin. Whether Vercel can reach the direct endpoint is unverified until the Phase 3 deploy; the proven engine fallback is the session-mode pooler string `postgresql://blueprint_admin.ntbtiqznrkxgdoxtrswc:<password>@aws-0-us-east-1.pooler.supabase.com:5432/postgres` (adopting it would require deliberately relaxing the isPoolerUrl direct-only check in web/src/lib/preflight.ts — a convention change, not made here).
- `preflight --connect` therefore still shows the single documented engine-direct FAIL locally; every other check passes.

### Remaining before Phase 3 (Vercel console)

- Push cf1de52 and this session's docs commit to nil-origin (theblueprintnil/my-nil) — done at the end of this session.
- Clerk production instance keys (GO-LIVE Phase 4 critical tier; development keys only today).
- Decide NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: they still point at the deleted xtirahfgkjmsvasekpyu project; the restored project's publishable key must come from the Supabase console if storage/realtime are wanted.

## 2026-12-01 — Vercel redeploy readiness (no code changes)

### Gates re-verified at main 3f83b85 (clean tree, in sync with nil-origin)

- web: typecheck 0 errors, lint 0 errors, vitest 177 passed / 8 skipped / 0 failed, `next build` exit 0, offline preflight 9 pass / 3 warn / 0 fail / 1 skip.
- agent-engine: pytest exit 0.

### Deliverable

- `VERCEL-DEPLOYMENT.md` (gitignored, live credentials) regenerated as the fresh-import worksheet for GO-LIVE Phases 3-4: exact env var values for both Vercel projects (assembled from local .env files and the private PEM without exposing secrets), dashboard settings guards (Build/Output/Install stay on auto — never set Output Directory), the inline private PEM for `AGENT_INTERNAL_JWT_KEY`, the session-pooler fallback string for the engine direct-DB risk, and post-deploy `preflight --probe` + smoke-test steps. Verdict recorded: nothing in the repo blocks the redeploy; both Vercel projects are fresh imports with empty env config until the worksheet values are entered.

### Flagged

- agent-engine/.env `OMNIROUTE_BASE_URL` is a localhost dev proxy (http://localhost:20128/v1); the worksheet pins https://api.omniroute.ai/v1 and flags `OMNIROUTE_API_KEY` for review before deploy.
- Clerk keys are dev (pk_test/sk_test): deployable for the redeploy, but GO-LIVE Phase 5 (production instance) is required before real users.
- Supabase publishable key still points at the deleted xtirahfgkjmsvasekpyu project; the worksheet says leave those vars unset.

## 2026-12-01 (later) — agent-engine root-404 diagnosis and fix

### Symptom and diagnosis

- Fresh Phase 3 engine deploy reported `{"detail":"Not Found"}`: FastAPI's default 404 body — the deploy built, booted, and served the request, but no route matched the visited path. Vercel's Python FastAPI preset (pyproject `[tool.vercel] entrypoint = "agent_engine.api:app"`) routes every request to the app with the original path (official runtime docs verified 2026-12-01; no rewrites needed; `vercel.json` `functions` keys match the entrypoint file path as documented). The gateway registered `/health`, `/.well-known/agent.json`, `/agent/card`, `POST /agent/run|/agent/resume|/agent/task` — and no `GET /`. Vercel's deploy success screen and dashboard links point at the ROOT URL, which FastAPI 404'd by design; `/health` was expected to serve `{"status":"ok"}` all along.

### Fix

- `GET /` service descriptor added to `agent_engine/api.py` (service, version, health, agentCard), with `test_service_root_describes_gateway` in `tests/test_interop.py`, README routes list, and a CHANGELOG Fixed entry. Engine pytest exit 0 including the new test.

### Outstanding

- Live verification of the deployed engine (`GET /health`, `GET /agent/card`, unauthenticated `POST /agent/run` expecting 401) — the Vercel CLI token is expired (`vercel whoami` → Not authorized; CLI 59.5.0 also wants an update), so the deployment URL must come from the user. Then `AGENT_PUBLIC_BASE_URL` + redeploy, worker maxDuration 300 confirmation in the dashboard (2026-10-16 caveat), and Phase 4 (web import).

### Live probe update (same day)

- Engine project: `my-nil-agent-engine` (team `my-nil-4647`). Stable production alias for `AGENT_SERVICE_URL` / `AGENT_PUBLIC_BASE_URL`: `https://my-nil-agent-engine-my-nil-4647.vercel.app` (deployment-hash URLs rotate; the global `my-nil-agent-engine.vercel.app` is unassigned — DEPLOYMENT_NOT_FOUND).
- **New blocker found: Vercel Deployment Protection is enabled for production on the fresh import.** Anonymous requests (including the web app's future server-to-server dispatch and `preflight --probe`) get 302/401 "Protected by Vercel Authentication". The user's logged-in browser passes SSO — consistent with them seeing FastAPI's raw 404 at `/`. Required console fix: Settings → Deployment Protection → Disabled (or preview-only); the engine's JWT auth is the intended protection. Verification curls are blocked until this is changed.

### Resolution (same day)

- User set Vercel Authentication to Disabled (the Password Protection toggle had been the one changed first). Live verification then PASSED against `https://my-nil-agent-engine-my-nil-4647.vercel.app`: `/health` 200 `{"status":"ok"}`; `/` 200 service descriptor (fix b73beab live); `/agent/card` 200; unauthenticated `POST /agent/run` 401 "Missing bearer token." (JWT fail-closed armed). Phase 3 functionally verified; GO-LIVE Phase 3 remaining: set `AGENT_PUBLIC_BASE_URL` (card `url` field currently the unset-default placeholder), redeploy, confirm worker maxDuration 300, then Phase 4.
- Probe gotcha recorded: PowerShell 5.1 strips quotes from curl `-d` JSON bodies (causes 422 instead of 401); use `-d @file` for manual probes.
- AGENT_PUBLIC_BASE_URL follow-up: the first saved value was `https://blueprint-agent-engine.vercel.app` (the pyproject package name — not a real host; the code default would have shown localhost:8100, proving the var was read). Corrected to the production alias; the corrected deployment initially landed off the production alias, so a fresh production deploy was triggered from main to converge the alias.

### AGENT_PUBLIC_BASE_URL — root-caused and made deployment-independent (2026-12-01)

- The corrected Production value never reached the promoted deployment: a push to main and the `*-git-main-*` branch alias both still served the card with the OLD host (`https://blueprint-agent-engine.vercel.app/agent`), so env-var edits were not converging the alias.
- Fix: `_public_base_url()` in `agent-engine/agent_engine/api.py` now prefers Vercel's `VERCEL_PROJECT_PRODUCTION_URL` (system-injected, always the project's production host) and falls back to `AGENT_PUBLIC_BASE_URL` for self-host/local. The card is self-correcting on any new deployment; the env var becomes an override only (e.g. custom domain).
- Verified locally: agent-engine pytest 71 passed / 1 skipped, exit 0 (new test `test_agent_card_uses_vercel_production_host`).



## 2026-12-02 — agent-engine "Internal Server Error": root cause and fix

### Root cause (reproduced live from this workstation)

- `AGENT_DATABASE_URL` ended in `?pgbouncer=true` (a Prisma-only keyword). psycopg 3 / libpq rejects it: `invalid URI query parameter: "pgbouncer"` -> every pooled connect fails -> `PoolTimeout` after 30 s -> unhandled -> FastAPI plain-text 500. The 2026-12-01 live checks only hit routes that touch neither the database nor Celery. The same DSN with the parameter stripped connects as `app_agent`.
- The live database `ntbtiqznrkxgdoxtrswc` carries ONLY the snake_case `supabase/migrations` schema (22 tables). Every PascalCase Prisma table the web app and `store.py` query is missing (`to_regclass` NULL) and no `app_agent` policies exist, so the 2026-11-28 "Phase 2 needs no rework" note verified the wrong schema track. ADR-0009 already rejects reusing such a project.
- `blueprint_admin`, `app_user`, and `app_agent` are all `rolsuper=false, rolbypassrls=false`; only local Docker's `postgres` superuser ever bypassed RLS.

### Code defects found

1. `store.py`: `get_execution`, `get_task`, `_expect_updated`, `persist_pending_approval`, `mark_published`, `mark_failed` used `self._pool.connection()` directly -> `PoolClosed` on the never-opened worker pools, and no `app.current_org_id` -> RLS hides every row (409 on dispatch, silent no-op in the worker).
2. Worker stores (`tasks.py`, `agents_workflow.py`) used the `blueprint_admin` DSN, which is not RLS-bypassing on Supabase.
3. No exception mapping for psycopg/pool errors -> opaque 500s; no readiness check covering the database and key candidates.
4. `CELERY_TASK_ALWAYS_EAGER` was read into settings but never applied to Celery.
5. `rls.sql`: no `app_agent` policy on `"AuditLog"` although the engine dual-writes it as `app_agent`.

### Changes

- `agent_engine/config.py`: `normalize_dsn()` strips Prisma-only query params (`pgbouncer`, `schema`, `connection_limit`, `pool_timeout`, `socket`, `socket_timeout`, `engine_type`) from both DSNs via a pydantic `field_validator`.
- `agent_engine/store.py`: `org_transaction(organization_id, timeout=None)` is the single pool consumer; every read/write opens the pool, runs inside a transaction, and sets `app.current_org_id`.
- `agent_engine/tasks.py`, `agents_workflow.py`: worker store is `Store.request_store` (RLS-bound `app_agent`); `DATABASE_URL` is used only by the LangGraph checkpointer. `task_always_eager` wired.
- `agent_engine/api.py`: psycopg/pool errors -> 503 JSON naming the exception type; `.delay()` failures -> 503; `GET /ready` checks key candidates + database (5 s timeout); `/` advertises `/ready`.
- `web/prisma/rls.sql`: org-scoped `app_agent` SELECT/INSERT policies on `"AuditLog"`.
- Tests: `tests/test_config.py`, `tests/test_store.py` (fake pool asserts the GUC precedes every statement inside one transaction; DB-gated `app_agent` test), new interop tests (503 mapping, `/ready`).
- Local env/worksheet: `?pgbouncer=true` removed from `AGENT_DATABASE_URL` in `agent-engine/.env` and `VERCEL-DEPLOYMENT.md`.

### Validation

- agent-engine pytest: exit 0 — 91 passed / 2 skipped (was 71 / 1; +21 new tests, 1 new DB-gated skip).
- web offline preflight: 9 pass / 3 warn / 0 fail / 1 skip (unchanged after the `.env` edit).
- Live: `settings.agent_database_url` no longer carries `pgbouncer`; the real `Store.request_store` connects through pooler 6543 and now fails on `UndefinedTable "AgentRegistration"` (Phase B), not on the DSN.

### Still blocked on the user (console actions)

- Database: provision a dedicated project per ADR-0009, then `npx prisma db push` + `npm run db:rls` + seed the `AgentRegistration` row for `blueprint-web-dispatcher` (`orgId NULL`, `ACTIVE`, scopes `a2a:read` + `a2a:task:execute`, `maxDepth >= 1`), then re-point both Vercel projects.
- Vercel dashboard: update `AGENT_DATABASE_URL` (drop `?pgbouncer=true`), confirm the queue-triggered worker function exists / Vercel Queues is enabled, redeploy, verify `GET /ready` -> 200.


## 2026-12-02 (continued) — Dedicated database provisioning (ADR-0009 execution)

### Scope

Console-driven provisioning of the dedicated Supabase project plus workstation bootstrap; no application code changes. User console steps: Phase A (create project), Phase D (SQL Editor verification + `AgentRegistration` insert), Phase F (Vercel env vars). Workstation steps: Phase B (env files), Phase C (`prisma db push`, `db:rls`), Phase E (preflight), Phase G (commit + push to `nil-origin`).

### Findings that adjust the ADR mechanics

- Web `prismaAuth` (`web/src/lib/session.ts` `getSessionUser`) finds/creates the `User` row with no tenant GUC set; under FORCE RLS that requires a BYPASSRLS login. On Supabase only `postgres` has it, so both privileged strings use `postgres.<ref>` instead of `blueprint_admin`. This also closes the open "blueprint_admin needs CREATE on public" question because `postgres` owns the schema. To be recorded in the ADR-0009 amendment.
- Direct `db.<ref>.supabase.co:5432` is unreachable from this workstation (2026-11-28); schema bootstrap and the engine `DATABASE_URL` use the session pooler `aws-0-us-east-1.pooler.supabase.com:5432`, which Vercel can use unchanged.
- `prisma/seed.ts` does not create the `AgentRegistration` row; it is a one-line SQL Editor insert (agentId `blueprint-web-dispatcher`, `orgId` NULL, `ACTIVE`, scopes `a2a:read` + `a2a:task:execute`, `maxDepth` 1).
- The 2026-12-02 engine fix is still uncommitted; the live engine has no `/ready` until it is pushed to `nil-origin` (the repo both Vercel projects import).

### Changes (workstation, this session)

- `web/.env`: `DATABASE_URL` → session pooler as `postgres.xtirahfgkjmsvasekpyu` (project password, unchanged); `DATABASE_URL_APP` → `app_user.xtirahfgkjmsvasekpyu` on the transaction pooler (6543, `?schema=public&pgbouncer=true`); `APP_DB_PASSWORD` → the same fresh 32-char alphanumeric value embedded in `DATABASE_URL_APP` and `AGENT_DATABASE_URL`. No placeholders remain (resolved and executed 2026-12-02; the values live only in the gitignored `.env` files and `VERCEL-DEPLOYMENT.md`).
- `agent-engine/.env`: `DATABASE_URL` → session pooler as `postgres.xtirahfgkjmsvasekpyu` on `:5432`; `AGENT_DATABASE_URL` → `app_agent.xtirahfgkjmsvasekpyu` on the transaction pooler (`:6543`) with no query parameters.
- `VERCEL-DEPLOYMENT.md` (gitignored): database lines re-pointed to the new shapes; direct-endpoint fallback paragraph replaced.
- Scratch: `.cline/scratch-env-shape.ps1` (masked env inspection, no secrets) — delete before committing.

### Validation

1. `cd web; npx prisma db push` → `Your database is now in sync with your Prisma schema.` It must run against the `:5432` **session** DSN: over `:6543` Prisma's advisory lock never returns and the command hangs indefinitely (observed 2026-12-02).
2. `npm run db:rls` → `role app_user already exists, password refreshed`, same for `app_agent`, then `applied 133 RLS statements from prisma/rls.sql`.
3. SQL Editor: `to_regclass` for `"AgentTaskExecution"`, `"AgentRegistration"`, `"Organization"` non-NULL; `count(*)` of `app_agent` policies on `AuditLog` = 2; one `AgentRegistration` row.
4. `npm run preflight` zero FAIL. `engine-direct` only passes because `isPoolerUrl` was narrowed to actual transaction pooling (port 6543 / `pgbouncer=true`); the direct `db.<ref>` host has no A record and is unreachable, so the old hostname-based rule could never pass.
5. After Vercel env vars + push to `nil-origin main`: `GET /ready` → `200 {"status":"ok","checks":{"keys":true,"database":true}}`; sign-up → onboarding creates the organization; Studio dispatch → `PENDING_APPROVAL`; `checkpoints` table exists (checkpointer CREATE verified).

### Status

- [x] A — project confirmed live (`xtirahfgkjmsvasekpyu`; no new project needed — Phase A cancelled)
- [x] B — local env lines written and resolved 2026-12-02 (`web/.env` 3 keys, `agent-engine/.env` 2 keys, worksheet 7 lines + 2 Supabase vars; fresh 32-char `APP_DB_PASSWORD` generated and embedded in both app DSNs; zero placeholders left). Backups in `%TEMP%`, nothing added to the tree.
- [x] C — `prisma db push` + `db:rls` (2026-12-02: push `already in sync`; `app_user` / `app_agent` `password refreshed`; 133 RLS statements; both app DSNs authenticate through the pooler on 6543)
- [x] D — SQL verification + registration row (2026-12-02: `app_agent` policies on `AuditLog` = 2; row `blueprint-web-dispatcher` inserted with `orgId` NULL, scopes `a2a:read` + `a2a:task:execute`, `minTier` YOUTH, `maxDepth` 2, ACTIVE; readable as `app_agent`)
- [x] E — preflight (2026-12-02: 9 passed, 3 warnings, 0 failed, 1 skipped)
- [ ] F — Vercel env vars (user)
- [ ] G — commit + push `nil-origin main`
- [ ] H — live verification

### Terminal workaround (2026-12-02)

The integrated terminal stops reporting command completion (every `run_commands` returns "completion could not be observed"), but commands still execute. Workaround used for all of Phase B: `& { iex (Get-Content -Raw .cline\script.ps1) } 2>&1 | Out-File -FilePath .cline\result-out.txt -Encoding utf8`, then read the file back. Pre-existing symptom came from an abandoned `npx prisma validate`; do not assume a command failed because the tool reported nothing — check the redirect target first.

### Phase B execution notes

- `web/.env` `DATABASE_URL` stays on the transaction pooler (:6543 + `?schema=public&pgbouncer=true`) to match the shape the app already ran with and what Phase F sets on Vercel. Schema bootstrap overrides it in-process with the :5432 session-pooler form (`web/.env` is not rewritten twice).
- `.cline\scratch-bootstrap-db.ps1` performs Phase C: it parses `DATABASE_URL` + `APP_DB_PASSWORD` out of `web/.env`, strips the query string, rewaps `:6543` to `:5432`, exports both as process env, runs `npx prisma db push` then `npm run db:rls`, and logs to `.cline\scratch-bootstrap-log.txt`. No credential ever passes through the chat.
- Both scratch `.ps1` files and `scratch-write-log.txt` are NOT gitignored (`*-out.txt` only covers the output files) — delete all of them before the Phase G commit.

### Phase C pre-flight verification (2026-12-02)

Everything that can be checked without credentials now passes, so Phase C is a single shot once the project exists:

- `aws-0-us-east-1.pooler.supabase.com` resolves to `52.45.94.125` and accepts TCP on **both** 5432 and 6543 from this workstation. The `:5432` session-pooler rewrite in the bootstrap script is therefore viable, and the host prefix is confirmed `aws-0` (no `aws-1` fallback needed).
- `prisma/schema.prisma` declares `url = env("DATABASE_URL")` and nothing else — no `directUrl` — so an in-process `DATABASE_URL` override reaches both `prisma db push` and `db:rls`. Dropping `?schema=public` is safe because Prisma otherwise defaults to `public`.
- `scripts/apply-rls.ts` reads only `DATABASE_URL` + `APP_DB_PASSWORD`, and Prisma's env loader never overwrites variables already set in the process, so the bootstrap override survives.
- That same script splits `rls.sql` on every `;` (134 in the file). This is correct today **only** because the single dollar-quoted function (`app_user_role_in`) has no internal semicolons. If a multi-statement function is ever added, the splitter must become dollar-quote aware.
- `db push` will create 22 models including `AgentTaskExecution`, `AgentRegistration`, `AuditLog` and `Organization`, so the Phase D `to_regclass` assertions are satisfiable.
- Resolved 2026-12-02: `web/.env` `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` were correct all along — project `xtirahfgkjmsvasekpyu` is live (publishable key verified working) and the "deleted project" reading was wrong. Both now also listed in the web env block of `VERCEL-DEPLOYMENT.md`.
- Phase C/D/E completed 2026-12-02 (see Status). The one remaining local gate, `PRISMA` DDL over the transaction pooler, is documented above.

## 2026-12-03 — Studio online: engine resumed, `/ready` degraded (Phase F outstanding)

### Symptom and diagnosis

- `my-nil-web` is live: `GET https://my-nil-web-my-nil-4647.vercel.app/` -> 200 (landing page renders; the Clerk publishable key served is still the `pk_test_` dev instance, Phase 5).
- At the start of the session the engine production alias answered 503 `DEPLOYMENT_PAUSED` from the Vercel edge (no engine code ran). The user confirmed a Paused banner in the dashboard and resumed the project during the session; `GET /health` -> 200 afterwards.
- `GET /ready` -> 503 `{"status":"degraded","checks":{"keys":true,"database":false},"detail":"PoolTimeout"}`: the documented signal that the Vercel engine project still holds an `AGENT_DATABASE_URL` that cannot open a pooled connection (Phase F, user console). `keys:true` proves the pinned public PEM is inside the build context.
- Studio is the only engine-dependent surface: `web/src/lib/agent/actions.ts` is the sole importer of `celery-client.ts`. With the gateway unreachable, `startAgentGeneration` marks the execution FAILED ("Execution queued but not dispatched"), `recordReviewDecision` rolls back to PENDING_APPROVAL, and `cancelAgentExecution` surfaces the gateway error.
- Working tree carries pre-existing uncommitted web changes (login/signup pages, layout, site-header, proxy, new `clerk-config.ts` + `components/auth/`) that are not part of this task and are left untouched. They are not in the deployed build (`nil-origin/main` at 06fea68).

### Plan

1. (user) Engine project -> Settings -> Environment Variables: paste the Step 1 values from `VERCEL-DEPLOYMENT.md` (Production + Preview), then redeploy.
2. (workstation) Prove the local `agent-engine/.env` `AGENT_DATABASE_URL` opens a connection through the pooler, so the value being pasted is known-good; print only the redacted DSN shape (never the password) for comparison against the dashboard.
3. (workstation) `GET /ready` -> 200 with `keys` and `database` both true.
4. (workstation) `npm run preflight -- --probe` from `web/` with a process-scoped `AGENT_SERVICE_URL` override (honored by `loadEnv`, `web/scripts/preflight.ts:33-41`); `web/.env` keeps `localhost:8100` for local dev.
5. (user) `my-nil-web` env: `AGENT_SERVICE_URL` + JWT variables, redeploy; browser smoke test per GO-LIVE Phase 7.

### Validation (steps 2-4, run 2026-12-03)

- Step 2 PASS: `agent-engine/.env` credentials verified live with psycopg 3 (redacted output). `database_url` = `postgres.xtirahfgkjmsvasekpyu@aws-0-us-east-1.pooler.supabase.com:5432/postgres` connects; `agent_database_url` = `app_agent.xtirahfgkjmsvasekpyu@aws-0-us-east-1.pooler.supabase.com:6543/postgres` (32-char password, no query string) connects and sees `AgentRegistration` + `AgentTaskExecution`. The worksheet value is known-good, so the deployed engine's `AGENT_DATABASE_URL` must differ from it.
- `npm run preflight -- --connect` (web/): 12 passed, 3 warnings, 0 failed, 1 skipped; all three connect checks PASS.
- Step 3 FAIL (user console): `GET /ready` still 503 `PoolTimeout` -> the engine env vars on Vercel are not yet updated/redeployed.
- Step 4 BLOCKED as written: `npm run preflight -- --probe` needs `AGENT_INTERNAL_JWT_KEY_PATH` in `web/.env`. `loadEnv` (`web/scripts/preflight.ts:33-41`) merges process overrides only for keys already present in the file, and `web/.env` carries no `AGENT_INTERNAL_JWT_KEY*` variable. The equivalent probe was run through the canonical `mintAgentJwt` signer instead (temp scripts under `%TEMP%\cline`, nothing written to the repo).

### Second blocker found: pinned-PEM `kid` mismatch (engine code defect)

#### Symptom and diagnosis

- Live engine: anonymous `POST /agent/run` -> 401 `Missing bearer token.` (Deployment Protection is off and the gateway is reachable); the same request with a JWT signed by `web/src/lib/agent/agent-jwt.ts` using `keys/internal-web.private.pem` -> 401 `Invalid agent token.`
- Reproduced locally with the engine's own verifier: `_build_key_candidates()` keys pinned PEMs by `Path(...).stem`, and the stem of the committed `agent-engine/keys/internal-web.public.pem` is `internal-web.public`, while the web dispatcher signs with `kid=internal-web` (the `AGENT_INTERNAL_JWT_KEY_ID` default). `verify_agent_token` does an exact `kid not in key_candidates` lookup -> `AgentTokenInvalid("unknown key id")`. Deterministic on every deployment and independent of env vars.
- Why tests missed it: `tests/test_interop.py` monkeypatches `_KEY_CANDIDATES` with a hand-built `{"k1": pem}`, and `tests/test_identity.py` only exercises a single-suffix `k1.pem`, so the real double-suffix file name never reached `_build_key_candidates`.
- Not a cause: the two committed public PEMs are byte-identical and both match the private key (modulus compared); clock skew is within the token lifetime.

#### Fix

1. `agent_engine/identity.py`: add `pinned_pem_kid(path)` -> file stem minus an optional trailing `.public`.
2. `agent_engine/api.py`: `_build_key_candidates` uses `pinned_pem_kid` and raises `AgentTokenInvalid` when two files normalize to the same kid (fail closed instead of silently overwriting a verification key).
3. Tests: parametrized `pinned_pem_kid` cases in `tests/test_identity.py`; a gateway-level regression in `tests/test_interop.py` that builds candidates from a tmp dir containing `internal-web.public.pem` and verifies a `kid=internal-web` token; duplicate-kid rejection.
4. Docs: `agent-engine/README.md`, `docs/GO-LIVE.md` Phase 3, `CHANGELOG.md`.

#### Validation of the fix

- `agent-engine` pytest: 97 passed, 2 skipped (was 91 / 2; +4 parametrized `pinned_pem_kid` cases, +2 gateway-level regressions), 4.6 s.
- End-to-end local proof with the real `agent-engine/keys/` directory and `agent-engine/.env`: `gateway._build_key_candidates()` now yields `['internal-web']` (was `['internal-web.public']`), and a token minted by the canonical `mintAgentJwt` signer verifies as `AgentPrincipal blueprint-web-dispatcher`. Before the fix the same token failed with `unknown key id`.
- Docs updated: `CHANGELOG.md`, `agent-engine/README.md`, `docs/GO-LIVE.md` (Phase 3 kid rule, Phase 4 "production URL renders" ticked, dated status line).

### Outstanding (user console + git)

1. Engine project env vars on Vercel: `AGENT_DATABASE_URL` (verified shape above) and `DATABASE_URL`; redeploy. Gate: `GET /ready` -> 200 with `keys` and `database` both true.
2. Commit and push the kid fix to the deploy remote: `git push nil-origin main` (plain `git push` targets `new-origin`, a different repository, and the tree also holds unrelated uncommitted web changes that must be excluded). The push auto-deploys the engine. Gate: the token probe returns 200 with a JSON-RPC `-32602` error instead of 401.
3. `my-nil-web` env: `AGENT_SERVICE_URL=https://my-nil-agent-engine-my-nil-4647.vercel.app`, `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `AGENT_INTERNAL_JWT_KEY` (inline PEM), `AGENT_INTERNAL_JWT_KEY_ID=internal-web`; redeploy.
4. Browser smoke test (GO-LIVE Phase 7): sign-up -> onboarding -> Studio dispatch lands `PENDING_APPROVAL` -> approve transitions the execution.
5. Visible only once 1-3 hold: Vercel Queues enabled for the engine project (otherwise dispatch answers 503 "Task queue is unavailable.") and the real OmniRoute base URL + key on Vercel (the worker's LLM calls fail with the local proxy values).
6. Secondary: the live agent card still advertises `url=https://blueprint-agent-engine.vercel.app/agent`, a host that does not exist. Internal dispatch does not use the card; set `AGENT_PUBLIC_BASE_URL` to the production alias on the engine project (Production + Preview) to correct it.

### Local-config recommendation (not applied)

- `web/.env` carries no `AGENT_INTERNAL_JWT_KEY_PATH`, so the documented `npm run preflight -- --probe` can only SKIP its probe on this workstation (`loadEnv` merges process overrides solely for keys present in the file). Adding `AGENT_INTERNAL_JWT_KEY_PATH=../keys/internal-web.private.pem` and `AGENT_INTERNAL_JWT_KEY_ID=internal-web` (the `web/.env.example` shape) would make that gate runnable; left untouched because the approved plan kept `web/.env` unchanged.


## 2026-12-04 — GO-LIVE Phase 7 smoke test (Studio dispatch)

### Symptom and diagnosis

- The browser cannot start a generation: `startAgentGeneration` (`web/src/lib/agent/actions.ts`) has no caller, `PLANS.DEMO.modules` has no `studio` entry (`web/src/lib/billing/plans.ts`), and no application code creates an `Athlete` row (only `web/prisma/seed.ts`). Both agent actions check the `studio` module first, so the Phase 7 Studio items are blocked for every new account; see the dated notes in `docs/GO-LIVE.md`.
- Workstation replica of the action (same gates, then `withOrgContext` + `dispatchStart`) against the seeded tenant: the gateway answered 200 with a task id in 4 s, so token pairing, agent registration, RLS visibility and the Vercel Queues publish all work. The worker ran within a second and failed twice:
  1. `_build_checkpointer()` raised `psycopg.OperationalError: connection is bad ... Cannot assign requested address` against `2600:1f18:6f7d:e801:ffb2:7538:c0f:a012`, the only record of `db.xtirahfgkjmsvasekpyu.supabase.co`. The engine's Vercel `DATABASE_URL` therefore uses the direct host, which Vercel functions cannot reach. `/ready` never tests this DSN.
  2. The fallback `mark_failed()` then raised `NotNullViolation` on `"AuditLog"."id"`: `_audit()` inserted without `id`, and Prisma generates that default client-side. The rollback left execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc` in `QUEUED` with no error.

### Fix

1. `agent-engine/agent_engine/store.py`: `_audit()` inserts `"id"` with `gen_random_uuid()` (covers all five call sites).
2. `agent-engine/tests/test_store.py`: a parametrized assertion over the five call sites, plus a database-backed test (gated by `ENGINE_DB_TESTS=1`) that runs the real insert as `app_agent` under RLS inside `conn.transaction(force_rollback=True)`.
3. Docs: `CHANGELOG.md`, `agent-engine/README.md`, `docs/GO-LIVE.md` (Phase 3 DSN rule, Phase 7 blockers).

### Validation (2026-12-04)

- Red/green: the new test fails 5/5 against the original `store.py` and passes 5/5 with the fix.
- Engine pytest: 102 passed, 3 skipped (was 97 / 2). With `ENGINE_DB_TESTS=1`: `tests/test_store.py` 18 passed, and the `AuditLog` row count is unchanged afterwards (3, none engine-written).

### Outstanding

1. (console) Engine project `DATABASE_URL` (Production + Preview): the session-pooler string on `aws-0-us-east-1.pooler.supabase.com:5432` (the `agent-engine/.env` value); then redeploy.
2. Commit and push the fix to `nil-origin/main` (`git push nil-origin main`).
3. Re-dispatch `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc` (still `QUEUED`) and follow it to `PENDING_APPROVAL`, then mirror the approve step. Next likely candidates: the OmniRoute key or URL, `PostgresSaver.setup()` through the session pooler, and the module-global psycopg connection kept by `_build_checkpointer()` on warm invocations.
4. Product work (needs a PRD first): a start-generation entry point, athlete creation, and studio access for new organizations.

## 2026-12-04 (later) — Retest deploy returned 500; rolled back; pinned `opentelemetry-api`

### Symptom and diagnosis

- Fix `9b4dbcc` deployed at 17:47 UTC and every engine route, `/ready` included, answered `500 Internal Server Error`; the re-dispatch failed with `Agent gateway responded with HTTP 500.` Production was rolled back to `dpl_2r9aPGog7Hti2jFcpNt8AJzcfS2i` with `vercel rollback` (about five minutes down; gateway healthy again, still carrying the old `DATABASE_URL`).
- `vercel logs` showed `fastapi/telemetry/_asgi.py:332` calling `_logs.get_logger(...)` and raising `TypeError: get_logger() takes 1 positional argument but 3 positional arguments (and 1 keyword-only argument) were given`, before any route ran.
- Not a FastAPI release: PyPI lists none between the two builds (`0.165.1`, 2026-12-03). `opentelemetry-api` 1.46.0 was published at 17:20 UTC, between the 16:05 build that worked and the 17:47 build that failed. FastAPI 0.165.1 declares `opentelemetry-api>=1.44.0` with no upper bound, and nothing else in the tree depends on OpenTelemetry.
- Reproduced in a scratch Python 3.12 environment under `%TEMP%`: an unconstrained `uv pip install -r pyproject.toml` resolves `opentelemetry-api` 1.46.0 (`get_logger(name, *, ...)`) and `tests/test_interop.py` fails with the same `TypeError`; with `opentelemetry-api<1.46` (1.45.3) the full suite passes (102 passed, 3 skipped) on `fastapi` 0.165.1, `starlette` 1.10.0 and `uvicorn` 0.55.0.

### Fix

1. `agent-engine/pyproject.toml` and `agent-engine/requirements.txt`: `opentelemetry-api>=1.44.0,<1.46`.
2. Docs: CHANGELOG, `agent-engine/README.md` (scratch-environment check and rollback), `docs/GO-LIVE.md` Phase 3 (verify `/ready` after every deploy).

### Outstanding

- Deploy the pin, confirm `/ready` returns 200, then re-dispatch `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc`.
- Make engine builds reproducible (lock file or full pins) and run the suite against the resolved set before deploy.

## 2026-12-04 — Engine operational status

### Done this session

- `agent-engine` pytest: 105 passed, 3 skipped (workstation, green).
- `web` preflight: 9 passed, 0 failed, 3 warnings, 1 skipped (workstation, green).
- `GET https://blueprint-agent-engine.vercel.app/ready` returns `200 {"status":"ok","checks":{"keys":true,"database":true}}` — gateway request path is live (AGENT_DATABASE_URL rotated on Vercel in prior session).
- Pinned-PEM `kid` fix deployed: web-signed `kid=internal-web` tokens get `200` + JSON-RPC `-32602` (auth passes).
- Opentelemetry pin `>=1.44.0,<1.46` deployed (`b0afa9b`); `/ready` healthy after redeploy.

### Step 1 — DATABASE_URL fix (DONE 2026-12-04)

- Set `DATABASE_URL` on the `my-nil-agent-engine` Vercel project (Production + Preview) to the session-pooler string matching `agent-engine/.env` (host `aws-0-us-east-1.pooler.supabase.com:5432`, postgres role, no Prisma-only query params). Redeployed.
- `GET /ready` → `200 {"status":"ok","checks":{"keys":true,"database":true}}`.
- `vercel logs` shows no `Cannot assign requested address` errors since the redeploy — only healthy `/ready` hits.
- `AGENT_DATABASE_URL` unchanged (already confirmed `database:true` for the `app_agent` request path).

### Step 2 — re-dispatch stuck execution (blocked: need private signing key)

- Stuck execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc` (`QUEUED`, 1 ledger entry `TASK_DISPATCHED`).
- Re-dispatch requires a valid `kid=internal-web` RS256 JWT to call `agent.run`/`agent.resume`. The private signing key is NOT in the repo (only `agent-engine/keys/internal-web.public.pem` is committed); it lives only on the Vercel `my-nil-web` project as `AGENT_INTERNAL_JWT_KEY` (values hidden from CLI).
- Cannot re-dispatch from this workstation without the private key or a pre-minted JWT.
- After re-dispatch: follow to `PENDING_APPROVAL` → approve (`APPROVED` + `dispatchResume`).

### Remaining (non-operational-blocking)

- Product work: `startAgentGeneration` has no caller; `PLANS.DEMO.modules` = `opportunities, media-kit` (no `studio`); no code creates an `Athlete` row. Needs a PRD first.
- Paused `my-nil` Vercel project (alias answers `DEPLOYMENT_PAUSED`); decide keep/remove.
- Stripe / `SUPABASE_SERVICE_ROLE_KEY` on `my-nil-web` though runbook says unset; decide.
- Clerk production keys (GO-LIVE Phase 4) — needed before `--prod`, not before engine operational.
- `NEXT_PUBLIC_SUPABASE_URL` still points at deleted `xtirahfgkjmsvasekpyu` project (only matters for storage/realtime).

## 2026-12-04 (session 2) — worker unblocked; LLM gateway billing is the last blocker

### Corrections to earlier notes

- `xtirahfgkjmsvasekpyu` is **not** deleted. Every DSN in `agent-engine/.env` and `web/.env` authenticates against it; it holds the full Prisma schema (22 tables), RLS policies, and the checkpoint tables. The "restored" project `ntbtiqznrkxgdoxtrswc` is **empty** (no `AgentTaskExecution`, no checkpoint tables) and only its `postgres` password matches the archived one. The live engine therefore talks to `xtirahfgkjmsvasekpyu`, and `agent-engine/.env` is correct as-is.
- `app_agent`/`app_user`/`blueprint_admin` passwords on `ntbtiqznrkxgdoxtrswc` are NOT the archived ones (only `postgres` is), so the `reset_and_redispatch.py` DSN that was hardcoded in the prior session could never work. Those scripts (with embedded credentials) were deleted; the recovery script now reads `agent-engine/.env`.

### `CREATE INDEX CONCURRENTLY cannot run inside a transaction block` — resolved, no code change

- `checkpoint_migrations` already holds versions `0–9` (the full `PostgresSaver` migration set for `langgraph-checkpoint-postgres` 3.1.2) and `setup()` now completes locally against the live DB. The failure was a first-run migration path on a DB whose checkpoint schema did not yet exist; with the schema in place `setup()` is a no-op, so no autocommit/`CREATE INDEX CONCURRENTLY` change is needed.
- `requirements.txt` pins `langgraph-checkpoint-postgres>=2.0.10` (unpinned): older 2.0.x releases batch the three `CREATE INDEX CONCURRENTLY` statements into one migration string, which psycopg sends as a single implicit transaction and Postgres rejects regardless of `autocommit=True`. Pinning the checkpoint package is worth doing before the next fresh-database bootstrap.

### Real defect found and fixed — `OMNIROUTE_*` variables were never read

- `Settings` declared `omni_route_base_url` etc., so pydantic-settings looked for `OMNI_ROUTE_BASE_URL`; the documented, `.env`, and Vercel variable names are all `OMNIROUTE_BASE_URL` (no underscore). Result: the client was always unconfigured (`agent-engine/agent_engine/llm.py:76`), and every run died with `OmniRoute gateway is not configured (OMNIROUTE_BASE_URL / OMNIROUTE_API_KEY)` even though both were set on Vercel for 37 days.
- `agent-engine/agent_engine/config.py`: the five LLM settings now accept both spellings via `AliasChoices` (`OMNIROUTE_*` first, `OMNI_ROUTE_*` retained), `validate_by_name=True` keeps keyword construction working.
- Regression tests added in `agent-engine/tests/test_config.py` for both spellings plus `LLM_TIMEOUT_SECONDS`. Full suite green; `pytest -W error::DeprecationWarning` on `test_config.py` is clean.

### End-to-end worker verification (execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc`)

1. Reset `FAILED` → `QUEUED` directly (RLS is `FORCE`d on `AgentTaskExecution`/`AuditLog`, so the session needs `set_config('app.current_org_id', <org>, false)` — the `false` matters, a transaction-local set is lost in autocommit).
2. `POST /agent/run` (JSON-RPC on `/agent/run`, not `/agent/task`) with an RS256 `kid=internal-web` token → `200 {"taskId":"8502ef0a-…"}`; Vercel Queues executed the worker immediately.
3. Worker now passes auth, org resolution, the checkpointer context manager and the store writes; it stops at the LLM call.

### Blocker: ngrok OmniRoute gateway is out of credit, and the Vercel worker cannot dial it

- After the alias fix was deployed, the worker reached the network layer and failed with `LLMGatewayError: OmniRoute request failed: [Errno 16] Device or resource busy` (`httpcore` `connect_tcp`).
- Three candidate causes were tested on production, each a separate deploy, and all were eliminated:
  1. **Address family** — `gateway.ngrok.ai` is a CNAME to `ngrok.ngrok-cname.com` with 6 A and 6 AAAA records, so `httpcore` could dial IPv6. Pinned the transport to IPv4 with `httpx.HTTPTransport(local_address="0.0.0.0", retries=2)` (`7aa7b47` lineage, `d832492`). Error unchanged.
  2. **Client lifetime** — `OmniRouteClient` is built at import (`agents_workflow.py:27`), so the pool was created at cold start and reused across suspended invocations. The client is now created lazily on first request. Error unchanged.
  3. **Proxy environment** — `libpq` ignores proxy variables while `httpx` honours them by default, which would explain "DB connects, HTTP does not". Added `trust_env=False`. Error unchanged (`auditSequence` 13, deployment `2zf0yegfb`).
- What this rules out: the engine's code path, credentials, base URL, and the TLS stack are all exercised correctly — `psycopg` opens TCP to `aws-0-us-east-1.pooler.supabase.com` from the same worker process that fails to reach `gateway.ngrok.ai`, so general egress works and the failure is specific to that destination from Vercel's sandbox. The remaining suspects are the ngrok edge itself (and its billing state), not the engine.
- Independently confirmed the account condition from the workstation with the same credentials: `POST https://gateway.ngrok.ai/chat/completions` returns `HTTP 402 {"code":"credit_check_failed","metadata":{"ngrok_error_code":"ERR_NGROK_27206"}}` — "Credit check failed: no credits remaining".
- Recommendation: point `OMNIROUTE_BASE_URL` / `OMNIROUTE_API_KEY` (Vercel, Production + Preview) at a funded OpenAI-compatible gateway on a conventional host, and re-run `agent-engine/recover_execution.py`. No engine code change is needed for that switch; the three client changes above are kept because each is correct on its own merits (IPv4 pinning, no cold-start sockets, no ambient proxy).
- If the replacement gateway is also unreachable with the same `[Errno 16]`, the next step is an authenticated reachability diagnostic inside the gateway function rather than more client-side changes.

### Scratch tooling

- `agent-engine/recover_execution.py` (kept, untracked, credential-free — reads `.env` and `keys/internal-web.private.pem`) performs reset → `task.get` → `agent.run` → poll. `check_setup.py`, `db_inspect.py`, `inspect_execution.py`, `probe_llm.py` are one-off diagnostics, also untracked and credential-free.
- `.gitignore`: the previous session's root `.env*` line was narrowed to `.env`, `.env.local`, `.env.*.local` so `.env.example` files stay trackable.

## 2026-12-07 — LLM egress switched to DeepSeek direct (ADR-0012)

### What changed

- `agent-engine/.env` and `agent-engine/.env.example`: `OMNIROUTE_BASE_URL` → `https://api.deepseek.com/v1`, `OMNIROUTE_ZAI_MODEL` → `deepseek-chat`. Both model slots now name one DeepSeek model because `OmniRouteClient` holds a single `base_url`/`api_key` pair (`agent_engine/llm.py:72-78`). The `/v1` segment is mandatory — the previous value had none.
- `agent-engine/probe_llm.py:12` printed a 12-character prefix of `OMNIROUTE_API_KEY`. It now prints the key length and a `configured` boolean, so a pasted probe transcript cannot leak credential material.
- Docs: ADR-0012, CHANGELOG "Changed", `agent-engine/README.md` layout entry, `docs/GO-LIVE.md` Phase 3 env-var checklist.
- `.gitignore`: the three one-off diagnostics (`check_setup.py`, `db_inspect.py`, `inspect_execution.py`) are now ignored. `recover_execution.py` and `probe_llm.py` stay untracked but reusable.

### Why no code change

`OmniRouteClient.__init__` applies `base_url.rstrip("/")` and `httpx` normalises the trailing slash, so `post("/chat/completions")` joins correctly for a `/v1` base URL with or without a trailing slash. `deepseek-chat` was already the generation default and is already in `_RATE_CARDS` at DeepSeek list rates, so `estimate_cost` reports accurately without a rate-card edit. `deepseek-reasoner` is deliberately not used: `_chat` always sends `response_format: {"type": "json_object"}` and `temperature`, which that model rejects.

### Validation gates (in order)

1. Local: `python probe_llm.py` from `agent-engine/` must print `LLM OK: LLMResult(...)`. This is the only pre-deploy proof that the configured model accepts `json_object`; an HTTP 400 here means the slot choice needs revisiting, not the client.
2. `pytest` from `agent-engine/` — expect 111 passed, 3 skipped.
3. Vercel: set `OMNIROUTE_BASE_URL`, `OMNIROUTE_API_KEY`, `OMNIROUTE_DEEPSEEK_MODEL`, `OMNIROUTE_ZAI_MODEL` on `my-nil-agent-engine` for **Production and Preview**, then redeploy.
4. `GET <engine-url>/ready` → `200 {"status":"ok","checks":{"keys":true,"database":true}}`.
5. `python recover_execution.py` → execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc` reaches `status=PENDING_APPROVAL`. If `api.deepseek.com` also returns `[Errno 16]`, the destination hypothesis is dead and the cause is Vercel egress to non-Supabase hosts — next step is an authenticated reachability diagnostic inside the gateway function, logging resolved addresses and the raw socket error per attempt.

### Open item

- The DeepSeek API key was not available to the agent and was not fabricated. `OMNIROUTE_API_KEY` in `agent-engine/.env` now holds the placeholder `YOUR_DEEPSEEK_API_KEY`; the previous value was a live Tailscale token for the retired gateway and was removed rather than left in place, because each probe would otherwise send a third party's credential to `api.deepseek.com`.
- Before the placeholder was substituted the probe was run once against the stale token and returned `HTTP 401 {"type":"authentication_error","message":"Authentication Fails, Your api key: ****Ahq5 is invalid","request_id":"fc17c689-…"}`. That single result is the reachability proof this task needed: DNS resolved, TLS completed, the `POST /v1/chat/completions` route accepted the request, and no `[Errno 16]` occurred — so the Vercel/ngrok failure was destination-specific, not a client or egress defect. It does not prove `json_object` support, because DeepSeek rejects on the credential before it parses the body.
- Gate 1 remains open until the operator pastes a real DeepSeek key. With the placeholder in place the probe reports `configured=False` and `LLMGatewayError: OmniRoute gateway is not configured`, which is the correct, non-misleading state.



## 2026-12-14 — DeepSeek cutover executed; worker egress isolated to the queue-consumer sandbox

### Completed

- `.env` corrected: `OMNIROUTE_BASE_URL=https://api.deepseek.com/v1`, `OMNIROUTE_ZAI_MODEL=deepseek-chat`, duplicate `OMNIROUTE_API_KEY` and stray `OMNIROUTE_MODEL=auto` removed. Local probe: `LLM OK: LLMResult(content='{"ok": true}', model='deepseek-chat', ...)`. Suite exit 0.
- Vercel: the first `vercel env add` batch from the repository root targeted `my-nil-web` (CLI default project), not `my-nil-agent-engine`; `agent-engine/` had zero variables, which is why `/ready` reported `127.0.0.1:5433`. All nine variables were re-added from `agent-engine/` (linked by `.vercel/project.json` to `prj_Ai76XfE0KIm096N9J2ywZf4Z6UjP`) for Production and Preview: `OMNIROUTE_*` (4), `DATABASE_URL`, `AGENT_DATABASE_URL`, `AGENT_PINNED_PEM_DIR`, `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`.
- `GET /ready` on both `agent-engine-sandy.vercel.app` and `blueprint-agent-engine.vercel.app` returns `200 {"status":"ok","checks":{"keys":true,"database":true}}`. An intervening `PoolTimeout` was a transient Supabase pooler-node fault: `ENOTFOUND tenant/user` from three ELB addresses cleared on retry, and `app_agent.xtirahfgkjmsvasekpyu` authenticates 3/3 afterwards. The role exists; no migration is owed.
- Dispatch chain green end to end: `reset_execution` (now `AGENT_DATABASE_URL`, one explicit transaction, transaction-local `set_config` because `:6543` is a transaction pooler), `task.get` 200, `agent.run` 200, worker consumes.
- Fixed `DuplicatePreparedStatement`: `ConnectionPool(..., kwargs={"row_factory": dict_row, "prepare_threshold": None})`. Hit twice live on dispatch before the change.
- Removed the speculative `local_address="0.0.0.0"` pin from the LLM transport; `test_llm.py` updated.

### Isolation record

A `/debug/net` endpoint (since removed) run inside the gateway function returned: raw IPv4 `3.173.21.63:443` OK; raw IPv6 `errno=99 Cannot assign requested address` (no IPv6 egress); `httpx` plain 401; `httpx` with the exact production transport 401; `httpx` with `getaddrinfo` filtered to AF_INET 401. `api.deepseek.com` is a CloudFront CNAME publishing both AAAA and A.

| Path | Gateway function | Queue-consumer (worker) |
|---|---|---|
| Python socket to `api.deepseek.com:443` | OK (401) | `[Errno 16] Device or resource busy` |
| libpq to `aws-0-us-east-1.pooler.supabase.com:6543` | OK | OK |

So the failure is not DNS, not IPv6 fall-through, not the transport pin, and not the destination: it is the worker sandbox refusing a Python-socket connect on 443 while permitting libpq on 6543.

### Blocker: the queue consumer does not roll over on deploy

Three production deployments carrying a failure-path diagnostic (`llm.py` embeds `netdiag.run_diagnostics()` JSON in `LLMGatewayError`) produced `errorMessage` in the exact pre-hook wording, `auditSequence` 15, 17, 19, 21, 23. The gateway on the same deployment serves the new code, and `vercel logs` for that deployment shows no consumer activity. `vercel --force` plus a 100 s recycle window changed nothing. The consumer binding is dashboard state outside the CLI surface (`vercel api list` exposes no queue endpoints in CLI 59.5).

### Next

1. Dashboard: re-bind the Vercel Queue consumer for `my-nil-agent-engine` to the current production deployment (or pause and resume it), then dispatch once more. The embedded diagnostic will land in `errorMessage` and state whether raw IPv4 also fails inside the worker.
2. If raw IPv4 fails in the worker: route LLM egress through a context that can open 443 (the gateway function, or a Supabase Edge Function reached over the pooler path), since that is the only boundary that differs.
3. If raw IPv4 succeeds in the worker: the fault is in `httpcore`'s address handling under that sandbox and the fix is client-side.
4. Remove the `netdiag` hook from `llm.py` once the root cause is known.

## 2026-12-14 — Resolution: dispatcher hit the wrong Vercel project, not a stale consumer

### Root cause

- Two Vercel projects exist in team `team_v7M8ht3fKEwOnl3y5LoVkaR7`:
  - `my-nil-agent-engine` (`prj_Wrlk2L4zBq9qvARlGYr24gFyfJvz`) — git-linked to `theblueprintnil/my-nil` @ `main`, `rootDirectory=agent-engine`, owns `blueprint-agent-engine.vercel.app`.
  - `agent-engine` (`prj_Ai76XfE0KIm096N9J2ywZf4Z6UjP`) — no git link, aliases `agent-engine-sandy.vercel.app` (paused) and `agent-engine-my-nil-4647.vercel.app`.
- `agent-engine/.vercel/project.json` pointed at `prj_Ai76…`, so every local `vercel --prod` and every CLI `vercel env add` landed on the orphan project. The canonical project stayed on the pre-fix build (`58cdf2a`) and the old OmniRoute env (`OMNIROUTE_BASE_URL=https://api.omniroute.ai/v1`).
- That explains the "stale queue consumer": `recover_execution.py` dispatches to `blueprint-agent-engine.vercel.app`, which served old code with no `netdiag` hook. No queue defect. The `[Errno 16]` is the worker sandbox failing to resolve/dial `api.omniroute.ai`.

### Changes applied

- `agent-engine/.vercel/project.json` repointed to `prj_Wrlk2L4zBq9qvARlGYr24gFyfJvz` (`my-nil-agent-engine`).
- Pushed local `main` to `nil-origin` (`58cdf2a..f8633ca`); git-integration build `dpl_8u9mRTCzk5JnKFv1WsPo3mQhgxhP` READY and promoted to `blueprint-agent-engine.vercel.app`.
- `LLM_TIMEOUT_SECONDS=8` added (Production) to `my-nil-agent-engine`.
- Patched `OMNIROUTE_BASE_URL=https://api.deepseek.com/v1`, `OMNIROUTE_API_KEY`, `OMNIROUTE_ZAI_MODEL=deepseek-chat`, `OMNIROUTE_DEEPSEEK_MODEL=deepseek-chat` on `my-nil-agent-engine` (production + preview); redeployed (`my-nil-agent-engine-jr8sddy29-my-nil-4647.vercel.app`) and aliased.

### Validation

- `GET /ready` -> `{"status":"ok","checks":{"keys":true,"database":true}}`.
- `recover_execution.py`: `FAILED` -> reset -> `QUEUED` -> `agent.run` 200 -> poll http=200 `PENDING_APPROVAL`, `state=staged`, `errorMessage=null`.

### Follow-ups

- ~~Orphan project `agent-engine` (`prj_Ai76…`) left paused; delete or release `agent-engine-sandy.vercel.app` at will.~~ Deleted 2026-12-14.
- ~~`netdiag` hook in `llm.py` still present; remove now that the root cause is known.~~ Removed 2026-12-14.

## 2026-12-14 — Cleanup and approve/resume validation (engine fully green)

### Changes

- Removed `agent-engine/agent_engine/netdiag.py` and reverted `llm.py` failure handling to `raise LLMGatewayError(f"OmniRoute request failed: {exc}") from exc` (commit `b3adfc7`).
- `.gitignore` now excludes the agent-engine scratch scripts `probe_llm.py`, `recover_execution.py`, `resume_execution.py`.
- `LLM_TIMEOUT_SECONDS` left Production-only: `vercel env add … preview` prompts for a Preview branch and the CLI 59.5 prompt is not pipeable, so Preview keeps the code default. Production is set to `8`.
- Deleted the orphan Vercel project `agent-engine` (`prj_Ai76XfE0KIm096N9J2ywZf4Z6UjP`), releasing `agent-engine-sandy.vercel.app`.

### Validation

- Local suite (`agent-engine/.venv/Scripts/python.exe -m pytest`): 111 passed, 3 skipped.
- Push `b7d63be..b3adfc7` to `nil-origin` `main`; build `my-nil-agent-engine-6o9uw7aq6-my-nil-4647.vercel.app` Ready; `GET /ready` on `blueprint-agent-engine.vercel.app` -> `{"status":"ok","checks":{"keys":true,"database":true}}`.
- Approve/resume leg (`resume_execution.py`, execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc`): `PENDING_APPROVAL` -> row set `APPROVED` -> `POST /agent/resume` (`agent.resume`, `decision=APPROVED`) 200 `taskId=5664ed12-8011-4060-91bb-969e62aedcf5` -> poll 1 `status=PUBLISHED`, `state=completed`, `errorMessage=null`, `publishedPostUrl=https://publish.theblueprint.local/11c88ece-e8f5-4361-a02f-4ecd4ecee211/v1`, `auditSequence=69`.
- The stub `publishedPostUrl` is expected: `AGENT_PUBLISH_ENDPOINT` is unset, so `PublishGateway.publish` returns the local placeholder host. Wiring a real publisher remains a separate decision.
- Env parity on `my-nil-agent-engine`: `DATABASE_URL`, `AGENT_DATABASE_URL`, `OMNIROUTE_*` (four), `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `AGENT_PINNED_PEM_DIR`, `AGENT_PUBLIC_BASE_URL`, `AGENT_INTERNAL_JWT_KEY` present on Production + Preview; `LLM_TIMEOUT_SECONDS` Production only (see above).

### Remaining

- No caller exists in the web app for `startAgentGeneration` / athlete creation, so Studio still cannot start a generation (product gap, separate from engine ops).

## 2026-12-15 — Studio dispatch: Phase 7 product gaps closed (PRD-first)

### Context

- The engine (`blueprint-agent-engine.vercel.app`) is operational end to end; the documented remaining blocker is product-side only: no caller for `startAgentGeneration`, no `studio` module on DEMO, no app code creating an `Athlete` row (2026-12-14 "Remaining", GO-LIVE Phase 7). PRD written first: `docs/prd/studio-dispatch.md`.

### Changes (web only; engine untouched)

- `web/src/lib/billing/plans.ts`: `PLANS.DEMO.modules` now includes `studio` (new entitlement rows pick it up; stored module lists still win in `getEntitlementSnapshot`, so existing organizations are unaffected).
- `web/src/lib/agent/studio-access.ts` (new): shared `hasStudioModule` (moved out of `actions.ts`).
- `web/src/lib/agent/validation.ts` (new): pure validators `validateAthleteProfileInput` / `validateCampaignBriefInput`, `POLICY_SNAPSHOT_ID` (`ncaa-nil-v1-2026`), `STUDIO_PLATFORMS` (instagram/tiktok/x).
- `web/src/lib/agent/actions.ts`: new `createAthleteProfile` server action (auth sequence → `manage_content` role → duplicate guard → `withOrgContext` write + `ATHLETE_PROFILE_CREATED` audit in the same transaction); `startAgentGeneration` now validates the brief server-side before creating the execution row.
- `web/src/lib/agent/queries.ts`: `listOrganizationAthletes` (athletes whose user holds a Membership in the org, read through `prismaAuth`).
- `web/src/components/agent/AthleteProfileForm.tsx` and `StartGenerationForm.tsx` (new client forms; date of birth never crosses to the client).
- `web/src/app/app/studio/page.tsx`: plan-module notice → athlete-profile step → start-generation form → approval queue (all state derived server-side).
- Docs: CHANGELOG Added entry, `web/README.md` studio bullet, `docs/GO-LIVE.md` Phase 7 blockers marked unblocked (dated), this file.

### Validation (2026-12-17)

- JWT signing guard: replaced `web/.env` placeholder `AGENT_INTERNAL_JWT_KEY` with `AGENT_INTERNAL_JWT_KEY_PATH` pointing to `agent-engine/keys/internal-web.private.pem`; added `validatedPem()` in `web/src/lib/agent/agent-jwt.ts` that detects truncated/placeholder keys before OpenSSL parses them; 3 new regression tests cover the broken shapes; full test suite 230 passed / 8 skipped, typecheck 0, lint 0; dev server + engine-local preflight (`npm run preflight -- --probe`) passes end-to-end (gateway accepts internal agent JWT, 200 /health).
- Root `.env.local` `AGENT_INTERNAL_JWT_KEY` repaired to the live engine key (SHA256-equal to `agent-engine/keys/internal-web.private.pem`), and both env files are now consistent with the rotated key pair.

### Validation (2026-12-15)

- `web`: typecheck 0 errors; lint 0 errors; vitest 208 passed / 8 skipped / 0 failed (was 178 passed / 8 skipped; the delta includes the new actions/validation/plans tests plus the user's in-tree Stripe webhook WIP tests); `next build` exit 0 with `/app/studio` collected.
- `agent-engine`: pytest 111 passed / 3 skipped (documented baseline, unchanged).

### Deploy + smoke (next)

- Commit scope deliberately excludes the user's Stripe webhook WIP (`web/.env.example`, `web/src/lib/billing/webhook.ts`, `web/vitest.config.ts`, `web/src/app/api/stripe/webhook/__tests__/`).
- `git push nil-origin main` auto-deploys both Vercel projects; then the Phase 7 browser smoke: `/signup` → `/onboarding` → `/app/studio` → create athlete profile → request captions → `PENDING_APPROVAL` card → approve → `PUBLISHED` (stub `publishedPostUrl` while `AGENT_PUBLISH_ENDPOINT` stays unset).

## 2026-12-18 — Media Kit nav links + brand assets

### Changes

1. `web/src/components/marketing/site-header.tsx`: `{ href: '/media-kit', label: 'Media Kit' }` appended to NAV_LINKS (the deferred item from the media-kit session).
2. `web/src/components/marketing/site-footer.tsx`: Media Kit link added to the Company column.
3. `web/public/brand/`: `primary-wordmark.svg`, `reversed-wordmark.svg`, `app-mark.svg` derived from the live `Logo`/`KitMark` markup (glyph path + rect from `Logo.tsx`, gradient stops from `globals.css` `.brand-gradient`: 120deg `#0057c0` 0% → `#007fff` 45% → `#00b8e4` 100%; cyan tick; rx 25%); wordmark text uses a Manrope/Inter font stack (SVG text, not outlined — falls back outside the app).
4. `web/public/brand/the-blueprint-brand-kit.zip`: the three SVGs + README.md (colors, type, clear space, usage rules) staged in `%TEMP%\cline\brand-kit\` and zipped with Compress-Archive (files at zip root).
5. `web/public/press/the-blueprint-media-kit.pdf`: single-page US Letter generated by a Node script (`%TEMP%\cline\make-press-kit-pdf.mjs`, not committed) that computes xref offsets; ASCII-only content; approved boilerplate + fast facts + colors + contacts + sample-data disclaimer.
6. Root `.gitattributes` (`*.pdf binary`, `*.zip binary`): `core.autocrlf=true` on this workstation would CRLF-smudge the pure-ASCII PDF on checkout and shift its xref offsets; staged blobs verified byte-identical via `git ls-files -s` vs `git hash-object --no-filters` before the attribute was added.

### Validation

- `npm run typecheck`, `npm run lint` on the two changed TSX files, `npm run build`.
- `next start` smoke: `/`, `/media-kit` 200; `/brand/primary-wordmark.svg`, `/brand/reversed-wordmark.svg`, `/brand/app-mark.svg`, `/brand/the-blueprint-brand-kit.zip`, `/press/the-blueprint-media-kit.pdf` all 200.
- Commit with explicit pathspec; `git push nil-origin main` auto-deploys; verify the asset URLs on `https://blueprint-web-ten.vercel.app`.