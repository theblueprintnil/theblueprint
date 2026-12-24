# PRD & Build Status Assessment

Factual completion assessment of the repository against the PRD corpus, produced by
direct code inspection on **2026-12-24** (branch `main` at `e86b050`, plus the then-uncommitted
guardian-gate slice). Status is assigned from code, not intent; every count below comes from the
route inventory (`Get-ChildItem` over `web/src/app/**/page.tsx`), the `PagePlaceholder` grep, and
the checklists cited. Living document: refresh at every phase boundary or milestone commit.

## Where the requirements actually live

There is no root `PRD.md` and no root `AGENTS.md` (both `ENOENT`). The requirement corpus is
distributed:

| Source | What it specifies |
| --- | --- |
| `Complete online page map for the NIL SaaS.md` | The canonical page map: ~55 pages across 4 releases with recommended build order |
| `Proposed MVP.md` | MVP scope statement |
| `docs/PRODUCT_BRIEF.md` | Product brief |
| `docs/prd/studio-dispatch.md` | Module PRD — studio dispatch to the agent engine |
| `docs/prd/performance-tracking.md` | Module PRD — performance tracking (Module 6) |
| `docs/design/iteration-1.md` | Design iteration 1 |
| `docs/a2a/*` (`LAYER-STATUS.md`, `README.md`, `SOURCE-RECONCILIATION.md`, `SCHEMA-CHANGE-PLAN.md`, `OPERATIONAL-PROTOCOLS.md`) | A2A agent platform specification and gap register |
| `docs/GO-LIVE.md` | Production launch runbook: 51 checklist boxes in dependency order |
| `docs/adr/0001`–`0013` | Decision records (incl. 0006 age tier/guardian authority, 0011 billing disabled, 0013 stubbed adapters) |
| `.cline/memory/projectbrief.md` | The active build-out brief: brands page, 6 modules + RBAC foundation |
| `docs/content-playbook/page-index.md` | Working per-route status index for the page map |

## Brands build-out (Modules 1–6) — code-complete, three launch caveats

| Module | Route surface | Status | Caveat |
| --- | --- | --- | --- |
| 1. RBAC + Audit Logs (foundation) | `permissions.ts` role matrix, `atLeast`/`can`, `withOrgContext` RLS scoping, `AuditLog` writes on mutations | Built | `AuditLog.details` is a `String` (not JSON, not hash-chained); the chained ledger is the engine-side `A2AAuditEntry` (see LAYER-STATUS cross-cutting controls) |
| 2. Verified Athlete Directory | `/app/brands/athletes` | Built | Verification workflow reads live data; one lint warning (unused `prismaAuth` import) |
| 3. Campaign Brief Builder | `/app/brands/campaigns/new` (campaign wizard, deliverables field array) | Built | React Compiler skips memoization on `watch()` (incompatible-library warning) — cosmetic |
| 4. Deal Workspace + Compliance Guardrails | `/app/brands/deals`, `/app/brands/deals/[dealId]`, `/app/brands/compliance` | Built | Realtime deal messaging requires the Supabase Realtime JWT bridge (Clerk session ≠ Supabase JWT) — not live; messaging falls back to polling reads |
| 5. Centralized Billing (Stripe Connect) | `/app/brands/billing`, `/app/brands/payouts` (payout forms, ledger entries, finance sign-off) | Built | Disabled at launch (ADR-0011): every `STRIPE_*` var unset, `/api/billing/checkout` returns the configuration error by design |
| 6. Performance Tracking | `/app/brands/analytics`, `/api/cron/metrics-sync` | Built (`e86b050`) | Platform adapters are stubs (ADR-0013); cron runs daily 06:00 UTC on Hobby (PRD wants 6-hour cadence on Pro); `CRON_SECRET` unset in prod → route answers 503 and nothing syncs |

Project-brief success criteria: every brands-page card links to a live auth-gated route (met);
role enforcement via `requireRole` + RLS (met); immutable audit entries on mutations (met);
Supabase Realtime messaging in the deal workspace (**not met** — JWT bridge); Stripe Connect
payouts tied to milestones with finance sign-off (implemented in code, unexercised in
production while billing is disabled).

