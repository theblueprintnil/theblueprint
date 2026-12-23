'use server'

import type { BrandRole } from '@/lib/authz'
import { requireRole } from '@/lib/authz'
import { withOrgContext } from '@/lib/db'

import { computeAgeTier, requiresGuardianApproval, type AgeTier } from './tier'

export type GuardianRelationship = 'parent' | 'legal_guardian' | 'manager' | 'other'

export type CreateGuardianLinkInput = {
  athleteId: string
  guardianUserId: string
  relationship: GuardianRelationship
  verification: string
  effectiveFrom?: Date
}

export type GrantConsentInput = {
  guardianLinkId: string
  scope: string
  payload?: Record<string, unknown>
}

export type CreateApprovalRequestInput = {
  athleteId: string
  guardianUserId: string
  targetType: 'deal' | 'contract' | 'media_kit' | 'content' | 'opportunity'
  targetId: string
}

export type DecideApprovalInput = {
  approvalRequestId: string
  decision: 'approved' | 'rejected' | 'revision_requested'
  note?: string
}

type AuthContext = { userId: string; organizationId: string }

type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string }

async function authorize(allowedRoles: BrandRole[]): Promise<{ ctx: AuthContext } | { error: string }> {
  try {
    const auth = await requireRole(null, allowedRoles)
    return { ctx: { userId: auth.userId, organizationId: auth.organizationId } }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Unauthorized' }
  }
}

export async function createGuardianLink(input: CreateGuardianLinkInput): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize(['owner', 'admin'])
  if ('error' in auth) return { ok: false, error: auth.error }
  const { userId, organizationId } = auth.ctx

  const { athleteId, guardianUserId, relationship, verification, effectiveFrom } = input
  if (!athleteId || !guardianUserId) return { ok: false, error: 'Athlete and guardian are required' }
  if (!verification.trim()) return { ok: false, error: 'Verification method is required' }

  return withOrgContext(userId, organizationId, async (tx) => {
    const athlete = await tx.athlete.findUnique({ where: { id: athleteId }, select: { id: true } })
    if (!athlete) return { ok: false, error: 'Athlete not found' }

    const existing = await tx.guardianLink.findFirst({
      where: { athleteId, guardianUserId, revokedAt: null },
      select: { id: true },
    })
    if (existing) return { ok: false, error: 'An active guardian link already exists for this athlete' }

    const link = await tx.guardianLink.create({
      data: {
        organizationId,
        athleteId,
        guardianUserId,
        relationship,
        verification: verification.trim(),
        effectiveFrom: effectiveFrom ?? new Date(),
      },
    })

    await tx.auditLog.create({
      data: {
        action: 'guardian.link_created',
        entityType: 'GuardianLink',
        entityId: link.id,
        actorId: userId,
        organizationId,
        details: JSON.stringify({ athleteId, guardianUserId, relationship, verification }),
      },
    })

    return { ok: true, id: link.id }
  })
}

export async function grantGuardianConsent(input: GrantConsentInput): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize(['owner', 'admin'])
  if ('error' in auth) return { ok: false, error: auth.error }
  const { userId, organizationId } = auth.ctx

  const { guardianLinkId, scope, payload } = input
  if (!guardianLinkId || !scope.trim()) return { ok: false, error: 'Guardian link and scope are required' }

  return withOrgContext(userId, organizationId, async (tx) => {
    const link = await tx.guardianLink.findUnique({
      where: { id: guardianLinkId },
      select: { id: true, organizationId: true, athleteId: true, revokedAt: true },
    })
    if (!link || link.organizationId !== organizationId) {
      return { ok: false, error: 'Guardian link not found' }
    }
    if (link.revokedAt) return { ok: false, error: 'Guardian link is revoked' }

    const consent = await tx.guardianConsent.create({
      data: {
        organizationId,
        guardianLinkId,
        scope: scope.trim(),
        grantedByUserId: userId,
        payload: payload ? JSON.parse(JSON.stringify(payload)) : undefined,
      },
    })

    await tx.auditLog.create({
      data: {
        action: 'guardian.consent_granted',
        entityType: 'GuardianConsent',
        entityId: consent.id,
        actorId: userId,
        organizationId,
        details: JSON.stringify({ guardianLinkId, scope: scope.trim(), athleteId: link.athleteId }),
      },
    })

    return { ok: true, id: consent.id }
  })
}

export async function revokeGuardianLink(guardianLinkId: string): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize(['owner', 'admin'])
  if ('error' in auth) return { ok: false, error: auth.error }
  const { userId, organizationId } = auth.ctx

  return withOrgContext(userId, organizationId, async (tx) => {
    const link = await tx.guardianLink.findUnique({
      where: { id: guardianLinkId },
      select: { id: true, organizationId: true, athleteId: true, guardianUserId: true, revokedAt: true },
    })
    if (!link || link.organizationId !== organizationId) {
      return { ok: false, error: 'Guardian link not found' }
    }
    if (link.revokedAt) return { ok: false, error: 'Guardian link already revoked' }

    await tx.guardianLink.update({
      where: { id: guardianLinkId },
      data: { revokedAt: new Date() },
    })

    await tx.auditLog.create({
      data: {
        action: 'guardian.link_revoked',
        entityType: 'GuardianLink',
        entityId: link.id,
        actorId: userId,
        organizationId,
        details: JSON.stringify({ athleteId: link.athleteId, guardianUserId: link.guardianUserId }),
      },
    })

    return { ok: true, id: link.id }
  })
}

