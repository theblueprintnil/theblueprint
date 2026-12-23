import type { Metadata } from 'next'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { withOrgContext } from '@/lib/db'
import { getSessionUser } from '@/lib/session'

import { RuleForm } from './rule-form'

export const metadata: Metadata = {
  title: 'Compliance guardrails',
  description:
    'Disclosure reminders, state and school rule context, and a full audit trail keep every engagement review-ready.',
}

type RuleRow = {
  id: string
  organizationId: string | null
  code: string
  label: string
  description: string | null
  scope: string
  requiresDisclosure: boolean
  isActive: boolean
}

type ApprovalRow = {
  id: string
  dealId: string
  targetType: string
  status: string
  createdAt: Date
}

type AuditRow = {
  id: string
  action: string
  entityType: string
  entityId: string
  details: string | null
  createdAt: Date
}

type ComplianceQuery = {
  complianceRule: { findMany: (args: Record<string, unknown>) => Promise<RuleRow[]> }
  dealApproval: { findMany: (args: Record<string, unknown>) => Promise<ApprovalRow[]> }
  auditLog: { findMany: (args: Record<string, unknown>) => Promise<AuditRow[]> }
}

async function loadCompliance(userId: string, orgId: string) {
  return withOrgContext(userId, orgId, async (tx) => {
    const db = tx as unknown as ComplianceQuery
    const [rules, approvals, audit] = await Promise.all([
      db.complianceRule.findMany({
        where: { OR: [{ organizationId: orgId }, { organizationId: null }] },
        orderBy: { code: 'asc' },
      }),
      db.dealApproval.findMany({
        where: { status: 'pending', deal: { organizationId: orgId } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      db.auditLog.findMany({
        where: {
          organizationId: orgId,
          OR: [
            { action: { startsWith: 'compliance.' } },
            { action: { startsWith: 'deal.approval' } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ])
    return { rules, approvals, audit }
  })
}

export default async function BrandCompliancePage() {
  const user = await getSessionUser()
  const orgId = user?.currentOrganizationId ?? null
  const data =
    user && orgId
      ? await loadCompliance(user.id, orgId)
      : { rules: [] as RuleRow[], approvals: [] as ApprovalRow[], audit: [] as AuditRow[] }

  return (
    <div>
      <PageHeader
        title="Compliance guardrails"
        description="Disclosure reminders, rule context, and a full audit trail keep every engagement review-ready."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Compliance rules">
            {data.rules.length === 0 ? (
              <p className="text-sm text-muted-foreground">No compliance rules configured yet.</p>
            ) : (
              <ul className="space-y-3">
                {data.rules.map((rule) => (
                  <li key={rule.id} className="rounded-xl border border-border bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{rule.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {rule.code} · {rule.scope}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {rule.organizationId === null && (
                          <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                            Default
                          </span>
                        )}
                        {rule.requiresDisclosure && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                            Disclosure
                          </span>
                        )}
                      </div>
                    </div>
                    {rule.description && (
                      <p className="mt-1 text-sm text-muted-foreground">{rule.description}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Audit trail">
            {data.audit.length === 0 ? (
              <p className="text-sm text-muted-foreground">No compliance or approval events yet.</p>
            ) : (
              <ul className="space-y-3">
                {data.audit.map((entry) => (
                  <li key={entry.id} className="border-l-2 border-brand/30 pl-3">
                    <p className="text-sm font-semibold text-ink">{entry.action}</p>
                    {entry.details && (
                      <p className="text-xs text-muted-foreground">{entry.details}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {entry.entityType} · {entry.entityId}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Pending approvals">
            {data.approvals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No approvals awaiting review.</p>
            ) : (
              <ul className="space-y-3">
                {data.approvals.map((approval) => (
                  <li key={approval.id} className="rounded-xl border border-border bg-muted/20 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-ink capitalize">
                        {approval.targetType}
                      </span>
                      <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[11px] font-semibold text-brand">
                        pending
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Deal {approval.dealId}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Add compliance rule">
            <RuleForm />
          </Card>
        </div>
      </div>
    </div>
  )
}
