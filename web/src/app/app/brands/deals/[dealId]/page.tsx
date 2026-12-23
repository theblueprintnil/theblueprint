import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { PageHeader } from '@/components/dashboard/dashboard-ui'
import { prismaRoleToBrandRole } from '@/lib/authz'
import { withOrgContext } from '@/lib/db'
import { getMembershipRole } from '@/lib/organizations'
import { can } from '@/lib/permissions'
import { getSessionUser } from '@/lib/session'

import {
  DealWorkspace,
  type DealWorkspaceApproval,
  type DealWorkspaceAudit,
  type DealWorkspaceContract,
  type DealWorkspaceDeal,
  type DealWorkspaceMessage,
  type DealWorkspaceMilestone,
  type DealWorkspaceRule,
  type DealWorkspaceSubmission,
} from './deal-workspace'

type DealWorkspacePageProps = {
  params: Promise<{ dealId: string }>
}

export async function generateMetadata({ params }: DealWorkspacePageProps): Promise<Metadata> {
  const { dealId } = await params
  return { title: `Deal ${dealId}` }
}

type DealRow = {
  id: string
  organizationId: string | null
  title: string
  brandName: string
  athleteName: string
  amount: number
  stage: string
  status: string
  startDate: string
  endDate: string
}

type MessageRow = { id: string; authorId: string; body: string; createdAt: Date }
type MilestoneRow = {
  id: string
  label: string
  dueDate: Date | null
  status: string
  requiresApproval: boolean
}
type ContractRow = { id: string; title: string; version: number; status: string; createdAt: Date }
type ApprovalRow = {
  id: string
  targetType: string
  targetId: string | null
  status: string
  note: string | null
  createdAt: Date
}
type RuleRow = { id: string; code: string; label: string; requiresDisclosure: boolean }
type AuditRow = { id: string; action: string; details: string | null; createdAt: Date }

type SubmissionRow = {
  id: string
  milestoneId: string
  platform: string
  postUrl: string
  syncStatus: string
  views: number
}

type WorkspaceQuery = {
  deal: { findUnique: (args: { where: { id: string } }) => Promise<DealRow | null> }
  dealMessage: { findMany: (args: Record<string, unknown>) => Promise<MessageRow[]> }
  dealMilestone: { findMany: (args: Record<string, unknown>) => Promise<MilestoneRow[]> }
  dealContract: { findMany: (args: Record<string, unknown>) => Promise<ContractRow[]> }
  dealApproval: { findMany: (args: Record<string, unknown>) => Promise<ApprovalRow[]> }
  complianceRule: { findMany: (args: Record<string, unknown>) => Promise<RuleRow[]> }
  auditLog: { findMany: (args: Record<string, unknown>) => Promise<AuditRow[]> }
  deliverableMetric: { findMany: (args: Record<string, unknown>) => Promise<SubmissionRow[]> }
}

function toSubmission(row: SubmissionRow | undefined): DealWorkspaceSubmission | null {
  if (!row) return null
  return {
    id: row.id,
    platform: row.platform,
    postUrl: row.postUrl,
    syncStatus: row.syncStatus,
    views: row.views,
  }
}

