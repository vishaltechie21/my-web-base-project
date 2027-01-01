-- 120_hms_doctor_availability.sql
-- Hospital: table hms_doctor_availability

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_doctor_availability (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  doctor_id uuid NOT NULL,
  record_type public.hms_availability_type NOT NULL,
  day_of_week smallint,
  start_date date,
  end_date date,
  start_time time,
  end_time time,
  slot_minutes integer,
  consultation_mode text NOT NULL DEFAULT 'opd',
  location text,
  status public.hms_availability_status NOT NULL DEFAULT 'available',
  max_patients integer NOT NULL DEFAULT 1,
  booked_count integer NOT NULL DEFAULT 0,
  reason text,
  parent_schedule_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_doctor_availability_pkey PRIMARY KEY (id),
  CONSTRAINT hms_availability_dow_check CHECK (day_of_week IS NULL OR (day_of_week >= 0 AND day_of_week <= 6)),
  CONSTRAINT hms_availability_dates_check CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date),
  CONSTRAINT hms_availability_times_check CHECK (start_time IS NULL OR end_time IS NULL OR start_time < end_time),
  CONSTRAINT hms_availability_slot_check CHECK (slot_minutes IS NULL OR (slot_minutes >= 5 AND slot_minutes <= 240)),
  CONSTRAINT hms_availability_mode_check CHECK (consultation_mode IN ('opd', 'online', 'both')),
  CONSTRAINT hms_availability_capacity_check CHECK (max_patients > 0 AND booked_count >= 0 AND booked_count <= max_patients),
  CONSTRAINT hms_availability_shape_check CHECK ((record_type = 'recurring' AND day_of_week IS NOT NULL) OR (record_type IN (
    'slot', 'leave'
  ) AND start_date IS NOT NULL)),
  CONSTRAINT hms_doctor_availability_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_doctor_availability_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.hms_doctors(id) ON DELETE CASCADE,
  CONSTRAINT hms_doctor_availability_parent_schedule_id_fkey FOREIGN KEY (parent_schedule_id) REFERENCES public.hms_doctor_availability(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hms_availability_doctor_type ON public.hms_doctor_availability (organization_id, doctor_id, record_type);
CREATE INDEX IF NOT EXISTS idx_hms_availability_lookup ON public.hms_doctor_availability (doctor_id, start_date, start_time)
  WHERE record_type = 'slot' AND status = 'available';
CREATE INDEX IF NOT EXISTS idx_hms_availability_leave ON public.hms_doctor_availability (doctor_id, start_date, end_date)
  WHERE record_type = 'leave';

CREATE OR REPLACE TRIGGER trg_hms_doctor_availability_touch_updated_at BEFORE UPDATE ON public.hms_doctor_availability
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_doctor_availability ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_doctor_availability_org_policy" ON public.hms_doctor_availability;
CREATE POLICY "hms_doctor_availability_org_policy" ON public.hms_doctor_availability FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;
