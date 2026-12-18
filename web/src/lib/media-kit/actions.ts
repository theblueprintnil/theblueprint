'use server'

import { cookies } from 'next/headers'

import { generateMediaKitBio, type MediaKitBioOutput } from '@/lib/ai'
import { toSafeError } from '@/lib/ai/errors'
import { getEntitlementSnapshot } from '@/lib/billing/entitlements'
import { prismaAuth, withOrgContext } from '@/lib/db'
import { resolveActiveOrganization } from '@/lib/organizations'
import { getSessionUser } from '@/lib/session'

import { decideMediaKitAccess } from './access'

export interface MediaKitActionState {
  ok: boolean
  error?: string
  result?: MediaKitBioOutput
}

async function requireAuthorizedUser() {
  const user = await getSessionUser()
  if (!user) throw new Error('You must be signed in.')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) throw new Error('No active organization. Finish onboarding first.')
  return { user, org }
}

export async function generateAthleteMediaKitBio(): Promise<MediaKitActionState> {
  try {
    const { user, org } = await requireAuthorizedUser()

    const snapshot = await getEntitlementSnapshot(org.id)
    if (!snapshot) {
      return { ok: false, error: 'Organization entitlement not found.' }
    }
    const access = decideMediaKitAccess(snapshot)
    if (!access.allowed) {
      return { ok: false, error: access.reason ?? 'Media kit is not available.' }
    }

    const athlete = await prismaAuth.athlete.findUnique({
      where: { userId: user.id },
      select: { id: true, name: true, sport: true, school: true, bio: true, followerCount: true },
    })
    if (!athlete) {
      return {
        ok: false,
        error: 'Create your athlete profile before generating media-kit copy.',
      }
    }

    const run = await generateMediaKitBio(
      { userId: user.id, organizationId: org.id },
      {
        athleteName: athlete.name,
        sport: athlete.sport,
        school: athlete.school,
        followerCount: athlete.followerCount,
        bio: athlete.bio ?? '',
      },
    )

    await withOrgContext(user.id, org.id, async (tx) => {
      await tx.athlete.update({
        where: { id: athlete.id },
        data: { bio: run.output.bio },
      })
      await tx.auditLog.create({
        data: {
          action: 'MEDIA_KIT_BIO_GENERATED',
          entityType: 'Athlete',
          entityId: athlete.id,
          actorId: user.id,
          organizationId: org.id,
          details: JSON.stringify({
            runId: run.runId,
            model: run.model,
            promptTemplateVersion: run.promptTemplateVersion,
          }),
        },
      })
    })

    return { ok: true, result: run.output }
  } catch (error) {
    const safe = toSafeError(error)
    return { ok: false, error: safe.message }
  }
}
