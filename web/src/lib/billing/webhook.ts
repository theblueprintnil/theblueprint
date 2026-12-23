import type { BillingStatus, LedgerDirection, LedgerEntryType, PlanType } from '@prisma/client'
import { prismaAuth } from '../db'
import { getPlanConfig, planFromStripePriceId } from './plans'
import { applyEntitlementFromSubscription } from './entitlements'
import { deriveOnboardingStatus } from './connect'

export interface WebhookResult {
  received: boolean
  action: string
  organizationId: string | null
}

const STRIPE_SOURCE = 'stripe'

function toBillingStatus(stripeStatus: string): BillingStatus {
  const map: Record<string, BillingStatus> = {
    incomplete: 'INCOMPLETE',
    incomplete_expired: 'INCOMPLETE_EXPIRED',
    trialing: 'TRIALING',
    active: 'ACTIVE',
    past_due: 'PAST_DUE',
    canceled: 'CANCELED',
    unpaid: 'UNPAID',
  }
  return map[stripeStatus] ?? 'INCOMPLETE'
}

function asDate(value: number | null | undefined): Date | null {
  if (value == null) return null
  return new Date(value * 1000)
}

export async function isWebhookProcessed(eventId: string): Promise<boolean> {
  const existing = await prismaAuth.webhookEvent.findUnique({ where: { eventId } })
  return Boolean(existing)
}

export async function recordWebhookEvent(
  eventId: string,
  type: string,
  payload: unknown,
): Promise<void> {
  await prismaAuth.webhookEvent.create({
    data: {
      source: STRIPE_SOURCE,
      eventId,
      type,
      payload: payload as never,
      processedAt: new Date(),
    },
  })
}

interface StripeSubscriptionLike {
  id: string
  customer: string
  status: string
  current_period_start: number | null
  current_period_end: number | null
  cancel_at_period_end: boolean
  trial_end: number | null
  items?: {
    data?: Array<{
      price?: { id?: string } | null
    }>
  }
}

interface StripeCustomerLike {
  id: string
  email?: string
  metadata?: Record<string, string | undefined>
}

function readOrganizationIdFromMetadata(
  metadata: Record<string, string | undefined> | undefined,
): string | null {
  if (!metadata) return null
  const value = metadata.organizationId ?? metadata.organization_id
  return value && value.trim() !== '' ? value : null
}

async function resolveOrganizationIdFromCustomer(
  customer: StripeCustomerLike,
): Promise<string | null> {
  const fromMetadata = readOrganizationIdFromMetadata(customer.metadata)
  if (fromMetadata) return fromMetadata
  const sub = await prismaAuth.subscription.findUnique({
    where: { stripeCustomerId: customer.id },
    select: { organizationId: true },
  })
  return sub?.organizationId ?? null
}

async function resolveOrganizationIdFromSubscription(
  subscriptionId: string,
): Promise<string | null> {
  const sub = await prismaAuth.subscription.findUnique({
    where: { stripeSubscriptionId: subscriptionId },
    select: { organizationId: true },
  })
  return sub?.organizationId ?? null
}

async function upsertSubscription(
  organizationId: string,
  subscription: StripeSubscriptionLike,
  plan: PlanType,
): Promise<void> {
  const config = getPlanConfig(plan)
  await prismaAuth.subscription.upsert({
    where: { organizationId },
    create: {
      organizationId,
      stripeCustomerId: subscription.customer,
      stripeSubscriptionId: subscription.id,
      stripePriceId: subscription.items?.data?.[0]?.price?.id ?? null,
      status: toBillingStatus(subscription.status),
      currentPeriodStart: asDate(subscription.current_period_start),
      currentPeriodEnd: asDate(subscription.current_period_end),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      trialEnd: asDate(subscription.trial_end),
    },
    update: {
      stripeCustomerId: subscription.customer,
      stripeSubscriptionId: subscription.id,
      stripePriceId: subscription.items?.data?.[0]?.price?.id ?? null,
      status: toBillingStatus(subscription.status),
      currentPeriodStart: asDate(subscription.current_period_start),
      currentPeriodEnd: asDate(subscription.current_period_end),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      trialEnd: asDate(subscription.trial_end),
    },
  })
  await applyEntitlementFromSubscription(organizationId, {
    plan,
    status: toBillingStatus(subscription.status),
    seatsLimit: config.seatsLimit,
    aiCreditsMonthly: config.aiCreditsMonthly,
    modules: config.modules,
    currentPeriodStart: asDate(subscription.current_period_start),
    currentPeriodEnd: asDate(subscription.current_period_end),
    trialEnd: asDate(subscription.trial_end),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
  })
}

interface StripeAccountLike {
  id: string
  payouts_enabled?: boolean
  charges_enabled?: boolean
  details_submitted?: boolean
  metadata?: Record<string, string | undefined>
  requirements?: {
    disabled_reason?: string | null
    currently_due?: string[] | null
    past_due?: string[] | null
  } | null
}

