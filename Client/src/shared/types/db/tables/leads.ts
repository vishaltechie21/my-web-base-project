import type { Json } from '@shared/types/db/json'
import type { CrmLeadPriority } from '@shared/types/db/enums'

export type LeadRow = {
  activity_time: string | null
  ad_campaign_id: string | null
  ad_click_id: string | null
  ad_device: string | null
  ad_keyword: string | null
  ad_lead_id: string | null
  ad_network: string | null
  ad_platform: string | null
  advertised_phone_number: string | null
  ai_mode_enabled: boolean | null
  area_in_yards: string | null
  assigned_to: string | null
  call_count: number | null
  city: string | null
  company: string | null
  country: string | null
  created_at: string
  currency: string | null
  date: string | null
  date_of_birth: string | null
  deal_end_date: string | null
  deal_loss_reason: string | null
  deal_stage: string | null
  deal_start_date: string | null
  deal_value: number | null
  description: string | null
  email: string | null
  email_opt_out: boolean | null
  enquiry_count: number
  fax: string | null
  first_name: string | null
  form_data: Json | null
  form_name: string | null
  full_name: string | null
  id: string
  industry: string | null
  interested_in_location: string | null
  is_deal: boolean | null
  last_call_time: string | null
  last_name: string | null
  lead_source: string | null
  location: string | null
  message: string | null
  mobile: string | null
  number_of_visitor: number | null
  organization_id: string | null
  phone: string | null
  plot_id: string | null
  plot_ids: string[]
  postal_code: string | null
  primary_plot_id: string | null
  priority: CrmLeadPriority | null
  private: boolean | null
  project_interested: string | null
  purpose_of_buying: string | null
  salutation: string | null
  secondary_email: string | null
  skype_id: string | null
  state: string | null
  status: string | null
  street: string | null
  subject: string | null
  subsource: string | null
  time: string | null
  title: string | null
  twitter: string | null
  web_page: string | null
  website: string | null
}

export type LeadInsert = {
  activity_time?: string | null
  ad_campaign_id?: string | null
  ad_click_id?: string | null
  ad_device?: string | null
  ad_keyword?: string | null
  ad_lead_id?: string | null
  ad_network?: string | null
  ad_platform?: string | null
  advertised_phone_number?: string | null
  ai_mode_enabled?: boolean | null
  area_in_yards?: string | null
  assigned_to?: string | null
  call_count?: number | null
  city?: string | null
  company?: string | null
  country?: string | null
  created_at?: string
  currency?: string | null
  date?: string | null
  date_of_birth?: string | null
  deal_end_date?: string | null
  deal_loss_reason?: string | null
  deal_stage?: string | null
  deal_start_date?: string | null
  deal_value?: number | null
  description?: string | null
  email?: string | null
  email_opt_out?: boolean | null
  enquiry_count?: number
  fax?: string | null
  first_name?: string | null
  form_data?: Json | null
  form_name?: string | null
  full_name?: string | null
  id: string
  industry?: string | null
  interested_in_location?: string | null
  is_deal?: boolean | null
  last_call_time?: string | null
  last_name?: string | null
  lead_source?: string | null
  location?: string | null
  message?: string | null
  mobile?: string | null
  number_of_visitor?: number | null
  organization_id?: string | null
  phone?: string | null
  plot_id?: string | null
  plot_ids?: string[]
  postal_code?: string | null
  primary_plot_id?: string | null
  priority?: CrmLeadPriority | null
  private?: boolean | null
  project_interested?: string | null
  purpose_of_buying?: string | null
  salutation?: string | null
  secondary_email?: string | null
  skype_id?: string | null
  state?: string | null
  status?: string | null
  street?: string | null
  subject?: string | null
  subsource?: string | null
  time?: string | null
  title?: string | null
  twitter?: string | null
  web_page?: string | null
  website?: string | null
}

export type LeadUpdate = {
  activity_time?: string | null
  ad_campaign_id?: string | null
  ad_click_id?: string | null
  ad_device?: string | null
  ad_keyword?: string | null
  ad_lead_id?: string | null
  ad_network?: string | null
  ad_platform?: string | null
  advertised_phone_number?: string | null
  ai_mode_enabled?: boolean | null
  area_in_yards?: string | null
  assigned_to?: string | null
  call_count?: number | null
  city?: string | null
  company?: string | null
  country?: string | null
  created_at?: string
  currency?: string | null
  date?: string | null
  date_of_birth?: string | null
  deal_end_date?: string | null
  deal_loss_reason?: string | null
  deal_stage?: string | null
  deal_start_date?: string | null
  deal_value?: number | null
  description?: string | null
  email?: string | null
  email_opt_out?: boolean | null
  enquiry_count?: number
  fax?: string | null
  first_name?: string | null
  form_data?: Json | null
  form_name?: string | null
  full_name?: string | null
  id?: string
  industry?: string | null
  interested_in_location?: string | null
  is_deal?: boolean | null
  last_call_time?: string | null
  last_name?: string | null
  lead_source?: string | null
  location?: string | null
  message?: string | null
  mobile?: string | null
  number_of_visitor?: number | null
  organization_id?: string | null
  phone?: string | null
  plot_id?: string | null
  plot_ids?: string[]
  postal_code?: string | null
  primary_plot_id?: string | null
  priority?: CrmLeadPriority | null
  private?: boolean | null
  project_interested?: string | null
  purpose_of_buying?: string | null
  salutation?: string | null
  secondary_email?: string | null
  skype_id?: string | null
  state?: string | null
  status?: string | null
  street?: string | null
  subject?: string | null
  subsource?: string | null
  time?: string | null
  title?: string | null
  twitter?: string | null
  web_page?: string | null
  website?: string | null
}
