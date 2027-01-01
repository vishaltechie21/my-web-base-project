-- 057_websites.sql
-- CRM: table websites

BEGIN;

CREATE TABLE IF NOT EXISTS public.websites (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  website_name text NOT NULL,
  website_url text NOT NULL,
  organization_token text NOT NULL,
  rule_id uuid,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  source_type text NOT NULL DEFAULT 'lead',
  CONSTRAINT websites_pkey PRIMARY KEY (id),
  CONSTRAINT websites_organization_id_website_url_key UNIQUE (organization_id, website_url),
  CONSTRAINT websites_source_type_check CHECK (source_type IN ('lead', 'job_application')),
  CONSTRAINT websites_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT websites_rule_id_fkey FOREIGN KEY (rule_id) REFERENCES public.assignment_rules(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_websites_source_type ON public.websites (source_type);
CREATE INDEX IF NOT EXISTS idx_websites_organization_id ON public.websites (organization_id);
CREATE INDEX IF NOT EXISTS idx_websites_organization_token ON public.websites (organization_token);
CREATE INDEX IF NOT EXISTS idx_websites_website_url ON public.websites (website_url);
CREATE INDEX IF NOT EXISTS idx_websites_rule_id ON public.websites (rule_id);
CREATE INDEX IF NOT EXISTS idx_websites_is_active ON public.websites (is_active);

COMMIT;
