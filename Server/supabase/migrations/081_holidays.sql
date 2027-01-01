-- 081_holidays.sql
-- HRMS: table holidays

BEGIN;

CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  date date NOT NULL,
  description text,
  is_recurring boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT holidays_pkey PRIMARY KEY (id),
  CONSTRAINT holidays_organization_id_date_key UNIQUE (organization_id, date),
  CONSTRAINT holidays_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT holidays_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_holidays_organization_id ON public.holidays (organization_id);
CREATE INDEX IF NOT EXISTS idx_holidays_date ON public.holidays (date);
CREATE INDEX IF NOT EXISTS idx_holidays_organization_date ON public.holidays (organization_id, date);

COMMIT;
