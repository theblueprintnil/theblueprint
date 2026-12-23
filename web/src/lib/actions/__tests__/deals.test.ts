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
  auditCreate: null as null | ReturnType<typeof vi.fn>,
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

import {
  advanceDealStage,
  createComplianceRule,
  createDeal,
  decideApproval,
  requestApproval,
  saveContract,
  sendDealMessage,
} from '../deals'

function makeTx() {
  return {
    deal: {
      create: vi.fn(async () => ({ id: 'deal-1' })),
      findUnique: vi.fn(async () => ({
        id: 'deal-1',
        organizationId: 'org-1',
        stage: 'received',
        status: 'ACTIVE',
        title: 'Apex Launch',
        ownerUserId: 'u1',
      })),
      update: vi.fn(async () => ({ id: 'deal-1' })),
    },
    dealMilestone: {
      createMany: vi.fn(async () => ({ count: 1 })),
      findUnique: vi.fn(async () => ({ id: 'ms-1', dealId: 'deal-1' })),
      update: vi.fn(async () => ({ id: 'ms-1' })),
    },
    dealMessage: {
      create: vi.fn(async () => ({ id: 'msg-1' })),
    },
    dealApproval: {
      create: vi.fn(async () => ({ id: 'ap-1' })),
      findUnique: vi.fn(async () => ({
        id: 'ap-1',
        dealId: 'deal-1',
        targetType: 'milestone',
        targetId: 'ms-1',
        status: 'pending',
        note: null,
      })),
      update: vi.fn(async () => ({ id: 'ap-1' })),
    },
    dealContract: {
      create: vi.fn(async () => ({ id: 'ct-1' })),
      findUnique: vi.fn(async () => ({ id: 'ct-1', dealId: 'deal-1' })),
      update: vi.fn(async () => ({ id: 'ct-1' })),
    },
    complianceRule: {
      create: vi.fn(async () => ({ id: 'rule-1' })),
    },
  }
}

const baseDeal = {
  title: 'Apex Launch',
  brandName: 'Apex Nutrition',
  athleteName: 'Jordan Carter',
  amount: 3500,
  startDate: '2026-09-01',
  endDate: '2026-09-30',
  milestones: [{ label: 'Contract signed', dueDate: '2026-09-12' }],
}

