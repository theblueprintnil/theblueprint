import { vi } from 'vitest'

import type { DeliverableSubmission } from '../sync'
import { submissionOf } from './fixtures'

export type DataArgs = { data: Record<string, unknown> }
export type UpdateArgs = { where: { id: string }; data: Record<string, unknown> }
export type State = {
  milestone: unknown
  existing: { id: string } | null
  submission: DeliverableSubmission | null
  created: Record<string, unknown>[]
  updates: UpdateArgs[]
  audits: DataArgs[]
}

export const VALID_INPUT = {
  milestoneId: 'ms-1',
  platform: 'INSTAGRAM',
  postUrl: 'https://www.instagram.com/p/1',
}

export function makeSubmitTx(): { tx: unknown; state: State } {
  const state: State = {
    milestone: { id: 'ms-1', status: 'approved', deal: { id: 'deal-1', organizationId: 'org-1' } },
    existing: null,
    submission: submissionOf(),
    created: [],
    updates: [],
    audits: [],
  }
  const tx = {
    dealMilestone: { findUnique: vi.fn(async () => state.milestone) },
    deliverableMetric: {
      findFirst: vi.fn(async () => state.existing),
      findUnique: vi.fn(async () => state.submission),
      create: vi.fn(async ({ data }: DataArgs) => {
        state.created.push(data)
        return { id: 'sub-new' }
      }),
      update: vi.fn(async (args: UpdateArgs) => {
        state.updates.push(args)
        return {}
      }),
    },
    auditLog: {
      create: vi.fn(async (args: DataArgs) => {
        state.audits.push(args)
        return {}
      }),
    },
  }
  return { tx, state }
}
