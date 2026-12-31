/**
 * Role-based entitlement defaults — mirrors Client CreateUser ROLE_DEFAULT_*.
 * Legacy managers/agents inherit role defaults ∩ org entitlements, NOT the full org grant set.
 */

export const ROLE_DEFAULT_FEATURES: Record<string, string[]> = {
  hr: [
    'hrms_employees',
    'hrms_attendance',
    'hrms_leaves',
    'hrms_performance',
    'hrms_appraisal',
    'hrms_documents',
    'hrms_tasks',
    'hrms_recruitment',
    'hrms_onboarding',
    'hrms_departments',
    'hrms_payroll',
    'personal_hrms',
  ],
  manager: [
    'leads',
    'deals',
    'calling',
    'tasks',
    'analytics',
    'team_management',
    'assignment_rules',
    'personal_hrms',
  ],
  agent: ['leads', 'deals', 'calling', 'tasks', 'analytics', 'personal_hrms'],
  other: ['personal_hrms'],
};

export const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  hr: [
    'create_employees',
    'view_employees',
    'edit_employees',
    'manage_attendance',
    'manage_manual_attendance',
    'approve_leaves',
    'manage_performance',
    'manage_documents',
    'manage_onboarding',
    'manage_offboarding',
    'edit_profile',
    'status_change',
    'reporting_manager',
    'working_shift',
    'working_days',
    'receive_leave',
    'accept_leave_request',
    'create_hr_tasks',
    'change_team_password',
  ],
  manager: [
    'access_leads',
    'assign_lead',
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
    'access_ad_platforms',
    'access_calling_platforms',
    'access_website_integrations',
    'access_webhook_integrations',
  ],
  agent: [
    'access_leads',
    'assign_lead',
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
    'access_ad_platforms',
    'access_calling_platforms',
    'access_website_integrations',
    'access_webhook_integrations',
  ],
  other: [],
};

