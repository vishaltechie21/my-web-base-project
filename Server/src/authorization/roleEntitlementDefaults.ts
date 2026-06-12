/**
 * Role-based entitlement defaults — mirrors Client CreateUser ROLE_DEFAULT_*.
 * Legacy managers/agents inherit role defaults ∩ org entitlements, NOT the full org grant set.
 */

export const ROLE_DEFAULT_FEATURES: Record<string, string[]> = {
  hr: ['hrms'],
  manager: [
    'leads',
    'deals',
    'calling',
    'tasks',
    'analytics',
    'team_management',
    'assignment_rules',
  ],
  agent: ['leads', 'deals', 'calling', 'tasks', 'analytics'],
  other: [],
};

export const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  hr: [
    'create_employees',
    'view_employees',
    'edit_employees',
    'manage_attendance',
    'approve_leaves',
    'manage_performance',
    'manage_documents',
    'manage_onboarding',
    'manage_offboarding',
  ],
  manager: [
    'access_leads',
    'access_lead_profile',
    'access_open_tasks',
    'access_closed_tasks',
    'access_task_performance',
    'access_call_history',
    'access_caller_desk',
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
  ],
  agent: [
    'access_leads',
    'access_lead_profile',
    'access_open_tasks',
    'access_closed_tasks',
    'access_call_history',
    'access_caller_desk',
    'access_won_deals',
    'access_lost_deals',
    'create_task',
    'module_access_leads',
    'module_access_deals',
    'module_access_calls',
    'module_access_tasks',
  ],
  other: [],
};

export const PERMISSION_TO_FEATURE: Record<string, string> = {
  transfer_agents: 'team_management',
  delete_managers: 'team_management',
  delete_agents: 'team_management',
  add_managers: 'team_management',
  add_agents: 'team_management',
  create_employees: 'hrms',
  view_employees: 'hrms',
  edit_employees: 'hrms',
  delete_employees: 'hrms',
  manage_attendance: 'hrms',
  approve_leaves: 'hrms',
  manage_performance: 'hrms',
  manage_documents: 'hrms',
  manage_onboarding: 'hrms',
  manage_offboarding: 'hrms',
  configure_payroll: 'hrms',
  manage_payroll_management: 'hrms',
  view_payroll: 'hrms',
  generate_payroll: 'hrms',
  approve_payroll_admin: 'hrms',
  approve_payroll_org: 'hrms',
  configure_biometric: 'hrms',
  manage_hr_tasks: 'hrms',
  manage_departments: 'hrms',
  recruitment: 'hrms',
  view_previous_month_attendance: 'hrms',
  access_leads: 'leads',
  access_leads_readonly: 'leads',
  access_lead_profile: 'leads',
  export_leads: 'leads',
  access_deals: 'deals',
  access_won_deals: 'deals',
  access_lost_deals: 'deals',
  access_reopen_requests: 'deals',
  export_deals: 'deals',
  access_open_tasks: 'tasks',
  access_closed_tasks: 'tasks',
  access_task_performance: 'tasks',
  create_task: 'tasks',
  export_tasks: 'tasks',
  access_call_history: 'calling',
  access_caller_desk: 'calling',
  export_calls: 'calling',
  manage_assignment_rules: 'assignment_rules',
  access_agent_filter: 'calling',
  access_agent_filter_leads: 'leads',
  access_agent_filter_tasks: 'tasks',
  access_agent_filter_calls: 'calling',
  access_agent_filter_deals: 'deals',
  view_tooltip_available: 'units',
  edit_unit_available: 'units',
  edit_timeline_available: 'units',
  view_tooltip_hold: 'units',
  edit_unit_hold: 'units',
  edit_timeline_hold: 'units',
  view_tooltip_strong_hold: 'units',
  edit_unit_strong_hold: 'units',
  edit_timeline_strong_hold: 'units',
  view_tooltip_sold: 'units',
  edit_unit_sold: 'units',
  edit_timeline_sold: 'units',
  view_tooltip_registry: 'units',
  edit_unit_registry: 'units',
  edit_timeline_registry: 'units',
  view_tooltip_resell: 'units',
  edit_unit_resell: 'units',
  edit_timeline_resell: 'units',
  can_export_units: 'units',
  view_only_added_units: 'units',
  module_access_leads: 'leads',
  module_access_deals: 'deals',
  module_access_calls: 'calling',
  module_access_tasks: 'tasks',
  module_access_inventory: 'units',
  module_access_team: 'team_management',
  module_access_hrms: 'hrms',
  access_units_table_view: 'units',
  access_units_grid_view: 'units',
  can_see_overdue_price: 'units',
};

const MANAGER_FALLBACK_MODULE_PERMISSIONS = [
  'module_access_leads',
  'module_access_deals',
  'module_access_calls',
  'module_access_tasks',
  'module_access_inventory',
  'module_access_team',
] as const;

function normalizeRole(role: string): string {
  return role.toLowerCase();
}

function capByOrg(items: string[], orgItems: string[]): string[] {
  if (orgItems.length === 0) {
    return items;
  }
  const orgSet = new Set(orgItems);
  return items.filter((item) => orgSet.has(item));
}

