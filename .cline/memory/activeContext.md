# Active Context

## Current Focus
2026-12-23 status review: brand workspace (Modules 1-5), guardian authority, and the route consolidation are committed as `a651a07`, `3580e3e`, `224065b` and pushed to `new-origin`; the `nil-origin` push (Vercel deploy source) is held until migrations are applied. Working a six-step plan interactively: (1) commit + push [done], (2) Module 6 Performance Tracking [done 2026-12-23: `/app/brands/analytics`, `web/src/lib/performance/*`, `GET /api/cron/metrics-sync`, 41 tests, ADR-0013], (3) guardian gate enforcement or explicit minors-out-of-scope decision, (4) apply migrations + Prisma schema to the target DB then push `nil-origin`, (5) docs refresh (LAYER-STATUS, CHANGELOG dates, GO-LIVE checkboxes, PRD index), (6) page-map Release 1 items.

## Completed (Phase 0)
- ✅ DATABASE_URL_APP + APP_DB_PASSWORD added to web/.env.local
- ✅ Prisma MembershipRole extended: CAMPAIGN_MANAGER, LEGAL_COMPLIANCE, FINANCE
- ✅ Supabase migration: 20261221000000_extend_membership_roles.sql
- ✅ requireRole() helper: web/src/lib/authz.ts (NOTE: throws on failure, does not return an Error)
- ✅ permissions.ts extended with new roles/permissions
- ✅ Typecheck passes

## Completed (Module 2)
- ✅ Supabase migration: 20261221000001_athlete_verification_and_interests.sql (verification_documents, brand_interests, indexes)
- ✅ Prisma Athlete model: brandInterests field added
- ✅ Server Component directory page: web/src/app/dashboard/brand/athletes/page.tsx
- ✅ Verification badge component with tooltip
- ✅ Brands page cards linked to feature routes (/dashboard/brand/athletes, /campaigns/new, /deals, /compliance, /analytics, /billing)
- ✅ Typecheck passes

## Completed (Module 3 — Campaign Brief Builder)
- ✅ Supabase migration: 20261221000002_campaigns_and_deliverables.sql
  (campaigns: title, objective, description, status, budget_cents, start/end date, compliance_tags; campaign_deliverables; updated_at triggers; RLS via is_member/member_role; grants)
- ✅ Prisma models: Campaign (+ objective, description), CampaignDeliverable; User.campaigns inverse relation fixed (removed stray Athlete.campaigns/campaignDeliverables); Organization.campaigns already present
- ✅ Server Action: web/src/lib/actions/campaigns.ts — createCampaign()
  - requireRole(null, ['owner','campaign_manager']) wrapped in try/catch (requireRole THROWS)
  - withOrgContext + CampaignTx typed cast (Prisma client stale due to Windows lock on generate)
  - creates campaign + createMany deliverables
  - audit_log write via prismaAuth.auditLog (fields: action, entityType, entityId, actorId, organizationId)
- ✅ Wizard client component: web/src/app/dashboard/brand/campaigns/new/campaign-wizard.tsx (5 steps: Basics, Budget & timeline, Deliverables repeater, Compliance checkbox picker, Review)
  - react-hook-form + @hookform/resolvers/zod installed
  - Zod: z.number() (NOT z.coerce) + register(..., { valueAsNumber: true }) to avoid resolver type mismatch
  - Compliance tags pre-populated: FTC_DISCLOSURE, PARENT_APPROVAL (also NO_ALCOHOL_TOBACCO, SCHOOL_IP)
  - Save draft + Publish actions call createCampaign, redirect to /dashboard/brand
- ✅ page.tsx reduced to thin server wrapper (metadata + <CampaignWizard/>)
- ✅ Unit tests: web/src/lib/actions/__tests__/campaigns.test.ts (5 tests, all pass)
- ✅ `npx tsc --noEmit` passes (TSC_OK); vitest 5/5 passes

## Completed (Module 4 — Deal Workspace + Compliance Guardrails)
- ✅ Supabase migration: 20261221000003_deal_workspace_and_compliance.sql
  - deals (org-scoped, stage state-machine check over DEAL_STAGES, status, campaign_id, amount, dates), deal_messages (Realtime), deal_contracts, deal_milestones, deal_approvals (HITL), compliance_rules (org or null=platform default)
  - RLS via is_member/member_role, updated_at triggers, grants, supabase_realtime publication for deal_messages
- ✅ Prisma: extended Deal (campaignId + messages/contracts/milestones/approvals), added DealMessage, DealContract, DealMilestone, DealApproval, ComplianceRule; inverse relations on Campaign/Organization; `prisma validate` OK
- ✅ Pure state machine: web/src/lib/deal-state.ts (DEAL_STAGE_TRANSITIONS, canTransition, allowedNextStages, rolesForTransition, stageRequiresApproval)
- ✅ Server Actions: web/src/lib/actions/deals.ts — createDeal, advanceDealStage, sendDealMessage, requestApproval, decideApproval, saveContract, createComplianceRule
  - each: requireRole → withOrgContext → typed DealTx cast → audit log (action/entityType/entityId/actorId/organizationId)
