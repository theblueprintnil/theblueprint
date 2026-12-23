import { redirect } from 'next/navigation'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { getSessionUser } from '@/lib/session'
import { resolveActiveOrganization } from '@/lib/organizations'
import { loadGuardianLinks } from '@/lib/guardian/actions'
import { cookies } from 'next/headers'

export const dynamic = 'force-dynamic'

export default async function GuardianDocumentsPage() {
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
        title="Guardian documents"
        description="Review consent records, agreements, and contract versions for linked athlete(s)."
      />

      <Card title="Consent & agreement records">
        {links.length === 0 ? (
          <EmptyState
            title="No guardian links"
            description="Create a guardian link to access consent and agreement records."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {links.map((link) => (
              <li key={link.id} className="py-4">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">Guardian {link.guardianUserId.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">{link.relationship}</p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    Active
                  </span>
                </div>
                <div className="flex gap-2">
                  {link.consents.map((c) => (
                    <div key={c.id} className="flex items-center gap-2">
                      <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[10px] font-semibold text-brand">
                        {c.scope}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(c.grantedAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Contract versions">
        <EmptyState
          title="No contract versions"
          description="Contract versions requiring guardian review will appear here."
        />
      </Card>
    </div>
  )
}