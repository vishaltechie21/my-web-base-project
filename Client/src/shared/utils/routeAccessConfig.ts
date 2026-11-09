import type { CRMFeature, OrganizationPermission } from '@shared/types/user';

/** Permission keys that bypass org feature flag checks (matches FeatureGuard permissionBypass) */
export const FEATURE_PERMISSION_BYPASS: Partial<
  Record<CRMFeature, OrganizationPermission[]>
> = {
  leads: ['access_leads', 'access_leads_readonly'],
  deals: ['access_deals', 'access_won_deals', 'access_lost_deals', 'access_reopen_requests'],
  tasks: ['access_open_tasks', 'access_closed_tasks', 'access_task_performance'],
  calling: ['access_call_history', 'access_caller_desk', 'access_live_calls'],
  units: [
    'module_access_inventory',
    'access_units_table_view',
    'access_units_grid_view',
    'can_see_overdue_price',
    'view_plot_available',
    'view_tooltip_available',
    'edit_unit_available',
    'edit_timeline_available',
    'view_plot_hold',
    'view_tooltip_hold',
    'edit_unit_hold',
    'edit_timeline_hold',
    'view_plot_strong_hold',
    'view_tooltip_strong_hold',
    'edit_unit_strong_hold',
    'edit_timeline_strong_hold',
    'view_plot_sold',
    'view_tooltip_sold',
    'edit_unit_sold',
    'edit_timeline_sold',
    'view_plot_registry',
    'view_tooltip_registry',
    'edit_unit_registry',
    'edit_timeline_registry',
    'view_plot_resell',
    'view_tooltip_resell',
    'edit_unit_resell',
    'edit_timeline_resell',
    'view_only_added_units',
    'view_unit_timeline'
  ],
  assignment_rules: ['manage_assignment_rules'],
  team_management: ['module_access_team'],
  integrations: ['access_whatsapp', 'access_google_ads'],
  hrms: ['module_access_hrms'],
  hrms_payroll: ['manage_payroll_management', 'view_payroll', 'configure_payroll', 'generate_payroll', 'approve_payroll_admin', 'approve_payroll_org'],
  live_messages: [],
  analytics: [],
  organizations_management: [],
};

/** Roles that skip integration sub-permission checks (org admins configure integrations) */
export const INTEGRATION_PERMISSION_EXEMPT_ROLES = ['organization'] as const;
