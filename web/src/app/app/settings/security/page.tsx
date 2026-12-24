import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { listRecentAuditEvents } from '@/lib/workspace/queries'

export const dynamic = 'force-dynamic'

export default async function SecuritySettingsPage() {
  const { user, org } = await requireWorkspace()
  const events = await listRecentAuditEvents(org.id)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security"
        description="Your account identity, workspace role, and the most recent audited activity in this organization."
      />

      <Card title="Account">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Signed in as
            </dt>
            <dd className="mt-1 text-sm text-ink">{user.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Email
            </dt>
            <dd className="mt-1 text-sm text-ink">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Workspace
            </dt>
            <dd className="mt-1 text-sm text-ink">{org.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Role
            </dt>
            <dd className="mt-1 text-sm text-ink">{org.role}</dd>
          </div>
        </dl>
      </Card>

      <Card title="Recent audit activity">
        {events.length === 0 ? (
          <EmptyState
            title="No audit events yet"
            description="Mutations in this workspace will be recorded here with the action, entity, and timestamp."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {events.map((event) => (
              <li
                key={event.id}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{event.action}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {event.entityType} · {event.entityId.slice(0, 8)}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {new Date(event.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
