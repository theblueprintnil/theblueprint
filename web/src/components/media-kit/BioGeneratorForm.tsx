'use client'

import { useState, useTransition } from 'react'

import { generateAthleteMediaKitBio } from '@/lib/media-kit/actions'
import { cn } from '@/lib/cn'

export interface BioGeneratorFormProps {
  athlete: {
    name: string
    sport: string
    school: string
    bio: string | null
    followerCount: number
  }
}

export function BioGeneratorForm({ athlete }: BioGeneratorFormProps) {
  const [isPending, startTransition] = useTransition()
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [generated, setGenerated] = useState<{
    headline: string
    bio: string
    tags: string[]
  } | null>(null)

  function handleGenerate() {
    startTransition(async () => {
      const result = await generateAthleteMediaKitBio()
      if (result.ok && result.result) {
        setGenerated(result.result)
        setNotice({ tone: 'success', text: 'Media-kit copy generated and saved to your profile.' })
      } else {
        setNotice({ tone: 'error', text: result.error ?? 'Generation failed. Please try again.' })
      }
    })
  }

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5">
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Athlete bio generator
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Generate brand-safe, sponsor-ready media-kit copy from your athlete profile. Drafts
          replace the bio on your profile and are audit-logged.
        </p>
      </div>

      {notice ? (
        <p
          className={cn(
            'rounded-xl px-3 py-2 text-sm',
            notice.tone === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700',
          )}
        >
          {notice.text}
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-zinc-50 p-4 text-sm">
        <div>
          <dt className="text-zinc-500">Athlete</dt>
          <dd className="font-medium text-zinc-900">{athlete.name}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Sport</dt>
          <dd className="font-medium text-zinc-900">{athlete.sport}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">School</dt>
          <dd className="font-medium text-zinc-900">{athlete.school}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Followers</dt>
          <dd className="font-medium text-zinc-900">{athlete.followerCount.toLocaleString()}</dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={handleGenerate}
        disabled={isPending}
        className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? 'Generating...' : 'Generate media-kit bio'}
      </button>

      {generated ? (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-sm font-semibold text-zinc-900">{generated.headline}</p>
          <p className="text-sm leading-relaxed text-zinc-700">{generated.bio}</p>
          {generated.tags.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {generated.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 ring-1 ring-zinc-200"
                >
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : athlete.bio ? (
        <div className="rounded-xl border border-zinc-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Current bio
          </p>
          <p className="mt-1 text-sm leading-relaxed text-zinc-700">{athlete.bio}</p>
        </div>
      ) : null}
    </div>
  )
}
