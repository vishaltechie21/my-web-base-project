import type { CRMFeature, OrganizationPermission } from '../types/user';

/** Permission keys that bypass org feature flag checks (matches FeatureGuard permissionBypass) */
export const FEATURE_PERMISSION_BYPASS: Partial<
  Record<CRMFeature, OrganizationPermission[]>
> = {
  leads: ['access_leads', 'access_leads_readonly'],
  deals: ['access_deals', 'access_won_deals', 'access_lost_deals', 'access_reopen_requests'],
  tasks: ['access_open_tasks', 'access_closed_tasks', 'access_task_performance'],
  calling: ['access_call_history', 'access_caller_desk'],
  units: ['module_access_inventory', 'only_view_available_units', 'access_units_table_view', 'access_units_grid_view', 'can_see_overdue_price'],
  assignment_rules: ['manage_assignment_rules'],
  team_management: ['module_access_team'],
  integrations: ['access_whatsapp', 'access_google_ads'],
  hrms: ['module_access_hrms'],
  live_messages: [],
  analytics: [],
  organizations_management: [],
};

/** Roles that skip integration sub-permission checks (org admins configure integrations) */
export const INTEGRATION_PERMISSION_EXEMPT_ROLES = ['organization'] as const;
