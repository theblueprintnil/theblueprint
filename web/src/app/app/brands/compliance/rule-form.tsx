'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { createComplianceRule } from '@/lib/actions/deals'

const INPUT_CLASS =
  'w-full rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white'

export function RuleForm() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [scope, setScope] = useState<'campaign' | 'deal' | 'content'>('deal')
  const [requiresDisclosure, setRequiresDisclosure] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await createComplianceRule({ code, label, scope, requiresDisclosure })
    setPending(false)
    if ('error' in result) {
      setError(result.error)
      return
    }
    setCode('')
    setLabel('')
    setRequiresDisclosure(false)
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder="Rule code (e.g. FTC_DISCLOSURE)"
        aria-label="Rule code"
        className={INPUT_CLASS}
      />
      <input
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        placeholder="Rule label"
        aria-label="Rule label"
        className={INPUT_CLASS}
      />
      <select
        value={scope}
        onChange={(event) => setScope(event.target.value as 'campaign' | 'deal' | 'content')}
        aria-label="Rule scope"
        className={INPUT_CLASS}
      >
        <option value="campaign">Campaign</option>
        <option value="deal">Deal</option>
        <option value="content">Content</option>
      </select>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input
          type="checkbox"
          checked={requiresDisclosure}
          onChange={(event) => setRequiresDisclosure(event.target.checked)}
        />
        Requires disclosure
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full brand-gradient px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? 'Saving…' : 'Add rule'}
      </button>
    </form>
  )
}
