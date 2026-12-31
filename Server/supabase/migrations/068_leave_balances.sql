-- 068_leave_balances.sql
-- HRMS: table leave_balances

BEGIN;

CREATE TABLE IF NOT EXISTS public.leave_balances (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  leave_type_id uuid NOT NULL,
  year integer NOT NULL,
  allocated_days integer NOT NULL DEFAULT 0,
  used_days integer NOT NULL DEFAULT 0,
  carried_forward_days integer NOT NULL DEFAULT 0,
  available_days integer GENERATED ALWAYS AS ((allocated_days + carried_forward_days) - used_days) STORED,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT leave_balances_pkey PRIMARY KEY (id),
  CONSTRAINT leave_balances_user_id_leave_type_id_year_key UNIQUE (user_id, leave_type_id, year),
  CONSTRAINT leave_balances_leave_type_id_fkey FOREIGN KEY (leave_type_id) REFERENCES public.leave_types(id) ON DELETE CASCADE,
  CONSTRAINT leave_balances_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_leave_balances_user_id ON public.leave_balances (user_id);
CREATE INDEX IF NOT EXISTS idx_leave_balances_leave_type_id ON public.leave_balances (leave_type_id);
CREATE INDEX IF NOT EXISTS idx_leave_balances_year ON public.leave_balances (year);
CREATE INDEX IF NOT EXISTS idx_leave_balances_user_year ON public.leave_balances (user_id, year);

CREATE OR REPLACE TRIGGER trg_leave_balances_touch_updated_at BEFORE UPDATE ON public.leave_balances
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;
