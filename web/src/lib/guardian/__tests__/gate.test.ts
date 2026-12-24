import { describe, expect, it } from 'vitest'

import {
  buildGuardianGateContext,
  evaluateGuardianGate,
  selectGuardianApproval,
  summarizeGuardianGate,
} from '../gate'
import type { GuardianApprovalRequestRow } from '../gate'

const AT = new Date('2026-12-23T12:00:00Z')

function dobForAge(age: number): Date {
  return new Date(Date.UTC(AT.getUTCFullYear() - age, 0, 15))
}

function request(overrides: Partial<GuardianApprovalRequestRow> = {}): GuardianApprovalRequestRow {
  return { id: 'req-1', status: 'pending', guardianUserId: 'guardian-1', decidedAt: null, ...overrides }
}

function approvalOf(overrides: Partial<{
  id: string
  status: string
  guardianUserId: string
  guardianLinkActive: boolean
  decidedAt: Date | null
}> = {}) {
  return {
    id: 'req-1',
    status: 'approved',
    guardianUserId: 'guardian-1',
    guardianLinkActive: true,
    decidedAt: AT,
    ...overrides,
  }
}

describe('buildGuardianGateContext', () => {
  it('resolves the tier from the date of birth at the time of the action', () => {
    const build = (age: number) =>
      buildGuardianGateContext({ dateOfBirth: dobForAge(age), requests: [], activeGuardianIds: new Set(), at: AT })
    expect(build(10).tier).toBe('8-12')
    expect(build(12).tier).toBe('8-12')
    expect(build(13).tier).toBe('13-17')
    expect(build(17).tier).toBe('13-17')
    expect(build(18).tier).toBe('18-24')
  })

  it('fails closed when the date of birth is missing and reports it as missing data', () => {
    const missing = buildGuardianGateContext({
      dateOfBirth: null,
      requests: [],
      activeGuardianIds: new Set(['guardian-1']),
      at: AT,
    })
    expect(missing).toMatchObject({ tier: '8-12', dateOfBirthKnown: false, hasActiveGuardian: true })
    expect(evaluateGuardianGate(missing)).toMatchObject({ allowed: false, missingDateOfBirth: true })
  })
})

describe('evaluateGuardianGate', () => {
  it('lets adult athletes through without guardian involvement', () => {
    expect(
      evaluateGuardianGate({
        tier: '18-24',
        dateOfBirthKnown: true,
        approval: null,
        hasActiveGuardian: false,
      }),
    ).toEqual({ allowed: true, tier: '18-24', mode: 'adult', approvalRequestId: null })
  })

  it('blocks publishing for the 8-12 tier even with an approved guardian request', () => {
    expect(
      evaluateGuardianGate({
        tier: '8-12',
        dateOfBirthKnown: true,
        hasActiveGuardian: true,
        approval: approvalOf(),
      }),
    ).toEqual({
      allowed: false,
      tier: '8-12',
      reason: 'publish_blocked',
      approvalRequestStatus: 'approved',
      missingDateOfBirth: false,
    })
  })

  it('requires an active guardian link before a 13-17 approval can pass', () => {
    expect(
      evaluateGuardianGate({
        tier: '13-17',
        dateOfBirthKnown: true,
        approval: null,
        hasActiveGuardian: false,
      }),
    ).toMatchObject({ allowed: false, reason: 'guardian_link_missing' })
  })

  it('requires an approved request from a guardian whose link is still active', () => {
    const base = { tier: '13-17' as const, dateOfBirthKnown: true, hasActiveGuardian: true }
    expect(evaluateGuardianGate({ ...base, approval: approvalOf({ status: 'pending', decidedAt: null }) })).toMatchObject({
      allowed: false,
      reason: 'guardian_approval_required',
      approvalRequestStatus: 'pending',
    })
    expect(evaluateGuardianGate({ ...base, approval: approvalOf({ guardianLinkActive: false }) })).toMatchObject({
      allowed: false,
      reason: 'guardian_approval_required',
      approvalRequestStatus: 'approved',
    })
    expect(evaluateGuardianGate({ ...base, approval: approvalOf() })).toEqual({
      allowed: true,
      tier: '13-17',
      mode: 'guardian_approved',
      approvalRequestId: 'req-1',
    })
  })
})

describe('selectGuardianApproval', () => {
  it('prefers an approved request from an active guardian over a newer pending one', () => {
    const selected = selectGuardianApproval(
      [request({ id: 'req-new', status: 'pending' }), request({ id: 'req-approved', status: 'approved', decidedAt: AT })],
      new Set(['guardian-1']),
    )
    expect(selected).toMatchObject({ id: 'req-approved', status: 'approved', guardianLinkActive: true })
  })

  it('marks approvals from guardians whose link was revoked and returns null without requests', () => {
    expect(selectGuardianApproval([request({ status: 'approved' })], new Set())).toMatchObject({
      guardianLinkActive: false,
    })
    expect(selectGuardianApproval([], new Set(['guardian-1']))).toBeNull()
  })
})

describe('summarizeGuardianGate', () => {
  it('explains a missing date of birth instead of claiming the athlete is under 13', () => {
    const blocked = (missingDateOfBirth: boolean) =>
      summarizeGuardianGate({
        allowed: false,
        tier: '8-12',
        reason: 'publish_blocked',
        approvalRequestStatus: null,
        missingDateOfBirth,
      })
    expect(blocked(true)).toMatchObject({ state: 'blocked' })
    expect(blocked(true).message).toContain('date of birth is missing')
    expect(blocked(false).message).toContain('under 13')
  })

  it('maps every verdict to a display state', () => {
    const blocked = (reason: 'guardian_link_missing' | 'guardian_approval_required') =>
      summarizeGuardianGate({
        allowed: false,
        tier: '13-17',
        reason,
        approvalRequestStatus: 'pending',
        missingDateOfBirth: false,
      }).state
    expect(
      summarizeGuardianGate({ allowed: true, tier: '18-24', mode: 'adult', approvalRequestId: null }).state,
    ).toBe('adult')
    expect(
      summarizeGuardianGate({ allowed: true, tier: '13-17', mode: 'guardian_approved', approvalRequestId: 'req-1' })
        .state,
    ).toBe('ready')
    expect(blocked('guardian_link_missing')).toBe('no_guardian')
    expect(blocked('guardian_approval_required')).toBe('waiting')
  })
})
