import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { listOpportunities } from '@/lib/workspace/queries'
import { formatMoney } from '@/lib/workspace/summary'

export const dynamic = 'force-dynamic'

export default async function OpportunitiesPage() {
  const { org } = await requireWorkspace()
  const opportunities = await listOpportunities(org.id)
  const open = opportunities.filter((item) => item.status === 'OPEN')
  const totalPayout = open.reduce((sum, item) => sum + item.payout, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities"
        description="Open brand opportunities available to your workspace, plus anything routed directly to your organization."
      />

      <div className="grid gap-5 sm:grid-cols-3">
        <DashboardStatCard label="Open" value={String(open.length)} />
        <DashboardStatCard label="Total listings" value={String(opportunities.length)} />
        <DashboardStatCard label="Open payout pool" value={formatMoney(totalPayout)} />
      </div>

      <Card title="Opportunity inbox">
        {opportunities.length === 0 ? (
          <EmptyState
            title="No opportunities yet"
            description="Brand opportunities routed to your organization, and open marketplace listings, will appear here."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {opportunities.map((item) => (
              <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-bold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {item.brandName} · {item.sport} · {item.location}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                    {item.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{item.description}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{formatMoney(item.payout)}</span>
                  <span>Deadline {item.deadline}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
