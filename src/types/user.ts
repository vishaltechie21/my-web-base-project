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

export interface CrmUserProfile {
  id: string
  name: string
  email: string
  role: CrmRole
  permissions: OrganizationPermission[] | null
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


