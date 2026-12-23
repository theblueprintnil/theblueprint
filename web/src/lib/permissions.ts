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
  | 'submit_deliverables'
  | 'sync_metrics'
  | 'view_analytics'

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
    'submit_deliverables',
    'sync_metrics',
    'view_analytics',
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
    'submit_deliverables',
    'sync_metrics',
    'view_analytics',
  ],
  CAMPAIGN_MANAGER: [
    'view',
    'edit_content',
    'manage_content',
    'invite_members',
    'request_payouts',
    'submit_deliverables',
    'view_analytics',
  ],
  LEGAL_COMPLIANCE: ['view', 'edit_content', 'approve_contracts'],
  FINANCE: ['view', 'view_spend', 'request_payouts', 'approve_payouts', 'sync_metrics', 'view_analytics'],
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

export function rolesWith(permission: Permission): MembershipRole[] {
  return ROLE_ORDER.filter((role) => can(role, permission))
}

export function atLeast(role: MembershipRole, minimum: MembershipRole): boolean {
  return ROLE_ORDER.indexOf(role) <= ROLE_ORDER.indexOf(minimum)
}

export function roleLabel(role: MembershipRole): string {
  return role.charAt(0) + role.slice(1).toLowerCase()
}