describe('deals actions', () => {
  beforeEach(() => {
    h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: 'org-1' }
    h.role = 'OWNER'
    h.tx = makeTx()
    h.auditCreate = vi.fn(async () => ({}))
    h.withOrgCalls = []
  })

  it('createDeal creates a deal with milestones and audits within org context', async () => {
    const result = await createDeal(baseDeal)
    expect(result).toEqual({ success: true, dealId: 'deal-1' })
    expect(h.withOrgCalls).toEqual([{ userId: 'u1', organizationId: 'org-1' }])

    const dealArgs = h.tx!.deal.create.mock.calls[0][0]
    expect(dealArgs.data).toMatchObject({
      organizationId: 'org-1',
      title: 'Apex Launch',
      brandName: 'Apex Nutrition',
      athleteName: 'Jordan Carter',
      amount: 3500,
      stage: 'received',
      status: 'ACTIVE',
      ownerUserId: 'u1',
    })

    const milestoneArgs = h.tx!.dealMilestone.createMany.mock.calls[0][0]
    expect(milestoneArgs.data).toHaveLength(1)
    expect(milestoneArgs.data[0]).toMatchObject({
      dealId: 'deal-1',
      label: 'Contract signed',
      requiresApproval: true,
      sortOrder: 0,
    })

    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'deal.created',
          entityType: 'deal',
          entityId: 'deal-1',
          organizationId: 'org-1',
          actorId: 'u1',
        }),
      }),
    )
  })

  it('createDeal validates required fields and rejects unauthenticated/viewer callers', async () => {
    expect(await createDeal({ ...baseDeal, title: '   ' })).toEqual({ error: 'Title, brand and athlete are required' })

    h.user = null
    expect(await createDeal(baseDeal)).toEqual({ error: 'Unauthenticated' })

    h.user = { id: 'u1', name: 'Jordan Carter', email: 'j@example.com', currentOrganizationId: 'org-1' }
    h.role = 'VIEWER'
    expect(await createDeal(baseDeal)).toEqual({ error: 'Insufficient role' })
    expect(h.withOrgCalls).toHaveLength(0)
  })

  it('advanceDealStage performs a valid transition and audits it', async () => {
    const result = await advanceDealStage('deal-1', 'qualified')
    expect(result).toEqual({ success: true, stage: 'qualified' })

    expect(h.tx!.deal.update).toHaveBeenCalledWith({
      where: { id: 'deal-1' },
      data: { stage: 'qualified' },
    })
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'deal.stage.changed',
          entityId: 'deal-1',
          details: 'received -> qualified',
        }),
      }),
    )
  })

  it('advanceDealStage rejects invalid transitions and unknown stages', async () => {
    expect(await advanceDealStage('deal-1', 'signed')).toEqual({
      error: 'Invalid transition from received to signed',
    })
    expect(h.tx!.deal.update).not.toHaveBeenCalled()

    expect(await advanceDealStage('deal-1', 'bogus')).toEqual({ error: 'Unknown deal stage' })
  })

  it('advanceDealStage enforces per-stage role requirements', async () => {
    h.role = 'CAMPAIGN_MANAGER'
    expect(await advanceDealStage('deal-1', 'signed')).toEqual({ error: 'Insufficient role' })

    h.role = 'LEGAL_COMPLIANCE'
    h.tx!.deal.findUnique.mockResolvedValueOnce({
      id: 'deal-1',
      organizationId: 'org-1',
      stage: 'approval',
      status: 'ACTIVE',
      title: 'Apex Launch',
      ownerUserId: 'u1',
    })
    expect(await advanceDealStage('deal-1', 'signed')).toEqual({ success: true, stage: 'signed' })
  })

  it('advanceDealStage refuses deals from another organization', async () => {
    h.tx!.deal.findUnique.mockResolvedValueOnce({
      id: 'deal-1',
      organizationId: 'org-2',
      stage: 'received',
      status: 'ACTIVE',
      title: 'Other',
      ownerUserId: 'u1',
    })
    expect(await advanceDealStage('deal-1', 'qualified')).toEqual({ error: 'Deal not found' })
  })

  it('sendDealMessage stores a trimmed message and audits it', async () => {
    const result = await sendDealMessage('deal-1', '  Hello there  ')
    expect(result).toEqual({ success: true, messageId: 'msg-1' })
    expect(h.tx!.dealMessage.create).toHaveBeenCalledWith({
      data: { dealId: 'deal-1', authorId: 'u1', body: 'Hello there' },
    })
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'deal.message.sent', entityId: 'deal-1' }),
      }),
    )
  })

  it('sendDealMessage validates body and rejects viewer callers', async () => {
    expect(await sendDealMessage('deal-1', '   ')).toEqual({ error: 'Message body is required' })

    h.role = 'VIEWER'
    expect(await sendDealMessage('deal-1', 'hi')).toEqual({ error: 'Insufficient role' })
  })

  it('requestApproval creates a pending HITL approval and audits it', async () => {
    const result = await requestApproval({
      dealId: 'deal-1',
      targetType: 'milestone',
      targetId: 'ms-1',
    })
    expect(result).toEqual({ success: true, approvalId: 'ap-1' })
    expect(h.tx!.dealApproval.create).toHaveBeenCalledWith({
      data: {
        dealId: 'deal-1',
        targetType: 'milestone',
        targetId: 'ms-1',
        requestedBy: 'u1',
        status: 'pending',
        note: null,
      },
    })
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'deal.approval.requested', entityId: 'deal-1' }),
      }),
    )
  })

  it('decideApproval approves a milestone and updates the milestone record', async () => {
    h.role = 'LEGAL_COMPLIANCE'
    const result = await decideApproval('ap-1', 'approved', 'Looks good')
    expect(result).toEqual({ success: true })

    expect(h.tx!.dealApproval.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ap-1' },
        data: expect.objectContaining({ status: 'approved', decidedBy: 'u1', note: 'Looks good' }),
      }),
    )
    expect(h.tx!.dealMilestone.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ms-1' },
        data: expect.objectContaining({ status: 'approved', approvedBy: 'u1' }),
      }),
    )
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'deal.approval.approved' }),
      }),
    )
  })

  it('decideApproval on a contract updates the contract review state', async () => {
    h.tx!.dealApproval.findUnique.mockResolvedValueOnce({
      id: 'ap-1',
      dealId: 'deal-1',
      targetType: 'contract',
      targetId: 'ct-1',
      status: 'pending',
      note: null,
    })
    const result = await decideApproval('ap-1', 'rejected')
    expect(result).toEqual({ success: true })
    expect(h.tx!.dealContract.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ct-1' },
        data: expect.objectContaining({ status: 'rejected', reviewedBy: 'u1' }),
      }),
    )
  })

  it('decideApproval rejects non-approver roles and already-decided approvals', async () => {
    h.role = 'CAMPAIGN_MANAGER'
    expect(await decideApproval('ap-1', 'approved')).toEqual({ error: 'Insufficient role' })

    h.role = 'OWNER'
    h.tx!.dealApproval.findUnique.mockResolvedValueOnce({
      id: 'ap-1',
      dealId: 'deal-1',
      targetType: 'milestone',
      targetId: 'ms-1',
      status: 'approved',
      note: null,
    })
    expect(await decideApproval('ap-1', 'approved')).toEqual({ error: 'Approval already decided' })
  })

  it('saveContract creates a draft contract and audits it', async () => {
    const result = await saveContract({ dealId: 'deal-1', title: 'NIL Agreement — v1' })
    expect(result).toEqual({ success: true, contractId: 'ct-1' })
    expect(h.tx!.dealContract.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          dealId: 'deal-1',
          title: 'NIL Agreement — v1',
          status: 'draft',
          uploadedBy: 'u1',
        }),
      }),
    )
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'deal.contract.uploaded' }),
      }),
    )

    expect(await saveContract({ dealId: 'deal-1', title: '  ' })).toEqual({
      error: 'Contract title is required',
    })
  })

  it('createComplianceRule normalizes the code, audits, and gates to legal roles', async () => {
    const result = await createComplianceRule({
      code: ' ftc_disclosure ',
      label: 'FTC disclosure required',
      scope: 'deal',
      requiresDisclosure: true,
    })
    expect(result).toEqual({ success: true, ruleId: 'rule-1' })
    expect(h.tx!.complianceRule.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-1',
          code: 'FTC_DISCLOSURE',
          requiresDisclosure: true,
          isActive: true,
        }),
      }),
    )
    expect(h.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'compliance.rule.created',
          entityType: 'compliance_rule',
          entityId: 'rule-1',
        }),
      }),
    )

    h.role = 'FINANCE'
    expect(
      await createComplianceRule({ code: 'NO_ALCOHOL', label: 'No alcohol' }),
    ).toEqual({ error: 'Insufficient role' })
  })
})