## Page-map surface — 21 of 73 mapped rows implemented

Verified route inventory: **49 `page.tsx` files** under `web/src/app`, of which **11** render
`PagePlaceholder` and 38 render real pages. Against the 73 route rows in
`docs/content-playbook/page-index.md` (the page map's working index; the map document groups
some of these differently and headlines ~55 pages):

- **21 rows implemented** (~29%): homepage, `/athletes` (as marketplace directory — collision
  open decision), the 6 implemented marketing/auth pages, `/onboarding/workspace-type`,
  athlete dashboard, `/app/brand/profile`, `/app/studio`, `/app/media-kit`,
  `/app/agency/dashboard`, the whole guardian portal (5 routes, live data),
  `/app/settings/billing`, `/platform-admin` (static demo data).
- **11 rows are `PagePlaceholder` shells**: `/app/opportunities`, `/app/deals`,
  `/app/documents`, `/app/agency/{athletes,deals,contracts,content,reports}`,
  `/app/settings/{team,workspace,security}`.
- **41 rows not started**: remaining onboarding steps, `/app/studio/*` sub-pages
  (new/campaigns/assets/templates/history), media-kit editor/share, detail routes
  (`opportunities/[opportunityId]`, `deals/[dealId]`), `/app/approvals`, `/app/notifications`,
  athlete detail workspaces under `/app/agency/athletes/[athleteId]/*`, agency
  opportunities/tasks/analytics, `/intake/*`, and `/platform-admin/{tenants,support-access,security,catalog}`.

**16 implemented routes sit outside the page map**: the 9 brand-module routes
(`/app/brands` hub, analytics, athletes, billing, campaigns/new, compliance, deals,
deals/[dealId], payouts), `/features`, `/app/earnings` (static demo data),
`(marketing)/media-kit`, `/athletes/[username]`, `/app/guardian` + `/app/guardian/athletes`
(index/redirect), and `/platform-admin/compliance` (static demo data). Sidebar navigation
already lists agency, studio, guardian, and brands entries, so several nav targets resolve to
shells or missing routes.

## A2A agent platform — 0 of 10 layers complete

Per `docs/a2a/LAYER-STATUS.md`: **7 layers Partial, 3 Missing** — L5 Knowledge engine,
L6 Model router, L10 Data flywheel are `Missing`. Cross-cutting controls: audit, agent
identity, tenant isolation, and external interop are `Partial`; cost/rate governance is
`Missing`. Gap register: G1, G2 **Closed** (M2 JWT-only ingress, no shared secrets); G5, G8
**Applied** (lifecycle columns, `A2AAuditEntry` hash-chained ledger); G3 **Partial** — the web
tier now enforces the age tier and guardian co-sign at action time (ADR-0006 implementation,
see verification record below) while the engine HITL interrupt stays unconditional; G4
medium (web path closed, engine + external open); G6, G7, G9, G10, G11 open. External A2A
activation remains blocked by the GO-LIVE external gate.

## GO-LIVE — 4 of 51 boxes checked

`docs/GO-LIVE.md`: Phase 0 local gates fully checked (web gate chain, pytest, preflight) and
Phase 4's deploy-confirmation box (production URL 200, verified 2026-12-03). Both Vercel
projects exist; `my-nil-agent-engine` is deployed but `/ready` returns 503 `PoolTimeout` until
its `AGENT_DATABASE_URL` matches the current database. Phases 1–3, 5–7, the web launch gate,
and the external activation gate are unchecked.

### Production blockers (Step 4 of the plan)

1. `web/prisma/rls.sql` has **no `app_user` grants/policies for the Module 2–5 tables**:
   `Campaign`, `CampaignDeliverable`, `DealMessage`, `DealContract`, `DealMilestone`,
   `DealApproval`, `ComplianceRule`, `Payout`, `LedgerEntry`. Until added, `npm run db:rls`
   leaves those tables unreachable from the pooled `app_user` connection the web app uses.
