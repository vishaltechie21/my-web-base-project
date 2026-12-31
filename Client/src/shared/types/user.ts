import type { Database } from './db'

type UserRow = Database['public']['Tables']['users']['Row']

export type CrmRole = 'administrator' | 'organization' | 'hr' | 'manager' | 'agent' | 'channel_partner' | 'independent_agent' | 'other' | 'user' | 'super_admin' | 'sub_admin' | 'subadmin' | 'employee' | 'hr_manager'

/**
 * Normalizes a role string from the database to the supported CrmRole union.
 * Implements critical rules:
 * - 'user' -> 'agent'
 * - 'super_admin' -> 'organization'
 * - 'sub_admin' -> 'manager'
 */
export function normalizeRole(role: string | null | undefined): CrmRole {
  if (!role) return 'other'
  
  const lowerRole = role.toLowerCase().trim()
  
  switch (lowerRole) {
    case 'administrator':
    case 'admin':
      return 'administrator'
    case 'organization':
    case 'super_admin':
    case 'superadmin':
      return 'organization'
    case 'manager':
    case 'sub_admin':
    case 'subadmin':
    case 'hr_manager':
      return 'manager'
    case 'agent':
    case 'user':
    case 'employee':
      return 'agent'
    case 'hr':
      return 'hr'
    case 'channel_partner':
      return 'channel_partner'
    case 'independent_agent':
      return 'independent_agent'
    default:
      return 'other'
  }
}

