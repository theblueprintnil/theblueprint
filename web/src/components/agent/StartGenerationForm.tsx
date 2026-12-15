'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { startAgentGeneration } from '@/lib/agent/actions'
import {
  POLICY_SNAPSHOT_ID,
  STUDIO_PLATFORMS,
  validateCampaignBriefInput,
} from '@/lib/agent/validation'
import { cn } from '@/lib/cn'

const INPUT_CLASS =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-brand/60 focus:ring-2 focus:ring-brand/20'

export interface StartGenerationAthlete {
  id: string
  name: string
  sport: string
  school: string
}

function splitEntries(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

export function StartGenerationForm({
  athletes,
  defaultAthleteId,
}: {
  athletes: StartGenerationAthlete[]
  defaultAthleteId: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [athleteId, setAthleteId] = useState(defaultAthleteId)
  const [brand, setBrand] = useState('')
  const [campaignTitle, setCampaignTitle] = useState('')
  const [contentGoal, setContentGoal] = useState('')
  const [platforms, setPlatforms] = useState<string[]>([STUDIO_PLATFORMS[0]])
  const [exclusivityTerms, setExclusivityTerms] = useState('')
  const [inspiration, setInspiration] = useState('')
  const [captionCount, setCaptionCount] = useState('3')
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const selectedAthlete = athletes.find((athlete) => athlete.id === athleteId) ?? athletes[0]

  function togglePlatform(platform: string) {
    setPlatforms((current) =>
      current.includes(platform)
        ? current.filter((item) => item !== platform)
        : [...current, platform],
    )
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const athlete = athletes.find((item) => item.id === athleteId)
    if (!athlete) {
      setNotice({ tone: 'error', text: 'Choose an athlete first.' })
      return
    }
    const parsedCaptionCount = Number.parseInt(captionCount, 10)
    const brief = {
      athleteName: athlete.name,
      sport: athlete.sport,
      school: athlete.school,
      brand,
      campaignTitle,
      contentGoal,
      platforms,
      exclusivityTerms: splitEntries(exclusivityTerms),
      inspiration: splitEntries(inspiration),
      policySnapshotId: POLICY_SNAPSHOT_ID,
      captionCount: Number.isNaN(parsedCaptionCount) ? undefined : parsedCaptionCount,
    }
    const invalid = validateCampaignBriefInput(brief)
    if (invalid) {
      setNotice({ tone: 'error', text: invalid })
      return
    }
    startTransition(async () => {
      const result = await startAgentGeneration({ athleteId: athlete.id, brief })
      if (result.ok) {
        setNotice({
          tone: 'success',
          text: 'Draft requested. The approval card appears below once the agent finishes.',
        })
        router.refresh()
      } else {
        setNotice({ tone: 'error', text: result.error })
      }
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5"
    >
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Request captions
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          The agent drafts compliance-checked captions, then pauses for your approval.
        </p>
      </div>

      {notice ? (
        <p
          className={cn(
            'rounded-xl px-3 py-2 text-sm',
            notice.tone === 'success'
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-red-50 text-red-700',
          )}
        >
          {notice.text}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Athlete</span>
          <select
            id="brief-athlete"
            name="brief-athlete"
            value={selectedAthlete?.id ?? ''}
            onChange={(event) => setAthleteId(event.target.value)}
            className={INPUT_CLASS}
          >
            {athletes.map((athlete) => (
              <option key={athlete.id} value={athlete.id}>
                {athlete.name} — {athlete.sport}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Brand</span>
          <input
            id="brief-brand"
            name="brief-brand"
            type="text"
            required
            minLength={2}
            maxLength={80}
            placeholder="Apex Nutrition"
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Campaign title</span>
          <input
            id="brief-campaign"
            name="brief-campaign"
            type="text"
            required
            minLength={2}
            maxLength={120}
            placeholder="Apex Electrolyte Launch"
            value={campaignTitle}
            onChange={(event) => setCampaignTitle(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Content goal</span>
          <textarea
            id="brief-goal"
            name="brief-goal"
            rows={3}
            required
            minLength={4}
            maxLength={2000}
            placeholder="Announce the partnership and drive awareness for the electrolyte lineup."
            value={contentGoal}
            onChange={(event) => setContentGoal(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <fieldset>
        <legend className="mb-1 block text-sm font-medium text-zinc-700">Platforms</legend>
        <div className="flex flex-wrap gap-2">
          {STUDIO_PLATFORMS.map((platform) => (
            <button
              key={platform}
              type="button"
              onClick={() => togglePlatform(platform)}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-medium transition',
                platforms.includes(platform)
                  ? 'border-brand/40 bg-brand-tint text-brand'
                  : 'border-zinc-300 bg-white text-zinc-600 hover:border-brand/40 hover:text-brand',
              )}
            >
              {platform}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">
            Exclusivity terms (optional)
          </span>
          <input
            id="brief-exclusivity"
            name="brief-exclusivity"
            type="text"
            placeholder="gatorade, powerade"
            value={exclusivityTerms}
            onChange={(event) => setExclusivityTerms(event.target.value)}
            className={INPUT_CLASS}
          />
          <span className="mt-1 block text-xs text-zinc-400">
            Comma-separated brands to check for conflicts.
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">
            Inspiration (optional)
          </span>
          <input
            id="brief-inspiration"
            name="brief-inspiration"
            type="text"
            placeholder="links or references, comma-separated"
            value={inspiration}
            onChange={(event) => setInspiration(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Caption count</span>
          <input
            id="brief-caption-count"
            name="brief-caption-count"
            type="number"
            min={1}
            max={6}
            value={captionCount}
            onChange={(event) => setCaptionCount(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Requesting…' : 'Request captions'}
        </button>
      </div>
    </form>
  )
}