import Link from 'next/link'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { getSessionUser } from '@/lib/session'
import { resolveActiveOrganization } from '@/lib/organizations'
import { loadGuardianLinks } from '@/lib/guardian/actions'

export const dynamic = 'force-dynamic'

export default async function GuardianAthletesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) redirect('/onboarding/workspace-type')

  const links = await loadGuardianLinks()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Linked athletes"
        description="Athletes you have guardian oversight for. Open a record to review consent and tier."
      />

      <Card title="Guardianships">
        {links.length === 0 ? (
          <EmptyState
            title="No linked athletes"
            description="Create a guardian link from organization settings to begin overseeing an athlete."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {links.map((link) => (
              <li key={link.id} className="py-4">
                <Link
                  href={`/app/guardian/athletes/${link.athleteId}`}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">Athlete {link.athleteId.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">
                      {link.relationship} · verified: {link.verification}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-brand">View →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
