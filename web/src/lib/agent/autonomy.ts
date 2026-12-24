'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'

import { withOrgContext } from '@/lib/db'
import { getMembershipRole, resolveActiveOrganization } from '@/lib/organizations'
import { can } from '@/lib/permissions'
import { getSessionUser } from '@/lib/session'

import type { AgentActionState } from './types'

export interface AutonomyThresholdInput {
  thresholdMinorUnits: number
  killSwitch?: boolean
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

export async function updateAutonomyThreshold(
  input: AutonomyThresholdInput,
): Promise<AgentActionState> {
  try {
    const { user, org } = await requireAuthorizedUser()
    const role = await getMembershipRole(user.id, org.id)
    if (!role) return { ok: false, error: 'You are not a member of this organization.' }
    if (!can(role, 'manage_settings')) {
      return { ok: false, error: 'Your role cannot change the autonomy threshold.' }
    }
    if (!Number.isInteger(input.thresholdMinorUnits) || input.thresholdMinorUnits < 0) {
      return { ok: false, error: 'Threshold must be a whole number of minor units.' }
    }

    type ThresholdOutcome = { error: string } | { ok: true }
    const outcome = await withOrgContext<ThresholdOutcome>(user.id, org.id, async (tx) => {
      const current = await tx.organization.findFirst({
        where: { id: org.id },
        select: { autonomyThresholdMinorUnits: true, autonomyKillSwitch: true },
      })
      if (!current) return { error: 'Organization was not found.' }
      const killSwitch = input.killSwitch ?? current.autonomyKillSwitch
      await tx.organization.update({
        where: { id: org.id },
        data: {
          autonomyThresholdMinorUnits: input.thresholdMinorUnits,
          autonomyKillSwitch: killSwitch,
        },
      })
      await tx.auditLog.create({
        data: {
          action: 'AUTONOMY_THRESHOLD_CHANGED',
          entityType: 'Organization',
          entityId: org.id,
          actorId: user.id,
          organizationId: org.id,
          details: JSON.stringify({
            previousThresholdMinorUnits: current.autonomyThresholdMinorUnits,
            thresholdMinorUnits: input.thresholdMinorUnits,
            previousKillSwitch: current.autonomyKillSwitch,
            killSwitch,
          }),
        },
      })
      return { ok: true }
    })
    if ('error' in outcome) return { ok: false, error: outcome.error }

    revalidatePath('/app/studio')
    return { ok: true, message: 'Autonomy threshold updated.' }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Unexpected error.' }
  }
}
