import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { getTeamData } from '@/lib/workspace/queries'

export const dynamic = 'force-dynamic'

export default async function TeamSettingsPage() {
  const { org } = await requireWorkspace()
  const { members, invitations, entitlement } = await getTeamData(org.id)
  const seatsLimit = entitlement?.seatsLimit ?? members.length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team settings"
        description="Members of this workspace, their roles, and any open invitations."
      />

      <div className="grid gap-5 sm:grid-cols-3">
        <DashboardStatCard label="Members" value={String(members.length)} />
        <DashboardStatCard
          label="Seats"
          value={`${members.length} / ${seatsLimit}`}
          hint={entitlement ? `Plan ${entitlement.plan}` : 'No entitlement row'}
        />
        <DashboardStatCard label="Pending invitations" value={String(invitations.length)} />
      </div>

      <Card title="Members">
        {members.length === 0 ? (
          <EmptyState
            title="No members"
            description="Invite teammates to collaborate in this workspace."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {members.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-ink">
                    {member.user.name}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {member.user.email}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                    {member.role}
                  </span>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Joined {new Date(member.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Pending invitations">
        {invitations.length === 0 ? (
          <EmptyState
            title="No pending invitations"
            description="Open invitations to join this workspace will be listed here."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {invitations.map((invitation) => (
              <li
                key={invitation.id}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{invitation.email}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Expires {new Date(invitation.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                  {invitation.role}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