- ✅ Realtime helper: web/src/lib/supabase/realtime.ts (subscribeToDealMessages via postgres_changes on deal_messages)
- ✅ Routes: /dashboard/brand/deals (list + NewDealForm), /dashboard/brand/deals/[dealId] (live DealWorkspace client: messages+composer+realtime, stage advance, milestone/contract approval requests, approve/reject, compliance checklist, audit timeline), /dashboard/brand/compliance (rules + pending approvals + audit trail + RuleForm)
- ✅ Brand layout nav updated (Athletes, Campaigns, Deals, Compliance)
- ✅ Tests: web/src/lib/__tests__/deal-state.test.ts (7), web/src/lib/actions/__tests__/deals.test.ts (14) — 21/21 pass; full suite 256 passed / 8 skipped
- ✅ `npx tsc --noEmit` passes (TSC_OK)

## Completed (Module 5 — Centralized Billing)
- ✅ Supabase migration: 20261221000004_centralized_billing.sql
  - organizations: Stripe Connect account id / onboarding status / charges_enabled; payouts (milestone-linked, requester + approver, status, Stripe transfer id); ledger_entries (append-only, unique idempotency_key)
  - RLS via is_member/member_role, grants, updated_at triggers
- ✅ Prisma: Payout, LedgerEntry models + org Connect fields; client regenerated; `prisma validate` OK
- ✅ Permissions: `request_payouts`, `approve_payouts` (web/src/lib/permissions.ts); `admin` BrandRole (web/src/lib/authz.ts)
- ✅ Server logic: web/src/lib/billing/{connect.ts,payouts.ts,webhook.ts}
  - `requestPayout` (one payout per milestone, requester != approver), `approvePayout` (finance sign-off), `releasePayout` (writes `released` before Stripe transfer, compensating `failed` credit on error), `loadPayouts`/`loadLedgerEntries` (zero-arg, self-authorizing)
  - Webhook: `account.updated`, `transfer.created`, `payout.failed`; idempotent via unique idempotency_key / stripe_transfer_id (P2002 swallowed); `handlePayoutFailed` compensates only if prior status was `paid`
- ✅ UI: /dashboard/billing (Connect onboarding + status), /dashboard/brand/payouts (request/approve/release forms), brand layout nav (Payouts, Billing); /brands marketing card link corrected to /dashboard/billing
- ✅ Tests: web/src/lib/billing/__tests__/payouts.test.ts (13), webhook.test.ts (8), fixtures.ts; billing folder 4 files / 58 tests pass
- ✅ `npx tsc --noEmit` passes; eslint clean on touched files

## Completed (Phase 1 — Guardian Authority)
- ✅ Prisma: `ApprovalRequest` + `ApprovalDecision` + restored `GuardianLink`/`GuardianConsent`; inverse relations added (Organization, Athlete, User, GuardianLink, ApprovalRequest); `prisma generate` clean
- ✅ Supabase migration `20261222000000_guardian_authority.sql`; `web/prisma/rls.sql` grants appended; `approval_decisions`/`guardian_consents` are append-only (no UPDATE/DELETE grants or policies)
- ✅ `web/src/lib/guardian/tier.ts`: exact calendar-year `computeAgeTier` (fail-closed to `8-12`), `resolveAthleteTier`, `requiresGuardianApproval`, `requiresDualSign`, `blocksPublishExport`
- ✅ `web/src/lib/guardian/actions.ts`: `createGuardianLink`, `grantGuardianConsent`, `revokeGuardianLink`, `createApprovalRequest`, `decideApproval` (immutable decision + tier snapshot), `loadGuardianLinks` (includes consents), `loadPendingApprovals`, `loadApprovalHistory`, `loadAthleteConsents`; mutations = `requireRole` → `withOrgContext` → `auditLog.create`, returning `{ ok, ... } | { ok:false, error }`
- ✅ Guardian portal pages under `/app/guardian/*` (dashboard, athletes index, athletes/[athleteId], approvals, consent, documents) + `/app/guardian` redirect; `ApprovalDecisionButtons` client component (server actions cannot take inline onClick in a Server Component); sidebar "Guardian portal" section
- ✅ Tests: `web/src/lib/guardian/__tests__/tier.test.ts` + `actions.test.ts` (31); full suite 308 passed / 8 skipped
- ✅ Gates: typecheck clean, lint 0 errors, `next build` exit 0 (guardian routes in manifest), Playwright 5/5

## Next Steps
- Module 6 is built (2026-12-23). Next: step 3, either wire `requiresGuardianApproval` into the studio approve path or record minors-out-of-scope in GO-LIVE. Step 4 must apply migrations `20261221000000`-`20261221000005` and `20261222000000`, run `prisma db push` + `db:rls`, and first add the missing Module 2-5 grants/policies to `web/prisma/rls.sql` (see Known Issues in progress.md) before pushing `nil-origin`
- Module 5 follow-up: server-action-level tests under web/src/lib/actions/__tests__/ (authz matrix, self-approval rejection, one payout per milestone, release + compensation)
- Cleanup: confirm Supabase migrations 0000–0004 applied; keep dev server stopped before any `npx prisma generate`
- Note: Realtime RLS needs a Supabase auth JWT; app auth is Clerk, so postgres_changes may be filtered until a Supabase JWT bridge exists (UI falls back to router.refresh after sends)