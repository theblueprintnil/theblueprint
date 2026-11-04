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
