import { beforeEach, describe, expect, it, vi } from 'vitest'

type MockTx = {
  entitlement: { upsert: ReturnType<typeof vi.fn> }
  subscription: { update: ReturnType<typeof vi.fn> }
  auditLog: { create: ReturnType<typeof vi.fn> }
}

const h = vi.hoisted(() => {
  const state = {
    processedEventIds: new Set<string>(),
    subscriptions: new Map<
      string,
      {
        organizationId: string
        stripeCustomerId: string
        stripeSubscriptionId: string
        status: string
      }
    >(),
    entitlements: new Map<
      string,
      { plan: string; seatsLimit: number; aiCreditsMonthly: number; modules: string[] }
    >(),
    auditLogs: [] as Array<{ action: string; organizationId: string }>,
    webhookEvents: [] as Array<{ eventId: string; type: string }>,
    organizations: new Map<
      string,
      {
        id: string
        stripeConnectAccountId: string | null
        connectOnboardingStatus: string
        connectPayoutsEnabled: boolean
        connectChargesEnabled: boolean
      }
    >(),
    payouts: new Map<
      string,
      {
        id: string
        organizationId: string
        amountCents: number
        feeCents: number
        currency: string
        status: string
        stripeTransferId: string | null
        failureReason: string | null
        paidAt: Date | null
      }
    >(),
    ledgerEntries: [] as Array<{
      organizationId: string
      payoutId: string
      entryType: string
      direction: string
      amountCents: number
      currency: string
      idempotencyKey: string
    }>,
    tx: null as null | MockTx,
  }
  return state
})

vi.mock('../../db', () => ({
  prismaAuth: {
    $transaction: vi.fn(async (fn: (tx: never) => Promise<unknown>) => fn(h.tx as never)),
    webhookEvent: {
      findUnique: vi.fn(async ({ where }: { where: { eventId: string } }) =>
        h.processedEventIds.has(where.eventId) ? { id: 'cached' } : null,
      ),
      create: vi.fn(async ({ data }: { data: { eventId: string; type: string } }) => {
        h.webhookEvents.push({ eventId: data.eventId, type: data.type })
        h.processedEventIds.add(data.eventId)
        return undefined
      }),
    },
    subscription: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: { stripeSubscriptionId?: string; stripeCustomerId?: string }
        }) => {
          if (where.stripeSubscriptionId) {
            for (const sub of h.subscriptions.values()) {
              if (sub.stripeSubscriptionId === where.stripeSubscriptionId)
                return { organizationId: sub.organizationId }
            }
          }
          if (where.stripeCustomerId) {
            for (const sub of h.subscriptions.values()) {
              if (sub.stripeCustomerId === where.stripeCustomerId)
                return { organizationId: sub.organizationId }
            }
          }
          return null
        },
      ),
      upsert: vi.fn(
        async ({
          where,
          create,
        }: {
          where: { organizationId: string }
          create: { stripeCustomerId: string; stripeSubscriptionId: string; status: string }
        }) => {
          h.subscriptions.set(where.organizationId, {
            organizationId: where.organizationId,
            stripeCustomerId: create.stripeCustomerId,
            stripeSubscriptionId: create.stripeSubscriptionId,
            status: create.status,
          })
          return undefined
        },
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { organizationId: string }
          data: { status?: string }
        }) => {
          const sub = h.subscriptions.get(where.organizationId)
          if (sub && data.status) sub.status = data.status
          return undefined
        },
      ),
    },
    auditLog: {
      create: vi.fn(async ({ data }: { data: { action: string; organizationId: string } }) => {
        h.auditLogs.push({ action: data.action, organizationId: data.organizationId })
        return undefined
      }),
    },
    organization: {
      findFirst: vi.fn(
        async ({ where }: { where: { stripeConnectAccountId?: string } }) => {
          for (const org of h.organizations.values()) {
            if (where.stripeConnectAccountId && org.stripeConnectAccountId === where.stripeConnectAccountId)
              return { id: org.id }
          }
          return null
        },
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const org = h.organizations.get(where.id)
        return org ? { ...org } : null
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string }
          data: Partial<{
            stripeConnectAccountId: string
            connectOnboardingStatus: string
            connectPayoutsEnabled: boolean
            connectChargesEnabled: boolean
          }>
        }) => {
          const org = h.organizations.get(where.id)
          if (org) Object.assign(org, data)
          return undefined
        },
      ),
    },
    payout: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const payout = h.payouts.get(where.id)
        return payout ? { ...payout } : null
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string }
          data: Partial<{
            status: string
            stripeTransferId: string
            paidAt: Date
            failureReason: string | null
          }>
        }) => {
          const payout = h.payouts.get(where.id)
          if (payout) Object.assign(payout, data)
          return undefined
        },
      ),
    },
    ledgerEntry: {
      create: vi.fn(async ({ data }: { data: { idempotencyKey: string } }) => {
        if (h.ledgerEntries.some((entry) => entry.idempotencyKey === data.idempotencyKey)) {
          const err = new Error('Unique constraint failed') as Error & { code?: string }
          err.code = 'P2002'
          throw err
        }
        h.ledgerEntries.push(data as never)
        return undefined
      }),
    },
  },
}))

