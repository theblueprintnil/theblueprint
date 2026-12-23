import { redirect } from 'next/navigation'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { getSessionUser } from '@/lib/session'
import { resolveActiveOrganization } from '@/lib/organizations'
import { loadGuardianLinks } from '@/lib/guardian/actions'
import { cookies } from 'next/headers'

export const dynamic = 'force-dynamic'

export default async function GuardianConsentPage() {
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
        title="Consent & permissions"
        description="Manage guardian consent scopes and visibility for linked athlete(s)."
      />

      <Card title="Guardian consent records">
        {links.length === 0 ? (
          <EmptyState
            title="No guardian links"
            description="Create a guardian link to begin managing consent scopes."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {links.map((link) => (
              <li key={link.id} className="py-4">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">Guardian {link.guardianUserId.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">{link.relationship} · Athlete {link.athleteId.slice(0, 8)}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    link.revokedAt ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {link.revokedAt ? 'Revoked' : 'Active'}
                  </span>
                </div>
                <div className="flex gap-2">
                  {link.consents.map((c) => (
                    <span key={c.id} className="rounded-full bg-brand-tint px-2.5 py-1 text-[11px] font-semibold text-brand">
                      {c.scope}
                    </span>
                  ))}
                  {link.consents.length === 0 && (
                    <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                      No consents
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Consent scopes">
        <p className="text-sm text-muted-foreground">
          Available scopes: <code className="text-brand">deal_approval</code>,{' '}
          <code className="text-brand">contract_review</code>,{' '}
          <code className="text-brand">media_kit_sharing</code>,{' '}
          <code className="text-brand">content_publish</code>,{' '}
          <code className="text-brand">opportunity_review</code>.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Consent records are append-only: they cannot be edited or deleted after creation,
          providing an immutable audit trail for compliance review.
        </p>
      </Card>
    </div>
  )
}