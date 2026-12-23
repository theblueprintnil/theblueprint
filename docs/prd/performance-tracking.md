# Product Requirement Document (PRD)

## Project Name: Module 6 — Performance Tracking

---

## 1. Target Users

**Primary Users:** Brand operators on the `/dashboard/brand/*` surface who fund athlete deals and need to verify that deliverables were published and performed; athlete owners who must submit the public post URL for a milestone and see what they are owed.

**User Personas:**
- Brand finance/ops admin: approved a payout for a milestone, now wants proof the post is live and reached its promised reach before money moves, and wants a spend-vs-results view per athlete and campaign.
- Brand member: tracks day-to-day deliverable status on a deal (submitted → verified → metrics captured).
- Athlete owner: marks a content milestone delivered by pasting the public post URL and sees engagement numbers pulled in without manual reporting.

---

## 2. Mission Statement

Close the last MVP module: today a deal milestone can reach `APPROVED` and a payout can be requested and released, but nothing records *what the athlete actually delivered* or *how it performed*. Module 6 adds deliverable metric capture (submitted URL + platform metrics), an idempotent sync job that refreshes those metrics, and an RBAC-gated analytics dashboard that joins deliverables to spend so brands can reconcile what they paid against what they got.

---

## 3. Scope

### In Scope
- New table `deliverable_metrics` (one row per milestone submission: platform, post URL, submitted_by, submitted_at, metrics jsonb, last_synced_at, sync_status) with RLS via `is_member`/`member_role`, grants, and `updated_at` trigger, mirroring migration `20261221000004`.
- Prisma model `DeliverableMetric` plus relations to `DealMilestone` and `Organization`; migration file `supabase/migrations/20261221000005_performance_tracking.sql`.
- Server actions in `web/src/lib/performance/actions.ts` (full authorization sequence + audit events): `submitDeliverableUrl` (athlete owner, milestone must be in a delivered-approved state, one active submission per milestone) and `triggerMetricsSync` (brand admin).
- Pure metric-sync module `web/src/lib/performance/sync.ts`: platform URL parsing/validation, metric normalization (views, likes, comments, shares, saves, reach), and a sync orchestrator with an injectable platform fetcher (stubbed adapters for Instagram/TikTok/YouTube return deterministic sample data until real platform APIs are wired; each adapter is behind one interface so a real client can drop in).
- Background sync entry point: `web/src/app/api/cron/metrics-sync/route.ts` (verifies `CRON_SECRET` header, batch-selects stale submissions via the service-role client with an explicit audited org context, refreshes metrics, writes `DELIVERABLE_METRICS_SYNCED` audit events).
- RBAC-gated analytics route `/app/brands/analytics` (the `/brands` marketing card already links here): totals for spend (from `ledger_entries`/`payouts`), deliverables submitted/verified, blended cost-per-thousand-views, and per-campaign / per-athlete breakdown tables.
- Unit tests for URL validation, metric normalization, sync orchestration (including idempotent re-sync and failure handling), and the new server actions' authz matrix.

### Out of Scope
- Real platform API integrations (Instagram Graph API, TikTok Display API, YouTube Data API) — adapters are stubs in this module; wiring them is a follow-up ADR.
- Screenshot uploads or manual metric overrides (metrics are sync-derived).
- Automated payout release on verified metrics (payouts stay human-approved per Module 5).
- Cross-platform comment sentiment, audience demographics, or historical trend charts beyond last-sync vs previous-sync deltas.
- Agency-level rollups (single-org scope only, consistent with Modules 2–5).

---

## 4. Architecture Overview

### Tech Stack
| Layer | Technology |
|-------|-----------|
| Frontend | Next.js App Router (server components for analytics tables; client form for URL submission) |
| Backend | Next.js Server Actions (`web/src/lib/performance/actions.ts`) + one route handler for the cron sync |
| Database | PostgreSQL via Prisma with RLS (`app_user`, org/user GUCs); service-role only inside the cron handler |
| Auth | Clerk session + `web/src/lib/authz.ts` role/permission checks server-side |
| Scheduling | Vercel Cron hitting `/api/cron/metrics-sync` with `CRON_SECRET` |

