import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { listCampaigns, listContentExecutions } from '@/lib/workspace/queries'
import { formatMoney } from '@/lib/workspace/summary'

export const dynamic = 'force-dynamic'

export default async function AgencyContentPage() {
  const { org } = await requireWorkspace()
  const [campaigns, executions] = await Promise.all([
    listCampaigns(org.id),
    listContentExecutions(org.id),
  ])
  const budget = campaigns.reduce((sum, campaign) => sum + campaign.budgetCents, 0)
  const awaitingApproval = executions.filter((row) => row.status === 'PENDING_APPROVAL')
  const published = executions.filter((row) => row.status === 'PUBLISHED')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content and campaigns"
        description="Campaign briefs and the latest agent-generated content for your organization."
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard label="Campaigns" value={String(campaigns.length)} />
        <DashboardStatCard label="Campaign budget" value={formatMoney(budget / 100)} />
        <DashboardStatCard label="Awaiting approval" value={String(awaitingApproval.length)} />
        <DashboardStatCard label="Published content" value={String(published.length)} />
      </div>

      <Card title="Campaigns">
        {campaigns.length === 0 ? (
          <EmptyState
            title="No campaigns yet"
            description="Campaigns created in the campaign brief builder will appear here."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {campaigns.map((campaign) => (
              <li
                key={campaign.id}
                className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-ink">
                    {campaign.title}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {campaign.objective} · {campaign._count.deliverables} deliverables ·{' '}
                    {campaign._count.deals} deals
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                    {campaign.status}
                  </span>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {formatMoney(campaign.budgetCents / 100)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Recent agent content">
        {executions.length === 0 ? (
          <EmptyState
            title="No content runs yet"
            description="Content generated in the studio will appear here with its approval status."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {executions.map((execution) => (
              <li
                key={execution.id}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {execution.athlete.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {new Date(execution.createdAt).toLocaleDateString()} ·{' '}
                    {execution.complianceScore !== null
                      ? `compliance ${Math.round(execution.complianceScore * 100)}%`
                      : 'not scored'}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                  {execution.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
