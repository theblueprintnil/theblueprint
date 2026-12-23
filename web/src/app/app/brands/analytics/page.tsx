import type { Metadata } from 'next'
import Link from 'next/link'

import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { getMembershipRole } from '@/lib/organizations'
import { can } from '@/lib/permissions'
import {
  buildPerformanceAnalytics,
  loadDeliverableMetrics,
  loadPerformancePayouts,
} from '@/lib/performance/queries'
import type { DeliverableMetricRow, PerformanceAnalytics } from '@/lib/performance/queries'
import { getSessionUser } from '@/lib/session'

import { BreakdownTable } from './breakdown-table'
import { SubmissionsTable } from './submissions-table'

export const metadata: Metadata = {
  title: 'Performance tracking',
}

export const dynamic = 'force-dynamic'

const PAGE = {
  title: 'Performance tracking',
  description: 'What you paid, what was delivered, and how it performed.',
}

const BREAKDOWN_COLUMNS = ['Deals', 'Submitted', 'Verified', 'Views', 'Committed', 'Paid']

function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(cents / 100)
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

function UnavailableCard({ message }: { message: string }) {
  return (
    <div>
      <PageHeader title={PAGE.title} description="Reconcile spend against delivered and verified content." />
      <Card title="Performance tracking unavailable">
        <p className="text-sm text-muted-foreground">{message}</p>
      </Card>
    </div>
  )
}

export default async function BrandAnalyticsPage() {
  const user = await getSessionUser()
  if (!user) {
    return <UnavailableCard message="Sign in to view campaign performance." />
  }

  let analytics: PerformanceAnalytics | null = null
  let metrics: DeliverableMetricRow[] = []
  let notice: string | null = null
  try {
    const [metricRows, payouts] = await Promise.all([loadDeliverableMetrics(), loadPerformancePayouts()])
    metrics = metricRows
    analytics = buildPerformanceAnalytics(metricRows, payouts)
  } catch (err) {
    notice = err instanceof Error ? err.message : 'Performance tracking is unavailable.'
  }

  const membershipRole = user.currentOrganizationId
    ? await getMembershipRole(user.id, user.currentOrganizationId)
    : null
  const canSync = membershipRole ? can(membershipRole, 'sync_metrics') : false

  if (!analytics) {
    return <UnavailableCard message={notice ?? 'Performance tracking is unavailable.'} />
  }

  const money = (cents: number) => formatMoney(cents, analytics?.currency ?? 'usd')
  const athleteCount = analytics.byAthlete.length

  return (
    <div>
      <PageHeader title={PAGE.title} description={PAGE.description} />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard
          label="Committed spend"
          value={money(analytics.committedCents)}
          hint={`${athleteCount} athlete${athleteCount === 1 ? '' : 's'}`}
        />
        <DashboardStatCard label="Paid to date" value={money(analytics.paidCents)} hint="Net of fees" />
        <DashboardStatCard
          label="Deliverables submitted"
          value={String(analytics.submitted)}
          hint={`${analytics.synced} verified · ${analytics.pendingSync} pending · ${analytics.failedSync} failed`}
        />
        <DashboardStatCard
          label="Blended cost per 1k views"
          value={analytics.blendedCpmCents === null ? '—' : money(analytics.blendedCpmCents)}
          hint={`${formatCount(analytics.totalViews)} views`}
        />
      </div>

      {athleteCount === 0 ? (
        <Card title="No performance data yet" className="mt-8">
          <p className="text-sm text-muted-foreground">
            Analytics appear once deals have payouts or submitted deliverables.{' '}
            <Link href="/app/brands/deals" className="font-semibold text-brand hover:underline">
              Open a deal workspace
            </Link>{' '}
            to submit a post URL for an approved milestone.
          </p>
        </Card>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <Card title="By campaign">
            <BreakdownTable
              columns={['Campaign', ...BREAKDOWN_COLUMNS]}
              rows={analytics.byCampaign.map((row) => [
                row.title,
                row.deals,
                row.submitted,
                row.synced,
                formatCount(row.views),
                money(row.committedCents),
                money(row.paidCents),
              ])}
            />
          </Card>
          <Card title="By athlete">
            <BreakdownTable
              columns={['Athlete', ...BREAKDOWN_COLUMNS]}
              rows={analytics.byAthlete.map((row) => [
                row.athleteName,
                row.deals,
                row.submitted,
                row.synced,
                formatCount(row.views),
                money(row.committedCents),
                money(row.paidCents),
              ])}
            />
          </Card>
        </div>
      )}

      <Card
        title="Deliverable submissions"
        className="mt-8"
        action={
          <Link href="/app/brands/deals" className="text-sm font-semibold text-brand hover:underline">
            Deal workspaces
          </Link>
        }
      >
        <SubmissionsTable metrics={metrics} canSync={canSync} />
      </Card>
    </div>
  )
}
