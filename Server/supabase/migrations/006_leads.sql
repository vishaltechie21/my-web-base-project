-- 006_leads.sql
-- CRM: table leads

BEGIN;

CREATE TABLE IF NOT EXISTS public.leads (
  id text NOT NULL,
  title text,
  first_name text,
  last_name text,
  full_name text,
  company text,
  street text,
  city text,
  state text,
  postal_code text,
  country text,
  fax text,
  phone text,
  activity_time timestamptz,
  currency text,
  date_of_birth date,
  email text,
  priority public.crm_lead_priority,
  private boolean,
  web_page text,
  email_opt_out boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  ad_platform text,
  ad_campaign_id text,
  ad_lead_id text,
  ad_keyword text,
  ad_network text,
  ad_device text,
  ad_click_id text,
  assigned_to uuid,
  organization_id uuid,
  advertised_phone_number text,
  call_count integer DEFAULT 0,
  last_call_time timestamptz,
  project_interested text,
  subsource text,
  time time,
  date date,
  number_of_visitor integer,
  salutation text,
  lead_source text,
  status text DEFAULT 'Not Contacted',
  industry text,
  skype_id text,
  secondary_email text,
  twitter text,
  mobile text,
  website text,
  subject text,
  message text,
  area_in_yards text,
  location text,
  form_name text,
  is_deal boolean DEFAULT false,
  deal_stage text,
  deal_value numeric(15,2),
  deal_start_date date,
  deal_loss_reason text,
  deal_end_date date,
  description text,
  plot_id uuid,
  primary_plot_id uuid,
  plot_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ai_mode_enabled boolean DEFAULT false,
  interested_in_location text,
  purpose_of_buying text,
  form_data jsonb DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now(),
  enquiry_count integer NOT NULL DEFAULT 1,
  CONSTRAINT leads_pkey PRIMARY KEY (id),
  CONSTRAINT leads_status_check CHECK (status IN (
    'Not Contacted', 'Contacted', 'Attempted to Contact', 'No Response', 'Wrong Number',
    'Callback Requested', 'Unqualified', 'Cold Lead', 'Warm Lead', 'Hot Lead', 'Low Budget',
    'Dealer', 'Associate Disposition', 'Pending Review', 'Interested', 'Not Interested',
    'Follow Up Required', 'Follow Up', 'On Hold', 'Meeting Scheduled', 'Meeting Completed',
    'Proposal Sent', 'Requires Approval', 'Converted', 'Rejected', 'Junk Lead', 'Do Not Contact',
    'Qualified', 'Lost Lead', 'Location Issue'
  )),
  CONSTRAINT chk_leads_ad_platform CHECK (ad_platform IS NULL OR ad_platform IN (
    'google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads',
    'snapchat_ads', 'website'
  )),
  CONSTRAINT leads_plot_id_fkey FOREIGN KEY (plot_id) REFERENCES public.plots(id) ON DELETE SET NULL,
  CONSTRAINT leads_primary_plot_id_fkey FOREIGN KEY (primary_plot_id) REFERENCES public.plots(id) ON DELETE SET NULL,
  CONSTRAINT leads_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT leads_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS leads_email_idx ON public.leads (email);
CREATE INDEX IF NOT EXISTS idx_leads_ad_platform ON public.leads (ad_platform);
CREATE INDEX IF NOT EXISTS idx_leads_ad_campaign_id ON public.leads (ad_campaign_id);
CREATE INDEX IF NOT EXISTS idx_leads_ad_lead_id ON public.leads (ad_lead_id);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON public.leads (assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_organization_id ON public.leads (organization_id);
CREATE INDEX IF NOT EXISTS idx_leads_advertised_phone_number ON public.leads (advertised_phone_number);
CREATE INDEX IF NOT EXISTS idx_leads_call_count ON public.leads (call_count);
CREATE INDEX IF NOT EXISTS idx_leads_last_call_time ON public.leads (last_call_time);
CREATE INDEX IF NOT EXISTS leads_project_interested_idx ON public.leads (project_interested);
CREATE INDEX IF NOT EXISTS leads_subsource_idx ON public.leads (subsource);
CREATE INDEX IF NOT EXISTS leads_date_idx ON public.leads (date);
CREATE INDEX IF NOT EXISTS leads_time_idx ON public.leads ("time");
CREATE INDEX IF NOT EXISTS leads_number_of_visitor_idx ON public.leads (number_of_visitor);
CREATE INDEX IF NOT EXISTS idx_leads_email_lower ON public.leads (lower(email))
  WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_phone ON public.leads (phone)
  WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_org_email ON public.leads (organization_id, lower(email))
  WHERE organization_id IS NOT NULL AND email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_org_phone ON public.leads (organization_id, phone)
  WHERE organization_id IS NOT NULL AND phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_mobile ON public.leads (mobile)
  WHERE mobile IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_org_mobile ON public.leads (organization_id, mobile)
  WHERE organization_id IS NOT NULL AND mobile IS NOT NULL;
CREATE INDEX IF NOT EXISTS leads_form_name_idx ON public.leads (form_name);
CREATE INDEX IF NOT EXISTS idx_leads_is_deal ON public.leads (is_deal);
CREATE INDEX IF NOT EXISTS idx_leads_deal_stage ON public.leads (deal_stage)
  WHERE deal_stage IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_plot_id ON public.leads (plot_id);
CREATE INDEX IF NOT EXISTS leads_primary_plot_id_idx ON public.leads (primary_plot_id);
CREATE INDEX IF NOT EXISTS leads_plot_ids_gin_idx ON public.leads USING gin (plot_ids);
CREATE INDEX IF NOT EXISTS leads_form_data_idx ON public.leads USING gin (form_data);
CREATE INDEX IF NOT EXISTS idx_leads_org_created ON public.leads (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_created ON public.leads (assigned_to, created_at DESC);

-- The six usual stages, and those a company added for itself (saved in portal_settings).
CREATE OR REPLACE FUNCTION public.fn_crm_check_deal_stage() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.deal_stage IS NULL
    OR NEW.deal_stage IN ('Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost')
    OR (TG_OP = 'UPDATE' AND NEW.deal_stage IS NOT DISTINCT FROM OLD.deal_stage)
    OR EXISTS (
      SELECT 1 FROM public.portal_settings s
      WHERE s.organization_id = NEW.organization_id AND s.key = 'crm_deal_stages'
        AND s.value -> 'stages' @> jsonb_build_array(jsonb_build_object('key', NEW.deal_stage))
    )
  THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'The deal stage "%" does not exist in this company', NEW.deal_stage USING ERRCODE = '23514';
END $$;

-- The old check is found by what it says, because it may have another name.
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.leads'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%deal_stage%Site Visit%'
  LOOP
    EXECUTE format('ALTER TABLE public.leads DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

CREATE OR REPLACE TRIGGER trg_leads_check_deal_stage BEFORE INSERT OR UPDATE OF deal_stage ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.fn_crm_check_deal_stage();

COMMIT;
