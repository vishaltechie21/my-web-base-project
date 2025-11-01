export type CrmRole = 'administrator' | 'organization' | 'manager' | 'agent'

export type OrganizationPermission = 
  | 'block_unblock_agents'
  | 'block_unblock_managers' 
  | 'assign_leads'
  | 'view_analytics'
  | 'export_data'
  | 'manage_managers'
  | 'manage_agents'
  | 'view_leads'

export type CRMFeature = 
  | 'leads'              // Lead Management Module
  | 'deals'              // Deal Management Module  
  | 'calling'            // Call Management Module
  | 'tasks'              // Task Management Module
  | 'integrations'       // Platform Integrations Module
  | 'analytics'          // Analytics & Reports Module
  | 'team_management'    // Team Management Module
  | 'assignment_rules'   // Assignment Rules Module

export interface CrmUserProfile {
  id: string
  name: string
  email: string
  role: CrmRole
  permissions: OrganizationPermission[] | null
  features: CRMFeature[] | null
  parent_id: string | null
  organization_id: string | null
  organization_token: string | null
  organization_token_inherited?: string | null
  status: 'active' | 'inactive' | 'suspended'
  phone?: string | null
  is_available_for_calls?: boolean
  created_at: string
  updated_at: string
}


