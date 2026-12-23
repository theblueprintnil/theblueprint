import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_SYNC_BATCH_SIZE, runMetricsSyncBatch } from '../sync'
import type { DeliverableSubmission, SyncOutcome } from '../sync'

import { NOW, submissionOf } from './fixtures'

describe('runMetricsSyncBatch', () => {
  it('syncs only the bounded stale batch and commits each row once with its outcome', async () => {
    const rows = [
      submissionOf({ id: 'sub-1', syncStatus: 'PENDING', lastSyncedAt: null }),
      submissionOf({ id: 'sub-2', syncStatus: 'PENDING', lastSyncedAt: null }),
    ]
    const selectStale = vi.fn(async (limit: number) => {
      expect(limit).toBe(DEFAULT_SYNC_BATCH_SIZE)
      return rows
    })
    const commit = vi.fn<(row: DeliverableSubmission, outcome: SyncOutcome) => Promise<void>>(
      async () => undefined,
    )
    const result = await runMetricsSyncBatch({ selectStale, commit, now: NOW })
    expect(result).toEqual({ scanned: 2, synced: 2, failed: 0 })
    expect(commit).toHaveBeenCalledTimes(2)
    const [firstRow, firstOutcome] = commit.mock.calls[0]
    expect(firstRow).toMatchObject({ id: 'sub-1', organizationId: 'org-1' })
    expect(firstOutcome).toMatchObject({ ok: true, patch: { syncStatus: 'SYNCED' } })
  })

  it('counts adapter failures and commit errors without aborting the batch', async () => {
    const fetchMetrics = vi.fn(async (platform: string) => {
      if (platform === 'TIKTOK') throw new Error('down')
      return { views: 1 }
    })
    const commit = vi.fn<(row: DeliverableSubmission, outcome: SyncOutcome) => Promise<void>>(
      async (row) => {
        if (row.id === 'sub-3') throw new Error('db down')
      },
    )
    const rows = [
      submissionOf({ id: 'sub-1' }),
      submissionOf({ id: 'sub-2', platform: 'TIKTOK' }),
      submissionOf({ id: 'sub-3' }),
    ]
    const result = await runMetricsSyncBatch({
      selectStale: async () => rows,
      commit,
      fetchMetrics,
      now: NOW,
    })
    expect(result).toEqual({ scanned: 3, synced: 1, failed: 2 })
    const failedOutcome = commit.mock.calls[1][1]
    expect(failedOutcome).toMatchObject({
      ok: false,
      patch: { syncStatus: 'FAILED', lastError: 'down' },
    })
  })

  it('passes a custom batch size to the stale selector', async () => {
    const selectStale = vi.fn(async () => [])
    const result = await runMetricsSyncBatch({
      selectStale,
      commit: async () => undefined,
      batchSize: 5,
    })
    expect(selectStale).toHaveBeenCalledWith(5)
    expect(result).toEqual({ scanned: 0, synced: 0, failed: 0 })
  })
})
