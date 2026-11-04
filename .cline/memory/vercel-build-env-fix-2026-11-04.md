# Vercel build env-validation fix - 2026-11-04

## Failure being fixed

Vercel build of `theblueprintnil/my-nil` main failed with:

- `MissingEnvironmentVariablesError` at `web/src/lib/env.ts:166`, thrown during module evaluation of `web/src/lib/db.ts:20:5` -> `Failed to collect page data for /api/deals` -> `next build` exit 1.

## Root cause (two factors)

1. Pushed main (5725c22) still had `ensureEnv()` inside the module-scope `prismaAuth` IIFE, so importing `@/lib/db` during page-data collection ran critical-env validation at build time. The lazy-validation fix existed locally (1432c80) but had not been pushed.
2. At least one critical env var was missing in the Vercel project (log showed exactly one missing entry). Local `web/.env.local` (Vercel CLI pull) contains only Supabase + Clerk vars - no database vars - so the current project is missing DATABASE_URL / DATABASE_URL_APP / APP_DB_PASSWORD for at least one environment.

## Changes

- `web/src/lib/env.ts`: `validateEnv()` returns early when `process.env.NEXT_PHASE === 'phase-production-build'`, so `next build` page-data collection can never fail on env validation. Runtime requests still validate (lazily via `runScoped`).
- `web/src/lib/__tests__/env.test.ts`: regression test for the build-phase guard.
- Pushed local main (db.ts lazy validation + middleware.ts->proxy.ts rename) to nil-origin (theblueprintnil/my-nil), the repo the Vercel project imports (user-confirmed 2026-11-04).

## Validation evidence

- `npm run typecheck` clean; `npm test` 177 passed / 8 skipped / 0 failed.
- Build with `DATABASE_URL`, `DATABASE_URL_APP`, `APP_DB_PASSWORD` blanked via process env (overrides .env files) succeeds with all routes collected - this exactly reproduces the Vercel failure condition.

## Reminders for next session

- Vercel dashboard: set DATABASE_URL (blueprint_admin pooler), DATABASE_URL_APP (app_user pooler), APP_DB_PASSWORD for Production + Preview + Development; confirm Clerk keys on all environments. Build passes without them, but DB requests 500 until set.
- Still open from earlier sessions: rotate the GitHub PAT embedded in the `new-origin` remote URL in `.git/config`; NEXT_PUBLIC_SUPABASE_URL project mismatch (xtirahfgkjmsvasekpyu vs database ntbtiqznrkxgdoxtrswc).
