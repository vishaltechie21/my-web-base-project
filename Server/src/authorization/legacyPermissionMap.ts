/** Maps legacy users.permissions[] strings to canonical module.action keys (in-code catalog). */
export const LEGACY_TO_PERMISSION_KEY: Record<string, string> = {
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
  manage_departments: 'hrms.departments.manage',
  recruitment: 'hrms.recruitment.manage',
  view_previous_month_attendance: 'hrms.attendance.view_previous',
  access_leads: 'leads.view',
  access_leads_readonly: 'leads.view_readonly',
  access_lead_profile: 'leads.profile.view',
  access_open_tasks: 'tasks.open.view',
  access_closed_tasks: 'tasks.closed.view',
  access_task_performance: 'tasks.performance.view',
  access_call_history: 'calling.history.view',
  access_caller_desk: 'calling.desk.view',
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
  manage_unit_timeline: 'units.timeline.manage',
  edit_unit_btn: 'units.edit',
  can_export_units: 'units.export',
  only_view_available_units: 'units.view_available',
  module_access_leads: 'leads.module',
  module_access_deals: 'deals.module',
  module_access_calls: 'calling.module',
  module_access_tasks: 'tasks.module',
  module_access_inventory: 'units.module',
  module_access_team: 'users.team.module',
  module_access_hrms: 'hrms.module',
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
