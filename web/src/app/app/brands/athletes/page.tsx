import type { Metadata } from 'next'

import { withOrgContext } from '@/lib/db'
import { AthleteAvatar } from '@/components/marketplace/athlete-avatar'
import { prismaAuth } from '@/lib/db'

export const metadata: Metadata = {
  title: 'Verified Athlete Directory',
  description: 'Search and filter verified NIL athletes by sport, school, audience size, and brand interests.',
}

interface AthleteDirectoryProps {
  searchParams: { sport?: string; minFollowers?: string; verified?: string }
}

async function getAthletes(
  orgId: string,
  userId: string,
  filters: { sport?: string; minFollowers?: number; verified?: boolean },
) {
  return withOrgContext(userId, orgId, async (tx) => {
    const where: Record<string, unknown> = {}
    if (filters.sport && filters.sport !== 'All Sports') {
      where.sport = filters.sport
    }
    if (filters.minFollowers !== undefined) {
      where.followerCount = { gte: filters.minFollowers }
    }
    if (filters.verified !== undefined) {
      where.verificationStatus = filters.verified ? 'VERIFIED' : 'UNVERIFIED'
    }

    const rows = await tx.athlete.findMany({
      where,
      orderBy: { followerCount: 'desc' },
      take: 50,
    })

    return rows.map((a) => {
      const row = a as { brandInterests?: unknown }
      return {
        id: a.id,
        name: a.name,
        sport: a.sport,
        school: a.school,
        bio: a.bio,
        avatarUrl: a.avatarUrl,
        followerCount: a.followerCount,
        verificationStatus: a.verificationStatus,
        brandInterests: Array.isArray(row.brandInterests) ? (row.brandInterests as string[]) : [],
      }
    })
  })
}

export default async function BrandAthleteDirectoryPage({
  searchParams,
}: AthleteDirectoryProps) {
  const sport = searchParams.sport ?? 'All Sports'
  const minFollowers = searchParams.minFollowers
    ? parseInt(searchParams.minFollowers, 10)
    : undefined
  const verified = searchParams.verified === 'true' ? true : searchParams.verified === 'false' ? false : undefined

  const { getSessionUser } = await import('@/lib/session')
  const user = await getSessionUser()

  let athletes: Array<{
    id: string
    name: string
    sport: string
    school: string
    bio: string | null
    avatarUrl: string | null
    followerCount: number
    verificationStatus: string
    brandInterests: string[]
  }> = []

  if (user?.currentOrganizationId) {
    athletes = await getAthletes(
      user.currentOrganizationId,
      user.id,
      { sport, minFollowers, verified },
    )
  }

  const SPORTS = [
    'All Sports',
    'Basketball',
    'Soccer',
    'Football',
    'Tennis',
    'Baseball',
    'Track & Field',
  ]

  return (
    <div className="hero-gradient">
      <section className="mx-auto max-w-7xl px-6 pb-16 pt-20">
        <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-tint px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" />
          Verified athlete directory
        </span>
        <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Discover verified athletes
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Search by sport, school, audience size, and brand interests. Every profile carries
          verification status so you know who you are talking to.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="relative flex-1">
            <svg
              viewBox="0 0 20 20"
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden
            >
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.5 13.5L17 17" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              defaultValue=""
              placeholder="Search by name, school, sport, or city…"
              aria-label="Search athletes"
              className="w-full rounded-full border border-border bg-white py-3 pl-11 pr-4 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <select
            defaultValue={sport}
            aria-label="Filter by sport"
            className="rounded-full border border-border bg-white px-5 py-3 text-sm font-medium text-ink outline-none transition focus:border-brand"
          >
            {SPORTS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            defaultValue={verified ? 'true' : verified === false ? 'false' : 'all'}
            aria-label="Filter by verification"
            className="rounded-full border border-border bg-white px-5 py-3 text-sm font-medium text-ink outline-none transition focus:border-brand"
          >
            <option value="all">All verification status</option>
            <option value="true">Verified only</option>
            <option value="false">Unverified</option>
          </select>
          {minFollowers !== undefined && (
            <select
              defaultValue={String(minFollowers)}
              aria-label="Filter by minimum followers"
              className="rounded-full border border-border bg-white px-5 py-3 text-sm font-medium text-ink outline-none transition focus:border-brand"
            >
              <option value="0">Any audience size</option>
              <option value="10000">10K+ followers</option>
              <option value="50000">50K+ followers</option>
              <option value="100000">100K+ followers</option>
            </select>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-20">
        <p className="text-sm text-muted-foreground">
          {athletes.length} athlete{athletes.length === 1 ? '' : 's'} found
        </p>
        {athletes.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-border bg-white/70 p-16 text-center">
            <h2 className="font-display text-lg font-bold text-ink">
              No athletes match your search
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Try a different sport or clear the search query.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {athletes.map((athlete) => (
              <article
                key={athlete.id}
                className="card-hover-lift flex flex-col rounded-2xl border border-border bg-white p-6"
              >
                <div className="flex items-start gap-4">
                  <AthleteAvatar
                    name={athlete.name}
                    hue={210}
                    className="h-14 w-14 rounded-2xl text-lg"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate font-display text-lg font-bold text-ink">
                        {athlete.name}
                      </h2>
                      {athlete.verificationStatus === 'VERIFIED' ? (
                        <VerificationBadge status="verified" />
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                          Pending
                        </span>
                      )}
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {athlete.sport} · {athlete.school}
                    </p>
                  </div>
                </div>
                {athlete.bio && (
                  <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                    {athlete.bio}
                  </p>
                )}
                <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-border/70 pt-4 text-center">
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Followers
                    </dt>
                    <dd className="mt-0.5 font-display text-sm font-extrabold text-ink">
                      {athlete.followerCount.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      School
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink truncate">
                      {athlete.school}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Status
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink">
                      {athlete.verificationStatus === 'VERIFIED' ? 'Verified' : 'Unverified'}
                    </dd>
                  </div>
                </dl>
                {athlete.brandInterests && athlete.brandInterests.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {athlete.brandInterests.slice(0, 3).map((interest) => (
                      <span
                        key={interest}
                        className="rounded-full bg-brand-tint px-2.5 py-1 text-[11px] font-semibold text-brand"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function VerificationBadge({ status }: { status: 'verified' | 'pending' }) {
  if (status === 'verified') {
    return (
      <span
        className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand text-white"
        title="Verified — identity and school enrollment confirmed"
      >
        <svg
          viewBox="0 0 12 12"
          className="h-2.5 w-2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden
        >
          <path
            d="M2.5 6.5l2.3 2.3 4.7-5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    )
  }
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
      Pending
    </span>
  )
}