export async function createApprovalRequest(
  input: CreateApprovalRequestInput,
): Promise<ActionResult<{ id: string; tier: AgeTier }>> {
  const auth = await authorize(['owner', 'admin', 'campaign_manager'])
  if ('error' in auth) return { ok: false, error: auth.error }
  const { userId, organizationId } = auth.ctx

  const { athleteId, guardianUserId, targetType, targetId } = input
  if (!athleteId || !guardianUserId || !targetId) {
    return { ok: false, error: 'Athlete, guardian and target are required' }
  }

  return withOrgContext(userId, organizationId, async (tx) => {
    const athlete = await tx.athlete.findUnique({
      where: { id: athleteId },
      select: { id: true, dateOfBirth: true },
    })
    if (!athlete) return { ok: false, error: 'Athlete not found' }

    const tier = computeAgeTier(athlete.dateOfBirth)
    if (!requiresGuardianApproval(tier)) {
      return { ok: false, error: 'Athlete tier does not require guardian approval' }
    }

    const existing = await tx.approvalRequest.findFirst({
      where: { athleteId, targetType, targetId, status: 'pending' },
      select: { id: true },
    })
    if (existing) {
      return { ok: false, error: 'A pending approval request already exists for this target' }
    }

    const request = await tx.approvalRequest.create({
      data: {
        organizationId,
        athleteId,
        guardianUserId,
        targetType,
        targetId,
        status: 'pending',
      },
    })

    await tx.auditLog.create({
      data: {
        action: 'guardian.approval_requested',
        entityType: 'ApprovalRequest',
        entityId: request.id,
        actorId: userId,
        organizationId,
        details: JSON.stringify({ athleteId, guardianUserId, targetType, targetId, tier }),
      },
    })

    return { ok: true, id: request.id, tier }
  })
}

export async function decideApproval(
  input: DecideApprovalInput,
): Promise<ActionResult<{ id: string; status: string; tier: AgeTier }>> {
  const auth = await authorize(['owner', 'admin'])
  if ('error' in auth) return { ok: false, error: auth.error }
  const { userId, organizationId } = auth.ctx

  const { approvalRequestId, decision, note } = input
  if (!approvalRequestId) return { ok: false, error: 'Approval request is required' }

  return withOrgContext(userId, organizationId, async (tx) => {
    const request = await tx.approvalRequest.findUnique({
      where: { id: approvalRequestId },
      select: {
        id: true,
        status: true,
        athleteId: true,
        guardianUserId: true,
        organizationId: true,
        targetType: true,
        targetId: true,
        athlete: { select: { dateOfBirth: true } },
      },
    })
    if (!request || request.organizationId !== organizationId) {
      return { ok: false, error: 'Approval request not found' }
    }
    if (request.status !== 'pending') {
      return { ok: false, error: 'Approval request already decided' }
    }
    if (request.guardianUserId !== userId) {
      return { ok: false, error: 'Only the assigned guardian can decide' }
    }

    const tier = computeAgeTier(request.athlete.dateOfBirth)
    const now = new Date()

    await tx.approvalRequest.update({
      where: { id: approvalRequestId },
      data: {
        status: decision,
        decisionNote: note ?? null,
        decidedAt: now,
        tierAtDecision: tier,
      },
    })

    const decisionRecord = await tx.approvalDecision.create({
      data: {
        organizationId,
        approvalRequestId,
        decidedBy: userId,
        decision,
        note: note ?? null,
        tierAtDecision: tier,
      },
    })

    await tx.auditLog.create({
      data: {
        action: `guardian.approval_${decision}`,
        entityType: 'ApprovalDecision',
        entityId: decisionRecord.id,
        actorId: userId,
        organizationId,
        details: JSON.stringify({
          approvalRequestId,
          athleteId: request.athleteId,
          targetType: request.targetType,
          targetId: request.targetId,
          decision,
          tier,
        }),
      },
    })

    return { ok: true, id: decisionRecord.id, status: decision, tier }
  })
}

export async function loadGuardianLinks(athleteId?: string) {
  const auth = await requireRole(null, ['owner', 'admin', 'campaign_manager', 'legal_compliance'])

  return withOrgContext(auth.userId, auth.organizationId, async (tx) => {
    const links = await tx.guardianLink.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(athleteId ? { athleteId } : {}),
        revokedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        consents: {
          orderBy: { grantedAt: 'desc' },
          take: 5,
        },
      },
    })
    return links
  })
}

export async function loadPendingApprovals() {
  const auth = await requireRole(null, ['owner', 'admin', 'campaign_manager', 'legal_compliance'])

  return withOrgContext(auth.userId, auth.organizationId, async (tx) => {
    const requests = await tx.approvalRequest.findMany({
      where: {
        organizationId: auth.organizationId,
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
      include: {
        athlete: { select: { id: true, name: true, sport: true, school: true, dateOfBirth: true } },
        decisions: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    })
    return requests
  })
}

export async function loadApprovalHistory() {
  const auth = await requireRole(null, ['owner', 'admin', 'campaign_manager', 'legal_compliance'])

  return withOrgContext(auth.userId, auth.organizationId, async (tx) => {
    const decisions = await tx.approvalDecision.findMany({
      where: { organizationId: auth.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        approvalRequest: {
          select: {
            id: true,
            athleteId: true,
            targetType: true,
            targetId: true,
            status: true,
            athlete: { select: { id: true, name: true } },
          },
        },
        decidedByUser: { select: { id: true, name: true, email: true } },
      },
    })
    return decisions
  })
}

export async function loadAthleteConsents(athleteId: string) {
  const auth = await requireRole(null, ['owner', 'admin', 'campaign_manager', 'legal_compliance'])

  return withOrgContext(auth.userId, auth.organizationId, async (tx) => {
    const links = await tx.guardianLink.findMany({
      where: { organizationId: auth.organizationId, athleteId, revokedAt: null },
      include: {
        consents: { orderBy: { grantedAt: 'desc' } },
      },
    })
    return links
  })
}
