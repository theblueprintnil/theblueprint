import { redirect } from 'next/navigation'
import { notFound } from 'next/navigation'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { getSessionUser } from '@/lib/session'
import { resolveActiveOrganization } from '@/lib/organizations'
import { loadAthleteConsents } from '@/lib/guardian/actions'
import { computeAgeTier } from '@/lib/guardian/tier'
import { cookies } from 'next/headers'
import { prismaAuth } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function GuardianAthletePage({ params }: { params: Promise<{ athleteId: string }> }) {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) redirect('/onboarding/workspace-type')

  const { athleteId } = await params
  const [links, athlete] = await Promise.all([
    loadAthleteConsents(athleteId),
    prismaAuth.athlete.findUnique({
      where: { id: athleteId },
      select: { id: true, name: true, sport: true, school: true, bio: true, dateOfBirth: true, verificationStatus: true },
    }),
  ])

  if (!athlete || links.length === 0) {
    notFound()
  }

  const tier = computeAgeTier(athlete.dateOfBirth ?? null)

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Athlete: ${athlete.name}`}
        description={`Guardian oversight for ${athlete.sport} at ${athlete.school}`}
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Card title="Athlete overview" className="lg:col-span-2">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand">
              {athlete.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-ink">{athlete.name}</p>
              <p className="text-sm text-muted-foreground">{athlete.sport} · {athlete.school}</p>
              <p className="text-xs text-muted-foreground">Age tier: <span className="font-semibold">{tier}</span></p>
            </div>
          </div>
          {athlete.bio && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bio</p>
              <p className="mt-1 text-sm text-muted-foreground">{athlete.bio}</p>
            </div>
          )}
        </Card>

        <Card title="Guardian links">
          {links.map((link) => (
            <div key={link.id} className="py-3 border-b border-border/70 last:border-0">
              <p className="text-sm font-semibold text-ink">{link.guardianUserId.slice(0, 8)}</p>
              <p className="text-xs text-muted-foreground">{link.relationship} · {link.verification}</p>
              <div className="mt-2 flex gap-2">
                {link.consents.map((c) => (
                  <span key={c.id} className="rounded-full bg-brand-tint px-2 py-0.5 text-[10px] font-semibold text-brand">
                    {c.scope}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </Card>

        <Card title="Consent records">
          {links.length === 0 ? (
            <EmptyState title="No consents" description="No guardian consent records on file." />
          ) : (
            <ul className="divide-y divide-border/70">
              {links.flatMap((l) => l.consents).map((c) => (
                <li key={c.id} className="py-3">
                  <p className="text-sm font-semibold text-ink">{c.scope}</p>
                  <p className="text-xs text-muted-foreground">Granted {new Date(c.grantedAt).toLocaleDateString()}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}