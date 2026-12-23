import type { Prisma } from '@prisma/client'
import { prismaAuth } from '@/lib/db'

import { STALE_AFTER_MS, runMetricsSyncBatch } from './sync'
import type { DeliverableSubmission, SyncOutcome, SyncPatch } from './sync'

const CRON_ACTOR = 'cron:metrics-sync'

function staleCondition(now: Date): Prisma.DeliverableMetricWhereInput {
  const cutoff = new Date(now.getTime() - STALE_AFTER_MS)
  return {
    OR: [{ syncStatus: 'PENDING' }, { lastSyncedAt: null }, { lastSyncedAt: { lte: cutoff } }],
  }
}

function outcomeData(patch: SyncPatch): Prisma.DeliverableMetricUpdateInput {
  return {
    metrics: patch.metrics,
    views: patch.views,
    likes: patch.likes,
    comments: patch.comments,
    shares: patch.shares,
    reach: patch.reach,
    previousMetrics: patch.previousMetrics,
    syncStatus: patch.syncStatus,
    lastSyncedAt: patch.lastSyncedAt,
    lastError: patch.lastError,
  }
}

export async function runCronMetricsSync(now: Date = new Date()) {
  return runMetricsSyncBatch({
    now,
    selectStale: async (limit) => {
      const rows = await prismaAuth.deliverableMetric.findMany({
        where: staleCondition(now),
        orderBy: [{ lastSyncedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
        take: limit,
      })
      return rows
    },
    commit: async (submission: DeliverableSubmission, outcome: SyncOutcome) => {
      await prismaAuth.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_org_id', $1, true)`,
          submission.organizationId,
        )
        await tx.deliverableMetric.update({
          where: { id: submission.id },
          data: outcomeData(outcome.patch),
        })
        await tx.auditLog.create({
          data: {
            organizationId: submission.organizationId,
            actorId: null,
            action: outcome.ok ? 'deliverable.metrics.synced' : 'deliverable.metrics.failed',
            entityType: 'deliverable_metric',
            entityId: submission.id,
            details: `${CRON_ACTOR} ${submission.platform} ${
              outcome.ok ? `views=${outcome.patch.views}` : outcome.patch.lastError
            }`,
          },
        })
      })
    },
  })
}
