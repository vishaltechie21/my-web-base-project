-- 067_leave_types.sql
-- HRMS: table leave_types

BEGIN;

CREATE TABLE IF NOT EXISTS public.leave_types (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  max_days_per_year integer NOT NULL DEFAULT 0,
  carry_forward_allowed boolean NOT NULL DEFAULT false,
  requires_approval boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  max_days_per_month integer,
  max_carry_forward_days integer,
  is_encashable boolean NOT NULL DEFAULT false,
  probation_eligible boolean NOT NULL DEFAULT true,
  probation_months_required integer NOT NULL DEFAULT 0,
  is_short_leave boolean NOT NULL DEFAULT false,
  max_hours_per_leave integer,
  max_leaves_per_month integer,
  is_paid boolean NOT NULL DEFAULT true,
  CONSTRAINT leave_types_pkey PRIMARY KEY (id),
  CONSTRAINT leave_types_organization_id_name_key UNIQUE (organization_id, name),
  CONSTRAINT leave_types_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_leave_types_organization_id ON public.leave_types (organization_id);
CREATE INDEX IF NOT EXISTS idx_leave_types_is_active ON public.leave_types (is_active)
  WHERE is_active = true;

CREATE OR REPLACE TRIGGER trg_leave_types_touch_updated_at BEFORE UPDATE ON public.leave_types
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;
