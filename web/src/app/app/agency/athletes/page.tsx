import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { listRoster } from '@/lib/workspace/queries'

export const dynamic = 'force-dynamic'

export default async function AthletesPage() {
  const { org } = await requireWorkspace()
  const roster = await listRoster(org.id)
  const verified = roster.filter((athlete) => athlete.verificationStatus === 'VERIFIED')
  const supervised = roster.filter((athlete) => athlete.tier !== '18-24')
  const totalFollowers = roster.reduce((sum, athlete) => sum + athlete.followerCount, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Athlete roster"
        description="Athletes whose accounts belong to your workspace, with verification and age tier."
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard label="Athletes" value={String(roster.length)} />
        <DashboardStatCard label="Verified" value={String(verified.length)} />
        <DashboardStatCard label="Supervised" value={String(supervised.length)} hint="Under 18 or missing date of birth" />
        <DashboardStatCard label="Total followers" value={totalFollowers.toLocaleString('en-US')} />
      </div>

      <Card title="Roster">
        {roster.length === 0 ? (
          <EmptyState
            title="No athletes yet"
            description="Athletes who join your organization will appear here with their verification status and age tier."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {roster.map((athlete) => (
              <li
                key={athlete.id}
                className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-ink">{athlete.name}</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {athlete.sport} · {athlete.school}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                    {athlete.tier}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    {athlete.verificationStatus}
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
