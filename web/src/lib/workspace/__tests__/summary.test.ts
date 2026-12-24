import { describe, expect, it } from 'vitest'

import { formatMoney, groupDealsByStage, summarizeMetrics } from '@/lib/workspace/summary'

describe('summarizeMetrics', () => {
  it('totals engagement metrics and counts submissions', () => {
    const totals = summarizeMetrics([
      { views: 100, likes: 10, comments: 2, shares: 1, reach: 80 },
      { views: 50, likes: 5, comments: 0, shares: 3, reach: 40 },
    ])
    expect(totals).toEqual({
      views: 150,
      likes: 15,
      comments: 2,
      shares: 4,
      reach: 120,
      submissions: 2,
    })
  })

  it('returns zeroed totals for an empty set', () => {
    expect(summarizeMetrics([])).toEqual({
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      reach: 0,
      submissions: 0,
    })
  })
})

describe('groupDealsByStage', () => {
  it('groups deals in pipeline order and drops empty stages', () => {
    const { groups, unmatched } = groupDealsByStage([
      { id: 'b', stage: 'negotiation' },
      { id: 'a', stage: 'received' },
      { id: 'c', stage: 'negotiation' },
    ])
    expect(groups.map((group) => group.stage)).toEqual(['received', 'negotiation'])
    expect(groups[0].label).toBe('received')
    expect(groups[1].deals.map((deal) => deal.id)).toEqual(['b', 'c'])
    expect(unmatched).toEqual([])
  })

  it('keeps deals with an unmapped stage out of the pipeline groups', () => {
    const { groups, unmatched } = groupDealsByStage([{ id: 'x', stage: 'mystery' }])
    expect(groups).toEqual([])
    expect(unmatched).toEqual([{ id: 'x', stage: 'mystery' }])
  })
})

describe('formatMoney', () => {
  it('formats whole-dollar amounts without cents', () => {
    expect(formatMoney(250)).toBe('$250')
  })

  it('formats fractional amounts with two decimals', () => {
    expect(formatMoney(249.99)).toBe('$249.99')
  })
})
