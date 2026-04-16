// Database Types
export type { Database, Json } from '../../supabase/types/database.types.js';

export interface AdAccount {
  id: string;
  user_id: string;
  platform: 'google_ads' | 'meta_ads' | 'linkedin_ads' | 'x_ads';
  account_id: string;
  account_name: string;
  platform_data: Record<string, unknown>;
  refresh_token: string;
  access_token: string;
  token_expires_at: string;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  company: string | null;
  title: string | null;
  website: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  industry: string | null;
  lead_source: string | null;
  status: string | null;
  priority: string | null;
  web_page: string | null;
  activity_time: string | null;
  currency: string | null;
  private: boolean | null;
  email_opt_out: boolean | null;
  fax: string | null;
  secondary_email: string | null;
  skype_id: string | null;
  twitter: string | null;
  salutation: string | null;
  organization_id: string | null;
  assigned_to: string | null;
  ad_platform: string | null;
  ad_campaign_id: string | null;
  ad_lead_id: string | null;
  ad_keyword: string | null;
  ad_network: string | null;
  ad_device: string | null;
  ad_click_id: string | null;
  created_at: string;
  updated_at: string;
  purpose_of_buying?: string | null;
  interested_in_location?: string | null;
  subsource?: string | null;
  form_data?: Record<string, unknown> | null;
  form_name?: string | null;
  description?: string | null;
}

export interface AdSyncLog {
  id: string;
  ad_account_id: string;
  platform: string;
  sync_type: string;
  status: string;
  records_imported: number;
  error_message: string | null;
  sync_started_at: string;
  sync_completed_at: string | null;
}
