export type MembershipRole =
  | 'OWNER'
  | 'ADMIN'
  | 'CAMPAIGN_MANAGER'
  | 'LEGAL_COMPLIANCE'
  | 'FINANCE'
  | 'MEMBER'
  | 'VIEWER'

export type Permission =
  | 'view'
  | 'edit_content'
  | 'manage_content'
  | 'invite_members'
  | 'manage_members'
  | 'manage_settings'
  | 'delete_organization'
  | 'approve_contracts'
  | 'view_spend'
  | 'request_payouts'
  | 'approve_payouts'

const ROLE_PERMISSIONS: Record<MembershipRole, Permission[]> = {
  OWNER: [
    'view',
    'edit_content',
    'manage_content',
    'invite_members',
    'manage_members',
    'manage_settings',
    'delete_organization',
    'approve_contracts',
    'view_spend',
    'request_payouts',
    'approve_payouts',
  ],
  ADMIN: [
    'view',
    'edit_content',
    'manage_content',
    'invite_members',
    'manage_members',
    'manage_settings',
    'approve_contracts',
    'view_spend',
    'request_payouts',
    'approve_payouts',
  ],
  CAMPAIGN_MANAGER: ['view', 'edit_content', 'manage_content', 'invite_members', 'request_payouts'],
  LEGAL_COMPLIANCE: ['view', 'edit_content', 'approve_contracts'],
  FINANCE: ['view', 'view_spend', 'request_payouts', 'approve_payouts'],
  MEMBER: ['view', 'edit_content', 'manage_content'],
  VIEWER: ['view'],
}

export const ROLE_ORDER: MembershipRole[] = [
  'OWNER',
  'ADMIN',
  'CAMPAIGN_MANAGER',
  'LEGAL_COMPLIANCE',
  'FINANCE',
  'MEMBER',
  'VIEWER',
]

export function can(role: MembershipRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission)
}

export function atLeast(role: MembershipRole, minimum: MembershipRole): boolean {
  return ROLE_ORDER.indexOf(role) <= ROLE_ORDER.indexOf(minimum)
}

export function roleLabel(role: MembershipRole): string {
  return role.charAt(0) + role.slice(1).toLowerCase()
}
