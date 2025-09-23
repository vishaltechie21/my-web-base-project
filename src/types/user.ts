export type CrmRole = 'administrator' | 'super_admin' | 'sub_admin' | 'user'

export interface CrmUserProfile {
  id: string
  name: string
  email: string
  role: CrmRole
  permissions: string[] | null
  parent_id: string | null
  organization_id: string | null
  status: 'active' | 'inactive' | 'suspended'
  created_at: string
  updated_at: string
}


