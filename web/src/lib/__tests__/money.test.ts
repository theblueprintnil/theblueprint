import { describe, expect, it } from 'vitest'

import { toMinorUnits } from '@/lib/money'

describe('toMinorUnits', () => {
  it('converts whole-dollar amounts to minor units', () => {
    expect(toMinorUnits(250)).toBe(25000)
    expect(toMinorUnits(0.1)).toBe(10)
  })

  it('rounds half up for values that are not exactly representable', () => {
    expect(toMinorUnits(1.005)).toBe(101)
    expect(toMinorUnits(249.99)).toBe(24999)
  })

  it('rounds a value just below the threshold upward so it stays gated', () => {
    expect(toMinorUnits(249.999999)).toBe(25000)
  })

  it('rejects non-finite amounts', () => {
    expect(() => toMinorUnits(Number.NaN)).toThrow(/finite/)
    expect(() => toMinorUnits(Number.POSITIVE_INFINITY)).toThrow(/finite/)
  })
})
