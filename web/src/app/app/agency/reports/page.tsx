import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { listDeliverableMetrics } from '@/lib/workspace/queries'
import { summarizeMetrics } from '@/lib/workspace/summary'

export const dynamic = 'force-dynamic'

export default async function ReportsPage() {
  const { org } = await requireWorkspace()
  const metrics = await listDeliverableMetrics(org.id)
  const totals = summarizeMetrics(metrics)
  const synced = metrics.filter((row) => row.syncStatus === 'SYNCED').length
  const byPlatform = new Map<string, number>()
  for (const row of metrics) {
    byPlatform.set(row.platform, (byPlatform.get(row.platform) ?? 0) + row.views)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports and analytics"
        description="Aggregate performance across submitted deliverable posts, grouped by platform."
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard label="Submissions" value={String(totals.submissions)} hint={`${synced} synced`} />
        <DashboardStatCard label="Views" value={totals.views.toLocaleString('en-US')} />
        <DashboardStatCard label="Reach" value={totals.reach.toLocaleString('en-US')} />
        <DashboardStatCard
          label="Engagement"
          value={(totals.likes + totals.comments + totals.shares).toLocaleString('en-US')}
          hint={`${totals.likes.toLocaleString('en-US')} likes · ${totals.comments.toLocaleString('en-US')} comments`}
        />
      </div>

      <Card title="Views by platform">
        {metrics.length === 0 ? (
          <EmptyState
            title="No performance data yet"
            description="Metrics collected from submitted deliverable posts will be summarized here."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {Array.from(byPlatform.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([platform, views]) => (
                <li
                  key={platform}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <span className="text-sm font-semibold text-ink">{platform}</span>
                  <span className="text-sm text-muted-foreground">
                    {views.toLocaleString('en-US')} views
                  </span>
                </li>
              ))}
          </ul>
        )}
      </Card>

      <Card title="Recent submissions">
        {metrics.length === 0 ? (
          <EmptyState
            title="No submissions yet"
            description="Deliverable URLs submitted from a deal workspace will be listed here."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {metrics.slice(0, 10).map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {row.milestone.deal.title} · {row.milestone.label}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.platform} · {row.views.toLocaleString('en-US')} views ·{' '}
                    {row.likes.toLocaleString('en-US')} likes
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                  {row.syncStatus}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
