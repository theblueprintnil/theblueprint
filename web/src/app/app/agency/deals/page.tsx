import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { listOrganizationDeals } from '@/lib/workspace/queries'
import { formatMoney, groupDealsByStage } from '@/lib/workspace/summary'

export const dynamic = 'force-dynamic'

export default async function AgencyDealsPage() {
  const { org } = await requireWorkspace()
  const deals = await listOrganizationDeals(org.id)
  const { groups, unmatched } = groupDealsByStage(deals)
  const totalValue = deals.reduce((sum, deal) => sum + Number(deal.amount), 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deal pipeline"
        description="Organization deals grouped by the deal-pipeline stage they currently sit in."
      />

      <div className="grid gap-5 sm:grid-cols-3">
        <DashboardStatCard label="Deals" value={String(deals.length)} />
        <DashboardStatCard label="Stages in use" value={String(groups.length)} />
        <DashboardStatCard label="Pipeline value" value={formatMoney(totalValue)} />
      </div>

      {deals.length === 0 ? (
        <Card title="Pipeline">
          <EmptyState
            title="No deals in the pipeline"
            description="Deals created in a brand workspace will appear here grouped by stage."
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {groups.map((group) => (
            <Card key={group.stage} title={`${group.label} (${group.deals.length})`}>
              <ul className="divide-y divide-border/70">
                {group.deals.map((deal) => (
                  <li
                    key={deal.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{deal.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {deal.athleteName} · {deal.brandName}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-ink">
                      {formatMoney(Number(deal.amount))}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          {unmatched.length > 0 ? (
            <Card title={`Unmapped stage (${unmatched.length})`}>
              <ul className="divide-y divide-border/70">
                {unmatched.map((deal) => (
                  <li key={deal.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <p className="truncate text-sm font-semibold text-ink">{deal.title}</p>
                    <span className="shrink-0 text-xs text-muted-foreground">{deal.stage}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  )
}
