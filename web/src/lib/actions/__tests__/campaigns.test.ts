import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  return {
    user: null as null | {
      id: string
      name: string
      email: string
      currentOrganizationId: string | null
    },
    role: null as null | string,
    tx: null as null | {
      campaign: { create: ReturnType<typeof vi.fn> }
      campaignDeliverable: { createMany: ReturnType<typeof vi.fn> }
    },
    auditCreate: null as null | ReturnType<typeof vi.fn>,
    withOrgCalls: [] as Array<{ userId: string; organizationId: string }>,
  }
})

vi.mock('@/lib/session', () => ({
  getSessionUser: vi.fn(async () => h.user),
}))

vi.mock('@/lib/organizations', () => ({
  getMembershipRole: vi.fn(async () => h.role),
  resolveActiveOrganization: vi.fn(async () => null),
}))

vi.mock('@/lib/db', () => ({
  prismaAuth: {
    auditLog: {
      create: (...args: unknown[]) => h.auditCreate!(...args),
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

import { createCampaign } from '../campaigns'

const baseInput = {
  title: 'Fall Hydration Ambassador',
  objective: 'awareness' as const,
  description: 'Promote the fall line on campus.',
  status: 'draft' as const,
  budgetCents: 800000,
  startDate: '2026-09-01',
  endDate: '2026-09-30',
  complianceTags: ['FTC_DISCLOSURE', 'PARENT_APPROVAL'],
  deliverables: [
    { type: 'Instagram post', quantity: 2, dueDate: '2026-09-10', description: null },
  ],
}

describe('createCampaign', () => {
  beforeEach(() => {
    h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: 'org-1' }
    h.role = 'OWNER'
    h.tx = {
      campaign: { create: vi.fn(async () => ({ id: 'cmp-1' })) },
      campaignDeliverable: { createMany: vi.fn(async () => ({ count: 1 })) },
    }
    h.auditCreate = vi.fn(async () => ({}))
    h.withOrgCalls = []
  })

  it('creates the campaign and deliverables within the org context', async () => {
    const result = await createCampaign(baseInput)

    expect(result).toEqual({ success: true, campaignId: 'cmp-1' })
    expect(h.withOrgCalls).toEqual([{ userId: 'u1', organizationId: 'org-1' }])

    const createArgs = h.tx!.campaign.create.mock.calls[0][0]
    expect(createArgs.data).toMatchObject({
      title: 'Fall Hydration Ambassador',
      objective: 'awareness',
      status: 'draft',
      budgetCents: 800000,
      organizationId: 'org-1',
      createdBy: 'u1',
      complianceTags: ['FTC_DISCLOSURE', 'PARENT_APPROVAL'],
    })
    expect(createArgs.data.startDate).toBeInstanceOf(Date)

    const deliverableArgs = h.tx!.campaignDeliverable.createMany.mock.calls[0][0]
    expect(deliverableArgs.data).toHaveLength(1)
    expect(deliverableArgs.data[0]).toMatchObject({
      campaignId: 'cmp-1',
      type: 'Instagram post',
      quantity: 2,
    })
  })

  it('writes a draft audit event and a published audit event correctly', async () => {
    await createCampaign(baseInput)
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'campaign.draft.created',
          entityType: 'campaign',
          entityId: 'cmp-1',
          organizationId: 'org-1',
          actorId: 'u1',
        }),
      }),
    )

    h.auditCreate!.mockClear()
    await createCampaign({ ...baseInput, status: 'published' })
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'campaign.published' }),
      }),
    )
  })

  it('rejects unauthenticated callers', async () => {
    h.user = null
    const result = await createCampaign(baseInput)
    expect(result).toEqual({ error: 'Unauthenticated' })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('rejects callers without an allowed role', async () => {
    h.role = 'VIEWER'
    const result = await createCampaign(baseInput)
    expect(result).toEqual({ error: 'Insufficient role' })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('allows campaign managers', async () => {
    h.role = 'CAMPAIGN_MANAGER'
    const result = await createCampaign(baseInput)
    expect(result).toEqual({ success: true, campaignId: 'cmp-1' })
  })
})