export const PERMISSION_TO_FEATURE: Record<string, string> = {
  transfer_agents: 'team_management',
  delete_managers: 'team_management',
  delete_agents: 'team_management',
  add_managers: 'team_management',
  add_agents: 'team_management',
  create_employees: 'hrms_employees',
  view_employees: 'hrms_employees',
  edit_employees: 'hrms_employees',
  delete_employees: 'hrms_employees',
  edit_profile: 'hrms_employees',
  status_change: 'hrms_employees',
  reporting_manager: 'hrms_employees',
  working_shift: 'hrms_employees',
  working_days: 'hrms_employees',
  change_team_password: 'hrms_employees',
  manage_attendance: 'hrms_attendance',
  configure_biometric: 'hrms_attendance',
  view_previous_month_attendance: 'hrms_attendance',
  approve_leaves: 'hrms_leaves',
  receive_leave: 'hrms_leaves',
  accept_leave_request: 'hrms_leaves',
  manage_performance: 'hrms_performance',
  manage_documents: 'hrms_documents',
  delete_document_btn: 'hrms_documents',
  manage_hr_tasks: 'hrms_tasks',
  create_hr_tasks: 'hrms_tasks',
  recruitment: 'hrms_recruitment',
  manage_onboarding: 'hrms_onboarding',
  manage_offboarding: 'hrms_onboarding',
  manage_departments: 'hrms_departments',
  create_department_btn: 'hrms_departments',
  manage_payroll_management: 'hrms_payroll',
  configure_payroll: 'hrms_payroll',
  view_payroll: 'hrms_payroll',
  generate_payroll: 'hrms_payroll',
  approve_payroll_org: 'hrms_payroll',
  approve_payroll_admin: 'hrms_payroll',
  access_leads: 'leads',
  assign_lead: 'leads',
  assign_leads_to_organization: 'leads',
  access_leads_readonly: 'leads',
  access_lead_profile: 'leads',
  delete_lead_btn: 'leads',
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
  access_live_calls: 'calling',
  export_calls: 'calling',
  manage_assignment_rules: 'assignment_rules',
  access_agent_filter: 'calling',
  access_agent_filter_leads: 'leads',
  access_agent_filter_tasks: 'tasks',
  access_agent_filter_calls: 'calling',
  access_agent_filter_deals: 'deals',
  view_plot_available: 'units',
  view_tooltip_available: 'units',
  edit_unit_available: 'units',
  edit_timeline_available: 'units',
  view_plot_hold: 'units',
  view_tooltip_hold: 'units',
  edit_unit_hold: 'units',
  edit_timeline_hold: 'units',
  view_plot_strong_hold: 'units',
  view_tooltip_strong_hold: 'units',
  edit_unit_strong_hold: 'units',
  edit_timeline_strong_hold: 'units',
  view_plot_sold: 'units',
  view_tooltip_sold: 'units',
  edit_unit_sold: 'units',
  edit_timeline_sold: 'units',
  view_plot_registry: 'units',
  view_tooltip_registry: 'units',
  edit_unit_registry: 'units',
  edit_timeline_registry: 'units',
  view_plot_resell: 'units',
  view_tooltip_resell: 'units',
  edit_unit_resell: 'units',
  edit_timeline_resell: 'units',
  can_export_units: 'units',
  view_only_added_units: 'units',
  view_unit_timeline: 'units',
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
  can_edit_projects: 'units',
  available_for_calls: 'leads',
  edit_lead_status: 'leads',
  edit_deal_stages: 'deals',
  view_own_held_units: 'units',
  view_own_strong_held_units: 'units',
  view_own_booked_units: 'units',
  change_unit_status_via_deal_stages: 'units',
  module_access_support_tickets: 'support_tickets',
  access_support_tickets: 'support_tickets',
  create_support_ticket: 'support_tickets',
  resolve_support_ticket: 'support_tickets',
  access_all_org_agents_booked_by: 'units',
  // Hospital Management (HMS) — every hospital permission is gated by the
  // 'hospital' feature, so granting the permission alone is not enough.
  module_access_hospital: 'hospital',
  access_hospital_dashboard: 'hospital',
  access_hospital_patients: 'hospital',
  manage_hospital_patients: 'hospital',
  delete_hospital_patients: 'hospital',
  export_hospital_patients: 'hospital',
  access_hospital_medical_history: 'hospital',
  access_hospital_appointments: 'hospital',
  manage_hospital_appointments: 'hospital',
  cancel_hospital_appointments: 'hospital',
  export_hospital_appointments: 'hospital',
  access_hospital_doctors: 'hospital',
  manage_hospital_doctors: 'hospital',
  manage_hospital_doctor_schedule: 'hospital',
  manage_hospital_staff: 'hospital',
  access_hospital_departments: 'hospital',
  manage_hospital_departments: 'hospital',
  access_hospital_ipd: 'hospital',
  manage_hospital_ipd: 'hospital',
  admit_hospital_patients: 'hospital',
  discharge_hospital_patients: 'hospital',
  access_hospital_prescriptions: 'hospital',
  manage_hospital_prescriptions: 'hospital',
  access_hospital_lab: 'hospital',
  manage_hospital_lab: 'hospital',
  enter_hospital_lab_results: 'hospital',
  manage_hospital_lab_catalog: 'hospital',
  approve_hospital_lab_reports: 'hospital',
  access_hospital_pharmacy: 'hospital',
  manage_hospital_pharmacy: 'hospital',
  dispense_hospital_pharmacy: 'hospital',
  adjust_hospital_stock: 'hospital',
  access_hospital_billing: 'hospital',
  manage_hospital_billing: 'hospital',
  cancel_hospital_invoice: 'hospital',
  collect_hospital_payment: 'hospital',
  refund_hospital_payment: 'hospital',
  export_hospital_billing: 'hospital',
  access_factory: 'factory',
  manage_factory_store: 'factory',
  manage_factory_production: 'factory',
  manage_factory_orders: 'factory',
  manage_factory_dispatch: 'factory',
  manage_factory_wages: 'factory',
  manage_factory: 'factory',
  // Accounts & Ledger
  module_access_accounts: 'accounts',
  access_accounts_dashboard: 'accounts',
  access_accounts_masters: 'accounts',
  manage_accounts_masters: 'accounts',
  access_accounts_vouchers: 'accounts',
  manage_accounts_vouchers: 'accounts',
  cancel_accounts_vouchers: 'accounts',
  access_accounts_reports: 'accounts',
  access_accounts_integrations: 'accounts',
  manage_accounts_integrations: 'accounts',
};

/** Self-service HRMS permissions for personal_hrms employees (own profile, attendance, leaves, tasks). */
export const PERSONAL_HRMS_SELF_SERVICE_PERMISSIONS = [
  'module_access_hrms',
  'manage_attendance',
  'view_previous_month_attendance',
  'receive_leave',
  'edit_profile',
  'view_employees',
  'create_hr_tasks',
] as const;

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

/** Self-service HRMS pages granted by personal_hrms (not full admin HRMS). */
const PERSONAL_HRMS_FEATURES = new Set([
  'hrms_attendance',
  'hrms_leaves',
  'hrms_performance',
  'hrms_tasks',
]);

function orgAllowsHrmsEntitlement(features: Set<string>): boolean {
  return (
    features.has('personal_hrms') ||
    features.has('hrms') ||
    Array.from(features).some((f) => f.startsWith('hrms_'))
  );
}

