import type { EntitlementSnapshot } from '@/lib/billing/entitlements'

const PAID_STATUSES = new Set(['ACTIVE', 'TRIALING'])

function normalizeModules(snapshot: EntitlementSnapshot): string[] {
  const modules = snapshot.modules as string[] | Record<string, boolean> | null
  if (!modules) return []
  if (Array.isArray(modules)) return modules
  return Object.entries(modules)
    .filter(([, enabled]) => enabled === true)
    .map(([key]) => key)
}

export function hasMediaKitModule(snapshot: EntitlementSnapshot): boolean {
  return normalizeModules(snapshot).includes('media-kit')
}

export function isPaidSubscriber(snapshot: EntitlementSnapshot): boolean {
  return snapshot.plan !== 'DEMO' && PAID_STATUSES.has(snapshot.status)
}

export interface MediaKitAccess {
  allowed: boolean
  reason: string | null
}

export function decideMediaKitAccess(snapshot: EntitlementSnapshot): MediaKitAccess {
  if (!hasMediaKitModule(snapshot)) {
    return { allowed: false, reason: 'This feature is not available on your current plan.' }
  }
  if (!isPaidSubscriber(snapshot)) {
    return {
      allowed: false,
      reason: 'Media kit requires an active paid subscription. Upgrade from the demo to continue.',
    }
  }
  return { allowed: true, reason: null }
}