async function loadWorkspace(userId: string, orgId: string, dealId: string) {
  return withOrgContext(userId, orgId, async (tx) => {
    const db = tx as unknown as WorkspaceQuery
    const deal = await db.deal.findUnique({ where: { id: dealId } })
    if (!deal || deal.organizationId !== orgId) return null

    const [messages, milestones, contracts, approvals, rules, audit] = await Promise.all([
      db.dealMessage.findMany({ where: { dealId }, orderBy: { createdAt: 'asc' }, take: 100 }),
      db.dealMilestone.findMany({ where: { dealId }, orderBy: { sortOrder: 'asc' } }),
      db.dealContract.findMany({ where: { dealId }, orderBy: { createdAt: 'desc' }, take: 20 }),
      db.dealApproval.findMany({ where: { dealId }, orderBy: { createdAt: 'desc' }, take: 50 }),
      db.complianceRule.findMany({
        where: { isActive: true, OR: [{ organizationId: orgId }, { organizationId: null }] },
        orderBy: { code: 'asc' },
      }),
      db.auditLog.findMany({
        where: { organizationId: orgId, entityId: dealId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ])

    const submissions = await db.deliverableMetric.findMany({
      where: {
        milestoneId: { in: milestones.map((milestone) => milestone.id) },
        status: 'ACTIVE',
      },
      orderBy: { createdAt: 'desc' },
    })

    return { deal, messages, milestones, contracts, approvals, rules, audit, submissions }
  })
}

export default async function BrandDealWorkspacePage({ params }: DealWorkspacePageProps) {
  const { dealId } = await params
  const user = await getSessionUser()
  const orgId = user?.currentOrganizationId ?? null
  const workspace = user && orgId ? await loadWorkspace(user.id, orgId, dealId) : null
  if (!workspace) notFound()

  const membershipRole = user && orgId ? await getMembershipRole(user.id, orgId) : null
  const role = prismaRoleToBrandRole(membershipRole ?? 'VIEWER')
  const canSubmitDeliverables = membershipRole ? can(membershipRole, 'submit_deliverables') : false

  const activeSubmission = new Map(
    workspace.submissions.map((row) => [row.milestoneId, row] as const),
  )

  const deal: DealWorkspaceDeal = {
    id: workspace.deal.id,
    title: workspace.deal.title,
    brandName: workspace.deal.brandName,
    athleteName: workspace.deal.athleteName,
    amount: workspace.deal.amount,
    stage: workspace.deal.stage,
    status: workspace.deal.status,
    startDate: workspace.deal.startDate ?? '',
    endDate: workspace.deal.endDate ?? '',
  }

  const messages: DealWorkspaceMessage[] = workspace.messages.map((message) => ({
    id: message.id,
    authorId: message.authorId,
    body: message.body,
    createdAt: message.createdAt.toISOString(),
  }))

  const milestones: DealWorkspaceMilestone[] = workspace.milestones.map((milestone) => ({
    id: milestone.id,
    label: milestone.label,
    dueDate: milestone.dueDate ? milestone.dueDate.toISOString() : null,
    status: milestone.status,
    requiresApproval: milestone.requiresApproval,
    submission: toSubmission(activeSubmission.get(milestone.id)),
  }))

  const contracts: DealWorkspaceContract[] = workspace.contracts.map((contract) => ({
    id: contract.id,
    title: contract.title,
    version: contract.version,
    status: contract.status,
    createdAt: contract.createdAt.toISOString(),
  }))

  const approvals: DealWorkspaceApproval[] = workspace.approvals.map((approval) => ({
    id: approval.id,
    targetType: approval.targetType,
    targetId: approval.targetId,
    status: approval.status,
    note: approval.note,
    createdAt: approval.createdAt.toISOString(),
  }))

  const rules: DealWorkspaceRule[] = workspace.rules.map((rule) => ({
    id: rule.id,
    code: rule.code,
    label: rule.label,
    requiresDisclosure: rule.requiresDisclosure,
  }))

  const audit: DealWorkspaceAudit[] = workspace.audit.map((entry) => ({
    id: entry.id,
    action: entry.action,
    details: entry.details,
    createdAt: entry.createdAt.toISOString(),
  }))

  return (
    <div>
      <PageHeader title={deal.title} description={`${deal.athleteName} · ${deal.brandName}`}>
        <Link
          href="/app/brands/deals"
          className="rounded-full border border-border bg-white px-5 py-2 text-sm font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
        >
          Back to deals
        </Link>
      </PageHeader>
      <DealWorkspace
        deal={deal}
        messages={messages}
        milestones={milestones}
        contracts={contracts}
        approvals={approvals}
        rules={rules}
        audit={audit}
        role={role}
        canSubmitDeliverables={canSubmitDeliverables}
      />
    </div>
  )
}
