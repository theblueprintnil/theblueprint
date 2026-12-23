'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { triggerMetricsSync } from '@/lib/performance/actions'

export function DeliverableSyncButton({
  submissionId,
  disabled,
}: {
  submissionId: string
  disabled?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setPending(true)
    setError(null)
    const result = await triggerMetricsSync(submissionId)
    setPending(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    router.refresh()
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending || disabled}
        onClick={() => void handleClick()}
        className="rounded-full border border-border bg-white px-3 py-1 text-xs font-semibold text-ink transition hover:border-brand/40 hover:text-brand disabled:opacity-60"
      >
        {pending ? 'Syncing…' : 'Sync now'}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
