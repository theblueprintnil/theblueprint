import { describe, expect, it } from 'vitest'

import {
  allowedNextStages,
  canTransition,
  isDealStage,
  rolesForTransition,
  stageRequiresApproval,
} from '../deal-state'

describe('deal state machine', () => {
  it('allows sequential stage transitions', () => {
    expect(canTransition('received', 'qualified')).toBe(true)
    expect(canTransition('approval', 'signed')).toBe(true)
  })

  it('rejects skipped or backwards transitions', () => {
    expect(canTransition('received', 'signed')).toBe(false)
    expect(canTransition('qualified', 'received')).toBe(false)
    expect(canTransition('closed', 'received')).toBe(false)
  })

  it('allows closing from any open stage, with closed terminal', () => {
    expect(canTransition('received', 'closed')).toBe(true)
    expect(canTransition('fulfilled', 'closed')).toBe(true)
    expect(allowedNextStages('closed')).toEqual([])
  })

  it('returns allowed next stages for a known stage and empty for unknown', () => {
    expect(allowedNextStages('negotiation')).toEqual(['contract_review', 'closed'])
    expect(allowedNextStages('nope')).toEqual([])
  })

  it('identifies valid deal stages', () => {
    expect(isDealStage('contract_review')).toBe(true)
    expect(isDealStage('bogus')).toBe(false)
  })

  it('gates contract and signing transitions to legal roles', () => {
    expect(rolesForTransition('approval')).toEqual(['owner', 'legal_compliance'])
    expect(rolesForTransition('signed')).toEqual(['owner', 'legal_compliance'])
    expect(rolesForTransition('qualified')).toContain('campaign_manager')
  })

  it('flags the approval stage as requiring HITL approval', () => {
    expect(stageRequiresApproval('approval')).toBe(true)
    expect(stageRequiresApproval('negotiation')).toBe(false)
  })
})
