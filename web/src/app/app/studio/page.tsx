import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { ApprovalCard } from '@/components/agent/ApprovalCard'
import { AthleteProfileForm } from '@/components/agent/AthleteProfileForm'
import { StartGenerationForm } from '@/components/agent/StartGenerationForm'
import { EmptyState } from '@/components/state'
import { getEntitlementSnapshot } from '@/lib/billing/entitlements'
import { listOrganizationAthletes, listPendingApprovals } from '@/lib/agent/queries'
import { hasStudioModule } from '@/lib/agent/studio-access'
import { resolveActiveOrganization } from '@/lib/organizations'
import { getSessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export default async function StudioPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) redirect('/onboarding/workspace-type')

  const [executions, athletes, snapshot] = await Promise.all([
    listPendingApprovals(user.id, org.id),
    listOrganizationAthletes(org.id),
    getEntitlementSnapshot(org.id),
  ])
  const studioEnabled = snapshot !== null && hasStudioModule(snapshot)
  const myAthlete = athletes.find((athlete) => athlete.userId === user.id) ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Content studio</h1>
          <p className="text-sm text-zinc-500">
            AI-generated content pauses here for compliance review and human approval before
            publishing.
          </p>
        </div>
      </div>

      {!studioEnabled ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Studio unavailable
          </h2>
          <p className="mt-2 text-sm text-zinc-600">Content studio is not enabled on your plan.</p>
        </div>
      ) : myAthlete ? (
        <StartGenerationForm
          athletes={athletes.map(({ id, name, sport, school }) => ({ id, name, sport, school }))}
          defaultAthleteId={myAthlete.id}
        />
      ) : (
        <AthleteProfileForm defaultName={user.name} />
      )}

      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Approval queue
        </h2>
        {executions.length === 0 ? (
          <EmptyState
            title="Approval queue empty"
            description="New caption drafts from the content agent will appear here for your review."
          />
        ) : (
          <div className="space-y-6">
            {executions.map((execution) => (
              <ApprovalCard key={execution.id} execution={execution} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
