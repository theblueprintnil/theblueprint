'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { decideApproval } from '@/lib/guardian/actions'

export function ApprovalDecisionButtons({ approvalRequestId }: { approvalRequestId: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function decide(decision: 'approved' | 'rejected' | 'revision_requested', note?: string) {
    setError(null)
    startTransition(async () => {
      const result = await decideApproval({ approvalRequestId, decision, note })
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => decide('approved')}
          className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          Approve
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => decide('rejected', 'Declined by guardian review')}
          className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink transition hover:bg-muted disabled:opacity-50"
        >
          Reject
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => decide('revision_requested', 'Changes requested by guardian')}
          className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink transition hover:bg-muted disabled:opacity-50"
        >
          Request changes
        </button>
      </div>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
    </div>
  )
}