import { processStripeEvent, isWebhookProcessed } from '../webhook'
import {
  accountUpdatedEvent,
  invoicePaymentFailedEvent,
  payoutFailedEvent,
  subscriptionCreatedEvent,
  subscriptionDeletedEvent,
  subscriptionUpdatedEvent,
  transferCreatedEvent,
  trialWillEndEvent,
  unhandledEvent,
} from './fixtures'

beforeEach(() => {
  h.processedEventIds.clear()
  h.subscriptions.clear()
  h.entitlements.clear()
  h.auditLogs = []
  h.webhookEvents = []
  h.organizations.clear()
  h.payouts.clear()
  h.ledgerEntries = []
  h.tx = {
    entitlement: {
      upsert: vi.fn(
        async ({
          where,
          create,
        }: {
          where: { organizationId: string }
          create: { plan: string; seatsLimit: number; aiCreditsMonthly: number; modules: string[] }
        }) => {
          h.entitlements.set(where.organizationId, {
            plan: create.plan,
            seatsLimit: create.seatsLimit,
            aiCreditsMonthly: create.aiCreditsMonthly,
            modules: create.modules,
          })
          return undefined
        },
      ),
    },
    subscription: {
      update: vi.fn(async () => undefined),
    },
    auditLog: {
      create: vi.fn(async ({ data }: { data: { action: string; organizationId: string } }) => {
        h.auditLogs.push({ action: data.action, organizationId: data.organizationId })
        return undefined
      }),
    },
  }
})

describe('isWebhookProcessed', () => {
  it('returns false for unseen events', async () => {
    expect(await isWebhookProcessed('evt_new')).toBe(false)
  })
  it('returns true after an event is processed', async () => {
    await processStripeEvent(subscriptionCreatedEvent())
    expect(await isWebhookProcessed('evt_test_sub_created')).toBe(true)
  })
})

