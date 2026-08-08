export type SubscriptionStatus = 'active' | 'expired' | 'grace' | 'frozen' | 'cancelled';
export type SubscriptionType = 'trial' | 'subscription';
export type SubscriptionRequestType =
  | 'upgrade'
  | 'downgrade'
  | 'add_module'
  | 'remove_module'
  | 'renew'
  | 'custom';
export type SubscriptionRequestStatus = 'pending' | 'approved' | 'rejected';
export type ModuleCategory = 'crm' | 'hrms' | 'integration';
export type SubscriptionHistoryAction =
  | 'created'
  | 'renewed'
  | 'upgraded'
  | 'downgraded'
  | 'addon_added'
  | 'addon_removed'
  | 'expired'
  | 'grace_started'
  | 'frozen'
  | 'reactivated'
  | 'cancelled';

export interface SubscriptionPlanTemplate {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  base_price: number;
  included_modules: string[];
  max_users: number;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionAddonModule {
  id: string;
  module_key: string;
  display_name: string;
  description: string | null;
  price: number;
  icon: string | null;
  category: ModuleCategory;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionOrganizationSummary {
  id: string;
  name: string;
  email: string;
  profile_image: string | null;
  status?: string | null;
}

export interface OrgSubscription {
  id: string;
  organization_id: string;
  plan_template_id: string;
  subscription_type: SubscriptionType;
  status: SubscriptionStatus;
  included_modules: string[];
  addon_modules: string[];
  effective_modules: string[];
  start_date: string;
  end_date: string;
  grace_period_days: number;
  grace_end_date: string | null;
  total_price: number;
  /** Per-organization custom user limit. 0 = inherit plan template default (or unlimited). */
  max_users: number;
  notes: string | null;
  created_by: string | null;
  last_modified_by: string | null;
  frozen_at: string | null;
  created_at: string;
  updated_at: string;
  plan_template?: SubscriptionPlanTemplate;
  organization?: SubscriptionOrganizationSummary;
}

export interface OrgSubscriptionHistory {
  id: string;
  org_subscription_id: string | null;
  organization_id: string;
  action: SubscriptionHistoryAction;
  old_plan_template_id: string | null;
  new_plan_template_id: string | null;
  old_modules: string[] | null;
  new_modules: string[] | null;
  old_end_date: string | null;
  new_end_date: string | null;
  performed_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface OrgSubscriptionRequest {
  id: string;
  organization_id: string;
  request_type: SubscriptionRequestType;
  requested_plan_template_id: string | null;
  requested_modules: string[];
  message: string;
  status: SubscriptionRequestStatus;
  admin_response: string | null;
  responded_by: string | null;
  responded_at: string | null;
  created_at: string;
  organization?: SubscriptionOrganizationSummary;
  requested_plan_template?: SubscriptionPlanTemplate | null;
}

export interface CreatePlanTemplateInput {
  name: string;
  slug: string;
  description?: string | null;
  base_price: number;
  included_modules: string[];
  max_users?: number;
  display_order?: number;
  is_active?: boolean;
}

export type UpdatePlanTemplateInput = Partial<CreatePlanTemplateInput>;

export interface CreateAddonModuleInput {
  module_key: string;
  display_name: string;
  description?: string | null;
  price: number;
  icon?: string | null;
  category: ModuleCategory;
  is_active?: boolean;
}

export type UpdateAddonModuleInput = Partial<CreateAddonModuleInput>;

export interface CreateSubscriptionInput {
  plan_template_id: string;
  subscription_type: SubscriptionType;
  duration_days: number;
  grace_period_days?: number;
  addon_modules?: string[];
  start_date?: string;
  notes?: string | null;
  /** Custom per-org user limit. 0 = inherit plan template default. */
  max_users?: number;
}

export interface UpdateSubscriptionInput {
  plan_template_id?: string;
  subscription_type?: SubscriptionType;
  status?: SubscriptionStatus;
  addon_modules?: string[];
  start_date?: string;
  end_date?: string;
  grace_period_days?: number;
  notes?: string | null;
  /** Custom per-org user limit. 0 = inherit plan template default. */
  max_users?: number;
}

export interface RenewSubscriptionInput {
  duration_days: number;
  grace_period_days?: number;
  notes?: string | null;
}

export interface SubscriptionListFilters {
  status?: SubscriptionStatus | 'all';
  subscription_type?: SubscriptionType | 'all';
  search?: string;
  page?: number;
  page_size?: number;
}

export interface CreateSubscriptionRequestInput {
  request_type: SubscriptionRequestType;
  requested_plan_template_id?: string | null;
  requested_modules?: string[];
  message: string;
}

export interface ProcessSubscriptionRequestInput {
  status: 'approved' | 'rejected';
  admin_response?: string | null;
  apply_changes?: UpdateSubscriptionInput | null;
}
