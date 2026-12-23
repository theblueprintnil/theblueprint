import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  user: null as null | {
    id: string
    name: string
    email: string
    currentOrganizationId: string | null
  },
  role: null as null | string,
  tx: null as null | Record<string, Record<string, ReturnType<typeof vi.fn>>>,
  withOrgCalls: [] as Array<{ userId: string; organizationId: string }>,
}))

vi.mock('@/lib/session', () => ({
  getSessionUser: vi.fn(async () => h.user),
}))

vi.mock('@/lib/organizations', () => ({
  getMembershipRole: vi.fn(async () => h.role),
  resolveActiveOrganization: vi.fn(async () => null),
}))

vi.mock('@/lib/db', () => ({
  prismaAuth: {},
  withOrgContext: vi.fn(
    async (userId: string, organizationId: string, fn: (tx: never) => Promise<unknown>): Promise<unknown> => {
      h.withOrgCalls.push({ userId, organizationId })
      return fn(h.tx as never)
    },
  ),
}))

import {
  createApprovalRequest,
  createGuardianLink,
  decideApproval,
  grantGuardianConsent,
  revokeGuardianLink,
} from '../actions'

function yearsAgo(years: number): Date {
  const now = new Date()
  return new Date(now.getFullYear() - years, now.getMonth(), now.getDate())
}

function makeTx() {
  return {
    athlete: {
      findUnique: vi.fn(async () => ({ id: 'ath-1', dateOfBirth: yearsAgo(15) })),
    },
    guardianLink: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => ({
        id: 'gl-1',
        organizationId: 'org-1',
        athleteId: 'ath-1',
        guardianUserId: 'u1',
        revokedAt: null,
      })),
      create: vi.fn(async () => ({ id: 'gl-1' })),
      update: vi.fn(async () => ({ id: 'gl-1' })),
    },
    guardianConsent: {
      create: vi.fn(async () => ({ id: 'gc-1' })),
    },
    approvalRequest: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => ({
        id: 'ar-1',
        status: 'pending',
        athleteId: 'ath-1',
        guardianUserId: 'u1',
        organizationId: 'org-1',
        targetType: 'deal',
        targetId: 'deal-9',
        athlete: { dateOfBirth: yearsAgo(15) },
      })),
      create: vi.fn(async () => ({ id: 'ar-1' })),
      update: vi.fn(async () => ({ id: 'ar-1' })),
    },
    approvalDecision: {
      create: vi.fn(async () => ({ id: 'ad-1' })),
    },
    auditLog: {
      create: vi.fn(async () => ({ id: 'audit-1' })),
    },
  }
}

const OWNER = { id: 'u1', name: 'Owner', email: 'owner@example.com', currentOrganizationId: 'org-1' }

beforeEach(() => {
  h.user = OWNER
  h.role = 'OWNER'
  h.tx = makeTx()
  h.withOrgCalls = []
})

