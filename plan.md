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

