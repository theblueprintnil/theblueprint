import { describe, expect, it } from 'vitest'

import type { EntitlementSnapshot } from '@/lib/billing/entitlements'
import { decideMediaKitAccess, hasMediaKitModule, isPaidSubscriber } from '../access'

function snapshot(overrides: Partial<EntitlementSnapshot>): EntitlementSnapshot {
  return {
    plan: 'STARTER',
    seatsLimit: 1,
    aiCreditsMonthly: 250,
    aiCreditsUsed: 0,
    modules: ['opportunities', 'media-kit', 'studio', 'deals'],
    status: 'ACTIVE',
    demoExpiresAt: null,
    currentPeriodEnd: null,
    trialEnd: null,
    cancelAtPeriodEnd: false,
    ...overrides,
  }
}

describe('hasMediaKitModule', () => {
  it('allows array module lists containing media-kit', () => {
    expect(hasMediaKitModule(snapshot({}))).toBe(true)
  })

  it('allows record module maps with media-kit enabled', () => {
    expect(
      hasMediaKitModule(
        snapshot({ modules: { 'media-kit': true, studio: true } as unknown as string[] }),
      ),
    ).toBe(true)
  })

  it('denies record module maps with media-kit disabled', () => {
    expect(
      hasMediaKitModule(
        snapshot({ modules: { 'media-kit': false, studio: true } as unknown as string[] }),
      ),
    ).toBe(false)
  })

  it('denies when the module list omits media-kit', () => {
    expect(hasMediaKitModule(snapshot({ modules: ['studio'] }))).toBe(false)
  })

  it('denies null modules', () => {
    expect(hasMediaKitModule(snapshot({ modules: null as unknown as string[] }))).toBe(false)
  })
})

describe('isPaidSubscriber', () => {
  it.each(['ACTIVE', 'TRIALING'])('allows paid plan with %s status', (status) => {
    expect(isPaidSubscriber(snapshot({ status: status as EntitlementSnapshot['status'] }))).toBe(
      true,
    )
  })

  it('denies the free DEMO plan even while active', () => {
    expect(isPaidSubscriber(snapshot({ plan: 'DEMO', status: 'demo_active' }))).toBe(false)
  })

  it('denies paid plans that are canceled, unpaid, or past due', () => {
    for (const status of ['CANCELED', 'UNPAID', 'PAST_DUE', 'demo_expired']) {
      expect(isPaidSubscriber(snapshot({ status: status as EntitlementSnapshot['status'] }))).toBe(
        false,
      )
    }
  })
})

describe('decideMediaKitAccess', () => {
  it('allows a paid active subscriber with the media-kit module', () => {
    const decision = decideMediaKitAccess(snapshot({}))
    expect(decision).toEqual({ allowed: true, reason: null })
  })

  it('denies when the plan lacks the media-kit module', () => {
    const decision = decideMediaKitAccess(snapshot({ modules: ['studio'] }))
    expect(decision.allowed).toBe(false)
    expect(decision.reason).toMatch(/not available on your current plan/i)
  })

  it('denies a demo trial user with a paid-subscription upgrade reason', () => {
    const decision = decideMediaKitAccess(
      snapshot({ plan: 'DEMO', status: 'demo_active', modules: ['media-kit', 'studio'] }),
    )
    expect(decision.allowed).toBe(false)
    expect(decision.reason).toMatch(/active paid subscription/i)
  })

  it('denies a canceled paid subscription', () => {
    const decision = decideMediaKitAccess(
      snapshot({ status: 'CANCELED', modules: ['media-kit', 'studio'] }),
    )
    expect(decision.allowed).toBe(false)
    expect(decision.reason).toMatch(/active paid subscription/i)
  })
})
