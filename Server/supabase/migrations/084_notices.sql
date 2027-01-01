-- 084_notices.sql
-- HRMS: table notices

BEGIN;

CREATE TABLE IF NOT EXISTS public.notices (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  author_id uuid NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  priority text NOT NULL DEFAULT 'medium',
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  notice_type text NOT NULL DEFAULT 'notice',
  celebrant_name text,
  image_url text,
  CONSTRAINT notices_pkey PRIMARY KEY (id),
  CONSTRAINT notices_priority_check CHECK (priority IN ('low', 'medium', 'high')),
  CONSTRAINT notices_notice_type_check CHECK (notice_type IN ('notice', 'birthday')),
  CONSTRAINT notices_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT notices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notices_organization_id ON public.notices (organization_id);
CREATE INDEX IF NOT EXISTS idx_notices_is_active ON public.notices (is_active)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_notices_created_at ON public.notices (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notices_notice_type ON public.notices (notice_type);

COMMIT;
