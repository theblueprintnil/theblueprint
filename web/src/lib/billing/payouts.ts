'use server'

import { requireRole } from '@/lib/authz'
import type { BrandRole } from '@/lib/authz'
import { prismaAuth, withOrgContext } from '@/lib/db'

import { createTransferForPayout } from './connect'
import { decide, getEntitlementSnapshot } from './entitlements'

export type PayoutActionResult =
  | { success: true; payoutId: string }
  | { success: false; error: string }

export type PayoutRequestInput = {
  milestoneId: string
  payeeName: string
  payeeEmail?: string | null
  payeeStripeAccountId?: string | null
  amountCents: number
  feeCents?: number
}

export type PayoutRow = {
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

export type LedgerRow = {
  id: string
  organizationId: string
  payoutId: string | null
  entryType: string
  direction: string
  amountCents: number
  currency: string
  idempotencyKey: string
  actorId: string | null
  memo: string | null
  createdAt: Date
}

type MilestoneRow = {
  id: string
  dealId: string
  deal: { id: string; organizationId: string | null }
}

type PayoutTx = {
  dealMilestone: {
    findUnique: (args: {
      where: { id: string }
      include: { deal: true }
    }) => Promise<MilestoneRow | null>
  }
  payout: {
    findUnique: (args: { where: { id?: string; milestoneId?: string } }) => Promise<PayoutRow | null>
    create: (args: { data: Record<string, unknown> }) => Promise<PayoutRow>
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<PayoutRow>
    findMany: (args: Record<string, unknown>) => Promise<PayoutRow[]>
  }
  ledgerEntry: {
    create: (args: { data: Record<string, unknown> }) => Promise<LedgerRow>
    findMany: (args: Record<string, unknown>) => Promise<LedgerRow[]>
  }
}

type AuthContext = { userId: string; organizationId: string; role: string }

async function authorize(allowedRoles: BrandRole[]): Promise<{ ctx: AuthContext } | { error: string }> {
  try {
    const auth = await requireRole(null, allowedRoles)
    if (!auth.organizationId) return { error: 'No active organization' }
    return { ctx: { userId: auth.userId, organizationId: auth.organizationId, role: auth.role } }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Unauthorized' }
  }
}

function netCentsOf(amountCents: number, feeCents: number): number {
  return Math.max(0, amountCents - feeCents)
}

async function writeAudit(params: {
  organizationId: string
  actorId: string
  action: string
  entityType: string
  entityId: string
  details?: string
}): Promise<void> {
  await prismaAuth.auditLog.create({
    data: {
      organizationId: params.organizationId,
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      details: params.details ?? null,
    },
  })
}

async function insertLedger(
  tx: PayoutTx,
  entry: {
    organizationId: string
    payoutId: string | null
    entryType: string
    direction: 'debit' | 'credit'
    amountCents: number
    currency: string
    idempotencyKey: string
    actorId: string | null
    memo: string | null
  },
): Promise<void> {
  try {
    await tx.ledgerEntry.create({ data: entry })
  } catch (err) {
    const code = (err as { code?: string }).code
    if (code !== 'P2002') throw err
  }
}

async function assertDealsEntitlement(organizationId: string): Promise<string | null> {
  const snapshot = await getEntitlementSnapshot(organizationId)
  if (!snapshot) return null
  const decision = decide(snapshot, 'deals')
  return decision.allowed ? null : decision.reason
}

export async function requestPayout(input: PayoutRequestInput): Promise<PayoutActionResult> {
  const auth = await authorize(['owner', 'admin', 'finance', 'campaign_manager'])
  if ('error' in auth) return { success: false, error: auth.error }
  const { ctx } = auth

  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    return { success: false, error: 'Payout amount must be greater than zero.' }
  }
  const feeCents = input.feeCents ?? 0
  if (!Number.isInteger(feeCents) || feeCents < 0 || feeCents > input.amountCents) {
    return { success: false, error: 'Fee must be between zero and the payout amount.' }
  }
  if (!input.payeeName.trim()) {
    return { success: false, error: 'Payee name is required.' }
  }

  const entitlementError = await assertDealsEntitlement(ctx.organizationId)
  if (entitlementError) return { success: false, error: entitlementError }

  type RequestOutcome = { error: string } | { payoutId: string }
  const result = await withOrgContext<RequestOutcome>(ctx.userId, ctx.organizationId, async (tx) => {
    const db = tx as unknown as PayoutTx
    const milestone = await db.dealMilestone.findUnique({
      where: { id: input.milestoneId },
      include: { deal: true },
    })
    if (!milestone || milestone.deal.organizationId !== ctx.organizationId) {
      return { error: 'Milestone not found.' }
    }
    const existing = await db.payout.findUnique({ where: { milestoneId: input.milestoneId } })
    if (existing) {
      return { error: 'A payout already exists for this milestone.' }
    }
    const payout = await db.payout.create({
      data: {
        organizationId: ctx.organizationId,
        dealId: milestone.dealId,
        milestoneId: input.milestoneId,
        payeeName: input.payeeName.trim(),
        payeeEmail: input.payeeEmail?.trim() || null,
        payeeStripeAccountId: input.payeeStripeAccountId?.trim() || null,
        amountCents: input.amountCents,
        feeCents,
        currency: 'usd',
        status: 'pending_signoff',
        requestedBy: ctx.userId,
      },
    })
    await insertLedger(db, {
      organizationId: ctx.organizationId,
      payoutId: payout.id,
      entryType: 'payout_requested',
      direction: 'debit',
      amountCents: input.amountCents,
      currency: 'usd',
      idempotencyKey: `payout:${payout.id}:requested`,
      actorId: ctx.userId,
      memo: `Payout requested for milestone ${input.milestoneId}.`,
    })
    if (feeCents > 0) {
      await insertLedger(db, {
        organizationId: ctx.organizationId,
        payoutId: payout.id,
        entryType: 'fee_assessed',
        direction: 'credit',
        amountCents: feeCents,
        currency: 'usd',
        idempotencyKey: `payout:${payout.id}:fee`,
        actorId: ctx.userId,
        memo: 'Payout fee assessed.',
      })
    }
    return { payoutId: payout.id }
  })

  if ('error' in result) return { success: false, error: result.error }

  await writeAudit({
    organizationId: ctx.organizationId,
    actorId: ctx.userId,
    action: 'payout.requested',
    entityType: 'payout',
    entityId: result.payoutId,
    details: `Payout of ${input.amountCents} cents requested for ${input.payeeName.trim()}.`,
  })
  return { success: true, payoutId: result.payoutId }
}

