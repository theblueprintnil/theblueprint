import { prismaAuth } from '@/lib/db'

import {
  blocksPublishExport,
  computeAgeTier,
  requiresDualSign,
  requiresGuardianApproval,
  type AgeTier,
} from './tier'

export { summarizeGuardianGate } from './gate-summary'
export type { GuardianGateState, GuardianGateSummary } from './gate-summary'

export type GuardianGateBlockReason =
  | 'publish_blocked'
  | 'guardian_link_missing'
  | 'guardian_approval_required'

export type GuardianGateVerdict =
  | {
      allowed: true
      tier: AgeTier
      mode: 'adult' | 'guardian_approved'
      approvalRequestId: string | null
    }
  | {
      allowed: false
      tier: AgeTier
      reason: GuardianGateBlockReason
      approvalRequestStatus: string | null
      missingDateOfBirth: boolean
    }

export interface GuardianApprovalState {
  id: string
  status: string
  guardianUserId: string
  guardianLinkActive: boolean
  decidedAt: Date | null
}

export interface GuardianGateContext {
  tier: AgeTier
  dateOfBirthKnown: boolean
  approval: GuardianApprovalState | null
  hasActiveGuardian: boolean
}

export type GuardianApprovalRequestRow = {
  id: string
  status: string
  guardianUserId: string
  decidedAt: Date | null
}

export function selectGuardianApproval(
  requests: GuardianApprovalRequestRow[],
  activeGuardianIds: Set<string>,
): GuardianApprovalState | null {
  const ordered = requests.map((request) => ({
    id: request.id,
    status: request.status,
    guardianUserId: request.guardianUserId,
    guardianLinkActive: activeGuardianIds.has(request.guardianUserId),
    decidedAt: request.decidedAt,
  }))
  return (
    ordered.find((request) => request.status === 'approved' && request.guardianLinkActive) ??
    ordered[0] ??
    null
  )
}

export function buildGuardianGateContext(input: {
  dateOfBirth: Date | null
  requests: GuardianApprovalRequestRow[]
  activeGuardianIds: Set<string>
  at?: Date
}): GuardianGateContext {
  return {
    tier: computeAgeTier(input.dateOfBirth, input.at),
    dateOfBirthKnown: input.dateOfBirth !== null,
    approval: selectGuardianApproval(input.requests, input.activeGuardianIds),
    hasActiveGuardian: input.activeGuardianIds.size > 0,
  }
}

export function evaluateGuardianGate(context: GuardianGateContext): GuardianGateVerdict {
  const approvalStatus = context.approval?.status ?? null
  if (blocksPublishExport(context.tier)) {
    return {
      allowed: false,
      tier: context.tier,
      reason: 'publish_blocked',
      approvalRequestStatus: approvalStatus,
      missingDateOfBirth: !context.dateOfBirthKnown,
    }
  }
  if (!requiresGuardianApproval(context.tier)) {
    return { allowed: true, tier: context.tier, mode: 'adult', approvalRequestId: null }
  }
  if (!context.hasActiveGuardian) {
    return {
      allowed: false,
      tier: context.tier,
      reason: 'guardian_link_missing',
      approvalRequestStatus: approvalStatus,
      missingDateOfBirth: false,
    }
  }
  const guardianSigned =
    !requiresDualSign(context.tier) ||
    (context.approval !== null &&
      context.approval.status === 'approved' &&
      context.approval.guardianLinkActive)
  if (!guardianSigned) {
    return {
      allowed: false,
      tier: context.tier,
      reason: 'guardian_approval_required',
      approvalRequestStatus: approvalStatus,
      missingDateOfBirth: false,
    }
  }
  return {
    allowed: true,
    tier: context.tier,
    mode: 'guardian_approved',
    approvalRequestId: context.approval?.id ?? null,
  }
}

export async function loadGuardianGateContext(input: {
  executionId: string
  athleteId: string
  organizationId: string
  at?: Date
}): Promise<GuardianGateContext> {
  const where = { organizationId: input.organizationId, athleteId: input.athleteId }
  const [athlete, requests, links] = await Promise.all([
    prismaAuth.athlete.findUnique({ where: { id: input.athleteId }, select: { dateOfBirth: true } }),
    prismaAuth.approvalRequest.findMany({
      where: { ...where, targetType: 'content', targetId: input.executionId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { id: true, status: true, guardianUserId: true, decidedAt: true },
    }),
    prismaAuth.guardianLink.findMany({
      where: { ...where, revokedAt: null },
      select: { guardianUserId: true },
    }),
  ])
  return buildGuardianGateContext({
    dateOfBirth: athlete?.dateOfBirth ?? null,
    requests,
    activeGuardianIds: new Set(links.map((link) => link.guardianUserId)),
    at: input.at,
  })
}
