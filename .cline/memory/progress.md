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
- Typecheck passes; vitest green (Module 3: 5/5, Module 4: 21/21, Module 5 billing: 58 tests)

## In Progress
- None

## Not Started
- Module 6: Performance Tracking (PRD drafted at docs/prd/performance-tracking.md; `/app/brands/analytics` route missing, brand card already links to it)
- Phase 2 athlete studio slices

## Blocked
- None

## Known Issues
- Two schemas in parallel (Prisma + Supabase SQL) — must keep in sync
- Prisma client regenerated for guardian models; keep dev server stopped when regenerating to avoid the Windows EPERM query_engine lock
- Confirm Supabase migrations are applied on the target DB: 20261221000000 through 20261222000000
- Realtime RLS depends on a Supabase auth JWT; app auth is Clerk, so postgres_changes may be filtered until a Supabase JWT bridge exists
- Athlete directory filters are wired to searchParams (name search box remains presentational)
- web/.env.local contains live DB password — must remain git-ignored