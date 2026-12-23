import type { DeliverableSubmission } from '../sync'

export const NOW = new Date('2026-12-23T12:00:00Z')
export const SYNCED_AT = new Date(NOW.getTime() - 60_000)

export function submissionOf(overrides: Partial<DeliverableSubmission> = {}): DeliverableSubmission {
  return {
    id: 'sub-1',
    organizationId: 'org-1',
    milestoneId: 'ms-1',
    platform: 'INSTAGRAM',
    postUrl: 'https://www.instagram.com/p/1',
    status: 'ACTIVE',
    syncStatus: 'SYNCED',
    metrics: { views: 500, likes: 10, comments: 1, shares: 1, reach: 700 },
    views: 500,
    likes: 10,
    comments: 1,
    shares: 1,
    reach: 700,
    previousMetrics: null,
    lastSyncedAt: SYNCED_AT,
    lastError: null,
    ...overrides,
  }
}
