import { getSessionUser } from './session'
import { getMembershipRole, resolveActiveOrganization } from './organizations'

export type BrandRole =
  | 'owner'
  | 'admin'
  | 'campaign_manager'
  | 'legal_compliance'
  | 'finance'
  | 'viewer'

const ROLE_ALIASES: Record<BrandRole, string[]> = {
  owner: ['OWNER'],
  admin: ['ADMIN'],
  campaign_manager: ['CAMPAIGN_MANAGER'],
  legal_compliance: ['LEGAL_COMPLIANCE'],
  finance: ['FINANCE'],
  viewer: ['VIEWER'],
}

export async function requireRole(
  orgId: string | null,
  allowedRoles: BrandRole[],
): Promise<{ userId: string; organizationId: string; role: string }> {
  const user = await getSessionUser()
  if (!user) {
    throw new Error('Unauthenticated')
  }

  const targetOrgId = orgId ?? user.currentOrganizationId
  if (!targetOrgId) {
    throw new Error('No active organization')
  }

  const role = await getMembershipRole(user.id, targetOrgId)
  if (!role) {
    throw new Error('Not a member of this organization')
  }

  const allowedDbRoles = allowedRoles.flatMap((r) => ROLE_ALIASES[r])
  if (!allowedDbRoles.includes(role)) {
    throw new Error('Insufficient role')
  }

  return { userId: user.id, organizationId: targetOrgId, role }
}

export async function resolveOrgContext(
  preferredOrganizationId?: string | null,
): Promise<{ userId: string; organizationId: string; role: string } | null> {
  const user = await getSessionUser()
  if (!user) return null

  const org = await resolveActiveOrganization(user.id, preferredOrganizationId ?? null)
  if (!org) return null

  return { userId: user.id, organizationId: org.id, role: org.role }
}

export function isBrandRole(role: string): role is BrandRole {
  return ['owner', 'admin', 'campaign_manager', 'legal_compliance', 'finance', 'viewer'].includes(role)
}

export function prismaRoleToBrandRole(role: string): BrandRole {
  switch (role) {
    case 'OWNER': return 'owner'
    case 'ADMIN': return 'admin'
    case 'CAMPAIGN_MANAGER': return 'campaign_manager'
    case 'LEGAL_COMPLIANCE': return 'legal_compliance'
    case 'FINANCE': return 'finance'
    case 'MEMBER':
    case 'VIEWER':
    default: return 'viewer'
  }
}