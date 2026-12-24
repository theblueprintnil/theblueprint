import type { Prisma } from '@prisma/client'

import { prismaAuth } from '../db'
import { buildGuardianGateContext, evaluateGuardianGate, summarizeGuardianGate } from '../guardian/gate'
import type { GuardianGateSummary } from '../guardian/gate'
import { getMembershipRole } from '../organizations'
import type { AgentExecutionView, BriefInput, CaptionVariant, ComplianceFlag } from './types'

export type AgentExecutionRow = Prisma.AgentTaskExecutionGetPayload<{
  include: {
    athlete: { select: { name: true; sport: true; school: true; dateOfBirth: true } }
  }
}>

function asJson<T>(value: unknown): T {
  return value as T
}

export function toAgentExecutionView(
  row: AgentExecutionRow,
  guardianGate?: GuardianGateSummary,
): AgentExecutionView {
  return {
    id: row.id,
    threadId: row.threadId,
    status: row.status,
    complianceScore: row.complianceScore,
    complianceFlags: asJson<ComplianceFlag[] | null>(row.complianceFlags) ?? [],
    captions: asJson<CaptionVariant[] | null>(row.captions) ?? [],
    inputRef: asJson<BriefInput | null>(row.inputRef) ?? null,
    reviewerFeedback: row.reviewerFeedback,
    publishedPostUrl: row.publishedPostUrl,
    createdAt: row.createdAt.toISOString(),
    athlete: {
      name: row.athlete.name,
      sport: row.athlete.sport,
      school: row.athlete.school,
    },
    ...(guardianGate ? { guardianGate } : {}),
  }
}

export async function listPendingApprovals(
  userId: string,
  organizationId: string,
): Promise<AgentExecutionView[]> {
  const role = await getMembershipRole(userId, organizationId)
  if (!role) return []
  const rows = await prismaAuth.agentTaskExecution.findMany({
    where: { organizationId, status: 'PENDING_APPROVAL' },
    include: { athlete: { select: { name: true, sport: true, school: true, dateOfBirth: true } } },
    orderBy: { createdAt: 'desc' },
  })
  if (rows.length === 0) return []

  const athleteIds = Array.from(new Set(rows.map((row) => row.athleteId)))
  const executionIds = rows.map((row) => row.id)
  const [links, requests] = await Promise.all([
    prismaAuth.guardianLink.findMany({
      where: { organizationId, athleteId: { in: athleteIds }, revokedAt: null },
      select: { athleteId: true, guardianUserId: true },
    }),
    prismaAuth.approvalRequest.findMany({
      where: {
        organizationId,
        athleteId: { in: athleteIds },
        targetType: 'content',
        targetId: { in: executionIds },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        status: true,
        guardianUserId: true,
        decidedAt: true,
        athleteId: true,
        targetId: true,
      },
    }),
  ])

  return rows.map((row) => {
    const context = buildGuardianGateContext({
      dateOfBirth: row.athlete.dateOfBirth,
      requests: requests.filter((request) => request.targetId === row.id),
      activeGuardianIds: new Set(
        links
          .filter((link) => link.athleteId === row.athleteId)
          .map((link) => link.guardianUserId),
      ),
    })
    return toAgentExecutionView(row, summarizeGuardianGate(evaluateGuardianGate(context)))
  })
}

export interface StudioAthlete {
  id: string
  userId: string
  name: string
  sport: string
  school: string
}

export async function listOrganizationAthletes(
  organizationId: string,
): Promise<StudioAthlete[]> {
  return prismaAuth.athlete.findMany({
    where: { user: { memberships: { some: { organizationId } } } },
    select: { id: true, userId: true, name: true, sport: true, school: true },
    orderBy: { createdAt: 'asc' },
  })
}
