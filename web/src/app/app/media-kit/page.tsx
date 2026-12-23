import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { BioGeneratorForm } from '@/components/media-kit/BioGeneratorForm'
import { EmptyState } from '@/components/state'
import { getEntitlementSnapshot } from '@/lib/billing/entitlements'
import { decideMediaKitAccess } from '@/lib/media-kit/access'
import { prismaAuth } from '@/lib/db'
import { resolveActiveOrganization } from '@/lib/organizations'
import { getSessionUser } from '@/lib/session'
import { cn } from '@/lib/cn'

export const dynamic = 'force-dynamic'

export default async function MediaKitPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) redirect('/onboarding/workspace-type')

  const snapshot = await getEntitlementSnapshot(org.id)
  const access = snapshot ? decideMediaKitAccess(snapshot) : { allowed: false, reason: null }

  const athlete = access.allowed
    ? await prismaAuth.athlete.findUnique({
        where: { userId: user.id },
        select: {
          id: true,
          name: true,
          sport: true,
          school: true,
          bio: true,
          followerCount: true,
          verificationStatus: true,
          avatarUrl: true,
        },
      })
    : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Media kit</h1>
          <p className="text-sm text-zinc-500">
            Sponsor-ready athlete copy and shareable brand assets, generated from your verified
            profile.
          </p>
        </div>
        {snapshot ? (
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-600">
            {snapshot.plan} plan · {snapshot.status}
          </span>
        ) : null}
      </div>
      {!access.allowed ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Media kit unavailable
          </h2>
          <p className="mt-2 text-sm text-zinc-600">
            {access.reason ??
              'Media kit requires an active paid subscription. Upgrade from the demo to continue.'}
          </p>
        </div>
      ) : !athlete ? (
        <EmptyState
          title="Athlete profile required"
          description="Create your athlete profile in the content studio first — the media kit builds directly from it."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <BioGeneratorForm
            athlete={{
              name: athlete.name,
              sport: athlete.sport,
              school: athlete.school,
              bio: athlete.bio,
              followerCount: athlete.followerCount,
            }}
          />

          <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
                Brand assets
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                What sponsors see when they open your shared media kit.
              </p>
            </div>

            <div className="flex items-center gap-4 rounded-xl bg-zinc-50 p-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-tint text-sm font-bold uppercase text-brand">
                {athlete.name.slice(0, 2)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-900">{athlete.name}</p>
                <p className="truncate text-sm text-zinc-500">
                  {athlete.sport} · {athlete.school}
                </p>
              </div>
              <span
                className={cn(
                  'ml-auto shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
                  athlete.verificationStatus === 'VERIFIED'
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
                )}
              >
                {athlete.verificationStatus === 'VERIFIED' ? 'Verified' : 'Pending review'}
              </span>
            </div>

            <dl className="grid grid-cols-3 gap-4 rounded-xl bg-zinc-50 p-4 text-center">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Followers
                </dt>
                <dd className="mt-1 text-lg font-semibold text-zinc-900">
                  {athlete.followerCount.toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Sport
                </dt>
                <dd className="mt-1 text-lg font-semibold text-zinc-900">{athlete.sport}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  AI credits
                </dt>
                <dd className="mt-1 text-lg font-semibold text-zinc-900">
                  {snapshot
                    ? Math.max(snapshot.aiCreditsMonthly - snapshot.aiCreditsUsed, 0)
                    : 0}
                </dd>
              </div>
            </dl>

            <div className="rounded-xl border border-dashed border-zinc-300 p-4">
              <p className="text-sm font-medium text-zinc-700">Share links</p>
              <p className="mt-1 text-sm text-zinc-500">
                Expiring, revocable public media-kit links arrive with the brand module rollout.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