async function decidePayout(
  payoutId: string,
  decision: 'approved' | 'rejected',
  note: string | null,
): Promise<PayoutActionResult> {
  const auth = await authorize(['owner', 'admin', 'finance'])
  if ('error' in auth) return { success: false, error: auth.error }
  const { ctx } = auth

  type DecisionOutcome = { error: string } | { payoutId: string }
  const result = await withOrgContext<DecisionOutcome>(ctx.userId, ctx.organizationId, async (tx) => {
    const db = tx as unknown as PayoutTx
    const payout = await db.payout.findUnique({ where: { id: payoutId } })
    if (!payout || payout.organizationId !== ctx.organizationId) {
      return { error: 'Payout not found.' }
    }
    if (payout.requestedBy === ctx.userId) {
      return { error: 'Requesters cannot sign off on their own payout.' }
    }
    if (payout.status !== 'pending_signoff') {
      return { error: `Payout is ${payout.status} and cannot be ${decision}.` }
    }
    await db.payout.update({
      where: { id: payout.id },
      data: {
        status: decision,
        approvedBy: ctx.userId,
        approvedAt: new Date(),
        signoffNote: note?.trim() || null,
      },
    })
    await insertLedger(db, {
      organizationId: ctx.organizationId,
      payoutId: payout.id,
      entryType: decision === 'approved' ? 'approved' : 'rejected',
      direction: 'debit',
      amountCents: 0,
      currency: payout.currency,
      idempotencyKey: `payout:${payout.id}:${decision}`,
      actorId: ctx.userId,
      memo: note?.trim() || `Finance sign-off: ${decision}.`,
    })
    return { payoutId: payout.id }
  })

  if ('error' in result) return { success: false, error: result.error }

  await writeAudit({
    organizationId: ctx.organizationId,
    actorId: ctx.userId,
    action: `payout.${decision}`,
    entityType: 'payout',
    entityId: result.payoutId,
    details: note?.trim() || `Payout ${decision} by finance.`,
  })
  return { success: true, payoutId: result.payoutId }
}

export async function approvePayout(input: {
  payoutId: string
  note?: string | null
}): Promise<PayoutActionResult> {
  return decidePayout(input.payoutId, 'approved', input.note ?? null)
}

export async function rejectPayout(input: {
  payoutId: string
  note?: string | null
}): Promise<PayoutActionResult> {
  return decidePayout(input.payoutId, 'rejected', input.note ?? null)
}

