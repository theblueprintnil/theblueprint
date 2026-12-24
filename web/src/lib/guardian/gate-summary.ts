import type { AgeTier } from './tier'
import type { GuardianGateVerdict } from './gate'

export type GuardianGateState = 'adult' | 'ready' | 'waiting' | 'no_guardian' | 'blocked'

export interface GuardianGateSummary {
  tier: AgeTier
  state: GuardianGateState
  approvalRequestStatus: string | null
  message: string
}

export function summarizeGuardianGate(verdict: GuardianGateVerdict): GuardianGateSummary {
  if (verdict.allowed) {
    return verdict.mode === 'adult'
      ? {
          tier: verdict.tier,
          state: 'adult',
          approvalRequestStatus: null,
          message: 'Adult athlete: standard human review applies.',
        }
      : {
          tier: verdict.tier,
          state: 'ready',
          approvalRequestStatus: 'approved',
          message: 'Guardian approval recorded. Both signatures are in place for publishing.',
        }
  }
  switch (verdict.reason) {
    case 'publish_blocked':
      return {
        tier: verdict.tier,
        state: 'blocked',
        approvalRequestStatus: verdict.approvalRequestStatus,
        message: verdict.missingDateOfBirth
          ? 'The athlete date of birth is missing, so publishing is blocked until the profile is completed.'
          : 'This athlete is under 13. Drafts can be reviewed, but publishing and export are blocked.',
      }
    case 'guardian_link_missing':
      return {
        tier: verdict.tier,
        state: 'no_guardian',
        approvalRequestStatus: verdict.approvalRequestStatus,
        message:
          'A guardian must be linked to this athlete before content can be approved for publishing.',
      }
    default:
      return {
        tier: verdict.tier,
        state: 'waiting',
        approvalRequestStatus: verdict.approvalRequestStatus,
        message:
          'Waiting for guardian approval. A linked guardian must approve this content before it can be published.',
      }
  }
}
