// Webhook Types
export interface GoogleAdsWebhookPayload {
  lead_id?: string;
  form_id?: string;
  campaign_id?: string;
  adgroup_id?: string;
  creative_id?: string;
  gcl_id?: string;
  google_key?: string;
  is_test?: boolean;
  api_version?: string;
  user_column_data?: Array<{
    column_id: string;
    column_name?: string;
    string_value?: string;
  }>;
  leads?: GoogleAdsWebhookLead[];
  lead?: GoogleAdsWebhookLead;
  data?: GoogleAdsWebhookLead[];
  conversionData?: GoogleAdsWebhookLead;
  formData?: GoogleAdsWebhookLead;
  // Additional properties that webhook might receive
  firstName?: string;
  lastName?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  workPhone?: string;
  company?: string;
  jobTitle?: string;
  title?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  industry?: string;
  leadSource?: string;
  leadStatus?: string;
  budget?: string;
  fax?: string;
  skypeId?: string;
  twitter?: string;
  campaignId?: string;
  adgroupId?: string;
  creativeId?: string;
  gclid?: string;
}

export interface GoogleAdsWebhookLead {
  lead_id?: string;
  form_id?: string;
  campaign_id?: string;
  adgroup_id?: string;
  creative_id?: string;
  gcl_id?: string;
  google_key?: string;
  is_test?: boolean;
  api_version?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  city?: string;
  company?: string;
  jobTitle?: string;
  leadSource?: string;
  campaignId?: string;
  adgroupId?: string;
  creativeId?: string;
  gclid?: string;
}

export interface WebhookResponse {
  message: string;
  processedLeads: number;
  errors: number;
  details: {
    processed: ProcessedLead[];
    errors: WebhookError[];
  };
}

export interface ProcessedLead {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  leadSource: string | null;
}

export interface WebhookError {
  lead: GoogleAdsWebhookLead;
  error: string;
}
