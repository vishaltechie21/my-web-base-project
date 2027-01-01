-- 061_calling_platforms.sql
-- CRM: table calling_platforms

BEGIN;

CREATE TABLE IF NOT EXISTS public.calling_platforms (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  platform_name text NOT NULL,
  -- e.g. 'ivrwale'
  provider text NOT NULL,
  api_token text,
  did_number text,
  virtual_number text,
  webhook_url text,
  webhook_secret text NOT NULL,
  status text NOT NULL DEFAULT 'Active',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT calling_platforms_pkey PRIMARY KEY (id),
  CONSTRAINT calling_platforms_webhook_secret_key UNIQUE (webhook_secret),
  CONSTRAINT calling_platforms_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_calling_platforms_webhook_secret ON public.calling_platforms (webhook_secret);
CREATE INDEX IF NOT EXISTS idx_calling_platforms_organization_id ON public.calling_platforms (organization_id);
CREATE INDEX IF NOT EXISTS idx_calling_platforms_provider ON public.calling_platforms (provider);

COMMIT;
