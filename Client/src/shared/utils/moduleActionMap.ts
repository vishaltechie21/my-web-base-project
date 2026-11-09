import type { OrganizationPermission } from '@shared/types/user';

/**
 * Maps canonical module.action keys to legacy users.permissions[] strings.
 * Mirrors Server/src/authorization/moduleActionMap.ts for client-side can() checks.
 */
export const MODULE_ACTION_TO_LEGACY: Record<string, OrganizationPermission | OrganizationPermission[]> = {
  'leads.view': ['access_leads', 'access_leads_readonly'],
  'leads.assign_lead': 'assign_lead',
  'leads.create': 'access_leads',
  'leads.update': 'access_leads',
  'leads.delete': 'delete_lead_btn',
  'leads.export': 'export_leads',
  'leads.profile.view': 'access_lead_profile',
  'leads.assignment_rules.manage': 'manage_assignment_rules',
  'leads.module': 'module_access_leads',

  'deals.view': 'access_deals',
  'deals.won.view': 'access_won_deals',
  'deals.lost.view': 'access_lost_deals',
  'deals.reopen.view': 'access_reopen_requests',
  'deals.export': 'export_deals',
  'deals.update': 'access_deals',
  'deals.delete': 'access_deals',
  'deals.module': 'module_access_deals',

  'tasks.view': ['access_open_tasks', 'access_closed_tasks'],
  'tasks.open.view': 'access_open_tasks',
  'tasks.closed.view': 'access_closed_tasks',
  'tasks.performance.view': 'access_task_performance',
  'tasks.create': 'create_task',
  'tasks.update': 'access_open_tasks',
  'tasks.delete': 'access_open_tasks',
  'tasks.export': 'export_tasks',
  'tasks.module': 'module_access_tasks',

  'calling.history.view': 'access_call_history',
  'calling.desk.view': 'access_caller_desk',
  'calling.live.view': 'access_live_calls',
  'calling.export': 'export_calls',
  'calling.module': 'module_access_calls',

  'users.add_managers': 'add_managers',
  'users.add_agents': 'add_agents',
  'users.delete_managers': 'delete_managers',
  'users.delete_agents': 'delete_agents',
  'users.transfer': 'transfer_agents',
  'users.create': 'create_employees',
  'users.update': 'edit_employees',
  'users.view': 'view_employees',
  'users.delete': 'delete_employees',
  'users.team.module': 'module_access_team',
  'sessions.view': 'access_team_sessions',
  'sessions.revoke': 'revoke_team_sessions',
  'sessions.reports': 'access_performance_reports',
  'units.dashboard': 'access_inventory_dashboard',

  'hrms.employees.create': 'create_employees',
  'hrms.employees.view': 'view_employees',
  'hrms.employees.edit': 'edit_employees',
  'hrms.employees.delete': 'delete_employees',
  'hrms.employees.edit_profile': 'edit_profile',
  'hrms.employees.status_change': 'status_change',
  'hrms.employees.reporting_manager': 'reporting_manager',
  'hrms.employees.working_shift': 'working_shift',
  'hrms.employees.working_days': 'working_days',
  'hrms.employees.module': 'view_employees',
  'hrms.attendance.manage': 'manage_attendance',
  'hrms.attendance.module': 'manage_attendance',
  'hrms.leaves.approve': 'approve_leaves',
  'hrms.leaves.receive_leave': 'receive_leave',
  'hrms.leaves.module': 'approve_leaves',
  'hrms.performance.manage': 'manage_performance',
  'hrms.performance.module': 'manage_performance',
  'hrms.documents.manage': 'manage_documents',
  'hrms.documents.delete_btn': 'delete_document_btn',
  'hrms.documents.module': 'manage_documents',
  'hrms.onboarding.manage': 'manage_onboarding',
  'hrms.offboarding.manage': 'manage_offboarding',
  'hrms.onboarding.module': 'manage_onboarding',
  'hrms.payroll.configure': 'configure_payroll',
  'hrms.payroll.manage': 'manage_payroll_management',
  'hrms.payroll.view': 'view_payroll',
  'hrms.payroll.generate': 'generate_payroll',
  'hrms.payroll.approve': 'approve_payroll_org',
  'hrms.payroll.module': 'manage_payroll_management',
  'hrms.recruitment.manage': 'recruitment',
  'hrms.recruitment.module': 'recruitment',
  'hrms.departments.manage': 'manage_departments',
  'hrms.departments.create_btn': 'create_department_btn',
  'hrms.departments.module': 'manage_departments',
  'hrms.biometric.configure': 'configure_biometric',
  'hrms.tasks.manage': 'manage_hr_tasks',
  'hrms.tasks.module': 'manage_hr_tasks',
  'hrms.module': 'module_access_hrms',

  'units.view': [
    'module_access_inventory',
    'access_units_table_view',
    'access_units_grid_view',
    'view_plot_available',
    'view_tooltip_available',
    'view_plot_hold',
    'view_tooltip_hold',
    'view_plot_strong_hold',
    'view_tooltip_strong_hold',
    'view_plot_sold',
    'view_tooltip_sold',
    'view_plot_registry',
    'view_tooltip_registry',
    'view_plot_resell',
    'view_tooltip_resell',
    'view_unit_timeline'
  ],
  'units.edit': [
    'edit_unit_available',
    'edit_unit_hold',
    'edit_unit_strong_hold',
    'edit_unit_sold',
    'edit_unit_registry',
    'edit_unit_resell'
  ],
  'units.export': 'can_export_units',
  'units.timeline.view': 'view_unit_timeline',
  'units.timeline.manage': [
    'edit_timeline_available',
    'edit_timeline_hold',
    'edit_timeline_strong_hold',
    'edit_timeline_sold',
    'edit_timeline_registry',
    'edit_timeline_resell'
  ],
  'units.module': ['module_access_inventory', 'access_units_table_view', 'access_units_grid_view'],
  'units.table.view': 'access_units_table_view',
  'units.grid.view': 'access_units_grid_view',
  'units.overdue_price.view': 'can_see_overdue_price',

  'integrations.whatsapp': 'access_whatsapp',
  'integrations.google_ads': 'access_google_ads',
  'integrations.ad_platforms': 'access_ad_platforms',
  'integrations.calling_platforms': 'access_calling_platforms',
  'integrations.website_integrations': 'access_website_integrations',
  'integrations.webhook_integrations': 'access_webhook_integrations',

  'support_tickets.module': 'module_access_support_tickets',
  'support_tickets.view': 'access_support_tickets',
  'support_tickets.create': 'create_support_ticket',
  'support_tickets.resolve': 'resolve_support_ticket',
};

export function getModuleActionKey(module: string, action: string): string {
  return `${module}.${action}`;
}

export function getLegacyPermissionsForModuleAction(
  module: string,
  action: string
): OrganizationPermission[] {
  const entry = MODULE_ACTION_TO_LEGACY[getModuleActionKey(module, action)];
  if (!entry) {
    return [];
  }
  return Array.isArray(entry) ? entry : [entry];
}

export function evaluateModuleAction(
  module: string,
  action: string,
  hasLegacyPermission: (permission: OrganizationPermission) => boolean
): boolean {
  const legacyPermissions = getLegacyPermissionsForModuleAction(module, action);
  if (legacyPermissions.length === 0) {
    return true;
  }
  return legacyPermissions.some((permission) => hasLegacyPermission(permission));
}
