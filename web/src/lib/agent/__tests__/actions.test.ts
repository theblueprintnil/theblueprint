import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  return {
    user: null as null | { id: string; name: string; email: string; currentOrganizationId: null },
    org: null as null | { id: string; name: string },
    role: null as null | string,
    existingAthlete: null as null | { id: string },
    tx: null as null | {
      athlete: { create: ReturnType<typeof vi.fn> }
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
  prismaAuth: {
    athlete: {
      findUnique: vi.fn(async () => h.existingAthlete),
    },
  },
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

import { createAthleteProfile } from '../actions'

describe('createAthleteProfile', () => {
  beforeEach(() => {
    h.user = null
    h.org = null
    h.role = null
    h.existingAthlete = null
    h.tx = null
    h.withOrgCalls = []
    h.revalidated = []
  })

  it('creates the athlete row and audit event inside the org context', async () => {
    h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: null }
    h.org = { id: 'org-1', name: 'Carter Athletics' }
    h.role = 'OWNER'
    h.tx = {
      athlete: { create: vi.fn(async () => ({ id: 'athlete-1' })) },
      auditLog: { create: vi.fn(async () => undefined) },
    }
    const result = await createAthleteProfile({
      name: ' Jordan Carter ',
      sport: 'Basketball',
      school: 'State University',
      dateOfBirth: '2006-04-12',
      bio: 'Point guard.',
    })
    expect(result).toEqual({ ok: true })
    expect(h.withOrgCalls).toEqual([{ userId: 'u1', organizationId: 'org-1' }])
    expect(h.tx!.athlete.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'u1',
          name: 'Jordan Carter',
          sport: 'Basketball',
          school: 'State University',
          bio: 'Point guard.',
        }),
      }),
    )
    const createArgs = h.tx!.athlete.create.mock.calls[0]![0] as { data: { dateOfBirth: Date } }
    expect(createArgs.data.dateOfBirth).toBeInstanceOf(Date)
    expect(h.tx!.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'ATHLETE_PROFILE_CREATED',
          entityType: 'Athlete',
          actorId: 'u1',
          organizationId: 'org-1',
        }),
      }),
    )
    expect(h.revalidated).toContain('/app/studio')
  })

  it('rejects a second profile for the same user', async () => {
    h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: null }
    h.org = { id: 'org-1', name: 'Carter Athletics' }
    h.role = 'OWNER'
    h.existingAthlete = { id: 'athlete-1' }
    const result = await createAthleteProfile({
      name: 'Jordan Carter',
      sport: 'Basketball',
      school: 'State University',
    })
    expect(result).toEqual({ ok: false, error: 'You already have an athlete profile.' })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('rejects invalid input before any write', async () => {
    h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: null }
    h.org = { id: 'org-1', name: 'Carter Athletics' }
    h.role = 'OWNER'
    const result = await createAthleteProfile({
      name: 'J',
      sport: 'Basketball',
      school: 'State University',
    })
    expect(result).toEqual({
      ok: false,
      error: 'Athlete name must be at least 2 characters.',
    })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('rejects a viewer role', async () => {
    h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: null }
    h.org = { id: 'org-1', name: 'Carter Athletics' }
    h.role = 'VIEWER'
    const result = await createAthleteProfile({
      name: 'Jordan Carter',
      sport: 'Basketball',
      school: 'State University',
    })
    expect(result).toEqual({
      ok: false,
      error: 'Your role cannot create an athlete profile.',
    })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('rejects anonymous callers', async () => {
    h.user = null
    const result = await createAthleteProfile({
      name: 'Jordan Carter',
      sport: 'Basketball',
      school: 'State University',
    })
    expect(result).toEqual({ ok: false, error: 'You must be signed in.' })
  })
})