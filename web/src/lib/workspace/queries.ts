import { prismaAuth } from '@/lib/db'
import { computeAgeTier, type AgeTier } from '@/lib/guardian/tier'

export async function listOpportunities(organizationId: string) {
  return prismaAuth.opportunity.findMany({
    where: {
      OR: [{ organizationId }, { organizationId: null, status: 'OPEN' }],
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      title: true,
      brandName: true,
      payout: true,
      sport: true,
      location: true,
      deadline: true,
      status: true,
      description: true,
      createdAt: true,
    },
  })
}

export async function listOrganizationDeals(organizationId: string) {
  return prismaAuth.deal.findMany({
    where: { organizationId },
    orderBy: { updatedAt: 'desc' },
    take: 100,
    select: {
      id: true,
      title: true,
      brandName: true,
      athleteName: true,
      amount: true,
      stage: true,
      status: true,
      updatedAt: true,
    },
  })
}

export async function listContracts(organizationId: string) {
  return prismaAuth.dealContract.findMany({
    where: { deal: { organizationId } },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      title: true,
      version: true,
      status: true,
      uploadedBy: true,
      reviewedAt: true,
      createdAt: true,
      deal: { select: { id: true, title: true, brandName: true } },
    },
  })
}

export interface RosterRow {
  id: string
  name: string
  sport: string
  school: string
  verificationStatus: string
  followerCount: number
  tier: AgeTier
}

export async function listRoster(organizationId: string): Promise<RosterRow[]> {
  const rows = await prismaAuth.athlete.findMany({
    where: { user: { memberships: { some: { organizationId } } } },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      sport: true,
      school: true,
      verificationStatus: true,
      followerCount: true,
      dateOfBirth: true,
    },
  })
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    sport: row.sport,
    school: row.school,
    verificationStatus: row.verificationStatus,
    followerCount: row.followerCount,
    tier: computeAgeTier(row.dateOfBirth),
  }))
}

export async function listCampaigns(organizationId: string) {
  return prismaAuth.campaign.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      title: true,
      status: true,
      objective: true,
      budgetCents: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      _count: { select: { deliverables: true, deals: true } },
    },
  })
}

export async function listContentExecutions(organizationId: string) {
  return prismaAuth.agentTaskExecution.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: {
      id: true,
      status: true,
      complianceScore: true,
      publishedPostUrl: true,
      createdAt: true,
      athlete: { select: { name: true } },
    },
  })
}

export async function listDeliverableMetrics(organizationId: string) {
  return prismaAuth.deliverableMetric.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: {
      id: true,
      platform: true,
      status: true,
      syncStatus: true,
      views: true,
      likes: true,
      comments: true,
      shares: true,
      reach: true,
      lastSyncedAt: true,
      createdAt: true,
      milestone: {
        select: { label: true, deal: { select: { title: true } } },
      },
    },
  })
}

export async function getTeamData(organizationId: string) {
  const [members, invitations, entitlement] = await Promise.all([
    prismaAuth.membership.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prismaAuth.invitation.findMany({
      where: { organizationId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    }),
    prismaAuth.entitlement.findUnique({
      where: { organizationId },
      select: { plan: true, seatsLimit: true },
    }),
  ])
  return { members, invitations, entitlement }
}

export async function getWorkspaceOverview(organizationId: string) {
  return prismaAuth.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      name: true,
      slug: true,
      workspaceType: true,
      createdAt: true,
      demoExpiresAt: true,
      autonomyThresholdMinorUnits: true,
      autonomyKillSwitch: true,
      connectOnboardingStatus: true,
      connectPayoutsEnabled: true,
    },
  })
}

export async function listRecentAuditEvents(organizationId: string, limit = 15) {
  return prismaAuth.auditLog.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: { id: true, action: true, entityType: true, entityId: true, createdAt: true },
  })
}
