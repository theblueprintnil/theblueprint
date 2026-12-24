import { beforeEach, describe, expect, it } from 'vitest'

import { dobForAge, h, makeTx, resetGateState } from './agent-gate-testkit'

import { requestGuardianApprovalForExecution } from '../actions'

describe('requestGuardianApprovalForExecution', () => {
  beforeEach(() => {
    resetGateState()
    h.dateOfBirth = dobForAge(15)
  })

  it('creates a pending content approval for the most recent active guardian', async () => {
    h.links = [{ athleteId: 'athlete-1', guardianUserId: 'guardian-1' }]
    const tx = makeTx()
    const result = await requestGuardianApprovalForExecution({ executionId: 'exec-1' })
    expect(result).toEqual({
      ok: true,
      message: 'Guardian approval requested. Publishing unlocks once the guardian approves.',
    })
    expect(tx.approvalRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-1',
          athleteId: 'athlete-1',
          guardianUserId: 'guardian-1',
          targetType: 'content',
          targetId: 'exec-1',
          status: 'pending',
        }),
      }),
    )
    const events = tx.auditLog.create.mock.calls.map((call) => call[0].data.action)
    expect(events).toEqual(['GUARDIAN_APPROVAL_REQUESTED'])
    expect(h.revalidated).toContain('/app/studio')
  })

  it('refuses when no guardian is linked or a request is already pending', async () => {
    h.links = []
    makeTx()
    expect(await requestGuardianApprovalForExecution({ executionId: 'exec-1' })).toEqual({
      ok: false,
      error: 'No active guardian is linked to this athlete.',
    })

    h.links = [{ athleteId: 'athlete-1', guardianUserId: 'guardian-1' }]
    const tx = makeTx({ id: 'req-pending' })
    expect(await requestGuardianApprovalForExecution({ executionId: 'exec-1' })).toEqual({
      ok: false,
      error: 'A guardian approval request is already pending for this content.',
    })
    expect(tx.approvalRequest.create).not.toHaveBeenCalled()
  })

  it('rejects members who are not owners or admins before any write', async () => {
    h.role = 'MEMBER'
    h.links = [{ athleteId: 'athlete-1', guardianUserId: 'guardian-1' }]
    makeTx()
    const result = await requestGuardianApprovalForExecution({ executionId: 'exec-1' })
    expect(result).toEqual({ ok: false, error: 'Only owners and admins can request guardian approval.' })
    expect(h.withOrgCalls).toHaveLength(0)
  })
})
