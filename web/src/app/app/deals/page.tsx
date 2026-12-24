import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { stageLabel } from '@/lib/deal-pipeline'
import type { DealStage } from '@/lib/types'
import { requireWorkspace } from '@/lib/workspace/context'
import { listOrganizationDeals } from '@/lib/workspace/queries'
import { formatMoney } from '@/lib/workspace/summary'

export const dynamic = 'force-dynamic'

export default async function DealsPage() {
  const { org } = await requireWorkspace()
  const deals = await listOrganizationDeals(org.id)
  const active = deals.filter((deal) => deal.status === 'ACTIVE')
  const totalValue = deals.reduce((sum, deal) => sum + Number(deal.amount), 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deals and contracts"
        description="Every deal your organization is party to, with stage and status from the deal pipeline."
      />

      <div className="grid gap-5 sm:grid-cols-3">
        <DashboardStatCard label="Deals" value={String(deals.length)} />
        <DashboardStatCard label="Active" value={String(active.length)} />
        <DashboardStatCard label="Total value" value={formatMoney(totalValue)} />
      </div>

      <Card title="All deals">
        {deals.length === 0 ? (
          <EmptyState
            title="No deals yet"
            description="Deals created in a brand workspace or routed to your organization will show up here."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {deals.map((deal) => (
              <li
                key={deal.id}
                className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-ink">{deal.title}</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {deal.athleteName} · {deal.brandName}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-ink">
                    {formatMoney(Number(deal.amount))}
                  </p>
                  <span className="mt-1 inline-block rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                    {stageLabel(deal.stage as DealStage)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
