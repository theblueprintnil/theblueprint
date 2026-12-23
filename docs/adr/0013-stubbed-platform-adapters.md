# ADR-0013 — Platform metrics arrive through injectable, stubbed adapters

- **Status**: Accepted
- **Date**: 2026-12-23
- **Deciders**: Platform owner
- **Affects**: `web/src/lib/performance/sync.ts`, `web/src/lib/performance/actions.ts`, `web/src/lib/performance/cron-job.ts`, `web/src/app/api/cron/metrics-sync/route.ts`

## Context

Module 6 (PRD `docs/prd/performance-tracking.md`) records what an athlete delivered for a
deal milestone and how it performed. The real numbers live on Instagram, TikTok and
YouTube, each behind an approved-app review, a token flow and rate limits. The repository
holds no platform credentials, and a sync that blocks on an unapproved API would leave the
brand analytics page empty for the duration of those reviews.

The schema, authorization, audit and presentation layers do not depend on where the
numbers come from: `deliverable_metrics` stores a normalized snapshot (`views`, `likes`,
`comments`, `shares`, `reach`) plus the raw `metrics` JSON, so a change of source is a
change of fetcher, not of schema.

## Decision

Metrics are fetched through one injectable function,
`MetricsFetcher = (platform, postUrl) => Promise<unknown>`, owned by
`web/src/lib/performance/sync.ts`. The repository ships `stubMetricsFetcher`, a
deterministic function of `(platform, postUrl)` that makes no network call. Every caller
passes a fetcher explicitly or defaults to the stub.

Invariants a reviewer can check:

- No module other than `sync.ts` names a platform API. `validation.ts` holds the only
  host list, used to reject submissions; it never dereferences a URL.
- A failed fetch never erases prior metrics: the failure outcome carries the previous
  snapshot forward and sets `syncStatus = 'FAILED'` with `lastError`.
- A re-sync overwrites the same row; no metric rows are appended per sync.
- The cron route is the only cross-organization path and commits each row inside a
  transaction that sets `app.current_org_id` and writes an audit row.

## Consequences

### Positive

- Deliverable-to-spend reconciliation ships now: URLs can be submitted, finance can see a
  submission is tracked, and the dashboard joins real spend to reach figures.
- A real adapter is a one-file change that implements `MetricsFetcher` and returns the
  same normalized keys; no action, query, page or test changes.
- Tests run without network access or credentials.

### Negative / accepted trade-offs

- Until real adapters exist, view and engagement numbers are synthetic. They are
  deterministic per URL and not zero, so a dashboard can look populated without any real
  measurement. This ADR must be superseded before a payout, renewal or pricing decision
  relies on the numbers.
- Real adapters will need per-platform rate limits and token storage, which this ADR does
  not design.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Call the Instagram Graph API from the cron job | Needs an approved app, long-lived tokens and per-brand account access the project does not have; blocks the module on an external review. |
| Store only the raw platform response and normalize at read time | Makes every aggregate unpack JSON per row and couples analytics to each platform's response shape. |
| Manual metric entry by brand users | Unverifiable and auditable only as a claim; the PRD excludes manual overrides. |
| Ship without metrics until adapters exist | Leaves the analytics page empty behind a marketing card that promises performance tracking. |

## Swap point

`stubMetricsFetcher` in `web/src/lib/performance/sync.ts`. A real implementation keeps
the return shape, is injected where the stub is referenced (`actions.ts` and the default
of `runMetricsSyncBatch`), and may return extra keys because `normalizeMetrics` in
`validation.ts` remains the single normalizer.

## References

- `docs/prd/performance-tracking.md` — module requirements and the explicit stub scope
- `web/src/lib/performance/sync.ts` — `MetricsFetcher`, `stubMetricsFetcher`, `syncSubmission`, `runMetricsSyncBatch`
- `web/src/lib/performance/cron-job.ts` — background-job path with audited org context
- `docs/adr/0011-billing-disabled-at-launch.md` — the same pattern of shipping with a deferred external integration