export async function releasePayout(input: { payoutId: string }): Promise<PayoutActionResult> {
  const auth = await authorize(['owner', 'admin', 'finance'])
  if ('error' in auth) return { success: false, error: auth.error }
  const { ctx } = auth

  type PreparedOutcome = { error: string } | { payout: PayoutRow; netCents: number }
  const prepared = await withOrgContext<PreparedOutcome>(ctx.userId, ctx.organizationId, async (tx) => {
    const db = tx as unknown as PayoutTx
    const payout = await db.payout.findUnique({ where: { id: input.payoutId } })
    if (!payout || payout.organizationId !== ctx.organizationId) {
      return { error: 'Payout not found.' }
    }
    if (payout.status !== 'approved' && payout.status !== 'failed') {
      return { error: `Payout is ${payout.status} and cannot be released.` }
    }
    const netCents = netCentsOf(payout.amountCents, payout.feeCents)
    if (netCents <= 0) {
      return { error: 'Net payout amount must be greater than zero.' }
    }
    if (payout.status === 'approved') {
      await db.payout.update({
        where: { id: payout.id },
        data: { status: 'processing', failureReason: null },
      })
    }
    await insertLedger(db, {
      organizationId: ctx.organizationId,
      payoutId: payout.id,
      entryType: 'released',
      direction: 'debit',
      amountCents: netCents,
      currency: payout.currency,
      idempotencyKey: `payout:${payout.id}:released`,
      actorId: ctx.userId,
      memo: 'Payout transfer released to payee.',
    })
    return { payout, netCents }
  })

  if ('error' in prepared) return { success: false, error: prepared.error }

  try {
    const { transferId } = await createTransferForPayout(
      ctx.organizationId,
      {
        id: prepared.payout.id,
        netCents: prepared.netCents,
        currency: prepared.payout.currency,
        payeeStripeAccountId: prepared.payout.payeeStripeAccountId,
      },
      `payout:${prepared.payout.id}:transfer`,
    )
    await withOrgContext(ctx.userId, ctx.organizationId, async (tx) => {
      const db = tx as unknown as PayoutTx
      await db.payout.update({
        where: { id: prepared.payout.id },
        data: {
          status: 'paid',
          stripeTransferId: transferId,
          paidAt: new Date(),
          failureReason: null,
        },
      })
    })
    await writeAudit({
      organizationId: ctx.organizationId,
      actorId: ctx.userId,
      action: 'payout.released',
      entityType: 'payout',
      entityId: prepared.payout.id,
      details: `Transfer ${transferId} created for ${prepared.netCents} cents.`,
    })
    return { success: true, payoutId: prepared.payout.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Transfer failed.'
    await withOrgContext(ctx.userId, ctx.organizationId, async (tx) => {
      const db = tx as unknown as PayoutTx
      await db.payout.update({
        where: { id: prepared.payout.id },
        data: { status: 'failed', failureReason: message },
      })
      await insertLedger(db, {
        organizationId: ctx.organizationId,
        payoutId: prepared.payout.id,
        entryType: 'failed',
        direction: 'credit',
        amountCents: prepared.netCents,
        currency: prepared.payout.currency,
        idempotencyKey: `payout:${prepared.payout.id}:failed`,
        actorId: ctx.userId,
        memo: `Transfer failed: ${message}`,
      })
    })
    await writeAudit({
      organizationId: ctx.organizationId,
      actorId: ctx.userId,
      action: 'payout.failed',
      entityType: 'payout',
      entityId: prepared.payout.id,
      details: message,
    })
    return { success: false, error: message }
  }
}

export async function loadPayouts(): Promise<PayoutRow[]> {
  const auth = await authorize(['owner', 'admin', 'finance', 'campaign_manager'])
  if ('error' in auth) throw new Error(auth.error)
  const { ctx } = auth
  return withOrgContext(ctx.userId, ctx.organizationId, async (tx) => {
    const db = tx as unknown as PayoutTx
    return db.payout.findMany({
      where: { organizationId: ctx.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
  })
}

export async function loadLedgerEntries(): Promise<LedgerRow[]> {
  const auth = await authorize(['owner', 'admin', 'finance', 'campaign_manager'])
  if ('error' in auth) throw new Error(auth.error)
  const { ctx } = auth
  return withOrgContext(ctx.userId, ctx.organizationId, async (tx) => {
    const db = tx as unknown as PayoutTx
    return db.ledgerEntry.findMany({
      where: { organizationId: ctx.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
  })
}
