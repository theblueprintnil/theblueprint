import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { loadLedgerEntries, loadPayouts } from '@/lib/billing/payouts'
import type { LedgerRow, PayoutRow } from '@/lib/billing/payouts'
import { withOrgContext } from '@/lib/db'
import { getSessionUser } from '@/lib/session'

import { PayoutActions, RequestPayoutForm } from './payout-forms'
import type { MilestoneOption } from './payout-forms'

type MilestoneRow = {
  id: string
  label: string
  deal: { title: string; amount: number }
}

type MilestoneQuery = {
  dealMilestone: {
    findMany: (args: Record<string, unknown>) => Promise<MilestoneRow[]>
  }
}

async function loadMilestoneOptions(userId: string, orgId: string): Promise<MilestoneOption[]> {
  const rows = await withOrgContext(userId, orgId, async (tx) => {
    const db = tx as unknown as MilestoneQuery
    return db.dealMilestone.findMany({
      where: { deal: { organizationId: orgId }, payout: { is: null } },
      include: { deal: true },
      orderBy: { createdAt: 'desc' },
      take: 25,
    })
  })
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    dealTitle: row.deal.title,
    suggestedAmount: row.deal.amount.toFixed(2),
  }))
}

function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(cents / 100)
}

const STATUS_STYLES: Record<string, string> = {
  pending_signoff: 'bg-amber-100 text-amber-700',
  approved: 'bg-brand-tint text-brand',
  rejected: 'bg-muted text-muted-foreground',
  processing: 'bg-sky-100 text-sky-700',
  paid: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
}

export default async function BrandPayoutsPage() {
  const user = await getSessionUser()
  const orgId = user?.currentOrganizationId ?? null

  let payouts: PayoutRow[] = []
  let ledger: LedgerRow[] = []
  let milestones: MilestoneOption[] = []

  if (user && orgId) {
    try {
      payouts = await loadPayouts()
      ledger = await loadLedgerEntries()
      milestones = await loadMilestoneOptions(user.id, orgId)
    } catch {
      payouts = []
      ledger = []
      milestones = []
    }
  }

  return (
    <div>
      <PageHeader
        title="Payouts"
        description="Request milestone-linked payouts, collect finance sign-off, and release transfers with a full ledger trail."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Payout queue">
            {payouts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payouts requested yet.</p>
            ) : (
              <ul className="space-y-3">
                {payouts.map((payout) => (
                  <li key={payout.id} className="rounded-xl border border-border bg-muted/20 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{payout.payeeName}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatMoney(payout.amountCents, payout.currency)}
                          {payout.feeCents > 0
                            ? ` (fee ${formatMoney(payout.feeCents, payout.currency)})`
                            : ''}{' '}
                          · Milestone {payout.milestoneId.slice(0, 8)}
                        </p>
                        {payout.failureReason && (
                          <p className="mt-1 text-xs text-red-600">{payout.failureReason}</p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            STATUS_STYLES[payout.status] ?? 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {payout.status.replace(/_/g, ' ')}
                        </span>
                        <PayoutActions payoutId={payout.id} status={payout.status} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Money-movement ledger">
            {ledger.length === 0 ? (
              <p className="text-sm text-muted-foreground">No ledger entries yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium">Direction</th>
                      <th className="py-2 pr-4 font-medium">Amount</th>
                      <th className="py-2 font-medium">Memo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((entry) => (
                      <tr key={entry.id} className="border-b border-border/60 last:border-0">
                        <td className="py-2 pr-4 text-ink">{entry.entryType.replace(/_/g, ' ')}</td>
                        <td className="py-2 pr-4 capitalize text-muted-foreground">
                          {entry.direction}
                        </td>
                        <td className="py-2 pr-4 text-ink">
                          {formatMoney(entry.amountCents, entry.currency)}
                        </td>
                        <td className="py-2 text-xs text-muted-foreground">{entry.memo ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Request payout">
            <RequestPayoutForm milestones={milestones} />
          </Card>
        </div>
      </div>
    </div>
  )
}