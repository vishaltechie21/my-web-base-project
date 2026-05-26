create table public.websites (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  website_name text not null,
  website_url text not null,
  organization_token text not null,
  rule_id uuid null,
  is_active boolean null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint websites_pkey primary key (id),
  constraint websites_organization_id_website_url_key unique (organization_id, website_url),
  constraint websites_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint websites_rule_id_fkey foreign KEY (rule_id) references assignment_rules (id) on delete set null
) TABLESPACE pg_default;

ALTER TABLE public.websites
ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'lead'
CONSTRAINT websites_source_type_check CHECK (source_type IN ('lead', 'job_application'));

create index IF not exists idx_websites_source_type on public.websites using btree (source_type) TABLESPACE pg_default;

create index IF not exists idx_websites_organization_id on public.websites using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_websites_organization_token on public.websites using btree (organization_token) TABLESPACE pg_default;

create index IF not exists idx_websites_website_url on public.websites using btree (website_url) TABLESPACE pg_default;

create index IF not exists idx_websites_rule_id on public.websites using btree (rule_id) TABLESPACE pg_default;

create index IF not exists idx_websites_is_active on public.websites using btree (is_active) TABLESPACE pg_default;