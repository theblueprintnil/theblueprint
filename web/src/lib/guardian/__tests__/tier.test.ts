import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  prismaAuth: {
    athlete: {
      findUnique: (...args: unknown[]) => h.findUnique(...args),
    },
  },
}))

import {
  blocksPublishExport,
  computeAgeTier,
  requiresDualSign,
  requiresGuardianApproval,
  resolveAthleteTier,
} from '../tier'

describe('computeAgeTier', () => {
  it('fails closed to 8-12 when date of birth is missing', () => {
    expect(computeAgeTier(null)).toBe('8-12')
  })

  it('fails closed to 8-12 on an invalid date', () => {
    expect(computeAgeTier(new Date('not-a-date'), new Date('2026-05-11T00:00:00Z'))).toBe('8-12')
  })

  it('fails closed to 8-12 when date of birth is in the future', () => {
    expect(computeAgeTier(new Date('2030-01-01T00:00:00Z'), new Date('2026-05-11T00:00:00Z'))).toBe('8-12')
  })

  it('maps the day before a 13th birthday to 8-12', () => {
    expect(computeAgeTier(new Date('2013-05-11T08:00:00Z'), new Date('2026-05-10T12:00:00Z'))).toBe('8-12')
  })

  it('maps the 13th birthday itself to 13-17', () => {
    expect(computeAgeTier(new Date('2013-05-11T08:00:00Z'), new Date('2026-05-11T12:00:00Z'))).toBe('13-17')
  })

  it('maps a 12-year-old to 8-12', () => {
    expect(computeAgeTier(new Date('2014-01-01T00:00:00Z'), new Date('2026-06-01T00:00:00Z'))).toBe('8-12')
  })

  it('maps the day before an 18th birthday to 13-17', () => {
    expect(computeAgeTier(new Date('2008-07-03T08:00:00Z'), new Date('2026-07-02T12:00:00Z'))).toBe('13-17')
  })

  it('maps the 18th birthday itself to 18-24', () => {
    expect(computeAgeTier(new Date('2008-07-03T08:00:00Z'), new Date('2026-07-03T12:00:00Z'))).toBe('18-24')
  })

  it('maps an adult to 18-24', () => {
    expect(computeAgeTier(new Date('1990-01-01T00:00:00Z'), new Date('2026-06-01T00:00:00Z'))).toBe('18-24')
  })

  it('handles leap-day birthdays', () => {
    expect(computeAgeTier(new Date('2012-02-29T00:00:00Z'), new Date('2025-02-28T00:00:00Z'))).toBe('8-12')
    expect(computeAgeTier(new Date('2012-02-29T00:00:00Z'), new Date('2025-03-01T00:00:00Z'))).toBe('13-17')
  })
})

describe('guardian gating predicates', () => {
  it('requires guardian approval for minors only', () => {
    expect(requiresGuardianApproval('8-12')).toBe(true)
    expect(requiresGuardianApproval('13-17')).toBe(true)
    expect(requiresGuardianApproval('18-24')).toBe(false)
  })

  it('requires dual sign only for 13-17', () => {
    expect(requiresDualSign('8-12')).toBe(false)
    expect(requiresDualSign('13-17')).toBe(true)
    expect(requiresDualSign('18-24')).toBe(false)
  })

  it('blocks publish/export only for 8-12', () => {
    expect(blocksPublishExport('8-12')).toBe(true)
    expect(blocksPublishExport('13-17')).toBe(false)
    expect(blocksPublishExport('18-24')).toBe(false)
  })
})

describe('resolveAthleteTier', () => {
  beforeEach(() => {
    h.findUnique.mockReset()
  })

  it('resolves the tier from the athlete date of birth', async () => {
    h.findUnique.mockResolvedValue({ dateOfBirth: new Date('2010-06-01T00:00:00Z') })
    const result = await resolveAthleteTier('ath-1', new Date('2026-06-01T00:00:00Z'))
    expect(result.tier).toBe('13-17')
  })

  it('fails closed when the athlete has no date of birth', async () => {
    h.findUnique.mockResolvedValue({ dateOfBirth: null })
    const result = await resolveAthleteTier('ath-1', new Date('2026-06-01T00:00:00Z'))
    expect(result.tier).toBe('8-12')
  })

  it('throws when the athlete does not exist', async () => {
    h.findUnique.mockResolvedValue(null)
    await expect(resolveAthleteTier('missing', new Date('2026-06-01T00:00:00Z'))).rejects.toThrow(
      'Athlete not found',
    )
  })
})
