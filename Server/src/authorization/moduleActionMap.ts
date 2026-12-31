/**
 * Maps canonical module.action keys (used by authorize middleware) to legacy
 * users.permissions[] strings. Empty / missing entries defer to controller-level checks.
 */
export const MODULE_ACTION_TO_LEGACY: Record<string, string | string[]> = {
  // Leads
  'leads.view': ['access_leads', 'access_leads_readonly', 'assign_lead'],
  'leads.assign_lead': 'assign_lead',
  'leads.create': 'access_leads',
  'leads.update': 'access_leads',
  'leads.delete': 'delete_lead_btn',
  'leads.export': 'export_leads',
  'leads.profile.view': 'access_lead_profile',
  'leads.assignment_rules.manage': 'manage_assignment_rules',
  'leads.available_for_calls': 'available_for_calls',
  'leads.edit_lead_status': 'edit_lead_status',
  'leads.module': 'module_access_leads',

  // Deals
  'deals.view': 'access_deals',
  'deals.won.view': 'access_won_deals',
  'deals.lost.view': 'access_lost_deals',
  'deals.reopen.view': 'access_reopen_requests',
  'deals.export': 'export_deals',
  'deals.update': 'access_deals',
  'deals.delete': 'access_deals',
  'deals.edit_deal_stages': 'edit_deal_stages',
  'deals.module': 'module_access_deals',

  // Tasks (CRM)
  'tasks.view': ['access_open_tasks', 'access_closed_tasks'],
  'tasks.open.view': 'access_open_tasks',
  'tasks.closed.view': 'access_closed_tasks',
  'tasks.performance.view': 'access_task_performance',
  'tasks.create': 'create_task',
  'tasks.update': 'access_open_tasks',
  'tasks.delete': 'access_open_tasks',
  'tasks.export': 'export_tasks',
  'tasks.module': 'module_access_tasks',

  // Calling
  'calling.history.view': 'access_call_history',
  'calling.desk.view': 'access_caller_desk',
  'calling.live.view': 'access_live_calls',
  'calling.export': 'export_calls',
  'calling.module': 'module_access_calls',

  // Users / team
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

  // HRMS
  'hrms.employees.create': 'create_employees',
  'hrms.employees.view': 'view_employees',
  'hrms.employees.edit': 'edit_employees',
  'hrms.employees.delete': 'delete_employees',
  'hrms.employees.edit_profile': 'edit_profile',
  'hrms.employees.status_change': 'status_change',
  'hrms.employees.reporting_manager': 'reporting_manager',
  'hrms.employees.working_shift': 'working_shift',
  'hrms.employees.working_days': 'working_days',
  'hrms.employees.change_password': 'change_team_password',
  'hrms.attendance.manage': 'manage_attendance',
  'hrms.leaves.approve': 'approve_leaves',
  'hrms.leaves.receive_leave': 'receive_leave',
  'hrms.performance.manage': 'manage_performance',
  'hrms.documents.manage': 'manage_documents',
  'hrms.documents.delete_btn': 'delete_document_btn',
  'hrms.onboarding.manage': 'manage_onboarding',
  'hrms.offboarding.manage': 'manage_offboarding',
  'hrms.assets.view': 'view_hrms_assets',
  'hrms.assets.manage': 'manage_hrms_assets',
  'hrms.assets.assign': 'assign_hrms_assets',
  'hrms.assets.requests.approve': 'approve_hrms_asset_requests',
  'hrms.assets.maintenance.manage': 'manage_hrms_asset_maintenance',
  'hrms.assets.audits.manage': 'manage_hrms_asset_audits',
  'hrms.assets.recovery.manage': 'manage_hrms_asset_recovery',
  'hrms.assets.reports.view': 'view_hrms_asset_reports',
  'hrms.assets.configure': 'configure_hrms_assets',
  'hrms.assets.delete': 'delete_hrms_assets',
  'hrms.payroll.configure': 'configure_payroll',
  'hrms.payroll.manage': 'manage_payroll_management',
  'hrms.payroll.view': 'view_payroll',
  'hrms.payroll.generate': 'generate_payroll',
  'hrms.payroll.approve': 'approve_payroll_org',
  'hrms.recruitment.manage': 'recruitment',
  'hrms.departments.manage': 'manage_departments',
  'hrms.departments.create_btn': 'create_department_btn',
  'hrms.biometric.configure': 'configure_biometric',
  'hrms.tasks.manage': ['manage_hr_tasks', 'create_hr_tasks'],
  'hrms.module': 'module_access_hrms',

  // Units / inventory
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
    'view_own_held_units',
    'view_own_strong_held_units',
    'view_own_booked_units',
    'view_unit_timeline'
  ],
  'units.dashboard': 'access_inventory_dashboard',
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
  'units.module': 'module_access_inventory',
  'units.table.view': 'access_units_table_view',
  'units.grid.view': 'access_units_grid_view',
  'units.overdue_price.view': 'can_see_overdue_price',
  'units.add_projects': 'can_add_projects',
  'units.edit_projects': 'can_edit_projects',
  'units.view_own_held': 'view_own_held_units',
  'units.view_own_strong_held': 'view_own_strong_held_units',
  'units.view_own_booked': 'view_own_booked_units',
  'units.change_status_via_deals': 'change_unit_status_via_deal_stages',
  'units.access_all_org_agents_booked_by': 'access_all_org_agents_booked_by',

  // Integrations
  'integrations.google_ads.view': 'access_google_ads',
  'integrations.google_ads.manage': 'access_google_ads',
  'integrations.whatsapp.view': 'access_whatsapp',
  'integrations.whatsapp.manage': 'access_whatsapp',
  'integrations.ad_platforms.view': 'access_ad_platforms',
  'integrations.ad_platforms.manage': 'access_ad_platforms',
  'integrations.calling_platforms.view': 'access_calling_platforms',
  'integrations.calling_platforms.manage': 'access_calling_platforms',
  'integrations.website_integrations.view': 'access_website_integrations',
  'integrations.website_integrations.manage': 'access_website_integrations',
  'integrations.webhook_integrations.view': 'access_webhook_integrations',
  'integrations.webhook_integrations.manage': 'access_webhook_integrations',
  'integrations.meta.view': 'access_leads',
  'integrations.meta.manage': 'access_leads',
  'integrations.facebook.view': 'access_leads',
  'integrations.facebook.manage': 'access_leads',

  // Support Tickets
  'support_tickets.module': 'module_access_support_tickets',
  'support_tickets.view': 'access_support_tickets',
  'support_tickets.create': 'create_support_ticket',
  'support_tickets.resolve': 'resolve_support_ticket',

  // Hospital Management (HMS)
  'hospital.module': 'module_access_hospital',
  'hospital.dashboard.view': 'access_hospital_dashboard',

  'hospital.patients.view': ['access_hospital_patients', 'manage_hospital_patients'],
  'hospital.patients.create': 'manage_hospital_patients',
  'hospital.patients.update': 'manage_hospital_patients',
  'hospital.patients.delete': 'delete_hospital_patients',
  'hospital.patients.export': 'export_hospital_patients',
  'hospital.patients.medical_history': 'access_hospital_medical_history',

  'hospital.appointments.view': ['access_hospital_appointments', 'manage_hospital_appointments'],
  'hospital.appointments.create': 'manage_hospital_appointments',
  'hospital.appointments.update': 'manage_hospital_appointments',
  'hospital.appointments.cancel': 'cancel_hospital_appointments',
  'hospital.appointments.export': 'export_hospital_appointments',

  'hospital.doctors.view': ['access_hospital_doctors', 'manage_hospital_doctors'],
  'hospital.doctors.manage': 'manage_hospital_doctors',
  'hospital.doctors.schedule': 'manage_hospital_doctor_schedule',

  'hospital.staff.manage': 'manage_hospital_staff',

  'hospital.departments.view': ['access_hospital_departments', 'manage_hospital_departments'],
  'hospital.departments.manage': 'manage_hospital_departments',

  // IPD -- in-patient department. Admitting, moving and discharging are
  // ward-clerk work, kept apart from managing the estate of wards and beds.
  'hospital.ipd.view': ['access_hospital_ipd', 'manage_hospital_ipd'],
  'hospital.ipd.manage': 'manage_hospital_ipd',
  'hospital.ipd.admit': ['admit_hospital_patients', 'manage_hospital_ipd'],
  'hospital.ipd.transfer': ['admit_hospital_patients', 'manage_hospital_ipd'],
  'hospital.ipd.discharge': ['discharge_hospital_patients', 'manage_hospital_ipd'],

  'hospital.prescriptions.view': ['access_hospital_prescriptions', 'manage_hospital_prescriptions'],
  'hospital.prescriptions.create': 'manage_hospital_prescriptions',
  'hospital.prescriptions.update': 'manage_hospital_prescriptions',

  'hospital.lab.view': ['access_hospital_lab', 'manage_hospital_lab'],
  'hospital.lab.order': 'manage_hospital_lab',
  'hospital.lab.result': 'enter_hospital_lab_results',
  'hospital.lab.catalog': 'manage_hospital_lab_catalog',
  'hospital.lab.approve': 'approve_hospital_lab_reports',

  'hospital.pharmacy.view': ['access_hospital_pharmacy', 'manage_hospital_pharmacy'],
  'hospital.pharmacy.manage': 'manage_hospital_pharmacy',
  'hospital.pharmacy.dispense': 'dispense_hospital_pharmacy',
  'hospital.pharmacy.stock_adjust': 'adjust_hospital_stock',

  'hospital.billing.view': ['access_hospital_billing', 'manage_hospital_billing'],
  'hospital.billing.create': 'manage_hospital_billing',
  'hospital.billing.update': 'manage_hospital_billing',
  'hospital.billing.cancel': 'cancel_hospital_invoice',
  'hospital.billing.collect_payment': 'collect_hospital_payment',
  'hospital.billing.refund': 'refund_hospital_payment',
  'hospital.billing.export': 'export_hospital_billing',

  // Factory. Whoever does any of the work may also look, and `manage` includes all of it.
  'factory.view': ['access_factory', 'manage_factory_store', 'manage_factory_production', 'manage_factory_orders', 'manage_factory_dispatch', 'manage_factory_wages', 'manage_factory'],
  'factory.store': ['manage_factory_store', 'manage_factory'],
  'factory.produce': ['manage_factory_production', 'manage_factory_orders', 'manage_factory'],
  'factory.orders': ['manage_factory_orders', 'manage_factory'],
  'factory.dispatch': ['manage_factory_dispatch', 'manage_factory'],
  'factory.buying': ['manage_factory_store', 'manage_factory_dispatch', 'manage_factory'],
  'factory.selling': ['manage_factory_orders', 'manage_factory_dispatch', 'manage_factory'],
  'factory.wages': ['manage_factory_wages', 'manage_factory'],
  'factory.workers': ['manage_factory_orders', 'manage_factory_wages', 'manage_factory'],
  'factory.manage': 'manage_factory',

  // Accounts & Ledger (Unified CRM / HRMS / Hospital)
  'accounts.module': 'module_access_accounts',
  'accounts.dashboard.view': 'access_accounts_dashboard',
  'accounts.ledgers.view': ['access_accounts_masters', 'manage_accounts_masters'],
  'accounts.ledgers.manage': 'manage_accounts_masters',
  'accounts.vouchers.view': ['access_accounts_vouchers', 'manage_accounts_vouchers'],
  'accounts.vouchers.create': 'manage_accounts_vouchers',
  'accounts.vouchers.cancel': 'cancel_accounts_vouchers',
  'accounts.reports.view': ['access_accounts_reports', 'access_accounts_dashboard'],
  'accounts.integrations.view': ['access_accounts_integrations', 'manage_accounts_integrations'],
  'accounts.integrations.manage': 'manage_accounts_integrations',
};

export function getModuleActionKey(module: string, action: string): string {
  return `${module}.${action}`;
}

export function getLegacyPermissionsForModuleAction(
  module: string,
  action: string
): string[] {
  const entry = MODULE_ACTION_TO_LEGACY[getModuleActionKey(module, action)];
  if (!entry) {
    return [];
  }
  return Array.isArray(entry) ? entry : [entry];
}

export function hasModuleActionMapping(module: string, action: string): boolean {
  return getLegacyPermissionsForModuleAction(module, action).length > 0;
}

export function evaluateLegacyModuleAction(
  module: string,
  action: string,
  hasLegacyPermission: (legacyPermission: string) => boolean
): boolean {
  const legacyPermissions = getLegacyPermissionsForModuleAction(module, action);
  if (legacyPermissions.length === 0) {
    return true;
  }
  return legacyPermissions.some((permission) => hasLegacyPermission(permission));
}
