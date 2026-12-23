'use server'

import { withOrgContext, prismaAuth } from '@/lib/db'
import { prismaRoleToBrandRole, requireRole } from '@/lib/authz'
import type { BrandRole } from '@/lib/authz'
import { canTransition, isDealStage, rolesForTransition } from '@/lib/deal-state'

export type DealCreateInput = {
  title: string
  brandName: string
  athleteName: string
  amount: number
  campaignId?: string | null
  startDate?: string | null
  endDate?: string | null
  deliverables?: number
  milestones?: Array<{ label: string; dueDate?: string | null; requiresApproval?: boolean }>
}

export type ApprovalTargetType = 'contract' | 'milestone' | 'disclosure'

type AuthContext = { userId: string; organizationId: string; role: string }

type DealRow = {
  id: string
  organizationId: string | null
  stage: string
  status: string
  title: string
  ownerUserId: string | null
}

type ApprovalRow = {
  id: string
  dealId: string
  targetType: string
  targetId: string | null
  status: string
  note: string | null
}

type DealTx = {
  deal: {
    create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }>
    findUnique: (args: { where: { id: string } }) => Promise<DealRow | null>
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<{ id: string }>
  }
  dealMessage: {
    create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }>
  }
  dealMilestone: {
    createMany: (args: { data: Record<string, unknown>[] }) => Promise<unknown>
    findUnique: (args: { where: { id: string } }) => Promise<{ id: string; dealId: string } | null>
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<{ id: string }>
  }
  dealApproval: {
    create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }>
    findUnique: (args: { where: { id: string } }) => Promise<ApprovalRow | null>
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<{ id: string }>
  }
  dealContract: {
    create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }>
    findUnique: (args: { where: { id: string } }) => Promise<{ id: string; dealId: string } | null>
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<{ id: string }>
  }
  complianceRule: {
    create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }>
  }
}

async function authorize(allowedRoles: BrandRole[]): Promise<{ ctx: AuthContext } | { error: string }> {
  try {
    const auth = await requireRole(null, allowedRoles)
    if (!auth.organizationId) return { error: 'No active organization' }
    return { ctx: { userId: auth.userId, organizationId: auth.organizationId, role: auth.role } }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Unauthorized' }
  }
}

async function writeAudit(params: {
  organizationId: string
  actorId: string
  action: string
  entityType: string
  entityId: string
  details?: string
}): Promise<void> {
  await prismaAuth.auditLog
    .create({
      data: {
        organizationId: params.organizationId,
        actorId: params.actorId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        details: params.details ?? null,
      },
    })
    .catch(() => undefined)
}

export async function createDeal(
  input: DealCreateInput,
): Promise<{ success: true; dealId: string } | { error: string }> {
  const auth = await authorize(['owner', 'campaign_manager'])
  if ('error' in auth) return auth
  const { userId, organizationId } = auth.ctx

  if (!input.title.trim() || !input.brandName.trim() || !input.athleteName.trim()) {
    return { error: 'Title, brand and athlete are required' }
  }

  const dealId = await withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as DealTx
    const deal = await db.deal.create({
      data: {
        organizationId,
        campaignId: input.campaignId ?? null,
        title: input.title.trim(),
        brandName: input.brandName.trim(),
        athleteName: input.athleteName.trim(),
        amount: input.amount,
        stage: 'received',
        status: 'ACTIVE',
        deliverables: input.deliverables ?? (input.milestones?.length ?? 1),
        startDate: input.startDate ?? '',
        endDate: input.endDate ?? '',
        ownerUserId: userId,
      },
    })

    if (input.milestones && input.milestones.length > 0) {
      await db.dealMilestone.createMany({
        data: input.milestones.map((milestone, index) => ({
          dealId: deal.id,
          label: milestone.label,
          dueDate: milestone.dueDate ? new Date(milestone.dueDate) : null,
          requiresApproval: milestone.requiresApproval ?? true,
          sortOrder: index,
        })),
      })
    }

    await writeAudit({
      organizationId,
      actorId: userId,
      action: 'deal.created',
      entityType: 'deal',
      entityId: deal.id,
    })

    return deal.id
  })

  return { success: true, dealId }
}

export async function advanceDealStage(
  dealId: string,
  toStage: string,
): Promise<{ success: true; stage: string } | { error: string }> {
  const auth = await authorize(['owner', 'campaign_manager', 'legal_compliance'])
  if ('error' in auth) return auth
  const { userId, organizationId, role } = auth.ctx

  if (!isDealStage(toStage)) return { error: 'Unknown deal stage' }

  const allowedRoles = rolesForTransition(toStage)
  if (!allowedRoles.includes(prismaRoleToBrandRole(role))) {
    return { error: 'Insufficient role' }
  }

  return withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as DealTx
    const deal = await db.deal.findUnique({ where: { id: dealId } })
    if (!deal || deal.organizationId !== organizationId) return { error: 'Deal not found' }
    if (!canTransition(deal.stage, toStage)) {
      return { error: `Invalid transition from ${deal.stage} to ${toStage}` }
    }

    await db.deal.update({ where: { id: dealId }, data: { stage: toStage } })

    await writeAudit({
      organizationId,
      actorId: userId,
      action: 'deal.stage.changed',
      entityType: 'deal',
      entityId: dealId,
      details: `${deal.stage} -> ${toStage}`,
    })

    return { success: true, stage: toStage }
  })
}

