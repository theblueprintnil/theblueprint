import { describe, expect, it, vi } from 'vitest'

import { STALE_AFTER_MS, isStale, stubMetricsFetcher, syncSubmission } from '../sync'
import type { DeliverableSubmission } from '../sync'

import { NOW, SYNCED_AT, submissionOf } from './fixtures'

describe('isStale', () => {
  it('treats pending and never-synced submissions as stale', () => {
    expect(isStale(submissionOf({ syncStatus: 'PENDING' }), NOW)).toBe(true)
    expect(isStale(submissionOf({ lastSyncedAt: null }), NOW)).toBe(true)
    expect(isStale(submissionOf({ syncStatus: 'FAILED', lastSyncedAt: null }), NOW)).toBe(true)
  })

  it('treats synced submissions as fresh for 24 hours and stale afterwards', () => {
    expect(isStale(submissionOf(), NOW)).toBe(false)
    expect(
      isStale(submissionOf({ lastSyncedAt: new Date(NOW.getTime() - STALE_AFTER_MS + 1) }), NOW),
    ).toBe(false)
    expect(
      isStale(submissionOf({ lastSyncedAt: new Date(NOW.getTime() - STALE_AFTER_MS) }), NOW),
    ).toBe(true)
  })
})

describe('syncSubmission', () => {
  it('overwrites metrics in place on success and keeps the previous snapshot', async () => {
    const fetchMetrics = vi.fn(async () => ({
      views: 1000,
      likes: 20,
      comments: 3,
      shares: 2,
      reach: 1500,
    }))
    const outcome = await syncSubmission(submissionOf(), { fetchMetrics, now: NOW })
    expect(outcome.ok).toBe(true)
    if (outcome.ok) {
      expect(outcome.patch).toMatchObject({
        views: 1000,
        likes: 20,
        comments: 3,
        shares: 2,
        reach: 1500,
        previousMetrics: { views: 500, likes: 10, comments: 1, shares: 1, reach: 700 },
        syncStatus: 'SYNCED',
        lastSyncedAt: NOW,
        lastError: null,
      })
    }
    expect(fetchMetrics).toHaveBeenCalledWith('INSTAGRAM', 'https://www.instagram.com/p/1')
  })

  it('is idempotent: re-syncing the applied result yields the same metrics', async () => {
    const fetchMetrics = () => stubMetricsFetcher('INSTAGRAM', 'https://www.instagram.com/p/1')
    const first = await syncSubmission(
      submissionOf({ syncStatus: 'PENDING', lastSyncedAt: null }),
      { fetchMetrics, now: NOW },
    )
    if (!first.ok) throw new Error('expected the first sync to succeed')
    const applied: DeliverableSubmission = {
      ...submissionOf(),
      ...first.patch,
      lastSyncedAt: first.patch.lastSyncedAt,
    }
    const second = await syncSubmission(applied, {
      fetchMetrics,
      now: new Date(NOW.getTime() + 1000),
    })
    expect(second.ok).toBe(true)
    if (second.ok) {
      expect(second.patch.metrics).toEqual(first.patch.metrics)
      expect(second.patch.views).toBe(first.patch.views)
      expect(second.patch.previousMetrics).toEqual(first.patch.metrics)
    }
  })

  it('marks the submission failed and keeps prior metrics when the adapter throws', async () => {
    const fetchMetrics = vi.fn(async () => {
      throw new Error('Platform unavailable')
    })
    const outcome = await syncSubmission(submissionOf(), { fetchMetrics, now: NOW })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) {
      expect(outcome.patch).toMatchObject({
        views: 500,
        likes: 10,
        reach: 700,
        syncStatus: 'FAILED',
        lastError: 'Platform unavailable',
        lastSyncedAt: SYNCED_AT,
      })
    }
  })
})

describe('stubMetricsFetcher', () => {
  it('returns deterministic counts for the same URL that vary by URL', async () => {
    const first = (await stubMetricsFetcher('INSTAGRAM', 'https://www.instagram.com/p/1')) as Record<
      string,
      number
    >
    const again = await stubMetricsFetcher('INSTAGRAM', 'https://www.instagram.com/p/1')
    const other = await stubMetricsFetcher('INSTAGRAM', 'https://www.instagram.com/p/2')
    expect(first).toEqual(again)
    expect(first).not.toEqual(other)
    expect(Object.values(first).every((value) => Number.isInteger(value) && value >= 0)).toBe(true)
  })
})