describe('processStripeEvent', () => {
  it('records the event idempotently and skips duplicates', async () => {
    const first = await processStripeEvent(unhandledEvent())
    expect(first.received).toBe(true)
    expect(first.action).toBe('unhandled')
    const second = await processStripeEvent(unhandledEvent())
    expect(second.action).toBe('duplicate')
    expect(h.webhookEvents).toHaveLength(1)
  })

  it('syncs a subscription when the customer metadata resolves the org', async () => {
    // Pre-seed a subscription so the customer lookup resolves the org.
    h.subscriptions.set('org-1', {
      organizationId: 'org-1',
      stripeCustomerId: 'cus_test_1',
      stripeSubscriptionId: 'sub_test_1',
      status: 'trialing',
    })
    const result = await processStripeEvent(subscriptionUpdatedEvent())
    expect(result.action).toBe('subscription_synced')
    expect(result.organizationId).toBe('org-1')
    expect(h.entitlements.get('org-1')?.plan).toBe('STARTER')
  })

  it('creates a subscription from a subscription.created event', async () => {
    h.subscriptions.set('org-2', {
      organizationId: 'org-2',
      stripeCustomerId: 'cus_test_1',
      stripeSubscriptionId: 'sub_test_1',
      status: 'trialing',
    })
    const result = await processStripeEvent(subscriptionCreatedEvent())
    expect(result.action).toBe('subscription_synced')
    expect(h.subscriptions.get('org-2')?.status).toBe('TRIALING')
  })

  it('marks the subscription canceled and reverts entitlements on delete', async () => {
    h.subscriptions.set('org-3', {
      organizationId: 'org-3',
      stripeCustomerId: 'cus_test_1',
      stripeSubscriptionId: 'sub_test_1',
      status: 'ACTIVE',
    })
    const result = await processStripeEvent(subscriptionDeletedEvent())
    expect(result.action).toBe('subscription_canceled')
    expect(h.subscriptions.get('org-3')?.status).toBe('CANCELED')
    expect(h.entitlements.get('org-3')?.plan).toBe('DEMO')
  })

  it('records a payment failure audit event', async () => {
    h.subscriptions.set('org-4', {
      organizationId: 'org-4',
      stripeCustomerId: 'cus_test_1',
      stripeSubscriptionId: 'sub_test_1',
      status: 'ACTIVE',
    })
    const result = await processStripeEvent(invoicePaymentFailedEvent())
    expect(result.action).toBe('payment_failed')
    expect(h.auditLogs.some((log) => log.action === 'BILLING_PAYMENT_FAILED')).toBe(true)
  })

  it('records a trial-ending reminder', async () => {
    h.subscriptions.set('org-5', {
      organizationId: 'org-5',
      stripeCustomerId: 'cus_test_1',
      stripeSubscriptionId: 'sub_test_1',
      status: 'TRIALING',
    })
    const result = await processStripeEvent(trialWillEndEvent())
    expect(result.action).toBe('trial_ending')
    expect(h.auditLogs.some((log) => log.action === 'BILLING_TRIAL_ENDING')).toBe(true)
  })

  it('reports an unhandled event type without throwing', async () => {
    const result = await processStripeEvent(unhandledEvent())
    expect(result.action).toBe('unhandled')
  })
})