describe('authorization', () => {
  it('rejects unauthenticated callers before touching the database', async () => {
    h.user = null
    const result = await createGuardianLink({
      athleteId: 'ath-1',
      guardianUserId: 'u2',
      relationship: 'parent',
      verification: 'id-check',
    })
    expect(result).toEqual({ ok: false, error: 'Unauthenticated' })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('rejects callers with an insufficient role', async () => {
    h.role = 'VIEWER'
    const result = await createGuardianLink({
      athleteId: 'ath-1',
      guardianUserId: 'u2',
      relationship: 'parent',
      verification: 'id-check',
    })
    expect(result).toEqual({ ok: false, error: 'Insufficient role' })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('runs mutations inside the org-scoped transaction', async () => {
    await createGuardianLink({
      athleteId: 'ath-1',
      guardianUserId: 'u2',
      relationship: 'parent',
      verification: 'id-check',
    })
    expect(h.withOrgCalls).toEqual([{ userId: 'u1', organizationId: 'org-1' }])
  })
})

describe('createGuardianLink', () => {
  it('creates the link and writes an audit event', async () => {
    const result = await createGuardianLink({
      athleteId: 'ath-1',
      guardianUserId: 'u2',
      relationship: 'parent',
      verification: 'id-check',
    })
    expect(result).toEqual({ ok: true, id: 'gl-1' })
    expect(h.tx!.guardianLink.create).toHaveBeenCalledOnce()
    const audit = h.tx!.auditLog.create.mock.calls[0]![0] as { data: Record<string, unknown> }
    expect(audit.data).toMatchObject({
      action: 'guardian.link_created',
      entityType: 'GuardianLink',
      entityId: 'gl-1',
      actorId: 'u1',
      organizationId: 'org-1',
    })
  })

  it('rejects a duplicate active link', async () => {
    h.tx!.guardianLink.findFirst.mockResolvedValueOnce({ id: 'existing' })
    const result = await createGuardianLink({
      athleteId: 'ath-1',
      guardianUserId: 'u2',
      relationship: 'parent',
      verification: 'id-check',
    })
    expect(result.ok).toBe(false)
    expect(h.tx!.guardianLink.create).not.toHaveBeenCalled()
  })
})

describe('grantGuardianConsent', () => {
  it('rejects a revoked link', async () => {
    h.tx!.guardianLink.findUnique.mockResolvedValueOnce({
      id: 'gl-1',
      organizationId: 'org-1',
      athleteId: 'ath-1',
      revokedAt: new Date(),
    })
    const result = await grantGuardianConsent({ guardianLinkId: 'gl-1', scope: 'media_kit_sharing' })
    expect(result).toEqual({ ok: false, error: 'Guardian link is revoked' })
    expect(h.tx!.guardianConsent.create).not.toHaveBeenCalled()
  })

  it('creates the consent and writes an audit event', async () => {
    const result = await grantGuardianConsent({ guardianLinkId: 'gl-1', scope: 'deal_approval' })
    expect(result).toEqual({ ok: true, id: 'gc-1' })
    const audit = h.tx!.auditLog.create.mock.calls[0]![0] as { data: Record<string, unknown> }
    expect(audit.data).toMatchObject({
      action: 'guardian.consent_granted',
      entityType: 'GuardianConsent',
      entityId: 'gc-1',
    })
  })
})

describe('revokeGuardianLink', () => {
  it('sets revokedAt and writes an audit event', async () => {
    const result = await revokeGuardianLink('gl-1')
    expect(result).toEqual({ ok: true, id: 'gl-1' })
    expect(h.tx!.guardianLink.update).toHaveBeenCalledWith({
      where: { id: 'gl-1' },
      data: { revokedAt: expect.any(Date) },
    })
    const audit = h.tx!.auditLog.create.mock.calls[0]![0] as { data: Record<string, unknown> }
    expect(audit.data).toMatchObject({ action: 'guardian.link_revoked' })
  })

  it('rejects an already revoked link', async () => {
    h.tx!.guardianLink.findUnique.mockResolvedValueOnce({
      id: 'gl-1',
      organizationId: 'org-1',
      athleteId: 'ath-1',
      guardianUserId: 'u2',
      revokedAt: new Date(),
    })
    const result = await revokeGuardianLink('gl-1')
    expect(result).toEqual({ ok: false, error: 'Guardian link already revoked' })
  })
})

describe('createApprovalRequest', () => {
  it('rejects requests for athletes whose tier does not require approval', async () => {
    h.tx!.athlete.findUnique.mockResolvedValueOnce({ id: 'ath-1', dateOfBirth: yearsAgo(20) })
    const result = await createApprovalRequest({
      athleteId: 'ath-1',
      guardianUserId: 'u1',
      targetType: 'deal',
      targetId: 'deal-9',
    })
    expect(result).toEqual({ ok: false, error: 'Athlete tier does not require guardian approval' })
    expect(h.tx!.approvalRequest.create).not.toHaveBeenCalled()
  })

  it('creates a pending request and audit event for a minor athlete', async () => {
    const result = await createApprovalRequest({
      athleteId: 'ath-1',
      guardianUserId: 'u1',
      targetType: 'deal',
      targetId: 'deal-9',
    })
    expect(result).toEqual({ ok: true, id: 'ar-1', tier: '13-17' })
    const audit = h.tx!.auditLog.create.mock.calls[0]![0] as { data: Record<string, unknown> }
    expect(audit.data).toMatchObject({
      action: 'guardian.approval_requested',
      entityType: 'ApprovalRequest',
      entityId: 'ar-1',
    })
  })

  it('rejects a duplicate pending request for the same target', async () => {
    h.tx!.approvalRequest.findFirst.mockResolvedValueOnce({ id: 'existing' })
    const result = await createApprovalRequest({
      athleteId: 'ath-1',
      guardianUserId: 'u1',
      targetType: 'deal',
      targetId: 'deal-9',
    })
    expect(result.ok).toBe(false)
    expect(h.tx!.approvalRequest.create).not.toHaveBeenCalled()
  })
})

describe('decideApproval', () => {
  it('rejects a request that was already decided (immutability)', async () => {
    h.tx!.approvalRequest.findUnique.mockResolvedValueOnce({
      id: 'ar-1',
      status: 'approved',
      athleteId: 'ath-1',
      guardianUserId: 'u1',
      organizationId: 'org-1',
      targetType: 'deal',
      targetId: 'deal-9',
      athlete: { dateOfBirth: yearsAgo(15) },
    })
    const result = await decideApproval({ approvalRequestId: 'ar-1', decision: 'rejected' })
    expect(result).toEqual({ ok: false, error: 'Approval request already decided' })
    expect(h.tx!.approvalDecision.create).not.toHaveBeenCalled()
    expect(h.tx!.approvalRequest.update).not.toHaveBeenCalled()
  })

  it('rejects a decision from a user who is not the assigned guardian', async () => {
    h.tx!.approvalRequest.findUnique.mockResolvedValueOnce({
      id: 'ar-1',
      status: 'pending',
      athleteId: 'ath-1',
      guardianUserId: 'someone-else',
      organizationId: 'org-1',
      targetType: 'deal',
      targetId: 'deal-9',
      athlete: { dateOfBirth: yearsAgo(15) },
    })
    const result = await decideApproval({ approvalRequestId: 'ar-1', decision: 'approved' })
    expect(result).toEqual({ ok: false, error: 'Only the assigned guardian can decide' })
    expect(h.tx!.approvalDecision.create).not.toHaveBeenCalled()
  })

  it('records an immutable decision with a tier snapshot and audit event', async () => {
    const result = await decideApproval({
      approvalRequestId: 'ar-1',
      decision: 'approved',
      note: 'Looks good',
    })
    expect(result).toEqual({ ok: true, id: 'ad-1', status: 'approved', tier: '13-17' })

    expect(h.tx!.approvalRequest.update).toHaveBeenCalledWith({
      where: { id: 'ar-1' },
      data: {
        status: 'approved',
        decisionNote: 'Looks good',
        decidedAt: expect.any(Date),
        tierAtDecision: '13-17',
      },
    })

    const decision = h.tx!.approvalDecision.create.mock.calls[0]![0] as { data: Record<string, unknown> }
    expect(decision.data).toMatchObject({
      organizationId: 'org-1',
      approvalRequestId: 'ar-1',
      decidedBy: 'u1',
      decision: 'approved',
      note: 'Looks good',
      tierAtDecision: '13-17',
    })

    const audit = h.tx!.auditLog.create.mock.calls[0]![0] as { data: Record<string, unknown> }
    expect(audit.data).toMatchObject({
      action: 'guardian.approval_approved',
      entityType: 'ApprovalDecision',
      entityId: 'ad-1',
    })
  })
})
