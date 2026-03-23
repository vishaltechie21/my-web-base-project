export type CrmRole = 'administrator' | 'organization' | 'hr' | 'manager' | 'agent' | 'channel_partner' | 'independent_agent' | 'other'

export type OrganizationPermission =
  | 'delete_managers'
  | 'delete_agents'
  | 'add_managers'
  | 'add_agents'
  | 'create_employees'
  | 'transfer_agents'
  | 'view_employees'
  | 'edit_employees'
  | 'delete_employees'
  | 'manage_attendance'
  | 'approve_leaves'
  | 'manage_performance'
  | 'manage_documents'
  | 'manage_onboarding'
  | 'manage_offboarding'
  | 'configure_payroll'
  | 'configure_biometric'
  | 'manage_hr_tasks'
  | 'manage_departments' 

export type CRMFeature =
  | 'leads'              // Lead Management Module
  | 'deals'              // Deal Management Module  
  | 'calling'            // Call Management Module
  | 'tasks'              // Task Management Module
  | 'integrations'       // Platform Integrations Module
  | 'analytics'          // Analytics & Reports Module
  | 'team_management'    // Team Management Module
  | 'assignment_rules'   // Assignment Rules Module
  | 'inventory_management' // Inventory Management Module
  | 'hrms'               // Human Resource Management System Module
  | 'organizations_management' // Organizations Management Module (Administrator-only)
  | 'live_messages'      // Live Messages Module

export interface CrmUserProfile {
  id: string
  name: string
  email: string
  role: CrmRole
  profile_image?: string | null
  permissions: OrganizationPermission[] | null
  features: CRMFeature[] | null
  lead_statuses?: string[] | null
  parent_id: string | null
  organization_id: string | null
  organization_token: string | null
  organization_token_inherited?: string | null
  status: 'active' | 'inactive' | 'suspended'
  phone?: string | null
  is_available_for_calls?: boolean
  is_approved?: boolean
  reporting_manager_id?: string | null
  hr_manager_id?: string | null
  profile_type?: string | null
  department?: string | null
  designation?: string | null
  preferences?: Record<string, unknown> | null
  callerdesk_member_id?: string | null
  callerdesk_extension?: string | null
  callerdesk_token?: string | null
  current_call_id?: string | null
  created_at: string
  updated_at: string
  employee_id?: string | null
}