export async function sendDealMessage(
  dealId: string,
  body: string,
): Promise<{ success: true; messageId: string } | { error: string }> {
  const auth = await authorize(['owner', 'campaign_manager', 'legal_compliance'])
  if ('error' in auth) return auth
  const { userId, organizationId } = auth.ctx

  const trimmed = body.trim()
  if (!trimmed) return { error: 'Message body is required' }

  return withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as DealTx
    const deal = await db.deal.findUnique({ where: { id: dealId } })
    if (!deal || deal.organizationId !== organizationId) return { error: 'Deal not found' }

    const message = await db.dealMessage.create({
      data: { dealId, authorId: userId, body: trimmed },
    })

    await writeAudit({
      organizationId,
      actorId: userId,
      action: 'deal.message.sent',
      entityType: 'deal',
      entityId: dealId,
    })

    return { success: true, messageId: message.id }
  })
}

export async function requestApproval(input: {
  dealId: string
  targetType: ApprovalTargetType
  targetId?: string | null
  note?: string | null
}): Promise<{ success: true; approvalId: string } | { error: string }> {
  const auth = await authorize(['owner', 'campaign_manager', 'legal_compliance'])
  if ('error' in auth) return auth
  const { userId, organizationId } = auth.ctx

  return withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as DealTx
    const deal = await db.deal.findUnique({ where: { id: input.dealId } })
    if (!deal || deal.organizationId !== organizationId) return { error: 'Deal not found' }

    const approval = await db.dealApproval.create({
      data: {
        dealId: input.dealId,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        requestedBy: userId,
        status: 'pending',
        note: input.note ?? null,
      },
    })

    await writeAudit({
      organizationId,
      actorId: userId,
      action: 'deal.approval.requested',
      entityType: 'deal',
      entityId: input.dealId,
      details: `${input.targetType}:${input.targetId ?? 'n/a'}`,
    })

    return { success: true, approvalId: approval.id }
  })
}

export async function decideApproval(
  approvalId: string,
  decision: 'approved' | 'rejected',
  note?: string | null,
): Promise<{ success: true } | { error: string }> {
  const auth = await authorize(['owner', 'legal_compliance'])
  if ('error' in auth) return auth
  const { userId, organizationId } = auth.ctx

  return withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as DealTx
    const approval = await db.dealApproval.findUnique({ where: { id: approvalId } })
    if (!approval) return { error: 'Approval not found' }

    const deal = await db.deal.findUnique({ where: { id: approval.dealId } })
    if (!deal || deal.organizationId !== organizationId) return { error: 'Deal not found' }
    if (approval.status !== 'pending') return { error: 'Approval already decided' }

    const now = new Date()
    await db.dealApproval.update({
      where: { id: approvalId },
      data: {
        status: decision,
        decidedBy: userId,
        decidedAt: now,
        note: note ?? approval.note ?? null,
      },
    })

    if (approval.targetType === 'milestone' && approval.targetId) {
      const milestone = await db.dealMilestone.findUnique({ where: { id: approval.targetId } })
      if (milestone && milestone.dealId === approval.dealId) {
        await db.dealMilestone.update({
          where: { id: approval.targetId },
          data: { status: decision, approvedBy: userId, approvedAt: now },
        })
      }
    }

    if (approval.targetType === 'contract' && approval.targetId) {
      const contract = await db.dealContract.findUnique({ where: { id: approval.targetId } })
      if (contract && contract.dealId === approval.dealId) {
        await db.dealContract.update({
          where: { id: approval.targetId },
          data: { status: decision, reviewedBy: userId, reviewedAt: now },
        })
      }
    }

    await writeAudit({
      organizationId,
      actorId: userId,
      action: `deal.approval.${decision}`,
      entityType: 'deal',
      entityId: approval.dealId,
      details: `${approval.targetType}:${approval.targetId ?? 'n/a'}`,
    })

    return { success: true }
  })
}

export async function saveContract(input: {
  dealId: string
  title: string
  body?: string | null
  fileUrl?: string | null
  version?: number
}): Promise<{ success: true; contractId: string } | { error: string }> {
  const auth = await authorize(['owner', 'campaign_manager', 'legal_compliance'])
  if ('error' in auth) return auth
  const { userId, organizationId } = auth.ctx

  if (!input.title.trim()) return { error: 'Contract title is required' }

  return withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as DealTx
    const deal = await db.deal.findUnique({ where: { id: input.dealId } })
    if (!deal || deal.organizationId !== organizationId) return { error: 'Deal not found' }

    const contract = await db.dealContract.create({
      data: {
        dealId: input.dealId,
        version: input.version ?? 1,
        title: input.title.trim(),
        body: input.body ?? null,
        fileUrl: input.fileUrl ?? null,
        status: 'draft',
        uploadedBy: userId,
      },
    })

    await writeAudit({
      organizationId,
      actorId: userId,
      action: 'deal.contract.uploaded',
      entityType: 'deal',
      entityId: input.dealId,
      details: input.title.trim(),
    })

    return { success: true, contractId: contract.id }
  })
}

export async function createComplianceRule(input: {
  code: string
  label: string
  description?: string | null
  scope?: 'campaign' | 'deal' | 'content'
  requiresDisclosure?: boolean
}): Promise<{ success: true; ruleId: string } | { error: string }> {
  const auth = await authorize(['owner', 'legal_compliance'])
  if ('error' in auth) return auth
  const { userId, organizationId } = auth.ctx

  const code = input.code.trim().toUpperCase()
  const label = input.label.trim()
  if (!code || !label) return { error: 'Code and label are required' }

  return withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as DealTx
    const rule = await db.complianceRule.create({
      data: {
        organizationId,
        code,
        label,
        description: input.description ?? null,
        scope: input.scope ?? 'deal',
        requiresDisclosure: input.requiresDisclosure ?? false,
        isActive: true,
        createdBy: userId,
      },
    })

    await writeAudit({
      organizationId,
      actorId: userId,
      action: 'compliance.rule.created',
      entityType: 'compliance_rule',
      entityId: rule.id,
      details: code,
    })

    return { success: true, ruleId: rule.id }
  })
}
