import { beforeEach, describe, expect, it, vi } from 'vitest'

type TxMocks = {
  dealMilestone: { findUnique: ReturnType<typeof vi.fn> }
  payout: {
    findUnique: ReturnType<typeof vi.fn>
    create: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
    findMany: ReturnType<typeof vi.fn>
  }
  ledgerEntry: {
    create: ReturnType<typeof vi.fn>
    findMany: ReturnType<typeof vi.fn>
  }
}

const h = vi.hoisted(() => ({
  userId: 'user-1',
  organizationId: 'org-1',
  role: 'owner' as string,
  tx: null as unknown as TxMocks,
  auditCreate: vi.fn(async (...args: unknown[]) => {
    void args
    return {}
  }),
  transfer: vi.fn(async (...args: unknown[]) => {
    void args
    return { transferId: 'tr_1', status: 'pending' as const }
  }),
  entitlementSnapshot: null as unknown,
  withOrgCalls: [] as Array<{ userId: string; organizationId: string }>,
}))

vi.mock('@/lib/authz', () => ({
  requireRole: vi.fn(async (_orgId: string | null, allowed: string[]) => {
    if (!allowed.includes(h.role)) {
      throw new Error('Forbidden')
    }
    return { userId: h.userId, organizationId: h.organizationId, role: h.role }
  }),
}))

