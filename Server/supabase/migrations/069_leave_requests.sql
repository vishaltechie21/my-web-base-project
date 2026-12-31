-- 069_leave_requests.sql
-- HRMS: table leave_requests

BEGIN;

CREATE TABLE IF NOT EXISTS public.leave_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  leave_type_id uuid NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  total_days integer NOT NULL,
  reason text NOT NULL,
  status public.leave_request_status NOT NULL DEFAULT 'pending',
  approved_by uuid,
  approved_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_short_leave boolean NOT NULL DEFAULT false,
  sl_date date,
  sl_start_time varchar(10),
  sl_hours numeric(4,2),
  CONSTRAINT leave_requests_pkey PRIMARY KEY (id),
  CONSTRAINT check_leave_dates CHECK (end_date >= start_date),
  CONSTRAINT leave_requests_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT leave_requests_leave_type_id_fkey FOREIGN KEY (leave_type_id) REFERENCES public.leave_types(id) ON DELETE RESTRICT,
  CONSTRAINT leave_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_user_id ON public.leave_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_leave_type_id ON public.leave_requests (leave_type_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON public.leave_requests (status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_start_date ON public.leave_requests (start_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_end_date ON public.leave_requests (end_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_approved_by ON public.leave_requests (approved_by)
  WHERE approved_by IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_leave_requests_touch_updated_at BEFORE UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;
