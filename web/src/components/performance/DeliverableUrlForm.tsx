'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { submitDeliverableUrl } from '@/lib/performance/actions'
import {
  DELIVERABLE_PLATFORMS,
  PLATFORM_LABELS,
  parseDeliverableUrl,
} from '@/lib/performance/validation'

const INPUT_CLASS =
  'rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white'

const BUTTON_CLASS =
  'rounded-full brand-gradient px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90 disabled:opacity-60'

export function DeliverableUrlForm({ milestoneId }: { milestoneId: string }) {
  const router = useRouter()
  const [platform, setPlatform] = useState<string>('INSTAGRAM')
  const [postUrl, setPostUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = parseDeliverableUrl(postUrl, platform)
    if (!checked.ok) {
      setError(checked.error)
      return
    }
    setPending(true)
    setError(null)
    const result = await submitDeliverableUrl({
      milestoneId,
      platform: checked.platform,
      postUrl: checked.url,
    })
    setPending(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    setPostUrl('')
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-wrap gap-2" aria-label="Submit deliverable post URL">
      <select
        value={platform}
        onChange={(event) => setPlatform(event.target.value)}
        aria-label="Platform"
        className={`${INPUT_CLASS} w-36`}
      >
        {DELIVERABLE_PLATFORMS.map((value) => (
          <option key={value} value={value}>
            {PLATFORM_LABELS[value]}
          </option>
        ))}
      </select>
      <input
        value={postUrl}
        onChange={(event) => setPostUrl(event.target.value)}
        placeholder="https:// public post URL"
        aria-label="Public post URL"
        inputMode="url"
        className={`${INPUT_CLASS} min-w-48 flex-1`}
      />
      <button type="submit" disabled={pending} className={BUTTON_CLASS}>
        {pending ? 'Submitting…' : 'Submit post URL'}
      </button>
      {error && <p className="w-full text-xs text-red-600">{error}</p>}
    </form>
  )
}