interface StripeTransferLike {
  id: string
  metadata?: Record<string, string | undefined>
}

interface StripePayoutLike {
  id: string
  failure_message?: string | null
  metadata?: Record<string, string | undefined>
}

async function resolveOrganizationIdFromConnectAccount(
  account: StripeAccountLike,
): Promise<string | null> {
  const fromMetadata = readOrganizationIdFromMetadata(account.metadata)
  if (fromMetadata) return fromMetadata
  const organization = await prismaAuth.organization.findFirst({
    where: { stripeConnectAccountId: account.id },
    select: { id: true },
  })
  return organization?.id ?? null
}

async function handleConnectAccountUpdated(account: StripeAccountLike): Promise<{
  organizationId: string | null
  action: string
}> {
  const organizationId = await resolveOrganizationIdFromConnectAccount(account)
  if (!organizationId) return { organizationId: null, action: 'connect_account_no_org' }
  const status = deriveOnboardingStatus(account as never)
  const payoutsEnabled = Boolean(account.payouts_enabled)
  const chargesEnabled = Boolean(account.charges_enabled)
  const current = await prismaAuth.organization.findUnique({
    where: { id: organizationId },
    select: { connectOnboardingStatus: true, connectPayoutsEnabled: true, connectChargesEnabled: true },
  })
  await prismaAuth.organization.update({
    where: { id: organizationId },
    data: {
      stripeConnectAccountId: account.id,
      connectOnboardingStatus: status,
      connectPayoutsEnabled: payoutsEnabled,
      connectChargesEnabled: chargesEnabled,
    },
  })
  const changed =
    current?.connectOnboardingStatus !== status ||
    current?.connectPayoutsEnabled !== payoutsEnabled ||
    current?.connectChargesEnabled !== chargesEnabled
  if (changed) {
    await prismaAuth.auditLog.create({
      data: {
        action: 'connect.status_updated',
        entityType: 'Organization',
        entityId: organizationId,
        organizationId,
        details: `Onboarding status ${current?.connectOnboardingStatus ?? 'unknown'} -> ${status} via webhook.`,
      },
    })
  }
  return { organizationId, action: 'connect_account_updated' }
}

async function recordLedgerIdempotent(data: {
  organizationId: string
  payoutId: string
  entryType: LedgerEntryType
  direction: LedgerDirection
  amountCents: number
  currency: string
  idempotencyKey: string
  memo: string
}): Promise<void> {
  try {
    await prismaAuth.ledgerEntry.create({ data: { ...data, actorId: null } })
  } catch (err) {
    if ((err as { code?: string }).code !== 'P2002') throw err
  }
}

async function handleTransferCreated(transfer: StripeTransferLike): Promise<{
  organizationId: string | null
  action: string
}> {
  const payoutId = transfer.metadata?.payout_id
  if (!payoutId) return { organizationId: null, action: 'transfer_no_payout' }
  const payout = await prismaAuth.payout.findUnique({ where: { id: payoutId } })
  if (!payout) return { organizationId: null, action: 'transfer_no_payout' }
  if (payout.status === 'paid' && payout.stripeTransferId === transfer.id) {
    return { organizationId: payout.organizationId, action: 'transfer_already_synced' }
  }
  await prismaAuth.payout.update({
    where: { id: payout.id },
    data: {
      status: 'paid',
      stripeTransferId: transfer.id,
      paidAt: new Date(),
      failureReason: null,
    },
  })
  await recordLedgerIdempotent({
    organizationId: payout.organizationId,
    payoutId: payout.id,
    entryType: 'released',
    direction: 'debit',
    amountCents: Math.max(0, payout.amountCents - payout.feeCents),
    currency: payout.currency,
    idempotencyKey: `payout:${payout.id}:released`,
    memo: `Transfer ${transfer.id} confirmed via webhook.`,
  })
  await prismaAuth.auditLog.create({
    data: {
      action: 'payout.transfer_confirmed',
      entityType: 'payout',
      entityId: payout.id,
      organizationId: payout.organizationId,
      details: `Transfer ${transfer.id} confirmed via webhook.`,
    },
  })
  return { organizationId: payout.organizationId, action: 'transfer_recorded' }
}