export type OrganizationPermission =
  | 'delete_managers'
  | 'delete_agents'
  | 'assign_lead'
  | 'assign_leads_to_organization'
  | 'add_managers'
  | 'add_agents'
  | 'create_employees'
  | 'transfer_agents'
  | 'view_employees'
  | 'edit_employees'
  | 'delete_employees'
  | 'manage_attendance'
  | 'manage_manual_attendance'
  | 'approve_leaves'
  | 'manage_performance'
  | 'manage_documents'
  | 'manage_onboarding'
  | 'manage_offboarding'
  | 'view_hrms_assets'
  | 'manage_hrms_assets'
  | 'assign_hrms_assets'
  | 'approve_hrms_asset_requests'
  | 'manage_hrms_asset_maintenance'
  | 'manage_hrms_asset_audits'
  | 'manage_hrms_asset_recovery'
  | 'view_hrms_asset_reports'
  | 'configure_hrms_assets'
  | 'delete_hrms_assets'
  | 'configure_payroll'
  | 'manage_payroll_management'
  | 'view_payroll'
  | 'generate_payroll'
  | 'approve_payroll_admin'
  | 'approve_payroll_org'
  | 'configure_biometric'
  | 'manage_hr_tasks'
  | 'manage_departments'
  | 'access_leads'
  | 'access_leads_readonly'
  | 'access_lead_profile'
  | 'access_open_tasks'
  | 'access_closed_tasks'
  | 'access_task_performance'
  | 'access_call_history'
  | 'access_caller_desk'
  | 'access_live_calls'
  | 'export_leads'
  | 'export_calls'
  | 'export_tasks'
  | 'export_deals'
  | 'manage_assignment_rules'
  | 'access_deals'
  | 'access_won_deals'
  | 'access_lost_deals'
  | 'access_reopen_requests'
  | 'create_task'
  | 'recruitment'
  | 'access_agent_filter'
  | 'access_agent_filter_leads'
  | 'access_agent_filter_tasks'
  | 'access_agent_filter_calls'
  | 'access_agent_filter_deals'
  | 'view_plot_available'
  | 'view_tooltip_available'
  | 'edit_unit_available'
  | 'edit_timeline_available'
  | 'view_plot_hold'
  | 'view_tooltip_hold'
  | 'edit_unit_hold'
  | 'edit_timeline_hold'
  | 'view_plot_strong_hold'
  | 'view_tooltip_strong_hold'
  | 'edit_unit_strong_hold'
  | 'edit_timeline_strong_hold'
  | 'view_plot_sold'
  | 'view_tooltip_sold'
  | 'edit_unit_sold'
  | 'edit_timeline_sold'
  | 'view_plot_registry'
  | 'view_tooltip_registry'
  | 'edit_unit_registry'
  | 'edit_timeline_registry'
  | 'view_plot_resell'
  | 'view_tooltip_resell'
  | 'edit_unit_resell'
  | 'edit_timeline_resell'
  | 'can_export_units'
  | 'access_units_table_view'
  | 'access_units_grid_view'
  | 'view_own_held_units'
  | 'view_own_strong_held_units'
  | 'view_own_booked_units'
  | 'change_unit_status_via_deal_stages'
  | 'module_access_leads'
  | 'module_access_deals'
  | 'module_access_calls'
  | 'module_access_tasks'
  | 'module_access_inventory'
  | 'module_access_team'
  | 'module_access_hrms'
  | 'view_previous_month_attendance'
  | 'access_whatsapp'
  | 'access_google_ads'
  | 'access_ad_platforms'
  | 'access_calling_platforms'
  | 'access_website_integrations'
  | 'access_webhook_integrations'
  | 'can_see_overdue_price'
  | 'view_only_added_units'
  | 'can_add_projects'
  | 'can_edit_projects'
  | 'available_for_calls'
  | 'edit_deal_stages'
  | 'edit_lead_status'
  | 'edit_profile'
  | 'status_change'
  | 'reporting_manager'
  | 'working_shift'
  | 'working_days'
  | 'receive_leave'
  | 'delete_document_btn'
  | 'delete_lead_btn'
  | 'create_department_btn'
  | 'create_hr_tasks'
  | 'change_team_password'
  | 'access_team_sessions'
  | 'revoke_team_sessions'
  | 'access_performance_reports'
  | 'access_inventory_dashboard'
  | 'accept_leave_request'
  | 'view_unit_timeline'
  | 'access_all_org_agents_booked_by'
  | 'module_access_support_tickets'
  | 'access_support_tickets'
  | 'create_support_ticket'
  | 'resolve_support_ticket'
  // Hospital Management (HMS)
  | 'module_access_hospital'
  | 'access_hospital_dashboard'
  | 'access_hospital_patients'
  | 'manage_hospital_patients'
  | 'delete_hospital_patients'
  | 'export_hospital_patients'
  | 'access_hospital_medical_history'
  | 'access_hospital_appointments'
  | 'manage_hospital_appointments'
  | 'cancel_hospital_appointments'
  | 'export_hospital_appointments'
  | 'access_hospital_doctors'
  | 'manage_hospital_doctors'
  | 'manage_hospital_doctor_schedule'
  | 'manage_hospital_staff'
  | 'access_hospital_departments'
  | 'manage_hospital_departments'
  // IPD -- in-patient department
  | 'access_hospital_ipd'
  | 'manage_hospital_ipd'
  | 'admit_hospital_patients'
  | 'discharge_hospital_patients'
  | 'access_hospital_prescriptions'
  | 'manage_hospital_prescriptions'
  | 'access_hospital_lab'
  | 'manage_hospital_lab'
  | 'enter_hospital_lab_results'
  | 'manage_hospital_lab_catalog'
  | 'approve_hospital_lab_reports'
  | 'access_hospital_pharmacy'
  | 'manage_hospital_pharmacy'
  | 'dispense_hospital_pharmacy'
  | 'adjust_hospital_stock'
  | 'access_hospital_billing'
  | 'manage_hospital_billing'
  | 'cancel_hospital_invoice'
  | 'collect_hospital_payment'
  | 'refund_hospital_payment'
  | 'export_hospital_billing'

  // Factory
  | 'access_factory'
  | 'manage_factory_store'
  | 'manage_factory_production'
  | 'manage_factory_orders'
  | 'manage_factory_dispatch'
  | 'manage_factory_wages'
  | 'manage_factory';