describe('connect and payout webhooks', () => {
  it('updates connect status from account.updated and audits the change', async () => {
    h.organizations.set('org-connect-1', {
      id: 'org-connect-1',
      stripeConnectAccountId: 'acct_test_1',
      connectOnboardingStatus: 'pending',
      connectPayoutsEnabled: false,
      connectChargesEnabled: false,
    })
    const result = await processStripeEvent(accountUpdatedEvent())
    expect(result.action).toBe('connect_account_updated')
    expect(result.organizationId).toBe('org-connect-1')
    const org = h.organizations.get('org-connect-1')
    expect(org?.connectOnboardingStatus).toBe('complete')
    expect(org?.connectPayoutsEnabled).toBe(true)
    expect(h.auditLogs.some((log) => log.action === 'connect.status_updated')).toBe(true)
  })

  it('skips account.updated when no organization matches', async () => {
    const result = await processStripeEvent(
      accountUpdatedEvent({
        data: {
          object: { id: 'acct_unknown', object: 'account', payouts_enabled: true } as never,
        },
      }),
    )
    expect(result.action).toBe('connect_account_no_org')
    expect(h.auditLogs).toHaveLength(0)
  })

  it('marks a payout paid and records a released ledger entry on transfer.created', async () => {
    h.payouts.set('payout_test_1', {
      id: 'payout_test_1',
      organizationId: 'org-pay-1',
      amountCents: 10000,
      feeCents: 500,
      currency: 'usd',
      status: 'approved',
      stripeTransferId: null,
      failureReason: null,
      paidAt: null,
    })
    const result = await processStripeEvent(transferCreatedEvent())
    expect(result.action).toBe('transfer_recorded')
    expect(result.organizationId).toBe('org-pay-1')
    const payout = h.payouts.get('payout_test_1')
    expect(payout?.status).toBe('paid')
    expect(payout?.stripeTransferId).toBe('tr_test_1')
    expect(h.ledgerEntries).toHaveLength(1)
    expect(h.ledgerEntries[0]).toMatchObject({
      entryType: 'released',
      direction: 'debit',
      amountCents: 9500,
      idempotencyKey: 'payout:payout_test_1:released',
    })
    expect(h.auditLogs.some((log) => log.action === 'payout.transfer_confirmed')).toBe(true)
  })

  it('short-circuits a transfer.created replay for an already synced payout', async () => {
    h.payouts.set('payout_test_1', {
      id: 'payout_test_1',
      organizationId: 'org-pay-1',
      amountCents: 10000,
      feeCents: 500,
      currency: 'usd',
      status: 'paid',
      stripeTransferId: 'tr_test_1',
      failureReason: null,
      paidAt: new Date(),
    })
    const result = await processStripeEvent(transferCreatedEvent({ id: 'evt_replay_1' }))
    expect(result.action).toBe('transfer_already_synced')
    expect(h.ledgerEntries).toHaveLength(0)
  })

  it('ignores transfer.created with no payout metadata', async () => {
    const result = await processStripeEvent(
      transferCreatedEvent({
        data: { object: { id: 'tr_x', object: 'transfer', metadata: {} } as never },
      }),
    )
    expect(result.action).toBe('transfer_no_payout')
  })

  it('compensates a paid payout on payout.failed with a credit ledger entry', async () => {
    h.payouts.set('payout_test_1', {
      id: 'payout_test_1',
      organizationId: 'org-pay-1',
      amountCents: 10000,
      feeCents: 500,
      currency: 'usd',
      status: 'paid',
      stripeTransferId: 'tr_test_1',
      failureReason: null,
      paidAt: new Date(),
    })
    const result = await processStripeEvent(payoutFailedEvent())
    expect(result.action).toBe('payout_failed')
    const payout = h.payouts.get('payout_test_1')
    expect(payout?.status).toBe('failed')
    expect(payout?.failureReason).toBe('Bank account closed.')
    expect(h.ledgerEntries).toHaveLength(1)
    expect(h.ledgerEntries[0]).toMatchObject({
      entryType: 'failed',
      direction: 'credit',
      amountCents: 9500,
      idempotencyKey: 'payout:payout_test_1:failed',
    })
    expect(h.auditLogs.some((log) => log.action === 'payout.failed')).toBe(true)
  })

  it('does not double-compensate a duplicate payout.failed event', async () => {
    h.payouts.set('payout_test_1', {
      id: 'payout_test_1',
      organizationId: 'org-pay-1',
      amountCents: 10000,
      feeCents: 500,
      currency: 'usd',
      status: 'failed',
      stripeTransferId: 'tr_test_1',
      failureReason: 'Bank account closed.',
      paidAt: new Date(),
    })
    const result = await processStripeEvent(payoutFailedEvent({ id: 'evt_failed_replay' }))
    expect(result.action).toBe('payout_failed_duplicate')
    expect(h.ledgerEntries).toHaveLength(0)
  })

  it('returns no match when payout.failed references an unknown payout', async () => {
    const result = await processStripeEvent(payoutFailedEvent())
    expect(result.action).toBe('payout_failed_no_match')
    expect(h.ledgerEntries).toHaveLength(0)
  })
})
