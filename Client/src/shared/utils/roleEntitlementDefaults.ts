import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import { checkFeatureMatching } from './features'
import { PERMISSION_TO_FEATURE_MAP, stripPermissionsForFeatures } from './permissionFeatureMap'

function finalizeMemberEntitlements(
  features: CRMFeature[],
  permissions: OrganizationPermission[]
): { features: CRMFeature[]; permissions: OrganizationPermission[] } {
  let resolved = stripPermissionsForFeatures(permissions, features)
  if (checkFeatureMatching(features, 'personal_hrms')) {
    resolved = Array.from(
      new Set([...resolved, ...PERSONAL_HRMS_SELF_SERVICE_PERMISSIONS])
    )
  }
  return { features, permissions: resolved }
}

export const ROLE_DEFAULT_FEATURES: Record<'hr' | 'manager' | 'agent' | 'other', CRMFeature[]> = {
  hr: ['hrms'],
  manager: ['leads', 'deals', 'calling', 'tasks', 'analytics', 'team_management', 'assignment_rules'],
  agent: ['leads', 'deals', 'calling', 'tasks', 'analytics'],
  other: [],
}

export const ROLE_DEFAULT_PERMISSIONS: Record<
  'hr' | 'manager' | 'agent' | 'other',
  OrganizationPermission[]
> = {
  hr: [
    'create_employees',
    'view_employees',
    'edit_employees',
    'manage_attendance',
    'manage_manual_attendance',
    'approve_leaves',
    'accept_leave_request',
    'manage_performance',
    'manage_documents',
    'manage_onboarding',
    'manage_offboarding',
    'create_hr_tasks',
    'change_team_password',
  ],
  manager: [
    'access_leads',
    'access_lead_profile',
    'access_open_tasks',
    'access_closed_tasks',
    'access_task_performance',
    'access_call_history',
    'access_caller_desk',
    'access_live_calls',
    'access_won_deals',
    'access_lost_deals',
    'create_task',
    'add_agents',
    'delete_agents',
    'module_access_leads',
    'module_access_deals',
    'module_access_calls',
    'module_access_tasks',
    'module_access_team',
    'view_plot_available',
    'view_tooltip_available',
    'view_plot_hold',
    'view_tooltip_hold',
    'view_unit_timeline',
    'available_for_calls',
    'edit_deal_stages',
    'edit_lead_status',
  ],
  agent: [
    'access_leads',
    'access_lead_profile',
    'access_open_tasks',
    'access_closed_tasks',
    'access_call_history',
    'access_caller_desk',
    'access_live_calls',
    'access_won_deals',
    'access_lost_deals',
    'create_task',
    'module_access_leads',
    'module_access_deals',
    'module_access_calls',
    'module_access_tasks',
    'available_for_calls',
    'edit_deal_stages',
    'edit_lead_status',
  ],
  other: [],
}

/** Self-service HRMS permissions for personal_hrms employees (own profile, attendance, leaves, tasks). */
export const PERSONAL_HRMS_SELF_SERVICE_PERMISSIONS: OrganizationPermission[] = [
  'module_access_hrms',
  'manage_attendance',
  'view_previous_month_attendance',
  'receive_leave',
  'edit_profile',
  'view_employees',
  'create_hr_tasks',
]

const MANAGER_FALLBACK_MODULE_PERMISSIONS: OrganizationPermission[] = [
  'module_access_leads',
  'module_access_deals',
  'module_access_calls',
  'module_access_tasks',
  'module_access_inventory',
  'module_access_team',
]

function capFeaturesByOrg(features: CRMFeature[], orgFeatures: CRMFeature[]): CRMFeature[] {
  if (orgFeatures.length === 0) {
    return features
  }
  return features.filter((feature) => checkFeatureMatching(orgFeatures, feature))
}

export function derivePermissionsForFeatures(
  features: CRMFeature[],
  role: 'hr' | 'manager' | 'agent' | 'other'
): OrganizationPermission[] {
  const rolePerms = ROLE_DEFAULT_PERMISSIONS[role]

  let permissions = rolePerms.filter((permission) => {
    const requiredFeature = PERMISSION_TO_FEATURE_MAP[permission]
    return !requiredFeature || checkFeatureMatching(features, requiredFeature)
  })

  if (role === 'manager') {
    const hasModulePerm = permissions.some((p) => p.startsWith('module_access_'))
    if (!hasModulePerm) {
      const fallback = MANAGER_FALLBACK_MODULE_PERMISSIONS.filter((permission) => {
        const requiredFeature = PERMISSION_TO_FEATURE_MAP[permission]
        return !requiredFeature || checkFeatureMatching(features, requiredFeature)
      })
      permissions = Array.from(new Set([...permissions, ...fallback]))
    }
  }

  if (checkFeatureMatching(features, 'assignment_rules')) {
    permissions.push('manage_assignment_rules')
  }

  if (checkFeatureMatching(features, 'personal_hrms')) {
    permissions = Array.from(
      new Set([...permissions, ...PERSONAL_HRMS_SELF_SERVICE_PERMISSIONS])
    )
  }

  return Array.from(new Set(permissions))
}