export type CRMFeature =
  | 'leads'              // Lead Management Module
  | 'deals'              // Deal Management Module  
  | 'calling'            // Call Management Module
  | 'tasks'              // Task Management Module
  | 'integrations'       // Platform Integrations Module
  | 'analytics'          // Analytics & Reports Module
  | 'team_management'    // Team Management Module
  | 'assignment_rules'   // Assignment Rules Module
  | 'units'                // Inventory Management (Units) Module
  | 'hrms'               // Human Resource Management System Module (full admin)
  | 'personal_hrms'      // Personal HRMS Module – employee self-service (attendance, leaves, performance, tasks)
  | 'organizations_management' // Organizations Management Module (Administrator-only)
  | 'live_messages'      // Live Messages Module
  | 'hrms_employees'
  | 'hrms_attendance'
  | 'hrms_leaves'
  | 'hrms_performance'
  | 'hrms_appraisal'
  | 'hrms_documents'
  | 'hrms_tasks'
  | 'hrms_recruitment'
  | 'hrms_onboarding'
  | 'hrms_departments'
  | 'hrms_payroll'
  | 'support_tickets'
  | 'hospital'           // Hospital Management Module (patients, OPD, lab, pharmacy, billing)
  | 'factory'            // Factory Module (materials, buying, stock, production)

export interface CrmUserProfile {
  full_name: string
  id: string
  name: string
  email: string
  role: CrmRole
  agent_type?: 'human' | 'ai' | null
  profile_image?: string | null
  permissions: OrganizationPermission[] | null
  features: CRMFeature[] | null
  lead_statuses?: string[] | null
  parent_id: string | null
  organization_id: string | null
  organization_token: string | null
  organization_token_inherited?: string | null
  status: 'active' | 'inactive' | 'suspended' | 'pending'
  phone?: string | null
  is_available_for_calls?: boolean | null
  is_approved?: boolean | null
  reporting_manager_id?: string | null
  hr_manager_id?: string | null
  profile_type?: string | null
  department?: string | null
  designation?: string | null
  preferences?: Record<string, unknown> | null
  callerdesk_member_id?: number | string | null
  callerdesk_extension?: string | null
  callerdesk_token?: string | null
  current_call_id?: string | null
  created_at: string
  updated_at: string
  employee_id?: string | null
  date_of_joining?: string | null
  date_of_exit?: string | null
  salary?: number | null
  per_day_salary?: number | null
  shift_id?: string | null
  working_day_plan_id?: string | null
  uan_number?: string | null
  esi_number?: string | null
  pan_number?: string | null
  bank_name?: string | null
  bank_account_number?: string | null
  bank_ifsc?: string | null
  state?: string | null
  password?: string | null
  temp_password?: string | null
  is_supervisor?: boolean | null
  has_team_visibility?: boolean | null
  descendant_ids?: string[] | null
  visible_team_ids?: string[] | null
  /** Team HRMS only — no personal attendance/leaves; excluded from HRMS rosters. */
  hrms_team_only?: boolean | null
  system_role?: 'administrator' | 'organization' | 'user' | null
}

export const AI_AGENT_TYPE = 'ai'
export const HUMAN_AGENT_TYPE = 'human'

export function getAgentType(user?: Pick<CrmUserProfile, 'agent_type' | 'profile_type'> | null): 'human' | 'ai' | null {
  if (!user) return null
  if (user.agent_type === AI_AGENT_TYPE || user.profile_type === 'ai_agent') return AI_AGENT_TYPE
  if (user.agent_type === HUMAN_AGENT_TYPE || user.profile_type === 'human_agent') return HUMAN_AGENT_TYPE
  return null
}

export function mapToCrmUserProfile(data: unknown): CrmUserProfile | null {
  if (!data || typeof data !== 'object') return null
  const d = data as UserRow
  return {
    ...d,
    role: normalizeRole(d.role),
    agent_type: d.agent_type as 'human' | 'ai' | null,
    permissions: d.permissions as OrganizationPermission[] | null,
    features: d.features as CRMFeature[] | null,
    status: d.status as 'active' | 'inactive' | 'suspended' | 'pending'
  } as unknown as CrmUserProfile
}
