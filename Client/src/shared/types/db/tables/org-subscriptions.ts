import type { CRMFeature } from '@shared/types/user'
import type {
  ModuleCategory,
  SubscriptionHistoryAction,
  SubscriptionRequestStatus,
  SubscriptionRequestType,
  SubscriptionStatus,
  SubscriptionType,
} from '@shared/types/subscription'

export type SubscriptionPlanTemplateRow = {
  id: string
  name: string
  slug: string
  description: string | null
  base_price: number
  included_modules: CRMFeature[]
  max_users: number
  display_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export type SubscriptionPlanTemplateInsert = {
  id?: string
  name: string
  slug: string
  description?: string | null
  base_price?: number
  included_modules?: CRMFeature[]
  max_users?: number
  display_order?: number
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

export type SubscriptionPlanTemplateUpdate = Partial<SubscriptionPlanTemplateInsert>

export type SubscriptionAddonModuleRow = {
  id: string
  module_key: CRMFeature
  display_name: string
  description: string | null
  price: number
  icon: string | null
  category: ModuleCategory
  is_active: boolean
  created_at: string
  updated_at: string
}

export type SubscriptionAddonModuleInsert = {
  id?: string
  module_key: CRMFeature
  display_name: string
  description?: string | null
  price?: number
  icon?: string | null
  category?: ModuleCategory
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

export type SubscriptionAddonModuleUpdate = Partial<SubscriptionAddonModuleInsert>

export type OrgSubscriptionRow = {
  id: string
  organization_id: string
  plan_template_id: string
  subscription_type: SubscriptionType
  status: SubscriptionStatus
  included_modules: CRMFeature[]
  addon_modules: CRMFeature[]
  effective_modules: CRMFeature[]
  start_date: string
  end_date: string
  grace_period_days: number
  grace_end_date: string | null
  total_price: number
  notes: string | null
  created_by: string | null
  last_modified_by: string | null
  frozen_at: string | null
  created_at: string
  updated_at: string
}

export type OrgSubscriptionInsert = {
  id?: string
  organization_id: string
  plan_template_id: string
  subscription_type: SubscriptionType
  status?: SubscriptionStatus
  included_modules?: CRMFeature[]
  addon_modules?: CRMFeature[]
  effective_modules?: CRMFeature[]
  start_date?: string
  end_date: string
  grace_period_days?: number
  grace_end_date?: string | null
  total_price?: number
  notes?: string | null
  created_by?: string | null
  last_modified_by?: string | null
  frozen_at?: string | null
  created_at?: string
  updated_at?: string
}

export type OrgSubscriptionUpdate = Partial<OrgSubscriptionInsert>

export type OrgSubscriptionHistoryRow = {
  id: string
  org_subscription_id: string | null
  organization_id: string
  action: SubscriptionHistoryAction
  old_plan_template_id: string | null
  new_plan_template_id: string | null
  old_modules: CRMFeature[] | null
  new_modules: CRMFeature[] | null
  old_end_date: string | null
  new_end_date: string | null
  performed_by: string | null
  notes: string | null
  created_at: string
}

export type OrgSubscriptionHistoryInsert = {
  id?: string
  org_subscription_id?: string | null
  organization_id: string
  action: SubscriptionHistoryAction
  old_plan_template_id?: string | null
  new_plan_template_id?: string | null
  old_modules?: CRMFeature[] | null
  new_modules?: CRMFeature[] | null
  old_end_date?: string | null
  new_end_date?: string | null
  performed_by?: string | null
  notes?: string | null
  created_at?: string
}

export type OrgSubscriptionHistoryUpdate = Partial<OrgSubscriptionHistoryInsert>

export type OrgSubscriptionRequestRow = {
  id: string
  organization_id: string
  request_type: SubscriptionRequestType
  requested_plan_template_id: string | null
  requested_modules: CRMFeature[]
  message: string
  status: SubscriptionRequestStatus
  admin_response: string | null
  responded_by: string | null
  responded_at: string | null
  created_at: string
}

export type OrgSubscriptionRequestInsert = {
  id?: string
  organization_id: string
  request_type: SubscriptionRequestType
  requested_plan_template_id?: string | null
  requested_modules?: CRMFeature[]
  message: string
  status?: SubscriptionRequestStatus
  admin_response?: string | null
  responded_by?: string | null
  responded_at?: string | null
  created_at?: string
}

export type OrgSubscriptionRequestUpdate = Partial<OrgSubscriptionRequestInsert>
