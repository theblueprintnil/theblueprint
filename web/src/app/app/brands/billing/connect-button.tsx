'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { refreshOwnConnectStatus, startConnectOnboarding } from '@/lib/billing/connect-actions'

export function ConnectOnboardingButton({ label }: { label: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setPending(true)
    setError(null)
    const result = await startConnectOnboarding()
    if (!result.success) {
      setPending(false)
      setError(result.error)
      return
    }
    window.location.assign(result.url)
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-full brand-gradient px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? 'Opening Stripe…' : label}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

export function RefreshConnectButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setPending(true)
    setError(null)
    const result = await refreshOwnConnectStatus()
    setPending(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    router.refresh()
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-ink transition hover:bg-muted disabled:opacity-60"
      >
        {pending ? 'Refreshing…' : 'Refresh status'}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}