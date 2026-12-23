import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { refreshConnectStatus } from '@/lib/billing/connect'
import { withOrgContext } from '@/lib/db'
import { getSessionUser } from '@/lib/session'

import { ConnectOnboardingButton, RefreshConnectButton } from './connect-button'

export const metadata: Metadata = {
  title: 'Billing & payouts setup',
  description:
    'Connect your brand organization to Stripe so approved milestone payouts can be released.',
}

type OrgConnectRow = {
  id: string
  name: string
  stripeConnectAccountId: string | null
  connectOnboardingStatus: string
  connectPayoutsEnabled: boolean
  connectChargesEnabled: boolean
}

async function loadOrganizationConnect(
  userId: string,
  organizationId: string,
): Promise<OrgConnectRow | null> {
  return withOrgContext(userId, organizationId, async (tx) => {
    const db = tx as unknown as {
      organization: {
        findUnique: (args: Record<string, unknown>) => Promise<OrgConnectRow | null>
      }
    }
    return db.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        stripeConnectAccountId: true,
        connectOnboardingStatus: true,
        connectPayoutsEnabled: true,
        connectChargesEnabled: true,
      },
    })
  })
}

const STATUS_LABELS: Record<string, string> = {
  not_started: 'Not started',
  pending: 'Details pending',
  restricted: 'Action required',
  complete: 'Complete',
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ connect?: string }>
}) {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const orgId = user.currentOrganizationId
  if (!orgId) redirect('/app/dashboard')

  const params = await searchParams
  const returning = params.connect === 'return' || params.connect === 'refresh'
  if (returning) {
    try {
      await refreshConnectStatus(orgId, user.id)
    } catch (error) {
      console.warn('connect refresh failed', error)
    }
  }

  const organization = await loadOrganizationConnect(user.id, orgId)
  const status = organization?.connectOnboardingStatus ?? 'not_started'
  const connected = Boolean(organization?.stripeConnectAccountId)
  const payoutsEnabled = Boolean(organization?.connectPayoutsEnabled)
  const complete = status === 'complete'
  return (
    <div>
      <PageHeader
        title="Billing & payouts setup"
        description="Connect your organization to Stripe so approved milestone payouts can be released."
      />
      {returning && (
        <div className="mb-6 rounded-xl border border-border bg-brand-tint px-4 py-3 text-sm text-brand">
          Stripe onboarding returned you to this page. Your status below reflects the latest sync.
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Stripe Connect">
            <dl className="grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Status</dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  {STATUS_LABELS[status] ?? status}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  Payouts enabled
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  {payoutsEnabled ? 'Yes' : 'No'}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  Account id
                </dt>
                <dd className="mt-1 truncate text-sm font-semibold text-ink">
                  {organization?.stripeConnectAccountId ?? '—'}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-sm text-muted-foreground">
              {complete && payoutsEnabled
                ? 'Your account is fully onboarded. Approved milestone payouts can be released from the payouts queue.'
                : 'Complete Stripe onboarding to enable payouts. Finance can only release payouts once Stripe reports payouts as enabled.'}
            </p>
            <div className="mt-4 flex flex-wrap items-start gap-3">
              <ConnectOnboardingButton
                label={connected ? 'Continue Stripe onboarding' : 'Start Stripe onboarding'}
              />
              {connected && <RefreshConnectButton />}
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="How payouts work">
            <ol className="list-decimal space-y-2 pl-4 text-sm text-muted-foreground">
              <li>Connect your brand organization through Stripe Express onboarding.</li>
              <li>
                Request a payout against a deal milestone; a ledger entry records the request.
              </li>
              <li>Finance approves or rejects the payout — requesters cannot self-approve.</li>
              <li>Release sends the Stripe transfer with idempotent ledger entries.</li>
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}
