export type CrmRole = 'administrator' | 'organization' | 'manager' | 'agent' | 'channel_partner' | 'independent_agent' | 'owner' | 'buyer';

export type CRMFeature =
  | 'leads'
  | 'deals'
  | 'calling'
  | 'tasks'
  | 'integrations'
  | 'analytics'
  | 'team_management'
  | 'assignment_rules'
  | 'inventory_management'
  | 'organizations_management';

export interface CrmUserProfile {
  id: string;
  name: string;
  email: string;
  password_hash?: string | null;
  google_id?: string | null;
  role: CrmRole;
  profile_image?: string | null;
  permissions: string[] | null;
  features: CRMFeature[] | null;
  lead_statuses?: string[] | null;
  parent_id: string | null;
  organization_id: string | null;
  organization_token: string | null;
  organization_token_inherited?: string | null;
  status: 'active' | 'inactive' | 'suspended';
  is_approved: boolean;
  onboarding_status?: 'pending' | 'in_progress' | 'completed' | 'rejected' | null;
  phone?: string | null;
  is_available_for_calls?: boolean;
  reporting_manager_id?: string | null;
  hr_manager_id?: string | null;
  profile_type?: string | null;
  date_of_birth?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  pan_number?: string | null;
  aadhaar_number?: string | null;
  bank_account_number?: string | null;
  bank_ifsc?: string | null;
  budget?: string | null;
  created_at: string;
  updated_at: string;
}

