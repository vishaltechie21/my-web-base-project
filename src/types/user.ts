export type CrmRole = 'administrator' | 'super_admin' | 'sub_admin' | 'user'

export type SuperAdminPermission = 
  | 'block_unblock_users'
  | 'block_unblock_sub_admins' 
  | 'assign_leads'
  | 'view_analytics'
  | 'export_data'
  | 'manage_sub_admins'
  | 'manage_users'
  | 'view_leads'

export interface CrmUserProfile {
  id: string
  name: string
  email: string
  role: CrmRole
  permissions: SuperAdminPermission[] | null
  parent_id: string | null
  organization_id: string | null
  status: 'active' | 'inactive' | 'suspended'
  created_at: string
  updated_at: string
}


