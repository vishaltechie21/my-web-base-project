export type CrmRole = 'administrator' | 'organization' | 'manager' | 'agent'

export type OrganizationPermission =
  | 'delete_managers'
  | 'delete_agents'
  | 'add_managers'
  | 'add_agents'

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
  created_at: string
  updated_at: string
}