vi.mock('@/lib/db', () => ({
  prismaAuth: {
    auditLog: {
      create: (args: unknown) => h.auditCreate(args),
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

vi.mock('../connect', () => ({
  createTransferForPayout: (...args: unknown[]) => h.transfer(...args),
}))

vi.mock('../entitlements', () => ({
  getEntitlementSnapshot: vi.fn(async () => h.entitlementSnapshot),
  decide: vi.fn(() => ({ allowed: true, reason: null })),
}))

import { approvePayout, loadPayouts, releasePayout, requestPayout } from '../payouts'
type PayoutRecord = {
  id: string
  organizationId: string
  dealId: string | null
  milestoneId: string
  payeeName: string
  payeeEmail: string | null
  payeeStripeAccountId: string | null
  amountCents: number
  feeCents: number
  currency: string
  status: string
  requestedBy: string
  approvedBy: string | null
  approvedAt: Date | null
  signoffNote: string | null
  stripeTransferId: string | null
  paidAt: Date | null
  failureReason: string | null
  createdAt: Date
}

function payoutOf(overrides: Partial<PayoutRecord> = {}): PayoutRecord {
  return {
    id: 'payout-1',
    organizationId: 'org-1',
    dealId: 'deal-1',
    milestoneId: 'ms-1',
    payeeName: 'Apex Athlete',
    payeeEmail: null,
    payeeStripeAccountId: 'acct_1',
    amountCents: 10000,
    feeCents: 500,
    currency: 'usd',
    status: 'pending_signoff',
    requestedBy: 'user-2',
    approvedBy: null,
    approvedAt: null,
    signoffNote: null,
    stripeTransferId: null,
    paidAt: null,
    failureReason: null,
    createdAt: new Date('2026-12-21T00:00:00Z'),
    ...overrides,
  }
}

function makeTx() {
  const state: { payout: PayoutRecord | null; milestone: unknown } = {
    payout: null,
    milestone: { id: 'ms-1', dealId: 'deal-1', deal: { id: 'deal-1', organizationId: 'org-1' } },
  }
  const tx: TxMocks = {
    dealMilestone: {
      findUnique: vi.fn(async () => state.milestone),
    },
    payout: {
      findUnique: vi.fn(async (args: { where: { id?: string; milestoneId?: string } }) => {
        if (args.where.milestoneId) return null
        return state.payout
      }),
      create: vi.fn(async (args: { data: Record<string, unknown> }) => {
        const created = payoutOf({
          ...(args.data as Partial<PayoutRecord>),
          id: 'payout-1',
          status: 'pending_signoff',
        })
        state.payout = created
        return created
      }),
      update: vi.fn(async (args: { where: { id: string }; data: Record<string, unknown> }) => {
        state.payout = { ...(state.payout as PayoutRecord), ...(args.data as Partial<PayoutRecord>) }
        return state.payout
      }),
      findMany: vi.fn(async () => (state.payout ? [state.payout] : [])),
    },
    ledgerEntry: {
      create: vi.fn(async (args: { data: Record<string, unknown> }) => args.data),
      findMany: vi.fn(async () => []),
    },
  }
  return { tx, state }
}
describe('payout server logic', () => {
  beforeEach(() => {
    h.userId = 'user-1'
    h.organizationId = 'org-1'
    h.role = 'owner'
    h.withOrgCalls = []
    h.auditCreate.mockClear()
    h.transfer.mockReset()
    h.transfer.mockResolvedValue({ transferId: 'tr_1', status: 'pending' })
    h.entitlementSnapshot = null
    const { tx } = makeTx()
    h.tx = tx
  })

  describe('requestPayout', () => {
    it('rejects roles that cannot request payouts', async () => {
      h.role = 'viewer'
      const result = await requestPayout({ milestoneId: 'ms-1', payeeName: 'Athlete', amountCents: 10000 })
      expect(result).toEqual({ success: false, error: 'Forbidden' })
      expect(h.withOrgCalls).toHaveLength(0)
    })

    it('allows campaign managers to request a payout and records ledger entries', async () => {
      h.role = 'campaign_manager'
      const result = await requestPayout({
        milestoneId: 'ms-1',
        payeeName: 'Athlete',
        amountCents: 10000,
        feeCents: 500,
      })
      expect(result).toEqual({ success: true, payoutId: 'payout-1' })
      expect(h.tx.payout.create).toHaveBeenCalledTimes(1)
      expect(h.tx.ledgerEntry.create).toHaveBeenCalledTimes(2)
      expect(h.tx.ledgerEntry.create.mock.calls[0][0].data).toMatchObject({
        entryType: 'payout_requested',
        direction: 'debit',
        amountCents: 10000,
        idempotencyKey: 'payout:payout-1:requested',
      })
      expect(h.tx.ledgerEntry.create.mock.calls[1][0].data).toMatchObject({
        entryType: 'fee_assessed',
        direction: 'credit',
        amountCents: 500,
        idempotencyKey: 'payout:payout-1:fee',
      })
      expect(h.auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'payout.requested', entityId: 'payout-1' }),
        }),
      )
    })

    it('rejects a second payout for the same milestone', async () => {
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf({ id: 'existing' }))
      const result = await requestPayout({ milestoneId: 'ms-1', payeeName: 'Athlete', amountCents: 10000 })
      expect(result).toEqual({ success: false, error: 'A payout already exists for this milestone.' })
      expect(h.tx.payout.create).not.toHaveBeenCalled()
    })

    it('rejects a milestone from another organization', async () => {
      h.tx.dealMilestone.findUnique.mockResolvedValueOnce({
        id: 'ms-1',
        dealId: 'deal-1',
        deal: { id: 'deal-1', organizationId: 'org-other' },
      })
      const result = await requestPayout({ milestoneId: 'ms-1', payeeName: 'Athlete', amountCents: 10000 })
      expect(result).toEqual({ success: false, error: 'Milestone not found.' })
    })

    it('validates amount and fee', async () => {
      expect(
        await requestPayout({ milestoneId: 'ms-1', payeeName: 'Athlete', amountCents: 0 }),
      ).toEqual({ success: false, error: 'Payout amount must be greater than zero.' })
      expect(
        await requestPayout({
          milestoneId: 'ms-1',
          payeeName: 'Athlete',
          amountCents: 1000,
          feeCents: 2000,
        }),
      ).toEqual({ success: false, error: 'Fee must be between zero and the payout amount.' })
    })
  })

  describe('approvePayout', () => {
    it('blocks campaign managers from approving', async () => {
      h.role = 'campaign_manager'
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf())
      const result = await approvePayout({ payoutId: 'payout-1' })
      expect(result).toEqual({ success: false, error: 'Forbidden' })
      expect(h.tx.payout.update).not.toHaveBeenCalled()
    })

    it('prevents the requester from signing off on their own payout', async () => {
      h.userId = 'user-2'
      h.role = 'finance'
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf({ requestedBy: 'user-2' }))
      const result = await approvePayout({ payoutId: 'payout-1' })
      expect(result).toEqual({ success: false, error: 'Requesters cannot sign off on their own payout.' })
      expect(h.tx.payout.update).not.toHaveBeenCalled()
      expect(h.auditCreate).not.toHaveBeenCalled()
    })

    it('allows finance to approve and writes an audit event', async () => {
      h.userId = 'user-3'
      h.role = 'finance'
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf())
      const result = await approvePayout({ payoutId: 'payout-1', note: 'Looks good' })
      expect(result).toEqual({ success: true, payoutId: 'payout-1' })
      expect(h.tx.payout.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'payout-1' },
          data: expect.objectContaining({
            status: 'approved',
            approvedBy: 'user-3',
            signoffNote: 'Looks good',
          }),
        }),
      )
      expect(h.auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ action: 'payout.approved' }) }),
      )
    })

    it('rejects payouts that are not pending sign-off', async () => {
      h.userId = 'user-3'
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf({ status: 'paid' }))
      const result = await approvePayout({ payoutId: 'payout-1' })
      expect(result).toEqual({ success: false, error: 'Payout is paid and cannot be approved.' })
    })
  })

  describe('releasePayout', () => {
    it('releases an approved payout to the payee using the net amount', async () => {
      h.userId = 'user-3'
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf({ status: 'approved' }))
      const result = await releasePayout({ payoutId: 'payout-1' })
      expect(result).toEqual({ success: true, payoutId: 'payout-1' })
      expect(h.transfer).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({
          id: 'payout-1',
          netCents: 9500,
          currency: 'usd',
          payeeStripeAccountId: 'acct_1',
        }),
        'payout:payout-1:transfer',
      )
      const updates = h.tx.payout.update.mock.calls.map((call) => call[0].data)
      expect(updates[0]).toMatchObject({ status: 'processing' })
      expect(updates[1]).toMatchObject({ status: 'paid', stripeTransferId: 'tr_1' })
      expect(h.tx.ledgerEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            entryType: 'released',
            direction: 'debit',
            amountCents: 9500,
            idempotencyKey: 'payout:payout-1:released',
          }),
        }),
      )
      expect(h.auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ action: 'payout.released' }) }),
      )
    })

    it('marks the payout failed and writes a compensating credit when the transfer fails', async () => {
      h.userId = 'user-3'
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf({ status: 'approved' }))
      h.transfer.mockRejectedValueOnce(new Error('Stripe unavailable'))
      const result = await releasePayout({ payoutId: 'payout-1' })
      expect(result).toEqual({ success: false, error: 'Stripe unavailable' })
      const updates = h.tx.payout.update.mock.calls.map((call) => call[0].data)
      expect(updates[1]).toMatchObject({ status: 'failed', failureReason: 'Stripe unavailable' })
      expect(h.tx.ledgerEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            entryType: 'failed',
            direction: 'credit',
            amountCents: 9500,
            idempotencyKey: 'payout:payout-1:failed',
          }),
        }),
      )
      expect(h.auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ action: 'payout.failed' }) }),
      )
    })

    it('refuses to release payouts that are not approved or failed', async () => {
      h.userId = 'user-3'
      h.tx.payout.findUnique.mockResolvedValueOnce(payoutOf({ status: 'pending_signoff' }))
      const result = await releasePayout({ payoutId: 'payout-1' })
      expect(result).toEqual({
        success: false,
        error: 'Payout is pending_signoff and cannot be released.',
      })
      expect(h.transfer).not.toHaveBeenCalled()
    })
  })

  describe('loadPayouts', () => {
    it('scopes reads to the active organization and rejects unauthorized roles', async () => {
      const rows = await loadPayouts()
      expect(rows).toEqual([])
      expect(h.withOrgCalls).toEqual([{ userId: 'user-1', organizationId: 'org-1' }])
      expect(h.tx.payout.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { organizationId: 'org-1' } }),
      )

      h.role = 'viewer'
      await expect(loadPayouts()).rejects.toThrow('Forbidden')
    })
  })
})