### Project Structure
```
supabase/migrations/20261221000005_performance_tracking.sql   deliverable_metrics table + RLS + grants
web/prisma/schema.prisma                                       + DeliverableMetric model/relations
web/src/lib/performance/validation.ts                          pure URL parsing + metric normalization
web/src/lib/performance/sync.ts                                platform adapter interface + sync orchestrator
web/src/lib/performance/actions.ts                             submitDeliverableUrl, triggerMetricsSync
web/src/lib/performance/queries.ts                             analytics aggregates for the dashboard
web/src/app/api/cron/metrics-sync/route.ts                     cron entry point (CRON_SECRET-gated)
web/src/app/app/brands/analytics/page.tsx                     analytics dashboard
web/src/components/performance/DeliverableUrlForm.tsx          athlete/brand submission form
web/src/lib/permissions.ts                                     + submit_deliverables, sync_metrics, view_analytics
```

### Key Architectural Decisions
- `deliverable_metrics` is keyed on `(milestone_id)` as the active submission with a partial unique index for status `ACTIVE`, so a rejected URL can be resubmitted while an accepted one cannot be duplicated — mirrors the one-payout-per-milestone constraint from Module 5.
- Metrics live in a `jsonb` column plus a few denormalized numeric columns (`views`, `likes`, `comments`, `shares`, `reach`, `cost_per_view_cents` computed at read time) so the dashboard can aggregate in SQL without unpacking JSON per row.
- Platform fetchers are pure injectable functions (`fetchMetrics(platform, url)`), which keeps the sync orchestrator unit-testable without network calls and makes the stub-to-real swap a one-file change.
- The cron route is the only place allowed to use the service-role client, matching the `.clinerules` exception for background jobs: it selects across orgs, then writes each org's updates with an explicit org context and audit event.
- Analytics is a server component reading through `withOrgContext` so RLS enforces isolation; no client-side metric math beyond formatting.

---

## 5. Feature Breakdown

### Feature 1: Deliverable URL submission
**Priority:** High
**Description:** A milestone that has been delivered (deal status past contract signing, milestone not yet paid) accepts a public post URL from the athlete owner; the row is created in `deliverable_metrics` with `sync_status = 'PENDING'`.
**Acceptance Criteria:**
- [x] Only the athlete owner of the deal (or a brand member with `submit_deliverables`) can submit; role/membership denial paths are tested.
- [x] URL is validated per platform (https only, host matches the chosen platform) by shared pure validators.
- [x] A milestone with an active submission rejects a second submission; a `REJECTED` submission can be replaced.
- [x] `DELIVERABLE_URL_SUBMITTED` audit event is written in the same transaction.
- [x] Milestones that are not in a delivered/approved state reject submission with an actionable error.

### Feature 2: Metric sync
**Priority:** High
**Description:** `syncDeliverableMetrics` fetches normalized metrics from the platform adapter for a pending or stale submission and persists them, recording `last_synced_at`, `sync_status`, and a previous-snapshot delta.
**Acceptance Criteria:**
- [x] Synchronous re-run for the same submission overwrites metrics in place and never duplicates rows.
- [x] Adapter failure marks `sync_status = 'FAILED'` with an error message and leaves prior metrics intact.
- [x] A submission is considered stale after 24 hours; the cron route processes only stale/`PENDING` rows in bounded batches.
- [x] `DELIVERABLE_METRICS_SYNCED` audit event captures org id, submission id, platform, and outcome.
- [x] Unit tests cover happy path, stale batch selection, adapter error, and idempotent re-sync using injected fake fetchers.

### Feature 3: Cron entry point
**Priority:** Medium
**Description:** `GET /api/cron/metrics-sync` verifies `CRON_SECRET` (constant-time compare), runs the bounded sync batch via the service-role client with per-org audited writes, and returns counts.
**Acceptance Criteria:**
- [x] Requests without a valid `CRON_SECRET` return 401 and do nothing.
- [x] Each org's writes happen inside an org-scoped transaction with an audit event.
- [x] Response reports `{ scanned, synced, failed }` for cron logs.
- [x] `vercel.json` cron schedule hits the route daily at 06:00 UTC (Hobby limit; see implementation notes).

### Feature 4: Brand analytics dashboard
**Priority:** Medium
**Description:** `/dashboard/brand/analytics` shows spend (from Module 5 ledger/payouts), deliverables by status, blended cost per thousand views, and per-campaign / per-athlete rows linking to the deal workspace.
**Acceptance Criteria:**
- [x] Page is gated by the `view_analytics` permission via the canonical role list; unauthorized roles see a notice, not data.
- [x] All aggregates read through the RLS-bound client inside `withOrgContext`.
- [x] Empty states render when the org has no deals or no synced metrics.
- [x] Cost-per-view uses net amounts (`amountCents - feeCents`) for consistency with Module 5 payouts.
- [x] Marketing `/brands` card "Performance tracking" link now resolves.

---

## 6. Data Models

