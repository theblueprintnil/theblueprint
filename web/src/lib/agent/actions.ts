'use server'

import type { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { randomUUID } from 'node:crypto'

import { getEntitlementSnapshot } from '@/lib/billing/entitlements'
import { prismaAuth, withOrgContext } from '@/lib/db'
import { getMembershipRole, resolveActiveOrganization } from '@/lib/organizations'
import { toMinorUnits } from '@/lib/money'
import { atLeast, can } from '@/lib/permissions'
import { getSessionUser } from '@/lib/session'
import { evaluateGuardianGate, loadGuardianGateContext, summarizeGuardianGate } from '@/lib/guardian/gate'
import type { GuardianGateVerdict } from '@/lib/guardian/gate'

import { dispatchCancelTask, dispatchResume, dispatchStart } from './celery-client'
import { hasStudioModule } from './studio-access'
import { resolveAgeTier } from './tier'
import type { AgentActionState, ApprovalDecision, BriefInput } from './types'
import { validateAthleteProfileInput, validateCampaignBriefInput } from './validation'

interface ReviewInput {
  executionId: string
  feedback?: string | null
}

interface StartInput {
  athleteId: string
  dealId?: string | null
  brief: Omit<BriefInput, 'athleteId' | 'tenantId' | 'dealId' | 'dealValueMinorUnits'>
}

export interface CreateAthleteProfileInput {
  name: string
  sport: string
  school: string
  dateOfBirth?: string | null
  bio?: string | null
}

async function requireAuthorizedUser() {
  const user = await getSessionUser()
  if (!user) throw new Error('You must be signed in.')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) throw new Error('No active organization. Finish onboarding first.')
  return { user, org }
}

async function requireStudioEntitlement(organizationId: string): Promise<void> {
  const snapshot = await getEntitlementSnapshot(organizationId)
  if (!snapshot || !hasStudioModule(snapshot)) {
    throw new Error('Content studio is not enabled on your plan.')
  }
}

async function recordReviewDecision(
  input: ReviewInput,
  decision: ApprovalDecision,
): Promise<AgentActionState> {
  try {
    const { user, org } = await requireAuthorizedUser()
    const role = await getMembershipRole(user.id, org.id)
    if (!role || !atLeast(role, 'ADMIN')) {
      return { ok: false, error: 'Only owners and admins can approve or revise content.' }
    }
    await requireStudioEntitlement(org.id)

    const execution = await prismaAuth.agentTaskExecution.findFirst({
      where: { id: input.executionId, organizationId: org.id },
      select: { id: true, threadId: true, status: true, athleteId: true, ageTier: true },
    })
    if (!execution) {
      return { ok: false, error: 'Execution was not found in this organization.' }
    }
    if (execution.status !== 'PENDING_APPROVAL') {
      return { ok: false, error: 'This execution is not awaiting approval.' }
    }

    const reviewerFeedback = (input.feedback ?? '').trim() || null
    const status = decision === 'APPROVED' ? 'APPROVED' : 'REVISION_REQUESTED'
    const action =
      decision === 'APPROVED' ? 'AGENT_EXECUTION_APPROVED' : 'AGENT_EXECUTION_REVISION_REQUESTED'

    let approvedGate: Extract<GuardianGateVerdict, { allowed: true }> | null = null
    if (decision === 'APPROVED') {
      const verdict = evaluateGuardianGate(
        await loadGuardianGateContext({
          executionId: execution.id,
          athleteId: execution.athleteId,
          organizationId: org.id,
        }),
      )
      if (!verdict.allowed) {
        const summary = summarizeGuardianGate(verdict)
        await withOrgContext(user.id, org.id, async (tx) => {
          await tx.auditLog.create({
            data: {
              action: 'AGENT_EXECUTION_APPROVAL_BLOCKED',
              entityType: 'AgentTaskExecution',
              entityId: execution.id,
              actorId: user.id,
              organizationId: org.id,
              details: JSON.stringify({
                threadId: execution.threadId,
                tier: verdict.tier,
                reason: verdict.reason,
                snapshotTier: execution.ageTier,
              }),
            },
          })
        })
        return { ok: false, error: summary.message }
      }
      approvedGate = verdict
    }

    await withOrgContext(user.id, org.id, async (tx) => {
      const updated = await tx.agentTaskExecution.updateMany({
        where: { id: execution.id, organizationId: org.id, status: 'PENDING_APPROVAL' },
        data: { status, reviewerId: user.id, reviewerFeedback },
      })
      if (updated.count !== 1) {
        throw new Error('This execution is no longer awaiting approval.')
      }
      await tx.auditLog.create({
        data: {
          action,
          entityType: 'AgentTaskExecution',
          entityId: execution.id,
          actorId: user.id,
          organizationId: org.id,
          details: JSON.stringify({
            threadId: execution.threadId,
            reviewerId: user.id,
            reviewerFeedback,
            tier: approvedGate?.tier ?? null,
            guardianApprovalRequestId: approvedGate?.approvalRequestId ?? null,
          }),
        },
      })
    })

    try {
      await dispatchResume({
        organizationId: org.id,
        executionId: execution.id,
        threadId: execution.threadId,
        decision,
        reviewerId: user.id,
        feedback: reviewerFeedback,
      })
    } catch (dispatchError) {
      await withOrgContext(user.id, org.id, async (tx) => {
        await tx.agentTaskExecution.updateMany({
          where: { id: execution.id, organizationId: org.id, status },
          data: { status: 'PENDING_APPROVAL', reviewerId: null, reviewerFeedback: null },
        })
        await tx.auditLog.create({
          data: {
            action: 'AGENT_EXECUTION_RESUME_FAILED',
            entityType: 'AgentTaskExecution',
            entityId: execution.id,
            actorId: user.id,
            organizationId: org.id,
            details: JSON.stringify({ threadId: execution.threadId }),
          },
        })
      })
      const message =
        dispatchError instanceof Error ? dispatchError.message : 'Resume dispatch failed.'
      return {
        ok: false,
        error: `Decision recorded but the agent queue could not be reached: ${message}`,
      }
    }

    revalidatePath('/app/studio')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Unexpected error.' }
  }
}

