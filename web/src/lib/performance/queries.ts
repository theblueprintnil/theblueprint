import { prismaRoleToBrandRole, requireRole } from '@/lib/authz'
import { withOrgContext } from '@/lib/db'
import { can, rolesWith } from '@/lib/permissions'
import type { MembershipRole, Permission } from '@/lib/permissions'

export const NO_CAMPAIGN = 'no-campaign'

export type PerformanceDeal = {
  id: string
  title: string
  athleteName: string
  campaignId: string | null
  campaign: { id: string; title: string } | null
}

export type DeliverableMetricRow = {
  id: string
  organizationId: string
  milestoneId: string
  platform: string
  postUrl: string
  status: string
  syncStatus: string
  views: number
  likes: number
  comments: number
  shares: number
  reach: number
  lastSyncedAt: Date | null
  lastError: string | null
  createdAt: Date
  milestone: { id: string; label: string; dueDate: Date | null; deal: PerformanceDeal }
}

export type PerformancePayoutRow = {
  id: string
  status: string
  amountCents: number
  feeCents: number
  currency: string
  milestone: { id: string; deal: PerformanceDeal }
}

export type CampaignPerformance = {
  campaignId: string | null
  title: string
  deals: number
  submitted: number
  synced: number
  views: number
  committedCents: number
  paidCents: number
}

export type AthletePerformance = {
  athleteName: string
  deals: number
  submitted: number
  synced: number
  views: number
  committedCents: number
  paidCents: number
}

export type PerformanceAnalytics = {
  currency: string
  committedCents: number
  paidCents: number
  submitted: number
  synced: number
  pendingSync: number
  failedSync: number
  totalViews: number
  blendedCpmCents: number | null
  byCampaign: CampaignPerformance[]
  byAthlete: AthletePerformance[]
}

type PerformanceQuery = {
  deliverableMetric: {
    findMany: (args: Record<string, unknown>) => Promise<DeliverableMetricRow[]>
  }
  payout: {
    findMany: (args: Record<string, unknown>) => Promise<PerformancePayoutRow[]>
  }
}

async function authorizeAnalytics(): Promise<
  { userId: string; organizationId: string } | { error: string }
> {
  try {
    const permission: Permission = 'view_analytics'
    const allowed = Array.from(
      new Set(rolesWith(permission).map((role) => prismaRoleToBrandRole(role))),
    )
    const auth = await requireRole(null, allowed)
    if (!auth.organizationId) return { error: 'No active organization' }
    if (!can(auth.role as MembershipRole, permission)) return { error: 'Insufficient role' }
    return { userId: auth.userId, organizationId: auth.organizationId }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Unauthorized' }
  }
}

export async function loadDeliverableMetrics(): Promise<DeliverableMetricRow[]> {
  const auth = await authorizeAnalytics()
  if ('error' in auth) throw new Error(auth.error)
  return withOrgContext(auth.userId, auth.organizationId, async (tx) => {
    const db = tx as unknown as PerformanceQuery
    return db.deliverableMetric.findMany({
      where: { organizationId: auth.organizationId },
      include: { milestone: { include: { deal: { include: { campaign: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })
  })
}

export async function loadPerformancePayouts(): Promise<PerformancePayoutRow[]> {
  const auth = await authorizeAnalytics()
  if ('error' in auth) throw new Error(auth.error)
  return withOrgContext(auth.userId, auth.organizationId, async (tx) => {
    const db = tx as unknown as PerformanceQuery
    return db.payout.findMany({
      where: { organizationId: auth.organizationId },
      include: { milestone: { include: { deal: { include: { campaign: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 500,
    })
  })
}

const EXCLUDED_PAYOUT_STATUSES = new Set(['rejected', 'canceled'])

type PerformanceGroup = {
  key: string
  title: string
  deals: Set<string>
  submitted: number
  synced: number
  views: number
  committedCents: number
  paidCents: number
}

function netCents(payout: PerformancePayoutRow): number {
  return Math.max(0, payout.amountCents - payout.feeCents)
}

function ensureGroup(
  map: Map<string, PerformanceGroup>,
  key: string,
  title: string,
): PerformanceGroup {
  const existing = map.get(key)
  if (existing) return existing
  const created: PerformanceGroup = {
    key,
    title,
    deals: new Set<string>(),
    submitted: 0,
    synced: 0,
    views: 0,
    committedCents: 0,
    paidCents: 0,
  }
  map.set(key, created)
  return created
}

function campaignKeyOf(deal: PerformanceDeal): string {
  return deal.campaignId ?? NO_CAMPAIGN
}

function campaignTitleOf(deal: PerformanceDeal): string {
  return deal.campaign?.title ?? 'No campaign'
}

export function buildPerformanceAnalytics(
  metrics: DeliverableMetricRow[],
  payouts: PerformancePayoutRow[],
  currency = 'usd',
): PerformanceAnalytics {
  const campaignGroups = new Map<string, PerformanceGroup>()
  const athleteGroups = new Map<string, PerformanceGroup>()
  let committedCents = 0
  let paidCents = 0
  let synced = 0
  let pendingSync = 0
  let failedSync = 0
  let totalViews = 0

  for (const row of metrics) {
    const deal = row.milestone.deal
    const campaign = ensureGroup(campaignGroups, campaignKeyOf(deal), campaignTitleOf(deal))
    const athlete = ensureGroup(athleteGroups, deal.athleteName, deal.athleteName)
    for (const group of [campaign, athlete]) {
      group.deals.add(deal.id)
      group.submitted += 1
      if (row.syncStatus === 'SYNCED') group.synced += 1
      group.views += row.views
    }
    if (row.syncStatus === 'SYNCED') synced += 1
    else if (row.syncStatus === 'FAILED') failedSync += 1
    else pendingSync += 1
    totalViews += row.views
  }

  for (const payout of payouts) {
    if (EXCLUDED_PAYOUT_STATUSES.has(payout.status)) continue
    const deal = payout.milestone.deal
    const amount = netCents(payout)
    committedCents += amount
    const campaign = ensureGroup(campaignGroups, campaignKeyOf(deal), campaignTitleOf(deal))
    const athlete = ensureGroup(athleteGroups, deal.athleteName, deal.athleteName)
    for (const group of [campaign, athlete]) {
      group.deals.add(deal.id)
      group.committedCents += amount
    }
    if (payout.status === 'paid') {
      paidCents += amount
      campaign.paidCents += amount
      athlete.paidCents += amount
    }
  }

  const sorted = (groups: Map<string, PerformanceGroup>): PerformanceGroup[] =>
    Array.from(groups.values()).sort(
      (a, b) =>
        b.committedCents - a.committedCents ||
        b.views - a.views ||
        a.title.localeCompare(b.title),
    )

  return {
    currency,
    committedCents,
    paidCents,
    submitted: metrics.length,
    synced,
    pendingSync,
    failedSync,
    totalViews,
    blendedCpmCents:
      totalViews > 0 && paidCents > 0 ? Math.round((paidCents / totalViews) * 1000) : null,
    byCampaign: sorted(campaignGroups).map((group) => ({
      campaignId: group.key === NO_CAMPAIGN ? null : group.key,
      title: group.title,
      deals: group.deals.size,
      submitted: group.submitted,
      synced: group.synced,
      views: group.views,
      committedCents: group.committedCents,
      paidCents: group.paidCents,
    })),
    byAthlete: sorted(athleteGroups).map((group) => ({
      athleteName: group.key,
      deals: group.deals.size,
      submitted: group.submitted,
      synced: group.synced,
      views: group.views,
      committedCents: group.committedCents,
      paidCents: group.paidCents,
    })),
  }
}
