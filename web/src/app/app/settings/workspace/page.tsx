import { redirect } from 'next/navigation'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { requireWorkspace } from '@/lib/workspace/context'
import { getWorkspaceOverview } from '@/lib/workspace/queries'
import { formatMoney } from '@/lib/workspace/summary'

export const dynamic = 'force-dynamic'

function formatDate(value: Date | null): string {
  return value ? new Date(value).toLocaleDateString() : '—'
}

export default async function WorkspaceSettingsPage() {
  const { org } = await requireWorkspace()
  const workspace = await getWorkspaceOverview(org.id)
  if (!workspace) redirect('/onboarding/workspace-type')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workspace settings"
        description="Tenant details, workspace type, and the automation gate settings in force for this organization."
      />

      <Card title="Organization">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Name
            </dt>
            <dd className="mt-1 text-sm text-ink">{workspace.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Slug
            </dt>
            <dd className="mt-1 text-sm text-ink">{workspace.slug}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Workspace type
            </dt>
            <dd className="mt-1 text-sm text-ink">{workspace.workspaceType}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Demo access ends
            </dt>
            <dd className="mt-1 text-sm text-ink">{formatDate(workspace.demoExpiresAt)}</dd>
          </div>
        </dl>
      </Card>

      <Card title="Automation gate">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Autonomy threshold
            </dt>
            <dd className="mt-1 text-sm text-ink">
              {formatMoney(workspace.autonomyThresholdMinorUnits / 100)} — agent runs at or above
              this value require human approval.
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Kill switch
            </dt>
            <dd className="mt-1 text-sm text-ink">
              {workspace.autonomyKillSwitch
                ? 'On — every run is routed to human approval.'
                : 'Off — the threshold decides.'}
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="Payouts">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Stripe Connect status
            </dt>
            <dd className="mt-1 text-sm text-ink">{workspace.connectOnboardingStatus}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Payouts enabled
            </dt>
            <dd className="mt-1 text-sm text-ink">{workspace.connectPayoutsEnabled ? 'Yes' : 'No'}</dd>
          </div>
        </dl>
      </Card>
    </div>
  )
}