function stripPermissionsForFeatures(permissions: string[], features: string[]): string[] {
  const featureSet = new Set(features);
  return permissions.filter((permission) => {
    const requiredFeature = PERMISSION_TO_FEATURE[permission];
    return !requiredFeature || featureSet.has(requiredFeature);
  });
}

function finalizeMemberEntitlements(
  features: string[],
  permissions: string[]
): { features: string[]; permissions: string[] } {
  return {
    features,
    permissions: stripPermissionsForFeatures(permissions, features),
  };
}

export function getRoleDefaultFeatures(role: string): string[] {
  return [...(ROLE_DEFAULT_FEATURES[normalizeRole(role)] ?? [])];
}

export function getRoleDefaultPermissions(role: string): string[] {
  return [...(ROLE_DEFAULT_PERMISSIONS[normalizeRole(role)] ?? [])];
}

/**
 * Role-scoped permissions for enabled features.
 * Org permissions are NOT used as a ceiling here — legacy CRM access came from role + org features,
 * while the org permission row often lists admin/team keys only.
 */
export function derivePermissionsForFeatures(features: string[], role: string): string[] {
  const featureSet = new Set(features);
  const rolePerms = getRoleDefaultPermissions(role);

  let permissions = rolePerms.filter((permission) => {
    const requiredFeature = PERMISSION_TO_FEATURE[permission];
    return !requiredFeature || featureSet.has(requiredFeature);
  });

  if (normalizeRole(role) === 'manager') {
    const hasModulePerm = permissions.some((p) => p.startsWith('module_access_'));
    if (!hasModulePerm) {
      const fallback = MANAGER_FALLBACK_MODULE_PERMISSIONS.filter((permission) => {
        const requiredFeature = PERMISSION_TO_FEATURE[permission];
        return !requiredFeature || featureSet.has(requiredFeature);
      });
      permissions = Array.from(new Set([...permissions, ...fallback]));
    }
  }

  return Array.from(new Set(permissions));
}

export function deriveFeaturesFromPermissions(
  permissions: string[],
  role: string,
  orgFeatures: string[]
): string[] {
  const featureSet = new Set<string>();
  for (const permission of permissions) {
    const feature = PERMISSION_TO_FEATURE[permission];
    if (feature) {
      featureSet.add(feature);
    }
  }

  let features = Array.from(featureSet);
  if (features.length === 0) {
    features = capByOrg(getRoleDefaultFeatures(role), orgFeatures);
  } else {
    features = capByOrg(features, orgFeatures);
  }

  return features;
}

export interface MemberEntitlementInput {
  role: string;
  orgPermissions: string[];
  orgFeatures: string[];
  userPermissions?: string[] | null;
  userFeatures?: string[] | null;
}

/**
 * Resolves effective features + permissions for manager/agent/hr/other internal members.
 * - Unconfigured legacy users → role defaults ∩ org
 * - Features only → derive permissions from role defaults for those features
 * - Permissions only → derive features from permission map
 * - Both set → use user values (Create/Edit User overrides)
 */
export function resolveMemberEntitlements(input: MemberEntitlementInput): {
  permissions: string[];
  features: string[];
} {
  const role = normalizeRole(input.role);
  const orgPermissions = input.orgPermissions ?? [];
  const orgFeatures = input.orgFeatures ?? [];

  const userPermissions = Array.isArray(input.userPermissions)
    ? input.userPermissions.map(String)
    : null;
  const userFeatures = Array.isArray(input.userFeatures)
    ? input.userFeatures.map(String)
    : null;

  const hasUserPermissions = userPermissions !== null && userPermissions.length > 0;
  const hasUserFeatures = userFeatures !== null && userFeatures.length > 0;

  if (role === 'hr') {
    return {
      features: ['hrms'],
      permissions: hasUserPermissions
        ? userPermissions
        : capByOrg(getRoleDefaultPermissions('hr'), orgPermissions),
    };
  }

  if (role !== 'manager' && role !== 'agent' && role !== 'other') {
    return {
      permissions: userPermissions ?? [],
      features: userFeatures ?? [],
    };
  }

  if (!hasUserPermissions && !hasUserFeatures) {
    const features = capByOrg(getRoleDefaultFeatures(role), orgFeatures);
    return finalizeMemberEntitlements(features, derivePermissionsForFeatures(features, role));
  }

  if (hasUserFeatures && !hasUserPermissions) {
    const features = capByOrg(userFeatures, orgFeatures);
    return finalizeMemberEntitlements(features, derivePermissionsForFeatures(features, role));
  }

  if (hasUserPermissions && !hasUserFeatures) {
    const features = deriveFeaturesFromPermissions(userPermissions, role, orgFeatures);
    return finalizeMemberEntitlements(features, userPermissions);
  }

  const features = capByOrg(userFeatures ?? [], orgFeatures);
  const derived = derivePermissionsForFeatures(features, role);
  const permissions = Array.from(new Set([...(userPermissions ?? []), ...derived]));
  return finalizeMemberEntitlements(features, permissions);
}
