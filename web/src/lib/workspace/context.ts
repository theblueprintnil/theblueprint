import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { resolveActiveOrganization, type UserOrganization } from '@/lib/organizations'
import { getSessionUser } from '@/lib/session'

export interface WorkspaceSession {
  user: { id: string; name: string; email: string }
  org: UserOrganization
}

export async function requireWorkspace(): Promise<WorkspaceSession> {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const store = await cookies()
  const org = await resolveActiveOrganization(
    user.id,
    store.get('blueprint_org')?.value ?? user.currentOrganizationId,
  )
  if (!org) redirect('/onboarding/workspace-type')
  return { user: { id: user.id, name: user.name, email: user.email }, org }
}
