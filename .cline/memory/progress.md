# Progress

## Completed
- Memory bank files created
- Phase 0: DATABASE_URL_APP, Prisma/Supabase role enum extension, requireRole() helper, permissions.ts update
- Module 2: Verified Athlete Directory (migration, directory page, verification badge, brands page links)
- Module 3: Campaign Brief Builder (migration 20261221000002, Prisma Campaign/CampaignDeliverable, createCampaign Server Action + audit, 5-step react-hook-form + Zod wizard, page.tsx wrapper, 5 unit tests)
- Module 4: Deal Workspace + Compliance Guardrails (migration 20261221000003, Deal/DealMessage/DealContract/DealMilestone/DealApproval/ComplianceRule, deal-state machine, 7 Server Actions + audit, Realtime helper, deals list + live workspace + compliance routes, 21 unit tests)
- Module 5: Centralized Billing (migration 20261221000004, Payout/LedgerEntry/org Connect fields, `lib/billing/{connect,payouts,webhook}.ts`, `request_payouts`/`approve_payouts` permissions + `admin` BrandRole, server actions + webhook route, `/dashboard/billing` + `/dashboard/brand/payouts`, 58 billing tests)
- Phase 0 Route Namespace Consolidation: brand workspace moved to `/app/brands/*`, admin to `/platform-admin`, onboarding to `/onboarding/workspace-type`, athlete surfaces under `/app`; permanent redirects for all legacy `/dashboard/*` and `/admin/*` URLs; next.config.ts redirect table; proxy.ts protects `/platform-admin/:path*`; sidebar brand-workspace section; e2e redirect tests added. Gates: typecheck clean, lint clean (2 pre-existing warnings), vitest 277 passed / 8 skipped, `next build` exit 0, Playwright 5/5.
- Phase 1 Guardian Authority: `ApprovalRequest` + append-only `ApprovalDecision` and restored `GuardianLink`/`GuardianConsent` Prisma models with inverse relations on Organization/Athlete/User; Supabase migration `20261222000000_guardian_authority.sql` (append-only grants/RLS — no UPDATE/DELETE on `approval_decisions`/`guardian_consents`); `web/prisma/rls.sql` grants appended. Library: `web/src/lib/guardian/tier.ts` (exact calendar-year `computeAgeTier`, fail-closed to `8-12`; `resolveAthleteTier`; `requiresGuardianApproval`/`requiresDualSign`/`blocksPublishExport`) and `web/src/lib/guardian/actions.ts` (create/revoke guardian link, grant consent, create approval request, `decideApproval` with immutable decision + tier snapshot, load* readers; all mutations run `requireRole` + `withOrgContext` + `auditLog.create`, mutations return `{ ok, ... } | { ok:false, error }`). UI: guardian portal pages `/app/guardian/{dashboard,athletes,athletes/[athleteId],approvals,consent,documents}` + `/app/guardian` redirect, `ApprovalDecisionButtons` client component wired to `decideApproval`, sidebar "Guardian portal" section. Tests: `web/src/lib/guardian/__tests__/tier.test.ts` + `actions.test.ts` (31). Gates: typecheck clean, lint 0 errors (2 pre-existing warnings), vitest 308 passed / 8 skipped, `next build` exit 0, Playwright 5/5.
- Module 6: Performance Tracking (2026-12-23): migration `20261221000005` + Prisma `DeliverableMetric` + `rls.sql` grants/policies/partial unique index; permissions `submit_deliverables`/`sync_metrics`/`view_analytics` with `rolesWith()`; `web/src/lib/performance/{validation,sync,cron-auth,actions,queries,cron-job}.ts`; `GET /api/cron/metrics-sync` (`CRON_SECRET`, daily 06:00 UTC in `web/vercel.json`); `/app/brands/analytics` + `DeliverableUrlForm` in the deal workspace + sidebar entry; ADR-0013 stubs the platform adapters. Gates: typecheck, lint 0 errors, vitest 349 passed / 8 skipped, build exit 0, Playwright 5/5
- Typecheck passes; vitest green (Module 3: 5/5, Module 4: 21/21, Module 5 billing: 58 tests)

## In Progress
- Six-step plan (2026-12-23): step 1 complete. Committed the pending working tree as `a651a07` (brand workspace + route consolidation, 66 files), `3580e3e` (guardian authority, 13), `224065b` (docs + memory bank, 11); gates green on HEAD (typecheck, lint 0 errors, vitest 308 passed / 8 skipped, `next build` exit 0, Playwright 5/5); pushed to `new-origin` (`4d7de7f..224065b`). `nil-origin` push deliberately held for step 4 (deploy source; brand/guardian tables not yet confirmed on the target DB). Next: step 2, Module 6. [Step 2 complete 2026-12-23; Step 3 complete `6baa5e0`; PRD status + page-index `14c21aa`; Step 4 RLS committed `41a0b9f` and verified read-only against the live Prisma-only DB (66 policies match `rls.sql`, 38 PascalCase tables, `_prisma_migrations` NULL); docs refreshed 2026-12-24 (GO-LIVE Phase 2 boxes → 8/51, PRD-STATUS verified DB state, ADR-0009 non-applicability note, LAYER-STATUS L1). Next: page-map Release 1 slices + A2A layers.]

## Not Started
- Real platform metric adapters (Instagram/TikTok/YouTube) to replace the deterministic stubs in `web/src/lib/performance/sync.ts` (ADR-0013)
- Phase 2 athlete studio slices

## Blocked
- None

## Known Issues
- Step 4 RLS is committed (`41a0b9f`) and verified live: the hosted DB carries 66 policies matching `web/prisma/rls.sql` (including 26 on the nine Module 2-5 tables), 38 PascalCase tables, `_prisma_migrations` NULL; role `postgres` has `rolbypassrls = true`, so `AuditLog` FORCE RLS does not block the dual-write path
- Read-only DB probes live in `web/scripts/db-verify.ts` (`node --env-file=.env --import tsx scripts/db-verify.ts`) and `web/scripts/db-checkpoints.ts`
- `nil-origin/main` (Vercel import source) is behind local `main` by design; push held pending user instruction
- Long single PowerShell scripts that merge native stderr with `2>&1` under `$ErrorActionPreference = 'Stop'` stalled the harness; run git steps as short separate commands with exit-code checks instead
- Two schemas in parallel (Prisma + Supabase SQL) — must keep in sync
- Prisma client regenerated for guardian models; keep dev server stopped when regenerating to avoid the Windows EPERM query_engine lock
- Do NOT apply `supabase/migrations/20261221000000`–`20261222000000` to the target DB — it is Prisma-only (ADR-0009 non-applicability note, 2026-12-24)
- Realtime RLS depends on a Supabase auth JWT; app auth is Clerk, so postgres_changes may be filtered until a Supabase JWT bridge exists
- Athlete directory filters are wired to searchParams (name search box remains presentational)
- web/.env.local contains live DB password — must remain git-ignored