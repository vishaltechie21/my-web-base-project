create table public.leads (
  id text not null,
  title text null,
  first_name text null,
  last_name text null,
  full_name text null,
  company text null,
  street text null,
  city text null,
  state text null,
  postal_code text null,
  country text null,
  fax text null,
  phone text null,
  activity_time timestamp with time zone null,
  currency text null,
  date_of_birth date null,
  email text null,
  priority public.crm_lead_priority null,
  private boolean null,
  web_page text null,
  email_opt_out boolean null,
  created_at timestamp with time zone not null default now(),
  ad_platform text null,
  ad_campaign_id text null,
  ad_lead_id text null,
  ad_keyword text null,
  ad_network text null,
  ad_device text null,
  ad_click_id text null,
  assigned_to uuid null,
  organization_id uuid null,
  advertised_phone_number text null,
  call_count integer null default 0,
  last_call_time timestamp with time zone null,
  project_interested text null,
  subsource text null,
  time time without time zone null,
  date date null,
  number_of_visitor integer null,
  salutation text null,
  lead_source text null,
  status text null default 'Not Contacted'::text,
  industry text null,
  skype_id text null,
  secondary_email text null,
  twitter text null,
  mobile text null,
  website text null,
  subject text null,
  message text null,
  area_in_yards text null,
  location text null,
  form_name text null,
  is_deal boolean null default false,
  deal_stage text null,
  deal_value numeric(15, 2) null,
  deal_start_date date null,
  deal_loss_reason text null,
  deal_end_date date null,
  description text null,
  plot_id uuid null,
  primary_plot_id uuid null,
  plot_ids uuid[] not null default '{}'::uuid[],
  ai_mode_enabled boolean null default false,
  interested_in_location text null,
  purpose_of_buying text null,
  form_data jsonb null default '{}'::jsonb,
  constraint leads_pkey primary key (id),
  constraint leads_plot_id_fkey foreign KEY (plot_id) references plots (id) on delete set null,
  constraint leads_primary_plot_id_fkey foreign KEY (primary_plot_id) references plots (id) on delete set null,
  constraint leads_assigned_to_fkey foreign KEY (assigned_to) references users (id) on delete set null,
  constraint leads_organization_id_fkey foreign KEY (organization_id) references users (id) on delete set null,
  constraint leads_status_check check (
    (
      status = any (
        array[
          'Not Contacted'::text,
          'Contacted'::text,
          'Attempted to Contact'::text,
          'No Response'::text,
          'Wrong Number'::text,
          'Callback Requested'::text,
          'Unqualified'::text,
          'Cold Lead'::text,
          'Warm Lead'::text,
          'Hot Lead'::text,
          'Low Budget'::text,
          'Dealer'::text,
          'Associate Disposition'::text,
          'Pending Review'::text,
          'Interested'::text,
          'Not Interested'::text,
          'Follow Up Required'::text,
          'Follow Up'::text,
          'On Hold'::text,
          'Meeting Scheduled'::text,
          'Meeting Completed'::text,
          'Proposal Sent'::text,
          'Requires Approval'::text,
          'Converted'::text,
          'Rejected'::text,
          'Junk Lead'::text,
          'Do Not Contact'::text,
          'Qualified'::text,
          'Lost Lead'::text,
          'Location Issue'::text
        ]
      )
    )
  ),
  constraint leads_deal_stage_check check (
    (
      deal_stage = any (
        array[
          'Qualified'::text,
          'Site Visit'::text,
          'Quotation'::text,
          'Negotiation'::text,
          'Closed Won'::text,
          'Closed Lost'::text
        ]
      )
    )
  ),
  constraint chk_leads_ad_platform check (
    (
      (ad_platform is null)
      or (
        ad_platform = any (
          array[
            'google_ads'::text,
            'meta_ads'::text,
            'linkedin_ads'::text,
            'twitter_ads'::text,
            'tiktok_ads'::text,
            'pinterest_ads'::text,
            'snapchat_ads'::text,
            'website'::text
          ]
        )
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists leads_email_idx on public.leads using btree (email) TABLESPACE pg_default;

create index IF not exists idx_leads_ad_platform on public.leads using btree (ad_platform) TABLESPACE pg_default;

create index IF not exists idx_leads_ad_campaign_id on public.leads using btree (ad_campaign_id) TABLESPACE pg_default;

create index IF not exists idx_leads_ad_lead_id on public.leads using btree (ad_lead_id) TABLESPACE pg_default;

create index IF not exists idx_leads_assigned_to on public.leads using btree (assigned_to) TABLESPACE pg_default;

create index IF not exists idx_leads_organization_id on public.leads using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_leads_advertised_phone_number on public.leads using btree (advertised_phone_number) TABLESPACE pg_default;

create index IF not exists idx_leads_call_count on public.leads using btree (call_count) TABLESPACE pg_default;

create index IF not exists idx_leads_last_call_time on public.leads using btree (last_call_time) TABLESPACE pg_default;

create index IF not exists leads_project_interested_idx on public.leads using btree (project_interested) TABLESPACE pg_default;

create index IF not exists leads_subsource_idx on public.leads using btree (subsource) TABLESPACE pg_default;

create index IF not exists leads_date_idx on public.leads using btree (date) TABLESPACE pg_default;

create index IF not exists leads_time_idx on public.leads using btree ("time") TABLESPACE pg_default;

create index IF not exists leads_number_of_visitor_idx on public.leads using btree (number_of_visitor) TABLESPACE pg_default;

create index IF not exists idx_leads_email_lower on public.leads using btree (lower(email)) TABLESPACE pg_default
where
  (email is not null);

create index IF not exists idx_leads_phone on public.leads using btree (phone) TABLESPACE pg_default
where
  (phone is not null);

create index IF not exists idx_leads_org_email on public.leads using btree (organization_id, lower(email)) TABLESPACE pg_default
where
  (
    (organization_id is not null)
    and (email is not null)
  );

create index IF not exists idx_leads_org_phone on public.leads using btree (organization_id, phone) TABLESPACE pg_default
where
  (
    (organization_id is not null)
    and (phone is not null)
  );

create index IF not exists idx_leads_created_at on public.leads using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_leads_mobile on public.leads using btree (mobile) TABLESPACE pg_default
where
  (mobile is not null);

create index IF not exists idx_leads_org_mobile on public.leads using btree (organization_id, mobile) TABLESPACE pg_default
where
  (
    (organization_id is not null)
    and (mobile is not null)
  );

create index IF not exists leads_form_name_idx on public.leads using btree (form_name) TABLESPACE pg_default;

create index IF not exists idx_leads_is_deal on public.leads using btree (is_deal) TABLESPACE pg_default;

create index IF not exists idx_leads_deal_stage on public.leads using btree (deal_stage) TABLESPACE pg_default
where
  (deal_stage is not null);

create index IF not exists idx_leads_plot_id on public.leads using btree (plot_id) TABLESPACE pg_default;

create index IF not exists leads_primary_plot_id_idx on public.leads using btree (primary_plot_id) TABLESPACE pg_default;

create index IF not exists leads_plot_ids_gin_idx on public.leads using gin (plot_ids) TABLESPACE pg_default;

create index IF not exists leads_form_data_idx on public.leads using gin (form_data) TABLESPACE pg_default;
ALTER TABLE public.leads ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
