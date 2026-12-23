import type { BrandRole } from './authz'
import type { DealStage } from './types'

export const DEAL_STAGE_TRANSITIONS: Record<DealStage, DealStage[]> = {
  received: ['qualified', 'closed'],
  qualified: ['athlete_review', 'closed'],
  athlete_review: ['negotiation', 'closed'],
  negotiation: ['contract_review', 'closed'],
  contract_review: ['approval', 'closed'],
  approval: ['signed', 'closed'],
  signed: ['fulfilled', 'closed'],
  fulfilled: ['closed'],
  closed: [],
}

export const DEAL_STAGE_ROLES: Record<DealStage, BrandRole[]> = {
  received: ['owner', 'campaign_manager'],
  qualified: ['owner', 'campaign_manager'],
  athlete_review: ['owner', 'campaign_manager'],
  negotiation: ['owner', 'campaign_manager'],
  contract_review: ['owner', 'campaign_manager', 'legal_compliance'],
  approval: ['owner', 'legal_compliance'],
  signed: ['owner', 'legal_compliance'],
  fulfilled: ['owner', 'campaign_manager'],
  closed: ['owner', 'legal_compliance'],
}

export function isDealStage(value: string): value is DealStage {
  return Object.prototype.hasOwnProperty.call(DEAL_STAGE_TRANSITIONS, value)
}

export function allowedNextStages(from: string): DealStage[] {
  return DEAL_STAGE_TRANSITIONS[from as DealStage] ?? []
}

export function canTransition(from: string, to: string): boolean {
  const allowed = DEAL_STAGE_TRANSITIONS[from as DealStage]
  if (!allowed) return false
  return allowed.includes(to as DealStage)
}

export function rolesForTransition(to: string): BrandRole[] {
  return DEAL_STAGE_ROLES[to as DealStage] ?? []
}

export function stageRequiresApproval(stage: string): boolean {
  return stage === 'approval'
}
