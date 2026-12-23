import { describe, expect, it } from 'vitest'

import { NO_CAMPAIGN, buildPerformanceAnalytics } from '../queries'
import type { DeliverableMetricRow, PerformancePayoutRow } from '../queries'

const dealA = {
  id: 'deal-1',
  title: 'Launch',
  athleteName: 'Jordan',
  campaignId: 'camp-1',
  campaign: { id: 'camp-1', title: 'Fall' },
}
const dealB = { id: 'deal-2', title: 'Takeover', athleteName: 'Maya', campaignId: null, campaign: null }

function metricOf(overrides: Partial<DeliverableMetricRow> = {}): DeliverableMetricRow {
  return {
    id: 'm-1',
    organizationId: 'org-1',
    milestoneId: 'ms-1',
    platform: 'INSTAGRAM',
    postUrl: 'https://www.instagram.com/p/1',
    status: 'ACTIVE',
    syncStatus: 'SYNCED',
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    reach: 0,
    lastSyncedAt: null,
    lastError: null,
    createdAt: new Date('2026-12-23T00:00:00Z'),
    milestone: { id: 'ms-1', label: 'Launch post', dueDate: null, deal: dealA },
    ...overrides,
  }
}

function payoutOf(overrides: Partial<PerformancePayoutRow> = {}): PerformancePayoutRow {
  return { id: 'p-1', status: 'paid', amountCents: 10000, feeCents: 500, currency: 'usd', milestone: { id: 'ms-1', deal: dealA }, ...overrides }
}

describe('buildPerformanceAnalytics', () => {
  it('returns empty aggregates for an organization with no data', () => {
    expect(buildPerformanceAnalytics([], [])).toMatchObject({
      committedCents: 0,
      paidCents: 0,
      submitted: 0,
      blendedCpmCents: null,
      byCampaign: [],
      byAthlete: [],
    })
  })

  it('computes net spend and the blended cost per thousand views from paid payouts', () => {
    const analytics = buildPerformanceAnalytics(
      [
        metricOf({ views: 20000 }),
        metricOf({ id: 'm-2', milestoneId: 'ms-2', views: 5000 }),
      ],
      [payoutOf(), payoutOf({ id: 'p-2', status: 'pending_signoff', amountCents: 5000, feeCents: 0 })],
    )
    expect(analytics.committedCents).toBe(14500)
    expect(analytics.paidCents).toBe(9500)
    expect(analytics.totalViews).toBe(25000)
    expect(analytics.blendedCpmCents).toBe(Math.round((9500 / 25000) * 1000))
  })

  it('ignores rejected and canceled payouts', () => {
    const analytics = buildPerformanceAnalytics(
      [],
      [payoutOf({ status: 'rejected' }), payoutOf({ id: 'p-2', status: 'canceled' })],
    )
    expect(analytics.committedCents).toBe(0)
    expect(analytics.byCampaign).toHaveLength(0)
  })

  it('groups by campaign and athlete, folding uncampaigned deals into one bucket', () => {
    const analytics = buildPerformanceAnalytics(
      [
        metricOf({ views: 1000 }),
        metricOf({ id: 'm-2', milestoneId: 'ms-2', views: 3000, milestone: { id: 'ms-2', label: 'Takeover', dueDate: null, deal: dealB } }),
      ],
      [payoutOf(), payoutOf({ id: 'p-2', milestone: { id: 'ms-3', deal: dealB }, amountCents: 2000, feeCents: 0 })],
    )
    expect(
      analytics.byCampaign.map((row) => [row.campaignId, row.title, row.deals, row.views, row.committedCents]),
    ).toEqual([
      ['camp-1', 'Fall', 1, 1000, 9500],
      [null, 'No campaign', 1, 3000, 2000],
    ])
    expect(analytics.byAthlete.map((row) => [row.athleteName, row.deals, row.views])).toEqual([
      ['Jordan', 1, 1000],
      ['Maya', 1, 3000],
    ])
    expect(NO_CAMPAIGN).toBe('no-campaign')
  })

  it('counts sync states across submissions', () => {
    const analytics = buildPerformanceAnalytics(
      [
        metricOf(),
        metricOf({ id: 'm-2', syncStatus: 'PENDING' }),
        metricOf({ id: 'm-3', syncStatus: 'FAILED' }),
      ],
      [],
    )
    expect(analytics).toMatchObject({ submitted: 3, synced: 1, pendingSync: 1, failedSync: 1 })
  })
})
