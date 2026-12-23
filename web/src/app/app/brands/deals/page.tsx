import type { Metadata } from 'next'
import Link from 'next/link'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { withOrgContext } from '@/lib/db'
import { stageLabel } from '@/lib/deal-pipeline'
import { getSessionUser } from '@/lib/session'
import type { DealStage } from '@/lib/types'

import { NewDealForm } from './new-deal-form'

export const metadata: Metadata = { title: 'Deal workspace' }

type DealListRow = {
  id: string
  title: string
  brandName: string
  athleteName: string
  amount: number
  stage: string
  status: string
  updatedAt: Date
}

async function getDeals(userId: string, orgId: string): Promise<DealListRow[]> {
  return withOrgContext(userId, orgId, async (tx) => {
    const db = tx as unknown as {
      deal: {
        findMany: (args: {
          where: { organizationId: string }
          orderBy: { updatedAt: 'desc' }
          take: number
        }) => Promise<DealListRow[]>
      }
    }
    return db.deal.findMany({
      where: { organizationId: orgId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    })
  })
}

export default async function BrandDealsPage() {
  const user = await getSessionUser()
  const deals = user?.currentOrganizationId
    ? await getDeals(user.id, user.currentOrganizationId)
    : []

  return (
    <div>
      <PageHeader
        title="Deal workspace"
        description="Negotiate, contract, and approve deliverables in one audited workspace per deal."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {deals.length === 0 ? (
            <Card title="No deals yet">
              <p className="text-sm text-muted-foreground">
                Create a deal to open a workspace with messaging, contracts, milestones, and
                human-in-the-loop approvals.
              </p>
            </Card>
          ) : (
            deals.map((deal) => (
              <Link
                key={deal.id}
                href={`/app/brands/deals/${deal.id}`}
                className="block rounded-2xl border border-border bg-white p-5 transition hover:border-brand/40"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-bold text-ink">
                      {deal.title}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">
                      {deal.athleteName} · {deal.brandName}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                    {stageLabel(deal.stage as DealStage)}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>${Number(deal.amount).toLocaleString('en-US')}</span>
                  <span>{deal.status}</span>
                </div>
              </Link>
            ))
          )}
        </div>
        <div>
          <Card title="New deal">
            <NewDealForm />
          </Card>
        </div>
      </div>
    </div>
  )
}