export async function approveAgentExecution(input: ReviewInput): Promise<AgentActionState> {
  return recordReviewDecision(input, 'APPROVED')
}

export async function requestAgentRevision(input: ReviewInput): Promise<AgentActionState> {
  return recordReviewDecision(input, 'REVISION_REQUESTED')
}

export async function requestGuardianApprovalForExecution(input: ReviewInput): Promise<AgentActionState> {
  try {
    const { user, org } = await requireAuthorizedUser()
    const role = await getMembershipRole(user.id, org.id)
    if (!role || !atLeast(role, 'ADMIN')) {
      return { ok: false, error: 'Only owners and admins can request guardian approval.' }
    }

    const execution = await prismaAuth.agentTaskExecution.findFirst({
      where: { id: input.executionId, organizationId: org.id },
      select: { id: true, athleteId: true, status: true },
    })
    if (!execution) {
      return { ok: false, error: 'Execution was not found in this organization.' }
    }
    if (execution.status !== 'PENDING_APPROVAL') {
      return { ok: false, error: 'This execution is not awaiting approval.' }
    }

    const guardianLink = await prismaAuth.guardianLink.findFirst({
      where: { organizationId: org.id, athleteId: execution.athleteId, revokedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { guardianUserId: true },
    })
    if (!guardianLink) {
      return { ok: false, error: 'No active guardian is linked to this athlete.' }
    }

    type GuardianRequestOutcome = { error: string } | { id: string }
    const outcome = await withOrgContext<GuardianRequestOutcome>(user.id, org.id, async (tx) => {
      const pending = await tx.approvalRequest.findFirst({
        where: {
          organizationId: org.id,
          athleteId: execution.athleteId,
          targetType: 'content',
          targetId: execution.id,
          status: 'pending',
        },
        select: { id: true },
      })
      if (pending) {
        return { error: 'A guardian approval request is already pending for this content.' }
      }
      const request = await tx.approvalRequest.create({
        data: {
          organizationId: org.id,
          athleteId: execution.athleteId,
          guardianUserId: guardianLink.guardianUserId,
          targetType: 'content',
          targetId: execution.id,
          status: 'pending',
        },
        select: { id: true },
      })
      await tx.auditLog.create({
        data: {
          action: 'GUARDIAN_APPROVAL_REQUESTED',
          entityType: 'ApprovalRequest',
          entityId: request.id,
          actorId: user.id,
          organizationId: org.id,
          details: JSON.stringify({
            executionId: execution.id,
            athleteId: execution.athleteId,
            guardianUserId: guardianLink.guardianUserId,
          }),
        },
      })
      return { id: request.id }
    })
    if ('error' in outcome) return { ok: false, error: outcome.error }

    revalidatePath('/app/studio')
    return {
      ok: true,
      message: 'Guardian approval requested. Publishing unlocks once the guardian approves.',
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Unexpected error.' }
  }
}

export async function createAthleteProfile(
  input: CreateAthleteProfileInput,
): Promise<AgentActionState> {
  try {
    const { user, org } = await requireAuthorizedUser()
    const role = await getMembershipRole(user.id, org.id)
    if (!role) return { ok: false, error: 'You are not a member of this organization.' }
    if (!can(role, 'manage_content')) {
      return { ok: false, error: 'Your role cannot create an athlete profile.' }
    }
    const invalid = validateAthleteProfileInput(input)
    if (invalid) return { ok: false, error: invalid }

    const existing = await prismaAuth.athlete.findUnique({
      where: { userId: user.id },
      select: { id: true },
    })
    if (existing) return { ok: false, error: 'You already have an athlete profile.' }

    const dateOfBirth = input.dateOfBirth?.trim() ? new Date(input.dateOfBirth.trim()) : null
    const ageTier = resolveAgeTier(dateOfBirth)
    await withOrgContext(user.id, org.id, async (tx) => {
      const created = await tx.athlete.create({
        data: {
          userId: user.id,
          name: input.name.trim(),
          sport: input.sport.trim(),
          school: input.school.trim(),
          bio: input.bio?.trim() || null,
          dateOfBirth,
        },
        select: { id: true },
      })
      await tx.auditLog.create({
        data: {
          action: 'ATHLETE_PROFILE_CREATED',
          entityType: 'Athlete',
          entityId: created.id,
          actorId: user.id,
          organizationId: org.id,
          details: JSON.stringify({ athleteId: created.id, ageTier }),
        },
      })
    })

    revalidatePath('/app/studio')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Unexpected error.' }
  }
}

export async function startAgentGeneration(input: StartInput): Promise<AgentActionState> {
  try {
    const { user, org } = await requireAuthorizedUser()
    const role = await getMembershipRole(user.id, org.id)
    if (!role) return { ok: false, error: 'You are not a member of this organization.' }
    if (!can(role, 'manage_content')) {
      return { ok: false, error: 'Your role cannot create agent content.' }
    }
    await requireStudioEntitlement(org.id)
    const briefInvalid = validateCampaignBriefInput(input.brief)
    if (briefInvalid) return { ok: false, error: briefInvalid }

    const athlete = await prismaAuth.athlete.findUnique({
      where: { id: input.athleteId },
      select: { id: true, userId: true, dateOfBirth: true },
    })
    if (!athlete) return { ok: false, error: 'Athlete profile was not found.' }
    const athleteMembership = await getMembershipRole(athlete.userId, org.id)
    if (!athleteMembership) {
      return { ok: false, error: 'Athlete is not part of this organization.' }
    }

    const threadId = `nil-${org.id}-${randomUUID()}`
    const a2aTaskId = `a2a-${randomUUID()}`
    const ageTier = resolveAgeTier(athlete.dateOfBirth)

    type StartOutcome = { error: string } | { executionId: string; brief: BriefInput }
    const outcome = await withOrgContext<StartOutcome>(user.id, org.id, async (tx) => {
      const brief: BriefInput = {
        ...input.brief,
        tenantId: org.id,
        athleteId: athlete.id,
        dealId: null,
        dealValueMinorUnits: null,
      }
      if (input.dealId) {
        const deal = await tx.deal.findFirst({
          where: { id: input.dealId, organizationId: org.id },
          select: { id: true, amount: true },
        })
        if (!deal) return { error: 'Deal was not found.' }
        brief.dealId = deal.id
        brief.dealValueMinorUnits = toMinorUnits(deal.amount)
      }
      const created = await tx.agentTaskExecution.create({
        data: {
          organizationId: org.id,
          athleteId: athlete.id,
          graphKind: 'NIL_GENERATION',
          threadId,
          status: 'QUEUED',
          inputRef: brief as unknown as Prisma.InputJsonValue,
          a2aTaskId,
          ageTier,
          policySnapshotId: brief.policySnapshotId,
          depth: 0,
        },
        select: { id: true },
      })
      await tx.auditLog.create({
        data: {
          action: 'AGENT_EXECUTION_QUEUED',
          entityType: 'AgentTaskExecution',
          entityId: created.id,
          actorId: user.id,
          organizationId: org.id,
          details: JSON.stringify({
            threadId,
            athleteId: athlete.id,
            campaignTitle: input.brief.campaignTitle,
            dealId: brief.dealId,
            dealValueMinorUnits: brief.dealValueMinorUnits,
          }),
        },
      })
      return { executionId: created.id, brief }
    })
    if ('error' in outcome) return { ok: false, error: outcome.error }
    const { executionId, brief } = outcome

    try {
      await dispatchStart({
        organizationId: org.id,
        executionId,
        threadId,
        brief: brief as unknown as Record<string, unknown>,
      })
    } catch (dispatchError) {
      await withOrgContext(user.id, org.id, async (tx) => {
        await tx.agentTaskExecution.updateMany({
          where: { id: executionId, organizationId: org.id },
          data: { status: 'FAILED', errorMessage: 'Agent dispatch failed.' },
        })
        await tx.auditLog.create({
          data: {
            action: 'AGENT_EXECUTION_QUEUE_FAILED',
            entityType: 'AgentTaskExecution',
            entityId: executionId,
            actorId: user.id,
            organizationId: org.id,
            details: JSON.stringify({ threadId }),
          },
        })
      })
      const message =
        dispatchError instanceof Error ? dispatchError.message : 'Agent dispatch failed.'
      return { ok: false, error: `Execution queued but not dispatched: ${message}` }
    }

    revalidatePath('/app/studio')
    return { ok: true, executionId }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Unexpected error.' }
  }
}

interface CancelInput {
  executionId: string
  reason?: string | null
}

export async function cancelAgentExecution(input: CancelInput): Promise<AgentActionState> {
  try {
    const { user, org } = await requireAuthorizedUser()
    const role = await getMembershipRole(user.id, org.id)
    if (!role || !atLeast(role, 'ADMIN')) {
      return { ok: false, error: 'Only owners and admins can cancel agent tasks.' }
    }

    const execution = await prismaAuth.agentTaskExecution.findFirst({
      where: { id: input.executionId, organizationId: org.id },
      select: { id: true, status: true },
    })
    if (!execution) {
      return { ok: false, error: 'Execution was not found in this organization.' }
    }
    const terminal = ['PUBLISHED', 'FAILED', 'CANCELLED', 'EXPIRED']
    if (terminal.includes(execution.status)) {
      return { ok: false, error: 'This execution is already in a terminal state.' }
    }

    await dispatchCancelTask({
      organizationId: org.id,
      executionId: execution.id,
      reason: (input.reason ?? '').trim() || undefined,
    })

    await withOrgContext(user.id, org.id, async (tx) => {
      await tx.auditLog.create({
        data: {
          action: 'AGENT_EXECUTION_CANCEL_REQUESTED',
          entityType: 'AgentTaskExecution',
          entityId: execution.id,
          actorId: user.id,
          organizationId: org.id,
          details: JSON.stringify({ requestedBy: user.id }),
        },
      })
    })

    revalidatePath('/app/studio')
    return { ok: true, executionId: execution.id }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Unexpected error.' }
  }
}
