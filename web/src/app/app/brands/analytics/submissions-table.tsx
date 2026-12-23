import Link from 'next/link'

import type { DeliverableMetricRow } from '@/lib/performance/queries'

import { DeliverableSyncButton } from './deliverable-sync-button'

const SYNC_STYLES: Record<string, string> = {
  SYNCED: 'bg-emerald-100 text-emerald-700',
  PENDING: 'bg-amber-100 text-amber-700',
  FAILED: 'bg-red-100 text-red-700',
}

const TH_CLASS = 'pb-3 pr-4 font-semibold'

function formatDate(value: Date | null): string {
  if (!value) return 'Never'
  return value.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function SubmissionsTable({
  metrics,
  canSync,
}: {
  metrics: DeliverableMetricRow[]
  canSync: boolean
}) {
  if (metrics.length === 0) {
    return <p className="text-sm text-muted-foreground">No deliverable URLs submitted yet.</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead>
          <tr className="border-b border-border/70 text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className={TH_CLASS}>
              Deal
            </th>
            <th scope="col" className={TH_CLASS}>
              Platform
            </th>
            <th scope="col" className={TH_CLASS}>
              Post
            </th>
            <th scope="col" className={TH_CLASS}>
              Views
            </th>
            <th scope="col" className={TH_CLASS}>
              Sync
            </th>
            <th scope="col" className={TH_CLASS}>
              Last synced
            </th>
            <th scope="col" className={TH_CLASS}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {metrics.map((row) => (
            <tr key={row.id} className="transition hover:bg-muted/20">
              <td className="py-3 pr-4">
                <Link
                  href={`/app/brands/deals/${row.milestone.deal.id}`}
                  className="font-semibold text-ink hover:underline"
                >
                  {row.milestone.deal.title}
                </Link>
                <p className="text-xs text-muted-foreground">{row.milestone.label}</p>
              </td>
              <td className="py-3 pr-4 text-muted-foreground">{row.platform}</td>
              <td className="py-3 pr-4">
                <a
                  href={row.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-brand hover:underline"
                >
                  View post
                </a>
              </td>
              <td className="py-3 pr-4 text-ink">{row.views.toLocaleString('en-US')}</td>
              <td className="py-3 pr-4">
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${SYNC_STYLES[row.syncStatus] ?? 'bg-muted text-muted-foreground'}`}
                >
                  {row.syncStatus.toLowerCase()}
                </span>
                {row.lastError && <p className="mt-1 text-xs text-red-600">{row.lastError}</p>}
              </td>
              <td className="py-3 pr-4 text-muted-foreground">{formatDate(row.lastSyncedAt)}</td>
              <td className="py-3 text-right">
                {canSync ? <DeliverableSyncButton submissionId={row.id} /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
