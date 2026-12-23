import { redirect } from 'next/navigation'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { getSessionUser } from '@/lib/session'
import { resolveActiveOrganization } from '@/lib/organizations'
import { loadPendingApprovals, loadApprovalHistory } from '@/lib/guardian/actions'
import { cookies } from 'next/headers'

import { ApprovalDecisionButtons } from './approval-actions'

export const dynamic = 'force-dynamic'

export default async function GuardianApprovalsPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) redirect('/onboarding/workspace-type')

  const [pending, history] = await Promise.all([
    loadPendingApprovals(),
    loadApprovalHistory(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Approval queue"
        description="Review and decide on guardian-required actions for your linked athlete(s)."
      />

      <Card title="Pending approvals">
        {pending.length === 0 ? (
          <EmptyState
            title="No pending approvals"
            description="All guardian actions are up to date."
          />
        ) : (
          <div className="space-y-3">
            {pending.map((approval) => (
              <div key={approval.id} className="rounded-xl border border-border bg-white p-4">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{approval.targetType}</p>
                    <p className="text-xs text-muted-foreground">
                      Athlete {approval.athlete.name} · {approval.targetId.slice(0, 8)}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                    Pending
                  </span>
                </div>
                <ApprovalDecisionButtons approvalRequestId={approval.id} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Decision history">
        {history.length === 0 ? (
          <EmptyState
            title="No decisions yet"
            description="Past guardian decisions will appear here with timestamps and tier snapshots."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {history.map((decision) => (
              <li key={decision.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    {decision.decision} · {decision.approvalRequest.targetType}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {decision.approvalRequest.athlete.name} · decided by {decision.decidedByUser.name}
                  </p>
                  {decision.tierAtDecision && (
                    <p className="text-xs text-muted-foreground">Tier at decision: {decision.tierAtDecision}</p>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {new Date(decision.createdAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}