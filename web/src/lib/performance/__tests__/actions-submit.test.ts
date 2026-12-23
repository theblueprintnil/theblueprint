import { beforeEach, describe, expect, it, vi } from 'vitest'

import { decide, getEntitlementSnapshot } from '@/lib/billing/entitlements'

import { VALID_INPUT, makeSubmitTx } from './submit-testkit'

const h = vi.hoisted(() => ({
  userId: 'user-1',
  organizationId: 'org-1',
  role: 'OWNER' as string,
  tx: null as unknown,
  withOrgCalls: [] as Array<{ userId: string; organizationId: string }>,
  toBrand: (role: string): string =>
    ({ OWNER: 'owner', ADMIN: 'admin', CAMPAIGN_MANAGER: 'campaign_manager', LEGAL_COMPLIANCE: 'legal_compliance', FINANCE: 'finance' } as Record<string, string>)[role] ?? 'viewer',
}))

vi.mock('@/lib/authz', () => ({
  prismaRoleToBrandRole: (role: string) => h.toBrand(role),
  requireRole: vi.fn(async (_orgId: string | null, allowed: string[]) => {
    if (!allowed.includes(h.toBrand(h.role))) throw new Error('Forbidden')
    return { userId: h.userId, organizationId: h.organizationId, role: h.role }
  }),
}))

vi.mock('@/lib/db', () => ({
  withOrgContext: vi.fn(async (userId: string, organizationId: string, fn: (tx: never) => Promise<unknown>) => {
    h.withOrgCalls.push({ userId, organizationId })
    return fn(h.tx as never)
  }),
}))

vi.mock('@/lib/billing/entitlements', () => ({
  getEntitlementSnapshot: vi.fn(async () => null),
  decide: vi.fn(() => ({ allowed: true, reason: null })),
}))

import { submitDeliverableUrl } from '../actions'

describe('submitDeliverableUrl', () => {
  let state = makeSubmitTx().state

  beforeEach(() => {
    h.userId = 'user-1'
    h.organizationId = 'org-1'
    h.role = 'OWNER'
    h.withOrgCalls = []
    vi.mocked(decide).mockReturnValue({ allowed: true, reason: null })
    const made = makeSubmitTx()
    h.tx = made.tx
    state = made.state
  })

  it('rejects roles without the submit_deliverables permission before touching data', async () => {
    for (const role of ['VIEWER', 'FINANCE', 'LEGAL_COMPLIANCE', 'MEMBER']) {
      h.role = role
      expect(await submitDeliverableUrl(VALID_INPUT)).toEqual({ success: false, error: 'Forbidden' })
    }
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('lets campaign managers submit and writes the audit event inside the same transaction', async () => {
    h.role = 'CAMPAIGN_MANAGER'
    const result = await submitDeliverableUrl({
      ...VALID_INPUT,
      platform: 'instagram',
      postUrl: ' https://www.instagram.com/p/1#section ',
    })
    expect(result).toEqual({ success: true, submissionId: 'sub-new' })
    expect(state.created[0]).toMatchObject({
      organizationId: 'org-1',
      milestoneId: 'ms-1',
      submittedBy: 'user-1',
      platform: 'INSTAGRAM',
      postUrl: 'https://www.instagram.com/p/1',
      status: 'ACTIVE',
      syncStatus: 'PENDING',
    })
    expect(state.audits[0].data).toMatchObject({
      action: 'deliverable.url.submitted',
      entityType: 'deliverable_metric',
      entityId: 'sub-new',
      actorId: 'user-1',
      organizationId: 'org-1',
    })
    expect(h.withOrgCalls).toEqual([{ userId: 'user-1', organizationId: 'org-1' }])
  })

  it('rejects invalid URLs without opening a transaction', async () => {
    const result = await submitDeliverableUrl({ ...VALID_INPUT, postUrl: 'http://www.instagram.com/p/1' })
    expect(result).toEqual({ success: false, error: 'Post URL must use https.' })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('rejects milestones from another organization or that are not approved', async () => {
    state.milestone = { id: 'ms-1', status: 'approved', deal: { id: 'deal-1', organizationId: 'org-other' } }
    expect(await submitDeliverableUrl(VALID_INPUT)).toEqual({ success: false, error: 'Milestone not found.' })
    state.milestone = { id: 'ms-1', status: 'pending', deal: { id: 'deal-1', organizationId: 'org-1' } }
    expect(await submitDeliverableUrl(VALID_INPUT)).toEqual({
      success: false,
      error: 'Milestone must be approved before a deliverable URL can be submitted.',
    })
    expect(state.created).toHaveLength(0)
  })

  it('rejects a second active submission for the same milestone', async () => {
    state.existing = { id: 'sub-existing' }
    expect(await submitDeliverableUrl(VALID_INPUT)).toEqual({
      success: false,
      error: 'An active submission already exists for this milestone.',
    })
    expect(state.created).toHaveLength(0)
    expect(state.audits).toHaveLength(0)
  })

  it('surfaces the entitlement decision before any write', async () => {
    const reason = 'This feature is not available on your current plan.'
    vi.mocked(getEntitlementSnapshot).mockResolvedValueOnce({
      plan: 'DEMO',
      seatsLimit: 1,
      aiCreditsMonthly: 0,
      aiCreditsUsed: 0,
      modules: [],
      status: 'demo_active',
      demoExpiresAt: null,
      currentPeriodEnd: null,
      trialEnd: null,
      cancelAtPeriodEnd: false,
    })
    vi.mocked(decide).mockReturnValueOnce({ allowed: false, reason })
    expect(await submitDeliverableUrl(VALID_INPUT)).toEqual({ success: false, error: reason })
    expect(h.withOrgCalls).toHaveLength(0)
  })
})
