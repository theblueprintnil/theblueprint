import { normalizeMetrics, type MetricSnapshot } from './validation'

export const STALE_AFTER_MS = 24 * 60 * 60 * 1000
export const DEFAULT_SYNC_BATCH_SIZE = 50

export type SyncStatus = 'PENDING' | 'SYNCED' | 'FAILED'

export interface DeliverableSubmission {
  id: string
  organizationId: string
  milestoneId: string
  platform: string
  postUrl: string
  status: string
  syncStatus: string
  metrics: unknown
  views: number
  likes: number
  comments: number
  shares: number
  reach: number
  previousMetrics: unknown
  lastSyncedAt: Date | null
  lastError: string | null
}

export type MetricsFetcher = (platform: string, postUrl: string) => Promise<unknown>

export interface SyncPatch {
  metrics: MetricSnapshot
  views: number
  likes: number
  comments: number
  shares: number
  reach: number
  previousMetrics: MetricSnapshot
  syncStatus: SyncStatus
  lastSyncedAt: Date | null
  lastError: string | null
}

export type SyncOutcome = { ok: true; patch: SyncPatch } | { ok: false; patch: SyncPatch }

export function isStale(
  submission: Pick<DeliverableSubmission, 'syncStatus' | 'lastSyncedAt'>,
  now: Date = new Date(),
): boolean {
  if (submission.syncStatus === 'PENDING') return true
  if (!submission.lastSyncedAt) return true
  return now.getTime() - submission.lastSyncedAt.getTime() >= STALE_AFTER_MS
}

function hashString(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export const stubMetricsFetcher: MetricsFetcher = async (platform, postUrl) => {
  const seed = hashString(`${platform}:${postUrl}`)
  return {
    views: 1000 + (seed % 9000),
    likes: 50 + (seed % 400),
    comments: 5 + (seed % 60),
    shares: 1 + (seed % 25),
    reach: 1500 + (seed % 12000),
  }
}

export async function syncSubmission(
  submission: DeliverableSubmission,
  deps: { fetchMetrics: MetricsFetcher; now?: Date },
): Promise<SyncOutcome> {
  const now = deps.now ?? new Date()
  const current = normalizeMetrics(submission.metrics)
  const previous = normalizeMetrics(submission.previousMetrics)
  try {
    const raw = await deps.fetchMetrics(submission.platform, submission.postUrl)
    const metrics = normalizeMetrics(raw)
    return {
      ok: true,
      patch: {
        metrics,
        views: metrics.views,
        likes: metrics.likes,
        comments: metrics.comments,
        shares: metrics.shares,
        reach: metrics.reach,
        previousMetrics: current,
        syncStatus: 'SYNCED',
        lastSyncedAt: now,
        lastError: null,
      },
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Metrics sync failed.'
    return {
      ok: false,
      patch: {
        metrics: current,
        views: submission.views,
        likes: submission.likes,
        comments: submission.comments,
        shares: submission.shares,
        reach: submission.reach,
        previousMetrics: previous,
        syncStatus: 'FAILED',
        lastSyncedAt: submission.lastSyncedAt,
        lastError: message,
      },
    }
  }
}

export interface SyncBatchDeps {
  selectStale: (limit: number) => Promise<DeliverableSubmission[]>
  commit: (submission: DeliverableSubmission, outcome: SyncOutcome) => Promise<void>
  fetchMetrics?: MetricsFetcher
  now?: Date
  batchSize?: number
}

export interface SyncBatchResult {
  scanned: number
  synced: number
  failed: number
}

export async function runMetricsSyncBatch(deps: SyncBatchDeps): Promise<SyncBatchResult> {
  const limit = deps.batchSize ?? DEFAULT_SYNC_BATCH_SIZE
  const fetchMetrics = deps.fetchMetrics ?? stubMetricsFetcher
  const rows = await deps.selectStale(limit)
  let synced = 0
  let failed = 0
  for (const row of rows) {
    const outcome = await syncSubmission(row, { fetchMetrics, now: deps.now })
    try {
      await deps.commit(row, outcome)
    } catch {
      failed += 1
      continue
    }
    if (outcome.ok) synced += 1
    else failed += 1
  }
  return { scanned: rows.length, synced, failed }
}
