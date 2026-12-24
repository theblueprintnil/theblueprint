import { vi } from 'vitest'

export const AT = new Date('2026-12-23T12:00:00Z')

export function dobForAge(age: number): Date {
  return new Date(Date.UTC(AT.getUTCFullYear() - age, 0, 15))
}

const h = vi.hoisted(() => ({
  user: null as null | { id: string; name: string; email: string; currentOrganizationId: null },
  org: null as null | { id: string; name: string },
  role: null as null | string,
  execution: null as null | {
    id: string
    threadId: string
    status: string
    athleteId: string
    ageTier: string | null
  },
  dateOfBirth: null as Date | null,
  requests: [] as Array<{
    id: string
    status: string
    guardianUserId: string
    decidedAt: Date | null
    athleteId: string
    targetId: string
  }>,
  links: [] as Array<{ athleteId: string; guardianUserId: string }>,
  tx: null as unknown,
  withOrgCalls: [] as Array<{ userId: string; organizationId: string }>,
  resumes: [] as unknown[],
  revalidated: [] as string[],
}))

export { h }

vi.mock('@/lib/session', () => ({ getSessionUser: vi.fn(async () => h.user) }))

vi.mock('@/lib/organizations', () => ({
  getMembershipRole: vi.fn(async () => h.role),
  resolveActiveOrganization: vi.fn(async () => h.org),
}))

vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn(() => undefined) })) }))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn((path: string) => {
    h.revalidated.push(path)
  }),
}))

vi.mock('@/lib/billing/entitlements', () => ({
  getEntitlementSnapshot: vi.fn(async () => ({
    plan: 'STARTER',
    seatsLimit: 1,
    aiCreditsMonthly: 250,
    aiCreditsUsed: 0,
    modules: ['studio'],
    status: 'ACTIVE',
    demoExpiresAt: null,
    currentPeriodEnd: null,
    trialEnd: null,
    cancelAtPeriodEnd: false,
  })),
}))

vi.mock('../celery-client', () => ({
  dispatchResume: vi.fn(async (args: unknown) => {
    h.resumes.push(args)
  }),
  dispatchStart: vi.fn(),
  dispatchCancelTask: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  prismaAuth: {
    agentTaskExecution: { findFirst: vi.fn(async () => h.execution) },
    athlete: { findUnique: vi.fn(async () => (h.dateOfBirth ? { dateOfBirth: h.dateOfBirth } : null)) },
    approvalRequest: { findMany: vi.fn(async () => h.requests) },
    guardianLink: {
      findMany: vi.fn(async () => h.links),
      findFirst: vi.fn(async () => h.links[0] ?? null),
    },
  },
  withOrgContext: vi.fn(
    async (userId: string, organizationId: string, fn: (tx: never) => Promise<unknown>) => {
      h.withOrgCalls.push({ userId, organizationId })
      return fn(h.tx as never)
    },
  ),
}))

type AuditArgs = { data: { action: string; details: string } }

export function makeTx(pending: { id: string } | null = null) {
  const tx = {
    agentTaskExecution: {
      updateMany: vi.fn<(args: unknown) => Promise<{ count: number }>>(async () => ({ count: 1 })),
    },
    auditLog: {
      create: vi.fn<(args: AuditArgs) => Promise<void>>(async () => undefined),
    },
    approvalRequest: {
      findFirst: vi.fn<() => Promise<{ id: string } | null>>(async () => pending),
      create: vi.fn<(args: { data: Record<string, unknown> }) => Promise<{ id: string }>>(
        async ({ data }) => ({ id: 'req-new', ...(data as object) }),
      ),
    },
  }
  h.tx = tx
  return tx
}

export function auditEvents(tx: ReturnType<typeof makeTx>) {
  return tx.auditLog.create.mock.calls.map((call) => ({
    action: call[0].data.action,
    details: JSON.parse(call[0].data.details) as Record<string, unknown>,
  }))
}

export function resetGateState() {
  h.user = { id: 'u1', name: 'Jordan Carter', email: 'jordan@example.com', currentOrganizationId: null }
  h.org = { id: 'org-1', name: 'Carter Athletics' }
  h.role = 'OWNER'
  h.execution = {
    id: 'exec-1',
    threadId: 'thread-1',
    status: 'PENDING_APPROVAL',
    athleteId: 'athlete-1',
    ageTier: 'JUNIOR',
  }
  h.dateOfBirth = null
  h.requests = []
  h.links = []
  h.withOrgCalls = []
  h.resumes = []
  h.revalidated = []
}
