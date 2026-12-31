import { MODULE_ACTION_TO_LEGACY } from './moduleActionMap.js';

/**
 * Hospital, factory and accounts permissions, read from the route map instead of being
 * listed a second time. This catalog is what sign-in sends to the client, so a
 * permission missing here works on the server but its screens never appear.
 */
function permissionsOfModules(prefixes: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, legacy] of Object.entries(MODULE_ACTION_TO_LEGACY)) {
    if (!prefixes.some((prefix) => key.startsWith(prefix))) continue;
    for (const permission of Array.isArray(legacy) ? legacy : [legacy]) {
      result[permission] ??= key;
    }
  }
  return result;
}

/** Maps legacy users.permissions[] strings to canonical module.action keys (in-code catalog). */
export const LEGACY_TO_PERMISSION_KEY: Record<string, string> = {
  ...permissionsOfModules(['hospital.', 'factory.', 'accounts.', 'hrms.assets.']),
  transfer_agents: 'users.transfer',
  delete_managers: 'users.delete_managers',
  delete_agents: 'users.delete_agents',
  add_managers: 'users.add_managers',
  add_agents: 'users.add_agents',
  create_employees: 'hrms.employees.create',
  view_employees: 'hrms.employees.view',
  edit_employees: 'hrms.employees.edit',
  delete_employees: 'hrms.employees.delete',
  manage_attendance: 'hrms.attendance.manage',
  approve_leaves: 'hrms.leaves.approve',
  manage_performance: 'hrms.performance.manage',
  manage_documents: 'hrms.documents.manage',
  manage_onboarding: 'hrms.onboarding.manage',
  manage_offboarding: 'hrms.offboarding.manage',
  configure_payroll: 'hrms.payroll.configure',
  manage_payroll_management: 'hrms.payroll.manage',
  view_payroll: 'hrms.payroll.view',
  generate_payroll: 'hrms.payroll.generate',
  approve_payroll_admin: 'hrms.payroll.approve_admin',
  approve_payroll_org: 'hrms.payroll.approve_org',
  configure_biometric: 'hrms.biometric.configure',
  manage_hr_tasks: 'hrms.tasks.manage',
  create_hr_tasks: 'hrms.tasks.manage',
  manage_departments: 'hrms.departments.manage',
  recruitment: 'hrms.recruitment.manage',
  view_previous_month_attendance: 'hrms.attendance.view_previous',
  edit_profile: 'hrms.employees.edit_profile',
  status_change: 'hrms.employees.status_change',
  reporting_manager: 'hrms.employees.reporting_manager',
  working_shift: 'hrms.employees.working_shift',
  working_days: 'hrms.employees.working_days',
  change_team_password: 'hrms.employees.change_password',
  receive_leave: 'hrms.leaves.receive_leave',
  accept_leave_request: 'hrms.leaves.accept',
  delete_document_btn: 'hrms.documents.delete_btn',
  delete_lead_btn: 'leads.delete',
  create_department_btn: 'hrms.departments.create_btn',
  access_leads: 'leads.view',
  assign_lead: 'leads.assign_lead',
  access_leads_readonly: 'leads.view_readonly',
  access_lead_profile: 'leads.profile.view',
  access_open_tasks: 'tasks.open.view',
  access_closed_tasks: 'tasks.closed.view',
  access_task_performance: 'tasks.performance.view',
  access_call_history: 'calling.history.view',
  access_caller_desk: 'calling.desk.view',
  access_live_calls: 'calling.live.view',
  export_leads: 'leads.export',
  export_calls: 'calling.export',
  export_tasks: 'tasks.export',
  export_deals: 'deals.export',
  manage_assignment_rules: 'leads.assignment_rules.manage',
  access_deals: 'deals.view',
  access_won_deals: 'deals.won.view',
  access_lost_deals: 'deals.lost.view',
  access_reopen_requests: 'deals.reopen.view',
  create_task: 'tasks.create',
  access_agent_filter: 'leads.agent_filter',
  access_agent_filter_leads: 'leads.agent_filter',
  access_agent_filter_tasks: 'tasks.agent_filter',
  access_agent_filter_calls: 'calling.agent_filter',
  access_agent_filter_deals: 'deals.agent_filter',
  view_plot_available: 'units.view',
  view_tooltip_available: 'units.view',
  edit_unit_available: 'units.edit',
  edit_timeline_available: 'units.timeline.manage',
  view_plot_hold: 'units.view',
  view_tooltip_hold: 'units.view',
  edit_unit_hold: 'units.edit',
  edit_timeline_hold: 'units.timeline.manage',
  view_plot_strong_hold: 'units.view',
  view_tooltip_strong_hold: 'units.view',
  edit_unit_strong_hold: 'units.edit',
  edit_timeline_strong_hold: 'units.timeline.manage',
  view_plot_sold: 'units.view',
  view_tooltip_sold: 'units.view',
  edit_unit_sold: 'units.edit',
  edit_timeline_sold: 'units.timeline.manage',
  view_plot_registry: 'units.view',
  view_tooltip_registry: 'units.view',
  edit_unit_registry: 'units.edit',
  edit_timeline_registry: 'units.timeline.manage',
  view_plot_resell: 'units.view',
  view_tooltip_resell: 'units.view',
  edit_unit_resell: 'units.edit',
  edit_timeline_resell: 'units.timeline.manage',
  view_only_added_units: 'units.view',
  view_unit_timeline: 'units.timeline.view',
  can_export_units: 'units.export',
  module_access_leads: 'leads.module',
  module_access_deals: 'deals.module',
  module_access_calls: 'calling.module',
  module_access_tasks: 'tasks.module',
  module_access_inventory: 'units.module',
  module_access_team: 'users.team.module',
  module_access_hrms: 'hrms.module',
  access_units_table_view: 'units.table.view',
  access_units_grid_view: 'units.grid.view',
  can_see_overdue_price: 'units.overdue_price.view',
  can_add_projects: 'units.add_projects',
  can_edit_projects: 'units.edit_projects',
  available_for_calls: 'leads.available_for_calls',
  edit_lead_status: 'leads.edit_lead_status',
  edit_deal_stages: 'deals.edit_deal_stages',
  view_own_held_units: 'units.view_own_held',
  view_own_strong_held_units: 'units.view_own_strong_held',
  view_own_booked_units: 'units.view_own_booked',
  change_unit_status_via_deal_stages: 'units.change_status_via_deals',
  access_all_org_agents_booked_by: 'units.access_all_org_agents_booked_by',
  access_inventory_dashboard: 'units.dashboard',
  access_team_sessions: 'sessions.view',
  revoke_team_sessions: 'sessions.revoke',
  access_performance_reports: 'sessions.reports',
};

export const ALL_LEGACY_PERMISSION_KEYS = Object.keys(LEGACY_TO_PERMISSION_KEY);

export function legacyPermissionToKey(legacyPermission: string): string | null {
  return LEGACY_TO_PERMISSION_KEY[legacyPermission] ?? null;
}

export function permissionKeyToLegacy(permissionKey: string): string | null {
  for (const [legacy, key] of Object.entries(LEGACY_TO_PERMISSION_KEY)) {
    if (key === permissionKey) {
      return legacy;
    }
  }
  return null;
}