function normalizeFeatureToken(feature: string): string {
  if (feature === 'inventory_management') {
    return 'units';
  }
  return feature;
}

export function normalizeOrgFeatureList(features: string[]): string[] {
  return Array.from(new Set(features.map((feature) => normalizeFeatureToken(String(feature)))));
}

function hasFeatureMatch(features: Set<string>, targetFeature: string): boolean {
  const normalizedTarget = normalizeFeatureToken(targetFeature);
  if (features.has(targetFeature) || features.has(normalizedTarget)) {
    return true;
  }
  // Legacy org rows may still store inventory_management while the UI uses units.
  if (
    (normalizedTarget === 'units' && features.has('inventory_management')) ||
    (normalizedTarget === 'inventory_management' && features.has('units'))
  ) {
    return true;
  }
  // personal_hrms may be granted when the org has any HRMS entitlement
  if (targetFeature === 'personal_hrms' && orgAllowsHrmsEntitlement(features)) {
    return true;
  }
  // personal_hrms users get self-service HRMS sub-modules only (not master hrms)
  if (features.has('personal_hrms')) {
    if (
      targetFeature === 'hrms' ||
      targetFeature === 'hrms_employees' ||
      PERSONAL_HRMS_FEATURES.has(targetFeature)
    ) {
      return true;
    }
  }
  if (targetFeature.startsWith('hrms_') && features.has('hrms')) {
    return true;
  }
  if (targetFeature === 'hrms' && (features.has('hrms') || Array.from(features).some(f => f.startsWith('hrms_')))) {
    return true;
  }
  return false;
}

function capByOrg(items: string[], orgItems: string[]): string[] {
  if (orgItems.length === 0) {
    return items;
  }
  const orgSet = new Set(normalizeOrgFeatureList(orgItems));
  return items.map((item) => normalizeFeatureToken(item)).filter((item) => hasFeatureMatch(orgSet, item));
}

export function stripPermissionsForFeatures(permissions: string[], features: string[]): string[] {
  const featureSet = new Set(features);
  return permissions.filter((permission) => {
    const requiredFeature = PERMISSION_TO_FEATURE[permission];
    return !requiredFeature || hasFeatureMatch(featureSet, requiredFeature);
  });
}

function finalizeMemberEntitlements(
  features: string[],
  permissions: string[]
): { features: string[]; permissions: string[] } {
  let resolved = stripPermissionsForFeatures(permissions, features);
  const featureSet = new Set(features);
  if (hasFeatureMatch(featureSet, 'personal_hrms')) {
    resolved = Array.from(
      new Set([...resolved, ...PERSONAL_HRMS_SELF_SERVICE_PERMISSIONS])
    );
  }
  return { features, permissions: resolved };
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
    return !requiredFeature || hasFeatureMatch(featureSet, requiredFeature);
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

  if (hasFeatureMatch(featureSet, 'assignment_rules')) {
    permissions.push('manage_assignment_rules');
  }

  if (hasFeatureMatch(featureSet, 'personal_hrms')) {
    permissions = Array.from(
      new Set([...permissions, ...PERSONAL_HRMS_SELF_SERVICE_PERMISSIONS])
    );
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
  /** When true (Create/Edit User), honor provided arrays exactly — including empty []. */
  useExplicitEntitlements?: boolean;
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

  if (
    input.useExplicitEntitlements &&
    userPermissions !== null &&
    userFeatures !== null
  ) {
    if (role === 'hr') {
      const features = capByOrg(
        userFeatures.length > 0 ? userFeatures : getRoleDefaultFeatures('hr'),
        orgFeatures
      );
      return finalizeMemberEntitlements(features, userPermissions);
    }

    const features = capByOrg(userFeatures, orgFeatures);
    return finalizeMemberEntitlements(features, userPermissions);
  }

  if (role === 'hr') {
    return {
      features: [
        'hrms_employees',
        'hrms_attendance',
        'hrms_leaves',
        'hrms_performance',
        'hrms_appraisal',
        'hrms_documents',
        'hrms_tasks',
        'hrms_recruitment',
        'hrms_onboarding',
        'hrms_departments',
        'hrms_payroll',
      ],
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

  // Create/Edit User sends both arrays — empty permissions derive from enabled features (e.g. personal_hrms).
  const features = capByOrg(userFeatures ?? [], orgFeatures);
  const permissions =
    userPermissions && userPermissions.length > 0
      ? userPermissions
      : derivePermissionsForFeatures(features, role);
  return finalizeMemberEntitlements(features, permissions);
}