async function handlePayoutFailed(payoutEvent: StripePayoutLike): Promise<{
  organizationId: string | null
  action: string
}> {
  const payoutId = payoutEvent.metadata?.payout_id
  if (!payoutId) return { organizationId: null, action: 'payout_failed_no_match' }
  const payout = await prismaAuth.payout.findUnique({ where: { id: payoutId } })
  if (!payout) return { organizationId: null, action: 'payout_failed_no_match' }
  if (payout.status === 'failed') {
    return { organizationId: payout.organizationId, action: 'payout_failed_duplicate' }
  }
  const message = payoutEvent.failure_message ?? `Stripe payout ${payoutEvent.id} failed.`
  const wasPaid = payout.status === 'paid'
  await prismaAuth.payout.update({
    where: { id: payout.id },
    data: { status: 'failed', failureReason: message },
  })
  if (wasPaid) {
    await recordLedgerIdempotent({
      organizationId: payout.organizationId,
      payoutId: payout.id,
      entryType: 'failed',
      direction: 'credit',
      amountCents: Math.max(0, payout.amountCents - payout.feeCents),
      currency: payout.currency,
      idempotencyKey: `payout:${payout.id}:failed`,
      memo: message,
    })
  }
  await prismaAuth.auditLog.create({
    data: {
      action: 'payout.failed',
      entityType: 'payout',
      entityId: payout.id,
      organizationId: payout.organizationId,
      details: message,
    },
  })
  return { organizationId: payout.organizationId, action: 'payout_failed' }
}

function planFromSubscription(subscription: StripeSubscriptionLike): PlanType {
  const priceId = subscription.items?.data?.[0]?.price?.id
  if (priceId) {
    const plan = planFromStripePriceId(priceId)
    if (plan) return plan
  }
  return 'STARTER'
}

export async function processStripeEvent(event: {
  id: string
  type: string
  data: { object: unknown }
}): Promise<WebhookResult> {
  if (await isWebhookProcessed(event.id)) {
    return { received: true, action: 'duplicate', organizationId: null }
  }

  let organizationId: string | null = null
  let action = 'ignored'

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const subscription = event.data.object as StripeSubscriptionLike
      organizationId = await resolveOrganizationIdFromCustomer({
        id: subscription.customer,
      })
      if (!organizationId) {
        organizationId = await resolveOrganizationIdFromSubscription(subscription.id)
      }
      if (organizationId) {
        const plan = planFromSubscription(subscription)
        await upsertSubscription(organizationId, subscription, plan)
        action = 'subscription_synced'
      } else {
        action = 'subscription_no_org'
      }
      break
    }
    case 'customer.subscription.deleted': {
      const subscription = event.data.object as StripeSubscriptionLike
      organizationId = await resolveOrganizationIdFromSubscription(subscription.id)
      if (organizationId) {
        await prismaAuth.subscription.update({
          where: { organizationId },
          data: { status: 'CANCELED', cancelAtPeriodEnd: false },
        })
        await applyEntitlementFromSubscription(organizationId, {
          plan: 'DEMO',
          status: 'CANCELED',
          seatsLimit: getPlanConfig('DEMO').seatsLimit,
          aiCreditsMonthly: getPlanConfig('DEMO').aiCreditsMonthly,
          modules: getPlanConfig('DEMO').modules,
        })
        action = 'subscription_canceled'
      } else {
        action = 'subscription_delete_no_org'
      }
      break
    }
    case 'invoice.payment_failed': {
      const invoice = event.data.object as { subscription?: string | null }
      if (invoice.subscription) {
        organizationId = await resolveOrganizationIdFromSubscription(invoice.subscription)
        if (organizationId) {
          await prismaAuth.subscription.update({
            where: { organizationId },
            data: { status: 'PAST_DUE' },
          })
          await prismaAuth.auditLog.create({
            data: {
              action: 'BILLING_PAYMENT_FAILED',
              entityType: 'Organization',
              entityId: organizationId,
              organizationId,
              details: 'Stripe invoice payment failed.',
            },
          })
          action = 'payment_failed'
        }
      }
      break
    }
    case 'customer.subscription.trial_will_end': {
      const subscription = event.data.object as StripeSubscriptionLike
      organizationId = await resolveOrganizationIdFromSubscription(subscription.id)
      if (organizationId) {
        await prismaAuth.auditLog.create({
          data: {
            action: 'BILLING_TRIAL_ENDING',
            entityType: 'Organization',
            entityId: organizationId,
            organizationId,
            details: 'Stripe trial will end soon.',
          },
        })
        action = 'trial_ending'
      }
      break
    }
    case 'account.updated': {
      const handled = await handleConnectAccountUpdated(event.data.object as StripeAccountLike)
      organizationId = handled.organizationId
      action = handled.action
      break
    }
    case 'transfer.created': {
      const handled = await handleTransferCreated(event.data.object as StripeTransferLike)
      organizationId = handled.organizationId
      action = handled.action
      break
    }
    case 'payout.failed': {
      const handled = await handlePayoutFailed(event.data.object as StripePayoutLike)
      organizationId = handled.organizationId
      action = handled.action
      break
    }
    default:
      action = 'unhandled'
      break
  }

  await recordWebhookEvent(event.id, event.type, event.data.object)

  return { received: true, action, organizationId }
}
