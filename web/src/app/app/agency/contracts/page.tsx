import { Card, DashboardStatCard, PageHeader } from '@/components/dashboard/dashboard-ui'
import { EmptyState } from '@/components/state'
import { requireWorkspace } from '@/lib/workspace/context'
import { listContracts } from '@/lib/workspace/queries'

export const dynamic = 'force-dynamic'

export default async function ContractsPage() {
  const { org } = await requireWorkspace()
  const contracts = await listContracts(org.id)
  const reviewed = contracts.filter((contract) => contract.reviewedAt !== null)
  const dealCount = new Set(contracts.map((contract) => contract.deal.id)).size

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contracts and documents"
        description="Contract vault across your organization's deals, with version and review state."
      />

      <div className="grid gap-5 sm:grid-cols-3">
        <DashboardStatCard label="Contract versions" value={String(contracts.length)} />
        <DashboardStatCard label="Deals covered" value={String(dealCount)} />
        <DashboardStatCard
          label="Awaiting review"
          value={String(contracts.length - reviewed.length)}
        />
      </div>

      <Card title="Contract vault">
        {contracts.length === 0 ? (
          <EmptyState
            title="Vault is empty"
            description="Contract versions saved in a deal workspace will be listed here."
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {contracts.map((contract) => (
              <li
                key={contract.id}
                className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-ink">
                    {contract.title}{' '}
                    <span className="text-sm font-semibold text-muted-foreground">
                      v{contract.version}
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {contract.deal.title} · {contract.deal.brandName}
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs text-muted-foreground">
                  <span className="rounded-full bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                    {contract.status}
                  </span>
                  <p className="mt-2">
                    {contract.reviewedAt
                      ? `Reviewed ${new Date(contract.reviewedAt).toLocaleDateString()}`
                      : 'Not reviewed'}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
