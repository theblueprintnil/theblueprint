import type { EntitlementSnapshot } from '@/lib/billing/entitlements'

export function hasStudioModule(snapshot: EntitlementSnapshot): boolean {
  const modules = snapshot.modules as string[] | Record<string, boolean> | null
  if (!modules) return false
  if (Array.isArray(modules)) return modules.includes('studio')
  return modules['studio'] === true
}