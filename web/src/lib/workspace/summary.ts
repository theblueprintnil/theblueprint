import { stageLabel } from '@/lib/deal-pipeline'
import { DEAL_STAGES, type DealStage } from '@/lib/types'

export interface MetricRow {
  views: number
  likes: number
  comments: number
  shares: number
  reach: number
}

export interface MetricTotals extends MetricRow {
  submissions: number
}

export function summarizeMetrics(rows: MetricRow[]): MetricTotals {
  return rows.reduce<MetricTotals>(
    (totals, row) => ({
      views: totals.views + row.views,
      likes: totals.likes + row.likes,
      comments: totals.comments + row.comments,
      shares: totals.shares + row.shares,
      reach: totals.reach + row.reach,
      submissions: totals.submissions + 1,
    }),
    { views: 0, likes: 0, comments: 0, shares: 0, reach: 0, submissions: 0 },
  )
}

export interface DealStageGroup<T> {
  stage: DealStage
  label: string
  deals: T[]
}

export function groupDealsByStage<T extends { stage: string }>(deals: T[]): {
  groups: DealStageGroup<T>[]
  unmatched: T[]
} {
  const groups: DealStageGroup<T>[] = DEAL_STAGES.map((stage) => ({
    stage,
    label: stageLabel(stage),
    deals: [],
  }))
  const byStage = new Map<string, DealStageGroup<T>>(
    groups.map((group) => [group.stage as string, group]),
  )
  const unmatched: T[] = []
  for (const deal of deals) {
    const group = byStage.get(deal.stage)
    if (group) group.deals.push(deal)
    else unmatched.push(deal)
  }
  return { groups: groups.filter((group) => group.deals.length > 0), unmatched }
}

export function formatMoney(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount)
}