2. Migrations `20261221000000`–`20261221000005` and `20261222000000` are **unapplied** on the
   target database.
3. `AuditLog` uses `FORCE ROW LEVEL SECURITY` — confirm the `DATABASE_URL` role carries
   `bypassrls` (or the dual-write path fails), then `prisma db push` + `npm run db:rls`, and
   verify role attributes before pushing `nil-origin`.

## Step 3 (guardian gate, ADR-0006) — verification record

The slice (`web/src/lib/guardian/gate.ts`, `gate-summary.ts`, the agent gate testkit and
three test files, `actions.ts` wiring, `ApprovalCard.tsx`, ADR-0006 doc updates) was written
but unverified; gates were re-run on 2026-12-24 and **two defects were found and fixed in the
slice**:

1. **Typecheck** — `actions.ts` TS2322: the `withOrgContext` callback in
   `requestGuardianApprovalForExecution` returned two different object literals, and the
   inferred generic widened `error` to optional, so `'error' in outcome` did not narrow and
   `outcome.error` stayed `string | undefined`. Fixed by declaring
   `type GuardianRequestOutcome = { error: string } | { id: string }` and passing it as the
   explicit `withOrgContext<GuardianRequestOutcome>` type argument — the same convention
   `web/src/lib/billing/payouts.ts` already uses. Behavior unchanged.
2. **Vitest load error** — `agent-gate-testkit.ts` exported the hoisted result
   (`export const h = vi.hoisted(...)`), which vitest 3.2.7 rejects at transform time
   (`SyntaxError: Cannot export hoisted variable`; thrown by `assertNotNamedExport` in
   `@vitest/mocker/dist/node.js` — exporting a `vi.hoisted` initializer is unconditionally
   forbidden). Fixed by declaring `const h = vi.hoisted(...)` and re-exporting via
   `export { h }`; the object identity is unchanged, so per-test mutations and the
   `vi.mock` factories keep working.

Gate results after the fixes:

| Gate | Result |
| --- | --- |
| `tsc --noEmit` | PASS — 0 errors |
| `npm run lint` | PASS — 0 errors; 2 pre-existing warnings (unused `prismaAuth` in `/app/brands/athletes`; React Compiler skips memoization on `watch()` in the campaign wizard) |
| `npm run test` | PASS — 43 test files passed, 2 skipped; 369 tests passed, 8 skipped (was 359 passing with 2 suites failing to load: the 10 new guardian-gate tests now load and pass) |
| `npm run build` | PASS — `✓ Compiled successfully in 105s`; 42/42 static pages generated; full route table rendered; `BUILD_EXIT=0` |
| `npm run e2e` | PASS — 5/5 passed (1.1m): Clerk sign-up/login render, unauthenticated redirects from protected routes, legacy brand routes → `/app/brands`, legacy admin routes → `/platform-admin`; `E2E_EXIT=0` |

The two tier vocabularies remain deliberately separate: `agent/tier.ts` keeps the execution
snapshot tier, `guardian/tier.ts` resolves the live UTC-exact tier (`8-12` / `13-17` /
`18-24`, fail-closed); the gate resolves the live tier at action time and the audit event
records both (`tier` + `snapshotTier`). The slice remains **uncommitted** — the Step 3 commit
(explicit pathspecs, push to `new-origin` only) is the next plan step.

## Documented drift

- `docs/a2a/LAYER-STATUS.md` L1 still calls `/app/guardian/dashboard` a `PagePlaceholder`
  shell — stale: the route renders live guardian data (fix lands with the Step 5 docs refresh).
- `docs/content-playbook/page-index.md` did not reflect implemented app routes — fixed
  2026-12-24 with per-route statuses (see that file).
- The homepage stats band ("2,400+ verified athletes") remains illustrative demo copy
  (page-index Open decision 3).
- `/app/earnings` and `/platform-admin` + `/platform-admin/compliance` render static demo
  data — visually complete but not wired to live queries.


