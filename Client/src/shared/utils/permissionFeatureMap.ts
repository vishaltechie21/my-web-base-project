import type { OrganizationPermission, CRMFeature } from '@shared/types/user'
import { checkFeatureMatching } from './features'

export const PERMISSION_TO_FEATURE_MAP: Partial<Record<OrganizationPermission, CRMFeature>> = {
  transfer_agents: 'team_management',
  delete_managers: 'team_management',
  delete_agents: 'team_management',
  assign_lead: 'leads',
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
  manage_attendance: 'hrms_attendance',
  manage_manual_attendance: 'hrms_attendance',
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
  change_team_password: 'hrms_employees',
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
  access_units_grid_view: 'units',
  view_own_held_units: 'units',
  view_own_strong_held_units: 'units',
  view_own_booked_units: 'units',
  change_unit_status_via_deal_stages: 'units',
  access_all_org_agents_booked_by: 'units',
  module_access_leads: 'leads',
  module_access_deals: 'deals',
  module_access_calls: 'calling',
  module_access_tasks: 'tasks',
  module_access_inventory: 'units',
  module_access_team: 'team_management',
  module_access_hrms: 'hrms',
  access_whatsapp: 'integrations',
  access_google_ads: 'integrations',
  access_ad_platforms: 'integrations',
  access_calling_platforms: 'integrations',
  access_website_integrations: 'integrations',
  access_webhook_integrations: 'integrations',
  can_see_overdue_price: 'units',
  view_only_added_units: 'units',
  view_unit_timeline: 'units',
  can_add_projects: 'units',
  can_edit_projects: 'units',
  available_for_calls: 'leads',
  edit_lead_status: 'leads',
  edit_deal_stages: 'deals',
  module_access_support_tickets: 'support_tickets',
  access_support_tickets: 'support_tickets',
  create_support_ticket: 'support_tickets',
  resolve_support_ticket: 'support_tickets',
  // Session permissions are standalone — grantable without enabling the Team Management module.
}

export function getRequiredFeatureForPermission(
  permission: OrganizationPermission
): CRMFeature | null {
  return PERMISSION_TO_FEATURE_MAP[permission] ?? null
}

export function isPermissionAvailableForFeatures(
  permission: OrganizationPermission,
  selectedFeatures: CRMFeature[]
): boolean {
  const requiredFeature = getRequiredFeatureForPermission(permission)
  if (!requiredFeature) {
    return true
  }
  return checkFeatureMatching(selectedFeatures, requiredFeature)
}

export function stripPermissionsForFeatures(
  permissions: OrganizationPermission[],
  selectedFeatures: CRMFeature[]
): OrganizationPermission[] {
  return permissions.filter((permission) =>
    isPermissionAvailableForFeatures(permission, selectedFeatures)
  )
}

export function getPermissionsForFeature(feature: CRMFeature): OrganizationPermission[] {
  return (Object.entries(PERMISSION_TO_FEATURE_MAP) as Array<[OrganizationPermission, CRMFeature]>)
    .filter(([, mappedFeature]) => mappedFeature === feature)
    .map(([permission]) => permission)
}
