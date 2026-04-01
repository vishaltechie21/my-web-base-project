import type { Database } from '../../supabase/types/database.types'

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
  agent_type?: 'human' | 'ai' | null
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
  is_available_for_calls?: boolean | null
  is_approved?: boolean | null
  reporting_manager_id?: string | null
  hr_manager_id?: string | null
  profile_type?: string | null
  department?: string | null
  designation?: string | null
  preferences?: Record<string, unknown> | null
  callerdesk_member_id?: number | null
  callerdesk_extension?: string | null
  callerdesk_token?: string | null
  current_call_id?: string | null
  created_at: string
  updated_at: string
  employee_id?: string | null
}

export const AI_AGENT_TYPE = 'ai'
export const HUMAN_AGENT_TYPE = 'human'

export function getAgentType(user?: Pick<CrmUserProfile, 'agent_type' | 'profile_type'> | null): 'human' | 'ai' | null {
  if (!user) return null
  if (user.agent_type === AI_AGENT_TYPE || user.profile_type === 'ai_agent') return AI_AGENT_TYPE
  if (user.agent_type === HUMAN_AGENT_TYPE || user.profile_type === 'human_agent') return HUMAN_AGENT_TYPE
  return null
}

export function mapToCrmUserProfile(data: UserRow | null | undefined): CrmUserProfile | null {
  if (!data) return null
  return {
    ...data,
    role: normalizeRole(data.role),
    agent_type: data.agent_type as 'human' | 'ai' | null,
    permissions: (data.permissions as unknown as OrganizationPermission[]) || null,
    features: (data.features as unknown as CRMFeature[]) || null,
    status: data.status as 'active' | 'inactive' | 'suspended',
    preferences: data.preferences as Record<string, unknown> | null
  }
}
