'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { approvePayout, rejectPayout, releasePayout, requestPayout } from '@/lib/billing/payouts'

const INPUT_CLASS =
  'w-full rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white'

const BUTTON_CLASS =
  'rounded-full brand-gradient px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90 disabled:opacity-60'

const SECONDARY_CLASS =
  'rounded-full border border-border px-4 py-2 text-xs font-semibold text-ink transition hover:bg-muted disabled:opacity-60'

export type MilestoneOption = {
  id: string
  label: string
  dealTitle: string
  suggestedAmount: string
}

export function RequestPayoutForm({ milestones }: { milestones: MilestoneOption[] }) {
  const router = useRouter()
  const [milestoneId, setMilestoneId] = useState(milestones[0]?.id ?? '')
  const [payeeName, setPayeeName] = useState('')
  const [amount, setAmount] = useState(milestones[0]?.suggestedAmount ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function handleMilestoneChange(nextId: string) {
    setMilestoneId(nextId)
    const match = milestones.find((option) => option.id === nextId)
    if (match) setAmount(match.suggestedAmount)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const amountCents = Math.round(Number.parseFloat(amount) * 100)
    const result = await requestPayout({ milestoneId, payeeName, amountCents })
    setPending(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    setPayeeName('')
    router.refresh()
  }

  if (milestones.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No milestones are awaiting a payout request. Milestones become available once a deal has a
        milestone without an existing payout.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <select
        value={milestoneId}
        onChange={(event) => handleMilestoneChange(event.target.value)}
        aria-label="Deal milestone"
        className={INPUT_CLASS}
      >
        {milestones.map((option) => (
          <option key={option.id} value={option.id}>
            {option.dealTitle} — {option.label}
          </option>
        ))}
      </select>
      <input
        value={payeeName}
        onChange={(event) => setPayeeName(event.target.value)}
        placeholder="Payee name"
        aria-label="Payee name"
        className={INPUT_CLASS}
      />
      <input
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        placeholder="Amount (USD)"
        aria-label="Amount in USD"
        inputMode="decimal"
        className={INPUT_CLASS}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={pending} className={`w-full ${BUTTON_CLASS}`}>
        {pending ? 'Requesting…' : 'Request payout'}
      </button>
    </form>
  )
}

export function PayoutActions({ payoutId, status }: { payoutId: string; status: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<{ success: boolean; error?: string }>) {
    setPending(true)
    setError(null)
    const result = await action()
    setPending(false)
    if (!result.success) {
      setError(result.error ?? 'Action failed.')
      return
    }
    router.refresh()
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        {status === 'pending_signoff' && (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => approvePayout({ payoutId }))}
              className={BUTTON_CLASS}
            >
              Approve
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => rejectPayout({ payoutId }))}
              className={SECONDARY_CLASS}
            >
              Reject
            </button>
          </>
        )}
        {(status === 'approved' || status === 'failed') && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => releasePayout({ payoutId }))}
            className={BUTTON_CLASS}
          >
            {pending ? 'Releasing…' : 'Release'}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}