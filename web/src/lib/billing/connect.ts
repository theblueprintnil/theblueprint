import type Stripe from 'stripe'

import { prismaAuth } from '../db'
import { appBaseUrl, getStripe } from './stripe'

export type ConnectOnboardingStatus = 'not_started' | 'pending' | 'restricted' | 'complete'

export interface ConnectAccountState {
  accountId: string
  onboardingStatus: ConnectOnboardingStatus
  payoutsEnabled: boolean
  chargesEnabled: boolean
}

export function deriveOnboardingStatus(account: Stripe.Account): ConnectOnboardingStatus {
  if (account.payouts_enabled && account.charges_enabled) return 'complete'
  const requirements = account.requirements
  const hasOutstanding =
    Boolean(requirements?.disabled_reason) ||
    (requirements?.currently_due?.length ?? 0) > 0 ||
    (requirements?.past_due?.length ?? 0) > 0
  if (hasOutstanding) return 'restricted'
  return account.details_submitted ? 'complete' : 'pending'
}

function toState(account: Stripe.Account): ConnectAccountState {
  return {
    accountId: account.id,
    onboardingStatus: deriveOnboardingStatus(account),
    payoutsEnabled: Boolean(account.payouts_enabled),
    chargesEnabled: Boolean(account.charges_enabled),
  }
}

async function recordConnectAudit(
  organizationId: string,
  action: string,
  details: string,
  actorId: string | null,
): Promise<void> {
  await prismaAuth.auditLog.create({
    data: {
      action,
      entityType: 'Organization',
      entityId: organizationId,
      organizationId,
      actorId,
      details,
    },
  })
}

export async function ensureConnectAccount(
  organizationId: string,
  actorId: string | null = null,
): Promise<ConnectAccountState> {
  const organization = await prismaAuth.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, stripeConnectAccountId: true },
  })
  if (!organization) {
    throw new Error('Organization not found')
  }

  if (organization.stripeConnectAccountId) {
    const existing = await getStripe().accounts.retrieve(organization.stripeConnectAccountId)
    return toState(existing)
  }

  const account = await getStripe().accounts.create({
    type: 'express',
    capabilities: { transfers: { requested: true } },
    metadata: { organization_id: organization.id, organization_name: organization.name },
  })
  const state = toState(account)

  await prismaAuth.organization.update({
    where: { id: organizationId },
    data: {
      stripeConnectAccountId: state.accountId,
      connectOnboardingStatus: state.onboardingStatus,
      connectPayoutsEnabled: state.payoutsEnabled,
      connectChargesEnabled: state.chargesEnabled,
    },
  })
  await recordConnectAudit(
    organizationId,
    'connect.account_created',
    `Stripe Connect account ${state.accountId} created.`,
    actorId,
  )
  return state
}

export async function createOnboardingLink(
  organizationId: string,
  actorId: string | null = null,
): Promise<{ url: string; accountId: string }> {
  const state = await ensureConnectAccount(organizationId, actorId)
  const baseUrl = appBaseUrl()
  const link = await getStripe().accountLinks.create({
    account: state.accountId,
    refresh_url: `${baseUrl}/app/brands/billing?connect=refresh`,
    return_url: `${baseUrl}/app/brands/billing?connect=return`,
    type: 'account_onboarding',
  })
  return { url: link.url, accountId: state.accountId }
}

export async function refreshConnectStatus(
  organizationId: string,
  actorId: string | null = null,
): Promise<ConnectAccountState | null> {
  const organization = await prismaAuth.organization.findUnique({
    where: { id: organizationId },
    select: {
      stripeConnectAccountId: true,
      connectOnboardingStatus: true,
      connectPayoutsEnabled: true,
      connectChargesEnabled: true,
    },
  })
  if (!organization?.stripeConnectAccountId) return null

  const account = await getStripe().accounts.retrieve(organization.stripeConnectAccountId)
  const state = toState(account)
  const changed =
    organization.connectOnboardingStatus !== state.onboardingStatus ||
    organization.connectPayoutsEnabled !== state.payoutsEnabled ||
    organization.connectChargesEnabled !== state.chargesEnabled

  await prismaAuth.organization.update({
    where: { id: organizationId },
    data: {
      connectOnboardingStatus: state.onboardingStatus,
      connectPayoutsEnabled: state.payoutsEnabled,
      connectChargesEnabled: state.chargesEnabled,
    },
  })
  if (changed) {
    await recordConnectAudit(
      organizationId,
      'connect.status_updated',
      `Onboarding status ${organization.connectOnboardingStatus} -> ${state.onboardingStatus}.`,
      actorId,
    )
  }
  return state
}

export async function createTransferForPayout(
  organizationId: string,
  payout: { id: string; netCents: number; currency: string; payeeStripeAccountId: string | null },
  idempotencyKey: string,
): Promise<{ transferId: string }> {
  const organization = await prismaAuth.organization.findUnique({
    where: { id: organizationId },
    select: { stripeConnectAccountId: true, connectPayoutsEnabled: true },
  })
  if (!organization?.stripeConnectAccountId) {
    throw new Error('Organization has no Stripe Connect account.')
  }
  if (!organization.connectPayoutsEnabled) {
    throw new Error('Stripe Connect payouts are not enabled for this organization.')
  }
  const destination = payout.payeeStripeAccountId ?? organization.stripeConnectAccountId
  const transfer = await getStripe().transfers.create(
    {
      amount: payout.netCents,
      currency: payout.currency,
      destination,
      transfer_group: `payout_${payout.id}`,
      metadata: { organization_id: organizationId, payout_id: payout.id },
    },
    { idempotencyKey },
  )
  return { transferId: transfer.id }
}
