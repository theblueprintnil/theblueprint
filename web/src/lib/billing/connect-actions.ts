'use server'

import { requireRole } from '@/lib/authz'
import { createOnboardingLink, refreshConnectStatus } from './connect'

export type ConnectActionResult =
  | { success: true; url: string }
  | { success: false; error: string }

export type ConnectRefreshResult =
  | { success: true; status: string }
  | { success: false; error: string }

export async function startConnectOnboarding(): Promise<ConnectActionResult> {
  try {
    const auth = await requireRole(null, ['owner', 'admin', 'finance'])
    if (!auth.organizationId) return { success: false, error: 'No active organization' }
    const { url } = await createOnboardingLink(auth.organizationId, auth.userId)
    return { success: true, url }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unable to start Stripe onboarding.',
    }
  }
}

export async function refreshOwnConnectStatus(): Promise<ConnectRefreshResult> {
  try {
    const auth = await requireRole(null, ['owner', 'admin', 'finance'])
    if (!auth.organizationId) return { success: false, error: 'No active organization' }
    const state = await refreshConnectStatus(auth.organizationId, auth.userId)
    if (!state) return { success: false, error: 'No Stripe Connect account yet.' }
    return { success: true, status: state.onboardingStatus }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unable to refresh Connect status.',
    }
  }
}