'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { createDeal } from '@/lib/actions/deals'

const INPUT_CLASS =
  'w-full rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white'

export function NewDealForm() {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [brandName, setBrandName] = useState('')
  const [athleteName, setAthleteName] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await createDeal({
      title,
      brandName,
      athleteName,
      amount: Number(amount) || 0,
      milestones: [{ label: 'Contract signed' }],
    })
    setPending(false)
    if ('error' in result) {
      setError(result.error)
      return
    }
    router.push(`/app/brands/deals/${result.dealId}`)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Deal title"
        aria-label="Deal title"
        className={INPUT_CLASS}
      />
      <input
        value={brandName}
        onChange={(event) => setBrandName(event.target.value)}
        placeholder="Brand"
        aria-label="Brand"
        className={INPUT_CLASS}
      />
      <input
        value={athleteName}
        onChange={(event) => setAthleteName(event.target.value)}
        placeholder="Athlete"
        aria-label="Athlete"
        className={INPUT_CLASS}
      />
      <input
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        placeholder="Amount (USD)"
        aria-label="Amount"
        inputMode="decimal"
        className={INPUT_CLASS}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full brand-gradient px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? 'Creating…' : 'Create deal'}
      </button>
    </form>
  )
}
