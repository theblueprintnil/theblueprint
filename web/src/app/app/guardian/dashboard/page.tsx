import { redirect } from 'next/navigation'

import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { getSessionUser } from '@/lib/session'
import { resolveActiveOrganization } from '@/lib/organizations'
import { loadGuardianLinks, loadPendingApprovals } from '@/lib/guardian/actions'
import { cookies } from 'next/headers'

export const dynamic = 'force-dynamic'

export default async function GuardianDashboardPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) redirect('/onboarding/workspace-type')

  const [links, pendingApprovals] = await Promise.all([
    loadGuardianLinks(),
    loadPendingApprovals(),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guardian dashboard"
        description="Oversee your linked athlete(s) and approve or decline commercial actions."
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard label="Linked athletes" value={String(links.length)} />
        <DashboardStatCard label="Pending approvals" value={String(pendingApprovals.length)} />
        <DashboardStatCard label="Active guardians" value="1" hint="You" />
        <DashboardStatCard label="Decisions this month" value="0" hint="No activity" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Linked athletes" className="lg:col-span-2">
          {links.length === 0 ? (
            <EmptyState
              title="No linked athletes"
              description="Create a guardian link from the organization settings to begin overseeing an athlete."
            />
          ) : (
            <ul className="divide-y divide-border/70">
              {links.map((link) => (
                <li key={link.id} className="py-4 flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink truncate">Athlete {link.athleteId.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">
                      {link.relationship} · verified: {link.verification}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                      Active
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Pending approvals">
          {pendingApprovals.length === 0 ? (
            <EmptyState
              title="Approval queue empty"
              description="Guardian approval requests will appear here for your review."
            />
          ) : (
            <ul className="divide-y divide-border/70">
              {pendingApprovals.map((approval) => (
                <li key={approval.id} className="py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{approval.targetType}</p>
                      <p className="text-xs text-muted-foreground">Athlete {approval.athleteId.slice(0, 8)}</p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                      Pending
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
