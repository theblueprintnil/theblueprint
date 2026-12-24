import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  return {
    user: null as null | { id: string; name: string; email: string; currentOrganizationId: null },
    org: null as null | { id: string; name: string },
    role: null as null | string,
    current: null as null | { autonomyThresholdMinorUnits: number; autonomyKillSwitch: boolean },
    tx: null as null | {
      organization: {
        findFirst: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      auditLog: { create: ReturnType<typeof vi.fn> }
    },
    withOrgCalls: [] as Array<{ userId: string; organizationId: string }>,
    revalidated: [] as string[],
  }
})

vi.mock('@/lib/session', () => ({
  getSessionUser: vi.fn(async () => h.user),
}))

vi.mock('@/lib/organizations', () => ({
  getMembershipRole: vi.fn(async () => h.role),
  resolveActiveOrganization: vi.fn(async () => h.org),
}))

vi.mock('@/lib/db', () => ({
  prismaAuth: {},
  withOrgContext: vi.fn(
    async (
      userId: string,
      organizationId: string,
      fn: (tx: never) => Promise<unknown>,
    ): Promise<unknown> => {
      h.withOrgCalls.push({ userId, organizationId })
      return fn(h.tx as never)
    },
  ),
}))

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ get: vi.fn(() => undefined) })),
}))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn((path: string) => {
    h.revalidated.push(path)
  }),
}))

import { updateAutonomyThreshold } from '../autonomy'

function seed(role: string) {
  h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: null }
  h.org = { id: 'org-1', name: 'Carter Athletics' }
  h.role = role
  h.current = { autonomyThresholdMinorUnits: 25000, autonomyKillSwitch: false }
  h.tx = {
    organization: {
      findFirst: vi.fn(async () => h.current),
      update: vi.fn(async () => h.current),
    },
    auditLog: { create: vi.fn(async () => undefined) },
  }
}

describe('updateAutonomyThreshold', () => {
  beforeEach(() => {
    h.user = null
    h.org = null
    h.role = null
    h.current = null
    h.tx = null
    h.withOrgCalls = []
    h.revalidated = []
  })

  it('lets an ADMIN change the threshold and records the previous value', async () => {
    seed('ADMIN')
    const result = await updateAutonomyThreshold({ thresholdMinorUnits: 50000 })
    expect(result).toEqual({ ok: true, message: 'Autonomy threshold updated.' })
    expect(h.withOrgCalls).toEqual([{ userId: 'u1', organizationId: 'org-1' }])
    expect(h.tx!.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { autonomyThresholdMinorUnits: 50000, autonomyKillSwitch: false },
      }),
    )
    expect(h.tx!.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'AUTONOMY_THRESHOLD_CHANGED',
          entityType: 'Organization',
          entityId: 'org-1',
          actorId: 'u1',
          organizationId: 'org-1',
          details: JSON.stringify({
            previousThresholdMinorUnits: 25000,
            thresholdMinorUnits: 50000,
            previousKillSwitch: false,
            killSwitch: false,
          }),
        }),
      }),
    )
    expect(h.revalidated).toContain('/app/studio')
  })

  it('refuses a MEMBER without writing anything', async () => {
    seed('MEMBER')
    const result = await updateAutonomyThreshold({ thresholdMinorUnits: 0 })
    expect(result).toEqual({
      ok: false,
      error: 'Your role cannot change the autonomy threshold.',
    })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('lets an OWNER flip the kill switch', async () => {
    seed('OWNER')
    const result = await updateAutonomyThreshold({ thresholdMinorUnits: 25000, killSwitch: true })
    expect(result.ok).toBe(true)
    expect(h.tx!.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { autonomyThresholdMinorUnits: 25000, autonomyKillSwitch: true },
      }),
    )
  })

  it('rejects a non-integer or negative threshold before any write', async () => {
    seed('OWNER')
    const fractional = await updateAutonomyThreshold({ thresholdMinorUnits: 24999.5 })
    expect(fractional).toEqual({
      ok: false,
      error: 'Threshold must be a whole number of minor units.',
    })
    const negative = await updateAutonomyThreshold({ thresholdMinorUnits: -1 })
    expect(negative.ok).toBe(false)
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('rejects anonymous callers', async () => {
    h.user = null
    const result = await updateAutonomyThreshold({ thresholdMinorUnits: 25000 })
    expect(result).toEqual({ ok: false, error: 'You must be signed in.' })
  })
})
