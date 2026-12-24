import { beforeEach, describe, expect, it } from 'vitest'

import { AT, auditEvents, dobForAge, h, makeTx, resetGateState } from './agent-gate-testkit'

import { approveAgentExecution, requestAgentRevision } from '../actions'

describe('approveAgentExecution guardian gate', () => {
  beforeEach(() => {
    resetGateState()
    makeTx()
  })

  it('lets an adult athlete approve and records the resolved tier in the audit event', async () => {
    h.dateOfBirth = dobForAge(20)
    const tx = makeTx()
    const result = await approveAgentExecution({ executionId: 'exec-1' })
    expect(result).toEqual({ ok: true })
    expect(h.resumes).toHaveLength(1)
    expect(tx.agentTaskExecution.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'APPROVED' }) }),
    )
    const events = auditEvents(tx)
    expect(events.map((event) => event.action)).toEqual(['AGENT_EXECUTION_APPROVED'])
    expect(events[0].details).toMatchObject({ tier: '18-24', guardianApprovalRequestId: null })
  })

  it('blocks an under-13 athlete before any status change or resume and audits the attempt', async () => {
    h.dateOfBirth = dobForAge(10)
    const tx = makeTx()
    const result = await approveAgentExecution({ executionId: 'exec-1' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('under 13')
    expect(tx.agentTaskExecution.updateMany).not.toHaveBeenCalled()
    expect(h.resumes).toHaveLength(0)
    const events = auditEvents(tx)
    expect(events.map((event) => event.action)).toEqual(['AGENT_EXECUTION_APPROVAL_BLOCKED'])
    expect(events[0].details).toMatchObject({
      tier: '8-12',
      reason: 'publish_blocked',
      snapshotTier: 'JUNIOR',
    })
  })

  it('fails closed and says so when the date of birth is missing', async () => {
    h.dateOfBirth = null
    const tx = makeTx()
    const result = await approveAgentExecution({ executionId: 'exec-1' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('date of birth is missing')
    expect(h.resumes).toHaveLength(0)
    expect(auditEvents(tx)[0].details).toMatchObject({ reason: 'publish_blocked' })
  })

  it('requires guardian approval for a 13-17 athlete', async () => {
    h.dateOfBirth = dobForAge(15)
    h.links = [{ athleteId: 'athlete-1', guardianUserId: 'guardian-1' }]
    const tx = makeTx()
    const result = await approveAgentExecution({ executionId: 'exec-1' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('Waiting for guardian approval')
    expect(h.resumes).toHaveLength(0)
    expect(auditEvents(tx)[0].details).toMatchObject({ tier: '13-17', reason: 'guardian_approval_required' })
  })

  it('accepts a 13-17 athlete once a linked guardian has approved the content', async () => {
    h.dateOfBirth = dobForAge(15)
    h.links = [{ athleteId: 'athlete-1', guardianUserId: 'guardian-1' }]
    h.requests = [
      {
        id: 'req-1',
        status: 'approved',
        guardianUserId: 'guardian-1',
        decidedAt: AT,
        athleteId: 'athlete-1',
        targetId: 'exec-1',
      },
    ]
    const tx = makeTx()
    const result = await approveAgentExecution({ executionId: 'exec-1' })
    expect(result).toEqual({ ok: true })
    expect(h.resumes).toHaveLength(1)
    expect(auditEvents(tx)[0].details).toMatchObject({ tier: '13-17', guardianApprovalRequestId: 'req-1' })
  })

  it('rejects a guardian approval whose link was revoked', async () => {
    h.dateOfBirth = dobForAge(15)
    h.links = []
    h.requests = [
      {
        id: 'req-1',
        status: 'approved',
        guardianUserId: 'guardian-1',
        decidedAt: AT,
        athleteId: 'athlete-1',
        targetId: 'exec-1',
      },
    ]
    makeTx()
    const result = await approveAgentExecution({ executionId: 'exec-1' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('guardian must be linked')
    expect(h.resumes).toHaveLength(0)
  })

  it('never gates revision requests', async () => {
    h.dateOfBirth = dobForAge(10)
    const tx = makeTx()
    const result = await requestAgentRevision({ executionId: 'exec-1', feedback: 'Shorter.' })
    expect(result).toEqual({ ok: true })
    expect(h.resumes).toHaveLength(1)
    expect(auditEvents(tx).map((event) => event.action)).toEqual(['AGENT_EXECUTION_REVISION_REQUESTED'])
  })
})
