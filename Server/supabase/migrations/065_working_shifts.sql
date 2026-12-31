-- 065_working_shifts.sql
-- HRMS: table working_shifts

BEGIN;

CREATE TABLE IF NOT EXISTS public.working_shifts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  shift_name text NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  grace_minutes integer NOT NULL DEFAULT 0,
  created_by uuid NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT working_shifts_pkey PRIMARY KEY (id),
  CONSTRAINT working_shifts_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT working_shifts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_shift_id_fkey' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_shift_id_fkey FOREIGN KEY (shift_id) REFERENCES public.working_shifts(id);
  END IF;
END $$;

COMMIT;