export function deriveFeaturesFromPermissions(
  permissions: OrganizationPermission[],
  role: 'hr' | 'manager' | 'agent' | 'other',
  orgFeatures: CRMFeature[]
): CRMFeature[] {
  const featureSet = new Set<CRMFeature>()
  for (const permission of permissions) {
    const feature = PERMISSION_TO_FEATURE_MAP[permission]
    if (feature) {
      featureSet.add(feature)
    }
  }

  let features = Array.from(featureSet)
  if (features.length === 0) {
    features = capFeaturesByOrg(ROLE_DEFAULT_FEATURES[role], orgFeatures)
  } else {
    features = capFeaturesByOrg(features, orgFeatures)
  }

  return features
}

export function resolveMemberEntitlements(input: {
  role: 'hr' | 'manager' | 'agent' | 'other'
  orgPermissions: OrganizationPermission[]
  orgFeatures: CRMFeature[]
  userPermissions?: OrganizationPermission[] | null
  userFeatures?: CRMFeature[] | null
  useExplicitEntitlements?: boolean
}): { permissions: OrganizationPermission[]; features: CRMFeature[] } {
  const { role, orgFeatures } = input
  const userPermissions = input.userPermissions ?? null
  const userFeatures = input.userFeatures ?? null

  const hasUserPermissions = userPermissions !== null && userPermissions.length > 0
  const hasUserFeatures = userFeatures !== null && userFeatures.length > 0

  if (
    input.useExplicitEntitlements &&
    userPermissions !== null &&
    userFeatures !== null
  ) {
    if (role === 'hr') {
      const features = capFeaturesByOrg(
        userFeatures.length > 0 ? userFeatures : ROLE_DEFAULT_FEATURES.hr,
        orgFeatures
      )
      return finalizeMemberEntitlements(features, userPermissions)
    }

    const features = capFeaturesByOrg(userFeatures, orgFeatures)
    return finalizeMemberEntitlements(features, userPermissions)
  }

  if (role === 'hr') {
    return {
      features: ['hrms'],
      permissions: hasUserPermissions ? userPermissions : ROLE_DEFAULT_PERMISSIONS.hr,
    }
  }

  if (!hasUserPermissions && !hasUserFeatures) {
    const features = capFeaturesByOrg(ROLE_DEFAULT_FEATURES[role], orgFeatures)
    return finalizeMemberEntitlements(features, derivePermissionsForFeatures(features, role))
  }

  if (hasUserFeatures && !hasUserPermissions) {
    const features = capFeaturesByOrg(userFeatures, orgFeatures)
    return finalizeMemberEntitlements(features, derivePermissionsForFeatures(features, role))
  }

  if (hasUserPermissions && !hasUserFeatures) {
    const features = deriveFeaturesFromPermissions(userPermissions, role, orgFeatures)
    return finalizeMemberEntitlements(features, userPermissions)
  }

  // Create/Edit User sends both arrays — empty permissions derive from enabled features (e.g. personal_hrms).
  const features = capFeaturesByOrg(userFeatures ?? [], orgFeatures)
  const permissions =
    userPermissions && userPermissions.length > 0
      ? userPermissions
      : derivePermissionsForFeatures(features, role)
  return finalizeMemberEntitlements(features, permissions)
}

/**
 * Edit form load only — stored permissions are authoritative; never re-merge role defaults.
 */
export function resolveEntitlementsForEditLoad(input: {
  role: 'hr' | 'manager' | 'agent' | 'other'
  orgFeatures: CRMFeature[]
  userPermissions: OrganizationPermission[] | null
  userFeatures: CRMFeature[]
}): { features: CRMFeature[]; permissions: OrganizationPermission[] } {
  const { role, orgFeatures, userFeatures } = input

  if (input.userPermissions !== null && input.userPermissions !== undefined) {
    const permissions = [...input.userPermissions]
    let features = capFeaturesByOrg([...userFeatures], orgFeatures)

    if (permissions.length > 0) {
      const derived = deriveFeaturesFromPermissions(permissions, role, orgFeatures)
      features = capFeaturesByOrg(
        Array.from(new Set([...features, ...derived])),
        orgFeatures
      )
    }

    if (role === 'hr') {
      features = capFeaturesByOrg(
        Array.from(new Set([...features, 'hrms'])),
        orgFeatures
      )
    }

    return { features, permissions }
  }

  let features = capFeaturesByOrg([...userFeatures], orgFeatures)
  if (features.length === 0) {
    features = capFeaturesByOrg(ROLE_DEFAULT_FEATURES[role], orgFeatures)
    return {
      features,
      permissions: derivePermissionsForFeatures(features, role),
    }
  }

  return {
    features,
    permissions: derivePermissionsForFeatures(features, role),
  }
}
