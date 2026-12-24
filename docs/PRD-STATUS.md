# PRD & Build Status Assessment

Factual completion assessment of the repository against the PRD corpus, produced by
direct code inspection on **2026-12-24** (branch `main` after the gating-fix `b39a9f1`
and page-map-slice commits). Status is assigned from code, not intent; every count below comes from the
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

## Page-map surface — 32 of 73 mapped rows implemented

Verified route inventory: **49 `page.tsx` files** under `web/src/app`, all of which render real
pages — none imports `PagePlaceholder` any more (the component itself is unused). Against the
73 route rows in `docs/content-playbook/page-index.md` (the page map's working index; the map
document groups some of these differently and headlines ~55 pages):

- **32 rows implemented** (~44%): homepage, `/athletes` (as marketplace directory — collision
  open decision), the 6 implemented marketing/auth pages, `/onboarding/workspace-type`,
  athlete dashboard, `/app/brand/profile`, `/app/studio`, `/app/media-kit`,
  `/app/agency/dashboard`, the whole guardian portal (5 routes, live data),
  `/app/settings/billing`, `/platform-admin` (static demo data), and the eleven former
  placeholders, now read-only live views: `/app/opportunities`, `/app/deals`,
  `/app/documents`, `/app/agency/{athletes,deals,contracts,content,reports}`,
  `/app/settings/{team,workspace,security}`.
- **0 rows are `PagePlaceholder` shells**.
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
already lists agency, studio, guardian, and brands entries; with the placeholder shells
replaced, the remaining nav gaps are the unbuilt detail and sub-page routes listed above.

## A2A agent platform — 0 of 10 layers complete

Per `docs/a2a/LAYER-STATUS.md`: **7 layers Partial, 3 Missing** — L5 Knowledge engine,
L6 Model router, L10 Data flywheel are `Missing`. Cross-cutting controls: audit, agent
identity, tenant isolation, and external interop are `Partial`; cost/rate governance is
`Missing`. Gap register: G1, G2 **Closed** (M2 JWT-only ingress, no shared secrets); G4, G5,
G6, G8 **Applied** (2026-12-24: `gate.py` autonomy gate with a `GATE_DECIDED` ledger record
and `manage_settings` threshold-change authority; lifecycle columns; disclosure mutation and
publish-path block; `A2AAuditEntry` hash-chained ledger); G10 **Applied in the comparison
path** (`toMinorUnits` at execution creation, integer-only gate; the `Deal.amount` column
migration is SCHEMA-CHANGE-PLAN change 8 follow-on); G3 **Partial** — the web tier enforces
the age tier and guardian co-sign at action time (ADR-0006 implementation, see verification
record below) and the engine gate fails closed to human review for every supervised or
unresolved tier; G7, G9, G11 open. External A2A activation remains blocked by the GO-LIVE
external gate.

## GO-LIVE — 8 of 51 boxes checked

`docs/GO-LIVE.md`: Phase 0 local gates fully checked (web gate chain, pytest, preflight),
four Phase 2 schema/RLS boxes checked against the verified live database (data foundation,
`prisma db push`, `db:rls`, runtime-schema presence — see "Production DB — verified state"
below), and Phase 4's deploy-confirmation box (production URL 200, verified 2026-12-03). Both
Vercel projects exist; `my-nil-agent-engine` is deployed but `/ready` returns 503 `PoolTimeout`
until its `AGENT_DATABASE_URL` matches the current database. Phases 1, 3, 5–7, the web launch
gate, and the external activation gate are unchecked; Phase 2's direct-string, seed-decision,
and `preflight --connect` boxes stay unchecked (no `:5432` direct string captured).

### Production DB — verified state (2026-12-24)

Read-only probes against the live target database (`web/scripts/db-verify.ts`, run via
`node --env-file=.env --import tsx scripts/db-verify.ts`) show the hosted DB is **Prisma-only**
(ADR-0009) and already carries the policies `web/prisma/rls.sql` defines:

- **Role**: `current_user = postgres`, `rolsuper = false`, `rolbypassrls = true` — so
  `FORCE ROW LEVEL SECURITY` tables (including `AuditLog`) stay accessible through the
  `DATABASE_URL` connection and the audit dual-write path is not blocked.
- **Tables**: 38 `public` tables, all PascalCase; zero snake_case tables from
  `supabase/migrations/`. `_prisma_migrations` is NULL — the schema was created by
  `prisma db push`, not by the migration chain.
- **Runtime schema present**: `to_regclass` resolves `"AgentTaskExecution"`,
  `"AgentRegistration"`, `"Organization"`; enum `MembershipRole` carries 7 values (OWNER,
  ADMIN, MEMBER, VIEWER, CAMPAIGN_MANAGER, LEGAL_COMPLIANCE, FINANCE).
- **Functions**: `app_user_role_in` exists; the canonical-schema helpers (`is_member`,
  `member_role`, `set_updated_at`) do not.
- **RLS**: 66 live policies matching the 66 `CREATE POLICY` statements in
  `web/prisma/rls.sql` (the nine Module 2–5 tables' 26 policy names verified individually).
  `AuditLog` plus the 14 Module 2–6/guardian tables are all ENABLE + FORCE ROW LEVEL
  SECURITY; `AuditLog` carries 2 `app_agent` policies.
- **Grants**: `app_user` holds per-table SELECT/INSERT/UPDATE/DELETE on the nine Module 2–5
  tables plus `DeliverableMetric`, `GuardianLink`, `GuardianConsent`, `ApprovalRequest`,
  `ApprovalDecision`; append-only tables have no UPDATE/DELETE (`DealMessage`, `LedgerEntry`,
  `GuardianConsent`, `ApprovalDecision`).

Consequences recorded 2026-12-24:

1. **Do not apply `supabase/migrations/20261221000000`–`20261222000000` to this database** —
   they would create ~20 parallel snake_case tables beside the Prisma schema, the state
   ADR-0009 forbids (see its 2026-12-24 non-applicability note). The earlier "migrations
   unapplied" blocker is resolved in the opposite direction: the Prisma-only path is live.
2. **No direct/session connection string is available**: `web/.env` and `web/.env.local` carry
   only the Supabase pooler host `aws-0-us-east-1.pooler.supabase.com:6543` (`?pgbouncer=true`).
   The Phase 2 direct-string and `npm run preflight --connect` boxes stay unchecked until a
   `:5432` direct string is obtained.
3. `npx prisma db seed` is still undecided/skipped; the Phase 2 seed-decision box stays open.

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
records both (`tier` + `snapshotTier`). The slice is **committed** as `6baa5e0`
(`feat(guardian): enforce age tier and guardian co-sign at studio approve/publish`, 13 files,
+973/−18), on top of `e86b050` and below the docs commit `14c21aa` on `new-origin/main`.

## Documented drift

- `docs/content-playbook/page-index.md` did not reflect implemented app routes — fixed
  2026-12-24 with per-route statuses (see that file).
- The homepage stats band ("2,400+ verified athletes") remains illustrative demo copy
  (page-index Open decision 3).
- `/app/earnings` and `/platform-admin` + `/platform-admin/compliance` render static demo
  data — visually complete but not wired to live queries.


