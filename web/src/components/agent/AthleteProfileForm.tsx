'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { createAthleteProfile } from '@/lib/agent/actions'
import { validateAthleteProfileInput } from '@/lib/agent/validation'
import { cn } from '@/lib/cn'

const INPUT_CLASS =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-brand/60 focus:ring-2 focus:ring-brand/20'

export function AthleteProfileForm({ defaultName }: { defaultName: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [name, setName] = useState(defaultName)
  const [sport, setSport] = useState('')
  const [school, setSchool] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [bio, setBio] = useState('')
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = {
      name,
      sport,
      school,
      dateOfBirth: dateOfBirth || null,
      bio: bio || null,
    }
    const invalid = validateAthleteProfileInput(input)
    if (invalid) {
      setNotice({ tone: 'error', text: invalid })
      return
    }
    startTransition(async () => {
      const result = await createAthleteProfile(input)
      if (result.ok) {
        setNotice({
          tone: 'success',
          text: 'Athlete profile created. You can request a generation below.',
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
          Athlete profile
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          The content agent drafts for one athlete per member. Create your profile to start
          requesting captions.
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
          <span className="mb-1 block text-sm font-medium text-zinc-700">Name</span>
          <input
            id="athlete-name"
            name="athlete-name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Sport</span>
          <input
            id="athlete-sport"
            name="athlete-sport"
            type="text"
            required
            minLength={2}
            maxLength={60}
            placeholder="Basketball"
            value={sport}
            onChange={(event) => setSport(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">School</span>
          <input
            id="athlete-school"
            name="athlete-school"
            type="text"
            required
            minLength={2}
            maxLength={80}
            placeholder="State University"
            value={school}
            onChange={(event) => setSchool(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">
            Date of birth (optional)
          </span>
          <input
            id="athlete-dob"
            name="athlete-dob"
            type="date"
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-zinc-700">Bio (optional)</span>
        <textarea
          id="athlete-bio"
          name="athlete-bio"
          rows={3}
          maxLength={500}
          placeholder="A short brand-safe bio the agent can draw from."
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          className={INPUT_CLASS}
        />
      </label>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Saving…' : 'Create profile'}
        </button>
      </div>
    </form>
  )
}