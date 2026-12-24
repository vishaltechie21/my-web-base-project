-- ============================================================================
-- Migration: 097_hospital_module_core_schema.sql
-- Module:    Hospital Management (HMS)
--
-- Design notes
--   * Staff (doctors, nurses, lab techs, pharmacists, reception) live in the
--     SHARED public.users table -- same login, same organization_id, same
--     hierarchy as CRM / HRMS / Accounts. Nothing here duplicates identity.
--   * Patients are NOT users. users.email is NOT NULL + UNIQUE and
--     fn_validate_user_hierarchy() fires on every row; patients routinely have
--     no email and share phone numbers within a family. They get their own
--     table with an OPTIONAL user_id for a future patient portal login.
--   * organization_id references public.users(id) -- the tenant root id, the
--     same convention the accounts module (acc_*) uses.
--   * Every composite index leads with organization_id because every query in
--     this module is tenant-scoped first.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.hms_gender AS ENUM ('male', 'female', 'other', 'unknown');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_appointment_status AS ENUM (
    'scheduled', 'confirmed', 'checked_in', 'in_consultation',
    'completed', 'cancelled', 'no_show'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_availability_type AS ENUM ('recurring', 'slot', 'leave');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_availability_status AS ENUM ('available', 'booked', 'blocked', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_prescription_status AS ENUM ('draft', 'active', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_lab_order_status AS ENUM (
    'ordered', 'sample_collected', 'in_progress', 'completed', 'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_payment_status AS ENUM ('unpaid', 'partial', 'paid', 'refunded', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_stock_status AS ENUM ('in_stock', 'low_stock', 'out_of_stock', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hms_movement_type AS ENUM (
    'purchase', 'dispense', 'return', 'adjustment', 'expiry_writeoff', 'transfer'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- 1. hms_departments -- clinical departments (distinct from HRMS departments,
--    which describe staff org structure rather than clinical units)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NULL,
  description text NULL,
  phone text NULL,
  location text NULL,
  head_doctor_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  consultation_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_departments_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_departments_fee_check CHECK (consultation_fee >= 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_departments_org_active
  ON public.hms_departments (organization_id, is_active) WHERE is_active = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_departments_org_code
  ON public.hms_departments (organization_id, code) WHERE code IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. hms_doctors -- clinical profile that EXTENDS a row in public.users.
--    One row per doctor. Identity, login, name, phone stay on users.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  department_id uuid NULL REFERENCES public.hms_departments(id) ON DELETE SET NULL,
  registration_no text NULL,
  specialization text NULL,
  qualifications jsonb NOT NULL DEFAULT '[]'::jsonb,
  experience_years integer NULL,
  consultation_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  follow_up_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  follow_up_window_days integer NOT NULL DEFAULT 0,
  default_slot_minutes integer NOT NULL DEFAULT 15,
  languages text[] NOT NULL DEFAULT '{}'::text[],
  bio text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_doctors_user_key UNIQUE (user_id),
  CONSTRAINT hms_doctors_experience_check CHECK (experience_years IS NULL OR experience_years BETWEEN 0 AND 80),
  CONSTRAINT hms_doctors_slot_check CHECK (default_slot_minutes BETWEEN 5 AND 240),
  CONSTRAINT hms_doctors_fee_check CHECK (consultation_fee >= 0 AND follow_up_fee >= 0),
  CONSTRAINT hms_doctors_follow_up_window_check CHECK (follow_up_window_days >= 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_doctors_org_active
  ON public.hms_doctors (organization_id, is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hms_doctors_org_department
  ON public.hms_doctors (organization_id, department_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_doctors_org_registration
  ON public.hms_doctors (organization_id, registration_no) WHERE registration_no IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. hms_patients
--    NOTE ON AGE: the reference system stored age as a plain integer column,
--    which silently goes stale every birthday. Here date_of_birth is the
--    source of truth and age is computed at read time. age_years is kept ONLY
--    for walk-in patients whose exact DOB is unknown.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  uhid text NOT NULL,
  user_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  date_of_birth date NULL,
  age_years integer NULL,
  gender public.hms_gender NOT NULL DEFAULT 'unknown',
  blood_group text NULL,
  mobile text NOT NULL,
  alternate_mobile text NULL,
  whatsapp_number text NULL,
  email text NULL,
  address_line text NULL,
  city text NULL,
  district text NULL,
  state text NULL,
  country text NULL DEFAULT 'India',
  postal_code text NULL,
  marital_status text NULL,
  occupation text NULL,
  height_cm numeric(5,1) NULL,
  weight_kg numeric(5,2) NULL,
  allergies text NULL,
  chronic_conditions text NULL,
  current_medications text NULL,
  previous_surgeries text NULL,
  family_medical_history text NULL,
  insurance_provider text NULL,
  insurance_policy_number text NULL,
  referred_by text NULL,
  registered_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  profile_image_url text NULL,
  notes text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_patients_org_uhid_key UNIQUE (organization_id, uhid),
  CONSTRAINT hms_patients_age_check CHECK (age_years IS NULL OR age_years BETWEEN 0 AND 130),
  CONSTRAINT hms_patients_dob_check CHECK (date_of_birth IS NULL OR date_of_birth <= CURRENT_DATE),
  CONSTRAINT hms_patients_identity_check CHECK (date_of_birth IS NOT NULL OR age_years IS NOT NULL),
  CONSTRAINT hms_patients_vitals_check CHECK (
    (height_cm IS NULL OR height_cm > 0) AND (weight_kg IS NULL OR weight_kg > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_hms_patients_org_created
  ON public.hms_patients (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_patients_org_mobile
  ON public.hms_patients (organization_id, mobile);
CREATE INDEX IF NOT EXISTS idx_hms_patients_user
  ON public.hms_patients (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_patients_org_active
  ON public.hms_patients (organization_id, is_active) WHERE is_active = true;
-- Trigram index powers "search patient by name" without a leading-wildcard scan
CREATE INDEX IF NOT EXISTS idx_hms_patients_name_trgm
  ON public.hms_patients USING gin (full_name gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 4. hms_patient_contacts -- next of kin / emergency contacts
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_patient_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.hms_patients(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NOT NULL,
  relation text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  address text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hms_patient_contacts_patient
  ON public.hms_patient_contacts (patient_id);
-- At most one primary contact per patient
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_patient_contacts_primary
  ON public.hms_patient_contacts (patient_id) WHERE is_primary = true;

-- ---------------------------------------------------------------------------
-- 5. hms_doctor_availability -- recurring weekly templates, concrete slots,
--    and leave blocks, all in one table (record_type discriminates).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_doctor_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL REFERENCES public.hms_doctors(id) ON DELETE CASCADE,
  record_type public.hms_availability_type NOT NULL,
  day_of_week smallint NULL,
  start_date date NULL,
  end_date date NULL,
  start_time time NULL,
  end_time time NULL,
  slot_minutes integer NULL,
  consultation_mode text NOT NULL DEFAULT 'opd',
  location text NULL,
  status public.hms_availability_status NOT NULL DEFAULT 'available',
  max_patients integer NOT NULL DEFAULT 1,
  booked_count integer NOT NULL DEFAULT 0,
  reason text NULL,
  parent_schedule_id uuid NULL REFERENCES public.hms_doctor_availability(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_availability_dow_check CHECK (day_of_week IS NULL OR day_of_week BETWEEN 0 AND 6),
  CONSTRAINT hms_availability_dates_check CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date),
  CONSTRAINT hms_availability_times_check CHECK (start_time IS NULL OR end_time IS NULL OR start_time < end_time),
  CONSTRAINT hms_availability_slot_check CHECK (slot_minutes IS NULL OR slot_minutes BETWEEN 5 AND 240),
  CONSTRAINT hms_availability_mode_check CHECK (consultation_mode IN ('opd', 'online', 'both')),
  CONSTRAINT hms_availability_capacity_check CHECK (max_patients > 0 AND booked_count >= 0 AND booked_count <= max_patients),
  -- A recurring template needs a weekday; a concrete slot or leave needs a date
  CONSTRAINT hms_availability_shape_check CHECK (
    (record_type = 'recurring' AND day_of_week IS NOT NULL)
    OR (record_type IN ('slot', 'leave') AND start_date IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_hms_availability_doctor_type
  ON public.hms_doctor_availability (organization_id, doctor_id, record_type);
CREATE INDEX IF NOT EXISTS idx_hms_availability_lookup
  ON public.hms_doctor_availability (doctor_id, start_date, start_time)
  WHERE record_type = 'slot' AND status = 'available';
CREATE INDEX IF NOT EXISTS idx_hms_availability_leave
  ON public.hms_doctor_availability (doctor_id, start_date, end_date)
  WHERE record_type = 'leave';

-- ---------------------------------------------------------------------------
-- 6. hms_appointments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  appointment_no text NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.hms_patients(id) ON DELETE CASCADE,
  doctor_id uuid NULL REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  department_id uuid NULL REFERENCES public.hms_departments(id) ON DELETE SET NULL,
  -- department_id is a real FK here. The reference stored department as free
  -- text and later needed a resolver to display a name; this avoids that.
  scheduled_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 15,
  appointment_type text NOT NULL DEFAULT 'consultation',
  consultation_mode text NOT NULL DEFAULT 'opd',
  status public.hms_appointment_status NOT NULL DEFAULT 'scheduled',
  reason text NULL,
  symptoms text NULL,
  weight_kg numeric(5,2) NULL,
  blood_pressure text NULL,
  temperature_c numeric(4,1) NULL,
  pulse_bpm integer NULL,
  consultation_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  checked_in_at timestamptz NULL,
  started_at timestamptz NULL,
  completed_at timestamptz NULL,
  cancelled_at timestamptz NULL,
  cancellation_reason text NULL,
  reschedule_of uuid NULL REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_appointments_org_no_key UNIQUE (organization_id, appointment_no),
  CONSTRAINT hms_appointments_duration_check CHECK (duration_minutes BETWEEN 5 AND 480),
  CONSTRAINT hms_appointments_fee_check CHECK (consultation_fee >= 0),
  CONSTRAINT hms_appointments_type_check CHECK (appointment_type IN ('consultation', 'follow_up', 'emergency', 'procedure', 'teleconsult')),
  CONSTRAINT hms_appointments_mode_check CHECK (consultation_mode IN ('opd', 'online')),
  CONSTRAINT hms_appointments_vitals_check CHECK (
    (weight_kg IS NULL OR weight_kg > 0)
    AND (pulse_bpm IS NULL OR pulse_bpm BETWEEN 20 AND 300)
  )
);

-- Double-booking guard: one live appointment per doctor per start time.
-- Cancelled and no-show rows are excluded so the slot frees up again.
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_appointments_no_double_book
  ON public.hms_appointments (doctor_id, scheduled_at)
  WHERE doctor_id IS NOT NULL AND status NOT IN ('cancelled', 'no_show');

CREATE INDEX IF NOT EXISTS idx_hms_appointments_org_scheduled
  ON public.hms_appointments (organization_id, scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_appointments_patient
  ON public.hms_appointments (patient_id, scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_appointments_doctor_day
  ON public.hms_appointments (doctor_id, scheduled_at)
  WHERE status NOT IN ('cancelled', 'no_show');
-- Hot path: today's queue / active board
CREATE INDEX IF NOT EXISTS idx_hms_appointments_org_live
  ON public.hms_appointments (organization_id, scheduled_at)
  WHERE status IN ('scheduled', 'confirmed', 'checked_in', 'in_consultation');
CREATE INDEX IF NOT EXISTS idx_hms_appointments_org_department
  ON public.hms_appointments (organization_id, department_id);

-- ---------------------------------------------------------------------------
-- 7. hms_prescriptions + items
--    The reference kept medications in a single jsonb blob, which cannot be
--    indexed, reported on, or joined to stock. Items are relational here.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  prescription_no text NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.hms_patients(id) ON DELETE CASCADE,
  doctor_id uuid NULL REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  appointment_id uuid NULL REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  prescribed_on date NOT NULL DEFAULT CURRENT_DATE,
  diagnosis text NULL,
  condition_name text NULL,
  symptoms text NULL,
  advice text NULL,
  instructions text NULL,
  follow_up_days integer NULL,
  follow_up_date date NULL,
  status public.hms_prescription_status NOT NULL DEFAULT 'active',
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_prescriptions_org_no_key UNIQUE (organization_id, prescription_no),
  CONSTRAINT hms_prescriptions_follow_up_check CHECK (follow_up_days IS NULL OR follow_up_days > 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_org_created
  ON public.hms_prescriptions (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_patient
  ON public.hms_prescriptions (patient_id, prescribed_on DESC);
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_doctor
  ON public.hms_prescriptions (doctor_id, prescribed_on DESC);
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_appointment
  ON public.hms_prescriptions (appointment_id) WHERE appointment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_follow_up
  ON public.hms_prescriptions (organization_id, follow_up_date)
  WHERE follow_up_date IS NOT NULL AND status = 'active';

CREATE TABLE IF NOT EXISTS public.hms_prescription_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  prescription_id uuid NOT NULL REFERENCES public.hms_prescriptions(id) ON DELETE CASCADE,
  line_no integer NOT NULL DEFAULT 1,
  inventory_item_id uuid NULL,
  drug_name text NOT NULL,
  strength text NULL,
  form text NULL,
  dosage text NULL,
  frequency text NULL,
  route text NULL,
  duration_days integer NULL,
  quantity numeric(10,2) NULL,
  instructions text NULL,
  is_dispensed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_prescription_items_seq_key UNIQUE (prescription_id, line_no),
  CONSTRAINT hms_prescription_items_duration_check CHECK (duration_days IS NULL OR duration_days > 0),
  CONSTRAINT hms_prescription_items_qty_check CHECK (quantity IS NULL OR quantity > 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_prescription_items_prescription
  ON public.hms_prescription_items (prescription_id);
CREATE INDEX IF NOT EXISTS idx_hms_prescription_items_pending
  ON public.hms_prescription_items (organization_id, is_dispensed) WHERE is_dispensed = false;

-- ---------------------------------------------------------------------------
-- 8. Laboratory -- catalog, orders, per-test results
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_lab_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NULL,
  category text NULL,
  sample_type text NULL,
  description text NULL,
  price numeric(12,2) NOT NULL DEFAULT 0.00,
  turnaround_hours integer NOT NULL DEFAULT 24,
  reference_range text NULL,
  unit text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_tests_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_lab_tests_price_check CHECK (price >= 0),
  CONSTRAINT hms_lab_tests_tat_check CHECK (turnaround_hours > 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_tests_org_active
  ON public.hms_lab_tests (organization_id, is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hms_lab_tests_org_category
  ON public.hms_lab_tests (organization_id, category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_lab_tests_org_code
  ON public.hms_lab_tests (organization_id, code) WHERE code IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.hms_lab_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  order_no text NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.hms_patients(id) ON DELETE CASCADE,
  doctor_id uuid NULL REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  appointment_id uuid NULL REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  prescription_id uuid NULL REFERENCES public.hms_prescriptions(id) ON DELETE SET NULL,
  status public.hms_lab_order_status NOT NULL DEFAULT 'ordered',
  priority text NOT NULL DEFAULT 'routine',
  ordered_at timestamptz NOT NULL DEFAULT now(),
  sample_collected_at timestamptz NULL,
  completed_at timestamptz NULL,
  total_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  notes text NULL,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_orders_org_no_key UNIQUE (organization_id, order_no),
  CONSTRAINT hms_lab_orders_priority_check CHECK (priority IN ('routine', 'urgent', 'stat')),
  CONSTRAINT hms_lab_orders_total_check CHECK (total_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_org_ordered
  ON public.hms_lab_orders (organization_id, ordered_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_patient
  ON public.hms_lab_orders (patient_id, ordered_at DESC);
-- Hot path: the lab worklist
CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_pending
  ON public.hms_lab_orders (organization_id, status, ordered_at)
  WHERE status IN ('ordered', 'sample_collected', 'in_progress');

CREATE TABLE IF NOT EXISTS public.hms_lab_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lab_order_id uuid NOT NULL REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  lab_test_id uuid NULL REFERENCES public.hms_lab_tests(id) ON DELETE SET NULL,
  line_no integer NOT NULL DEFAULT 1,
  test_name text NOT NULL,
  price numeric(12,2) NOT NULL DEFAULT 0.00,
  status public.hms_lab_order_status NOT NULL DEFAULT 'ordered',
  result_value text NULL,
  result_unit text NULL,
  reference_range text NULL,
  is_abnormal boolean NULL,
  result_notes text NULL,
  resulted_at timestamptz NULL,
  resulted_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_order_items_seq_key UNIQUE (lab_order_id, line_no),
  CONSTRAINT hms_lab_order_items_price_check CHECK (price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_order_items_order
  ON public.hms_lab_order_items (lab_order_id);
CREATE INDEX IF NOT EXISTS idx_hms_lab_order_items_abnormal
  ON public.hms_lab_order_items (organization_id, is_abnormal) WHERE is_abnormal = true;

-- ---------------------------------------------------------------------------
-- 9. Pharmacy / inventory -- item master, batches (expiry + MRP live on the
--    batch, not the item), and an append-only stock ledger.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text NULL,
  category text NOT NULL DEFAULT 'medicine',
  composition text NULL,
  manufacturer text NULL,
  unit text NOT NULL DEFAULT 'unit',
  units_per_strip integer NULL,
  strips_per_box integer NULL,
  reorder_level numeric(12,2) NOT NULL DEFAULT 0,
  hsn_code text NULL,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  is_prescription_required boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_inventory_items_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_inventory_items_category_check CHECK (category IN ('medicine', 'equipment', 'supplies', 'consumables', 'other')),
  CONSTRAINT hms_inventory_items_packing_check CHECK (
    (units_per_strip IS NULL OR units_per_strip > 0)
    AND (strips_per_box IS NULL OR strips_per_box > 0)
  ),
  CONSTRAINT hms_inventory_items_reorder_check CHECK (reorder_level >= 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_org_active
  ON public.hms_inventory_items (organization_id, is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_org_category
  ON public.hms_inventory_items (organization_id, category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_inventory_items_org_sku
  ON public.hms_inventory_items (organization_id, sku) WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_name_trgm
  ON public.hms_inventory_items USING gin (name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS public.hms_inventory_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.hms_inventory_items(id) ON DELETE CASCADE,
  batch_number text NOT NULL,
  expiry_date date NULL,
  quantity_on_hand numeric(12,2) NOT NULL DEFAULT 0,
  cost_price numeric(12,2) NOT NULL DEFAULT 0.00,
  mrp numeric(12,2) NOT NULL DEFAULT 0.00,
  supplier text NULL,
  received_on date NULL DEFAULT CURRENT_DATE,
  status public.hms_stock_status NOT NULL DEFAULT 'in_stock',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_inventory_batches_key UNIQUE (item_id, batch_number),
  CONSTRAINT hms_inventory_batches_qty_check CHECK (quantity_on_hand >= 0),
  CONSTRAINT hms_inventory_batches_price_check CHECK (cost_price >= 0 AND mrp >= 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_inventory_batches_item
  ON public.hms_inventory_batches (item_id);
-- FEFO dispensing: first-expiring batch with stock left
CREATE INDEX IF NOT EXISTS idx_hms_inventory_batches_fefo
  ON public.hms_inventory_batches (organization_id, item_id, expiry_date)
  WHERE quantity_on_hand > 0;
-- Expiry monitoring
CREATE INDEX IF NOT EXISTS idx_hms_inventory_batches_expiry
  ON public.hms_inventory_batches (organization_id, expiry_date)
  WHERE expiry_date IS NOT NULL AND quantity_on_hand > 0;

CREATE TABLE IF NOT EXISTS public.hms_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.hms_inventory_items(id) ON DELETE CASCADE,
  batch_id uuid NULL REFERENCES public.hms_inventory_batches(id) ON DELETE SET NULL,
  movement_type public.hms_movement_type NOT NULL,
  -- Signed: positive adds stock, negative removes it. The ledger always sums
  -- to quantity_on_hand, so stock can be audited and rebuilt.
  quantity numeric(12,2) NOT NULL,
  unit_price numeric(12,2) NOT NULL DEFAULT 0.00,
  reference_type text NULL,
  reference_id uuid NULL,
  patient_id uuid NULL REFERENCES public.hms_patients(id) ON DELETE SET NULL,
  notes text NULL,
  performed_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_stock_movements_qty_check CHECK (quantity <> 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_org_created
  ON public.hms_stock_movements (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_item
  ON public.hms_stock_movements (item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_batch
  ON public.hms_stock_movements (batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_reference
  ON public.hms_stock_movements (reference_type, reference_id) WHERE reference_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 10. Billing -- invoices, line items, payments.
--     The reference forced invoice <-> prescription to be strictly 1:1, so a
--     patient could never be billed for a lab order or an OTC pharmacy sale.
--     Here an invoice stands on its own and line items carry the source.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invoice_no text NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.hms_patients(id) ON DELETE RESTRICT,
  doctor_id uuid NULL REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  appointment_id uuid NULL REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  prescription_id uuid NULL REFERENCES public.hms_prescriptions(id) ON DELETE SET NULL,
  lab_order_id uuid NULL REFERENCES public.hms_lab_orders(id) ON DELETE SET NULL,
  encounter_type text NOT NULL DEFAULT 'opd',
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date NULL,
  subtotal numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_percent numeric(5,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  round_off numeric(8,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(12,2) NOT NULL DEFAULT 0.00,
  amount_paid numeric(12,2) NOT NULL DEFAULT 0.00,
  amount_due numeric(12,2) GENERATED ALWAYS AS (
    GREATEST(0::numeric, COALESCE(grand_total, 0::numeric) - COALESCE(amount_paid, 0::numeric))
  ) STORED,
  payment_status public.hms_payment_status NOT NULL DEFAULT 'unpaid',
  notes text NULL,
  pdf_url text NULL,
  cancelled_at timestamptz NULL,
  cancelled_reason text NULL,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_invoices_org_no_key UNIQUE (organization_id, invoice_no),
  CONSTRAINT hms_invoices_encounter_check CHECK (encounter_type IN ('opd', 'ipd', 'lab', 'pharmacy', 'procedure', 'other')),
  CONSTRAINT hms_invoices_amounts_check CHECK (
    subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0
    AND grand_total >= 0 AND amount_paid >= 0
  ),
  CONSTRAINT hms_invoices_discount_check CHECK (discount_percent >= 0 AND discount_percent <= 100)
);

CREATE INDEX IF NOT EXISTS idx_hms_invoices_org_date
  ON public.hms_invoices (organization_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_hms_invoices_patient
  ON public.hms_invoices (patient_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_hms_invoices_appointment
  ON public.hms_invoices (appointment_id) WHERE appointment_id IS NOT NULL;
-- Hot path: outstanding receivables
CREATE INDEX IF NOT EXISTS idx_hms_invoices_outstanding
  ON public.hms_invoices (organization_id, payment_status, invoice_date DESC)
  WHERE payment_status IN ('unpaid', 'partial');

CREATE TABLE IF NOT EXISTS public.hms_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES public.hms_invoices(id) ON DELETE CASCADE,
  line_no integer NOT NULL DEFAULT 1,
  item_type text NOT NULL DEFAULT 'service',
  source_id uuid NULL,
  description text NOT NULL,
  quantity numeric(12,2) NOT NULL DEFAULT 1,
  unit_price numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  line_total numeric(12,2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_invoice_items_seq_key UNIQUE (invoice_id, line_no),
  CONSTRAINT hms_invoice_items_type_check CHECK (item_type IN ('consultation', 'procedure', 'lab_test', 'medicine', 'room', 'service', 'other')),
  CONSTRAINT hms_invoice_items_amounts_check CHECK (
    quantity > 0 AND unit_price >= 0 AND discount_amount >= 0
    AND tax_amount >= 0 AND line_total >= 0
  )
);

CREATE INDEX IF NOT EXISTS idx_hms_invoice_items_invoice
  ON public.hms_invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_hms_invoice_items_source
  ON public.hms_invoice_items (item_type, source_id) WHERE source_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.hms_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES public.hms_invoices(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.hms_patients(id) ON DELETE RESTRICT,
  receipt_no text NOT NULL,
  amount numeric(12,2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'cash',
  reference_no text NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  is_refund boolean NOT NULL DEFAULT false,
  notes text NULL,
  collected_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_payments_org_receipt_key UNIQUE (organization_id, receipt_no),
  CONSTRAINT hms_payments_amount_check CHECK (amount > 0),
  CONSTRAINT hms_payments_method_check CHECK (payment_method IN ('cash', 'card', 'upi', 'netbanking', 'cheque', 'insurance', 'wallet', 'other'))
);

CREATE INDEX IF NOT EXISTS idx_hms_payments_invoice
  ON public.hms_payments (invoice_id);
CREATE INDEX IF NOT EXISTS idx_hms_payments_org_paid
  ON public.hms_payments (organization_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_payments_patient
  ON public.hms_payments (patient_id, paid_at DESC);

-- ---------------------------------------------------------------------------
-- updated_at triggers (reuse the existing shared helper)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'hms_departments', 'hms_doctors', 'hms_patients', 'hms_patient_contacts',
    'hms_doctor_availability', 'hms_appointments', 'hms_prescriptions',
    'hms_lab_tests', 'hms_lab_orders', 'hms_lab_order_items',
    'hms_inventory_items', 'hms_inventory_batches', 'hms_invoices'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%1$s_touch_updated_at ON public.%1$s', t
    );
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_touch_updated_at BEFORE UPDATE ON public.%1$s
         FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at()', t
    );
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- RLS -- enabled with permissive policies, matching the accounts module.
-- Tenant isolation is enforced in the service layer until the project turns
-- on real policies (see README: RLS is deferred to production hardening).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'hms_departments', 'hms_doctors', 'hms_patients', 'hms_patient_contacts',
    'hms_doctor_availability', 'hms_appointments', 'hms_prescriptions',
    'hms_prescription_items', 'hms_lab_tests', 'hms_lab_orders',
    'hms_lab_order_items', 'hms_inventory_items', 'hms_inventory_batches',
    'hms_stock_movements', 'hms_invoices', 'hms_invoice_items', 'hms_payments'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_org_policy', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)',
      t || '_org_policy', t
    );
  END LOOP;
END $$;

COMMENT ON TABLE public.hms_patients IS 'Hospital patients. Separate from public.users: patients are not system logins. Optional user_id links a patient to a portal account.';
COMMENT ON TABLE public.hms_doctors IS 'Clinical profile extending a public.users row. Identity and login stay on users.';
COMMENT ON TABLE public.hms_stock_movements IS 'Append-only stock ledger. Signed quantity; sums to hms_inventory_batches.quantity_on_hand.';