### DeliverableMetric (new)
```
id                uuid pk
organizationId    uuid fk organizations
milestoneId       uuid fk deal_milestones
submittedBy       uuid fk users
platform          enum(INSTAGRAM, TIKTOK, YOUTUBE, OTHER)
postUrl           text
status            enum(PENDING, ACTIVE, REJECTED)
syncStatus        enum(PENDING, SYNCED, FAILED)
metrics           jsonb   // raw normalized snapshot
views             bigint default 0
likes             bigint default 0
comments          bigint default 0
shares            bigint default 0
reach             bigint default 0
previousMetrics   jsonb?
lastSyncedAt      timestamptz?
lastError         text?
createdAt / updatedAt timestamptz
```
Indexes: unique partial on `milestone_id` where `status = 'ACTIVE'`; index on `(sync_status, last_synced_at)` for cron batching; index on `organization_id`.

No changes to existing tables. Optional additive column `deliverable_metric_id` on `payouts` is deferred.

---

## 7. API Endpoints (if applicable)

| Route / Action | Method | Auth | Description |
|----------------|--------|------|-------------|
| `/api/cron/metrics-sync` | GET | `CRON_SECRET` header | Bounded sync of stale/PENDING submissions |
| `submitDeliverableUrl` (action) | — | session + membership + role + module gate | Creates deliverable_metrics row + audit |
| `triggerMetricsSync` (action) | — | session + membership + `sync_metrics` | On-demand sync for one submission |

---

## 8. Non-Functional Requirements

- **Security:** Full authorization sequence in every action (session → org → membership → role → entitlement → RLS-scoped write → audit). Service-role access confined to the cron route. URL fetchers never dereference user-supplied hosts directly (host allowlist per platform).
- **Privacy:** Only public post URLs and public engagement counts are stored; no viewer identities.
- **Performance:** Analytics aggregates run in SQL (single grouped query per table, org-scoped); cron batch capped at 50 submissions per run.
- **Testing:** Vitest unit tests for validators, sync orchestration, cron handler auth, and action authz matrix; existing gates (typecheck, lint, test, build) stay green.
- **Accessibility:** Labelled form inputs, table headers (`scope="col"`), visible pending/error states.

---

## 9. Build Order (Recommended)

1. Migration `20261221000005_performance_tracking.sql` + Prisma model + regenerate client.
2. Permissions additions (`submit_deliverables`, `sync_metrics`, `view_analytics`) + authz tests.
3. Pure validators + metric normalization + tests.
4. Sync orchestrator with injected adapters + tests.
5. Server actions + audit events + action tests.
6. Cron route + `vercel.json` schedule + route tests.
7. Analytics queries + `/dashboard/brand/analytics` page + submission form component.
8. Docs (CHANGELOG, GO-LIVE cron setup, ADR for stubbed platform adapters) and gates, then commit.

---

---

## Implementation notes (2026-12-23)

Shipped after the route namespace was consolidated, so a few items differ from the text
above; the checkboxes reflect what was built:

- The analytics route is `/app/brands/analytics` (`web/src/app/app/brands/analytics/`),
  the path the `/brands` marketing card already targets.
- Vercel Hobby invokes cron at most once per day, so `web/vercel.json` schedules
  `GET /api/cron/metrics-sync` daily at 06:00 UTC instead of every 6 hours. On-demand sync
  from the analytics page covers the gap; staleness is still the 24-hour threshold.
- URL submission is limited to brand-organization members holding `submit_deliverables`
  (owner, admin, campaign manager) on a milestone whose status is `approved`. The
  cross-organization athlete-owner path is deferred until the athlete deal room exists.
  A submission is created with `status = 'ACTIVE'` (no review step is in scope) and
  `sync_status = 'PENDING'`.
- Count columns are `Int` in Prisma rather than `bigint` to avoid BigInt serialization
  across the React Server Component boundary; the SQL mirror keeps `bigint`.
- Audit action names follow the sibling brand modules (`deliverable.url.submitted`,
  `deliverable.metrics.synced`, `deliverable.metrics.failed`) instead of the upper-snake
  names in section 5, and audit rows are written inside the same transaction as the write.
- The partial unique index for the active submission is created by the Supabase migration
  and by `web/prisma/rls.sql` for the Prisma runtime schema, because `prisma db push`
  cannot express partial indexes.
- Real platform adapters remain the follow-up decision recorded in
  `docs/adr/0013-stubbed-platform-adapters.md`.

*This PRD was generated for Module 6 (Performance Tracking) on 2026-12-21. Treat it as a living document — update it as the project evolves.*
