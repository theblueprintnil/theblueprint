'use server'

import { prismaRoleToBrandRole, requireRole } from '@/lib/authz'
import { decide, getEntitlementSnapshot } from '@/lib/billing/entitlements'
import { withOrgContext } from '@/lib/db'
import { can, rolesWith } from '@/lib/permissions'
import type { MembershipRole, Permission } from '@/lib/permissions'

import { stubMetricsFetcher, syncSubmission } from './sync'
import type { DeliverableSubmission, SyncPatch } from './sync'
import { parseDeliverableUrl } from './validation'

export type SubmitDeliverableResult =
  | { success: true; submissionId: string }
  | { success: false; error: string }

export type TriggerSyncResult =
  | { success: true; syncStatus: 'SYNCED' }
  | { success: false; error: string }

type AuthContext = { userId: string; organizationId: string; role: string }

type MilestoneRow = {
  id: string
  status: string
  deal: { id: string; organizationId: string | null }
}

type PerformanceTx = {
  dealMilestone: {
    findUnique: (args: {
      where: { id: string }
      include: { deal: true }
    }) => Promise<MilestoneRow | null>
  }
  deliverableMetric: {
    findFirst: (args: { where: { milestoneId: string; status: 'ACTIVE' } }) => Promise<{ id: string } | null>
    findUnique: (args: { where: { id: string } }) => Promise<DeliverableSubmission | null>
    create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }>
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<unknown>
  }
  auditLog: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>
  }
}

async function authorizePermission(
  permission: Permission,
): Promise<{ ctx: AuthContext } | { error: string }> {
  try {
    const allowed = Array.from(
      new Set(rolesWith(permission).map((role) => prismaRoleToBrandRole(role))),
    )
    const auth = await requireRole(null, allowed)
    if (!auth.organizationId) return { error: 'No active organization' }
    if (!can(auth.role as MembershipRole, permission)) return { error: 'Insufficient role' }
    return { ctx: { userId: auth.userId, organizationId: auth.organizationId, role: auth.role } }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Unauthorized' }
  }
}

async function assertDealsEntitlement(organizationId: string): Promise<string | null> {
  const snapshot = await getEntitlementSnapshot(organizationId)
  if (!snapshot) return null
  const decision = decide(snapshot, 'deals')
  return decision.allowed ? null : decision.reason
}

function patchData(patch: SyncPatch): Record<string, unknown> {
  return {
    metrics: patch.metrics,
    views: patch.views,
    likes: patch.likes,
    comments: patch.comments,
    shares: patch.shares,
    reach: patch.reach,
    previousMetrics: patch.previousMetrics,
    syncStatus: patch.syncStatus,
    lastSyncedAt: patch.lastSyncedAt,
    lastError: patch.lastError,
  }
}

export async function submitDeliverableUrl(input: {
  milestoneId: string
  platform: string
  postUrl: string
}): Promise<SubmitDeliverableResult> {
  const auth = await authorizePermission('submit_deliverables')
  if ('error' in auth) return { success: false, error: auth.error }
  const { ctx } = auth

  const milestoneId = input.milestoneId?.trim() ?? ''
  if (!milestoneId) return { success: false, error: 'Milestone is required.' }
  const parsed = parseDeliverableUrl(input.postUrl ?? '', input.platform ?? '')
  if (!parsed.ok) return { success: false, error: parsed.error }
  const entitlementError = await assertDealsEntitlement(ctx.organizationId)
  if (entitlementError) return { success: false, error: entitlementError }

  return withOrgContext<SubmitDeliverableResult>(ctx.userId, ctx.organizationId, async (tx) => {
    const db = tx as unknown as PerformanceTx
    const milestone = await db.dealMilestone.findUnique({
      where: { id: milestoneId },
      include: { deal: true },
    })
    if (!milestone || milestone.deal.organizationId !== ctx.organizationId) {
      return { success: false, error: 'Milestone not found.' }
    }
    if (milestone.status !== 'approved') {
      return {
        success: false,
        error: 'Milestone must be approved before a deliverable URL can be submitted.',
      }
    }
    const existing = await db.deliverableMetric.findFirst({
      where: { milestoneId, status: 'ACTIVE' },
    })
    if (existing) {
      return {
        success: false,
        error: 'An active submission already exists for this milestone.',
      }
    }
    const submission = await db.deliverableMetric.create({
      data: {
        organizationId: ctx.organizationId,
        milestoneId,
        submittedBy: ctx.userId,
        platform: parsed.platform,
        postUrl: parsed.url,
        status: 'ACTIVE',
        syncStatus: 'PENDING',
      },
    })
    await db.auditLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorId: ctx.userId,
        action: 'deliverable.url.submitted',
        entityType: 'deliverable_metric',
        entityId: submission.id,
        details: `${parsed.platform} ${parsed.url}`,
      },
    })
    return { success: true, submissionId: submission.id }
  })
}

export async function triggerMetricsSync(submissionId: string): Promise<TriggerSyncResult> {
  const auth = await authorizePermission('sync_metrics')
  if ('error' in auth) return { success: false, error: auth.error }
  const { ctx } = auth

  const targetId = submissionId?.trim() ?? ''
  if (!targetId) return { success: false, error: 'Submission is required.' }

  const submission = await withOrgContext<DeliverableSubmission | null>(
    ctx.userId,
    ctx.organizationId,
    async (tx) => {
      const db = tx as unknown as PerformanceTx
      return db.deliverableMetric.findUnique({ where: { id: targetId } })
    },
  )
  if (!submission || submission.organizationId !== ctx.organizationId) {
    return { success: false, error: 'Submission not found.' }
  }

  const outcome = await syncSubmission(submission, { fetchMetrics: stubMetricsFetcher })

  await withOrgContext(ctx.userId, ctx.organizationId, async (tx) => {
    const db = tx as unknown as PerformanceTx
    await db.deliverableMetric.update({
      where: { id: submission.id },
      data: patchData(outcome.patch),
    })
    await db.auditLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorId: ctx.userId,
        action: outcome.ok ? 'deliverable.metrics.synced' : 'deliverable.metrics.failed',
        entityType: 'deliverable_metric',
        entityId: submission.id,
        details: outcome.ok
          ? `${submission.platform} views=${outcome.patch.views}`
          : outcome.patch.lastError,
      },
    })
  })

  if (!outcome.ok) {
    return { success: false, error: outcome.patch.lastError ?? 'Metrics sync failed.' }
  }
  return { success: true, syncStatus: 'SYNCED' }
}
