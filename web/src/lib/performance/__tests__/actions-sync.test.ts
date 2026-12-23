import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { DeliverableSubmission } from '../sync'

import { submissionOf } from './fixtures'

const h = vi.hoisted(() => ({
  userId: 'user-1',
  organizationId: 'org-1',
  role: 'FINANCE' as string,
  tx: null as unknown,
  withOrgCalls: [] as Array<{ userId: string; organizationId: string }>,
  stubFetcher: vi.fn(async (...args: unknown[]) => {
    void args
    return { views: 1000, likes: 20, comments: 3, shares: 2, reach: 1500 }
  }),
  toBrand: (role: string): string =>
    (
      {
        OWNER: 'owner',
        ADMIN: 'admin',
        CAMPAIGN_MANAGER: 'campaign_manager',
        LEGAL_COMPLIANCE: 'legal_compliance',
        FINANCE: 'finance',
      } as Record<string, string>
    )[role] ?? 'viewer',
}))

vi.mock('@/lib/authz', () => ({
  prismaRoleToBrandRole: (role: string) => h.toBrand(role),
  requireRole: vi.fn(async (_orgId: string | null, allowed: string[]) => {
    if (!allowed.includes(h.toBrand(h.role))) throw new Error('Forbidden')
    return { userId: h.userId, organizationId: h.organizationId, role: h.role }
  }),
}))

vi.mock('@/lib/db', () => ({
  withOrgContext: vi.fn(
    async (userId: string, organizationId: string, fn: (tx: never) => Promise<unknown>) => {
      h.withOrgCalls.push({ userId, organizationId })
      return fn(h.tx as never)
    },
  ),
}))

vi.mock('@/lib/billing/entitlements', () => ({
  getEntitlementSnapshot: vi.fn(async () => null),
  decide: vi.fn(() => ({ allowed: true, reason: null })),
}))

vi.mock('../sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../sync')>()
  return { ...actual, stubMetricsFetcher: h.stubFetcher }
})

import { triggerMetricsSync } from '../actions'

type State = {
  submission: DeliverableSubmission | null
  updates: Array<{ where: { id: string }; data: Record<string, unknown> }>
  audits: Array<{ data: Record<string, unknown> }>
}

function makeTx(): { tx: unknown; state: State } {
  const state: State = { submission: submissionOf(), updates: [], audits: [] }
  const tx = {
    deliverableMetric: {
      findUnique: vi.fn(async () => state.submission),
      update: vi.fn(async (args: { where: { id: string }; data: Record<string, unknown> }) => {
        state.updates.push(args)
        return {}
      }),
    },
    auditLog: {
      create: vi.fn(async (args: { data: Record<string, unknown> }) => {
        state.audits.push(args)
        return {}
      }),
    },
  }
  return { tx, state }
}

describe('triggerMetricsSync', () => {
  let state = makeTx().state

  beforeEach(() => {
    h.userId = 'user-1'
    h.organizationId = 'org-1'
    h.role = 'FINANCE'
    h.withOrgCalls = []
    h.stubFetcher.mockClear()
    h.stubFetcher.mockResolvedValue({ views: 1000, likes: 20, comments: 3, shares: 2, reach: 1500 })
    const made = makeTx()
    h.tx = made.tx
    state = made.state
  })

  it('rejects campaign managers, who can submit but cannot sync', async () => {
    h.role = 'CAMPAIGN_MANAGER'
    expect(await triggerMetricsSync('sub-1')).toEqual({ success: false, error: 'Forbidden' })
    expect(h.stubFetcher).not.toHaveBeenCalled()
  })

  it('lets finance sync a submission and records the synced audit event', async () => {
    const result = await triggerMetricsSync(' sub-1 ')
    expect(result).toEqual({ success: true, syncStatus: 'SYNCED' })
    expect(h.stubFetcher).toHaveBeenCalledWith('INSTAGRAM', 'https://www.instagram.com/p/1')
    expect(state.updates[0]).toMatchObject({
      where: { id: 'sub-1' },
      data: { syncStatus: 'SYNCED', views: 1000, previousMetrics: { views: 500 } },
    })
    expect(state.audits[0].data).toMatchObject({
      action: 'deliverable.metrics.synced',
      actorId: 'user-1',
      entityId: 'sub-1',
    })
    expect(h.withOrgCalls).toHaveLength(2)
  })

  it('persists a failed sync and returns the adapter error', async () => {
    h.stubFetcher.mockRejectedValueOnce(new Error('Platform unavailable'))
    expect(await triggerMetricsSync('sub-1')).toEqual({
      success: false,
      error: 'Platform unavailable',
    })
    expect(state.updates[0].data).toMatchObject({
      syncStatus: 'FAILED',
      lastError: 'Platform unavailable',
      views: 500,
    })
    expect(state.audits[0].data).toMatchObject({ action: 'deliverable.metrics.failed' })
  })

  it('refuses submissions from another organization', async () => {
    state.submission = submissionOf({ organizationId: 'org-other' })
    expect(await triggerMetricsSync('sub-1')).toEqual({ success: false, error: 'Submission not found.' })
    expect(h.stubFetcher).not.toHaveBeenCalled()
    expect(state.updates).toHaveLength(0)
  })

  it('rejects an empty submission id before any lookup', async () => {
    expect(await triggerMetricsSync('  ')).toEqual({ success: false, error: 'Submission is required.' })
    expect(h.withOrgCalls).toHaveLength(0)
  })
})
