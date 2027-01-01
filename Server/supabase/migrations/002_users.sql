-- 002_users.sql
-- Core: table users

BEGIN;

CREATE TABLE IF NOT EXISTS public.users (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  role public.crm_role NOT NULL DEFAULT 'other',
  permissions text[] DEFAULT ARRAY[]::text[],
  parent_id uuid,
  status public.crm_user_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  fcm_token text,
  device_type text DEFAULT 'web',
  user_agent text,
  token_active boolean DEFAULT true,
  last_token_refresh timestamptz DEFAULT now(),
  phone text,
  organization_token text,
  is_available_for_calls boolean DEFAULT false,
  last_seen timestamptz DEFAULT now(),
  current_call_id text,
  preferences jsonb DEFAULT '{"theme": {"dark_mode": false}, "notifications": {"email": true, "push_desktop": true, "push_website": true}}'::jsonb,
  organization_id uuid,
  password_hash text,
  features text[] DEFAULT ARRAY[]::text[],
  lead_statuses text[] DEFAULT ARRAY[]::text[],
  profile_image text,
  employee_id text,
  date_of_joining date,
  date_of_birth date,
  department text,
  designation text,
  employment_type public.employment_type,
  employment_status public.employment_status DEFAULT 'active',
  salary numeric(12,2),
  bank_account_number text,
  bank_ifsc text,
  pan_number text,
  aadhaar_number text,
  emergency_contact_name text,
  emergency_contact_phone text,
  emergency_contact_relation text,
  address text,
  city text,
  state text,
  pincode text,
  reporting_manager_id uuid,
  hr_manager_id uuid,
  biometric_id text,
  last_attendance_sync timestamptz,
  resume_path text,
  onboarding_status public.onboarding_status,
  source text,
  profile_type text,
  is_approved boolean DEFAULT false,
  callerdesk_member_id integer,
  callerdesk_token text,
  callerdesk_extension text,
  tata_extension text,
  agent_type text DEFAULT 'human',
  google_id varchar(255),
  auth_provider varchar(50) DEFAULT 'email',
  email_verified boolean DEFAULT false,
  last_login timestamp,
  last_logout timestamp,
  picture varchar(500),
  form_type varchar(50),
  expo_push_token text,
  expo_token_active boolean DEFAULT true,
  expo_token_updated_at timestamptz DEFAULT now(),
  shift_id uuid,
  working_day_plan_id uuid,
  per_day_salary numeric(12,2) DEFAULT 0,
  per_hour_salary numeric(12,2) DEFAULT 0,
  overtime_rate numeric(12,2) DEFAULT 0,
  deduction_per_late numeric(12,2) DEFAULT 0,
  salary_allowances jsonb DEFAULT '[]'::jsonb,
  salary_deductions jsonb DEFAULT '[]'::jsonb,
  pf_enabled boolean DEFAULT false,
  pf_amount numeric(12,2) DEFAULT 0,
  esi_enabled boolean DEFAULT false,
  esi_amount numeric(12,2) DEFAULT 0,
  temp_password text,
  system_role public.system_role,
  account_class public.account_class NOT NULL DEFAULT 'internal',
  designation_id uuid,
  manager_id uuid,
  hrms_team_only boolean NOT NULL DEFAULT false,
  uan_number text,
  esi_number text,
  bank_name text,
  date_of_exit date,
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_employee_id_key UNIQUE (employee_id),
  CONSTRAINT users_google_id_key UNIQUE (google_id),
  CONSTRAINT users_organization_token_key UNIQUE (organization_token),
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_source_check CHECK (source IN ('walk-in', 'referral', 'portal') OR source IS NULL),
  CONSTRAINT users_hr_manager_id_fkey FOREIGN KEY (hr_manager_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT users_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT users_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT users_reporting_manager_id_fkey FOREIGN KEY (reporting_manager_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT users_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES public.users(id) ON DELETE SET NULL
);

-- Links to tables that come later are made in the file of that table:
--   shift_id -> working_shifts
--   working_day_plan_id -> working_day_plans
--   designation_id -> designations

CREATE INDEX IF NOT EXISTS idx_users_expo_push_token ON public.users (expo_push_token)
  WHERE expo_push_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_expo_token_active ON public.users (expo_token_active)
  WHERE expo_token_active = true;
CREATE INDEX IF NOT EXISTS idx_users_working_day_plan ON public.users (working_day_plan_id);
CREATE INDEX IF NOT EXISTS idx_users_form_type ON public.users (form_type);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);
CREATE INDEX IF NOT EXISTS idx_users_parent_id ON public.users (parent_id);
CREATE INDEX IF NOT EXISTS idx_users_status ON public.users (status);
CREATE INDEX IF NOT EXISTS idx_users_permissions ON public.users USING gin (permissions);
CREATE INDEX IF NOT EXISTS idx_users_fcm_token ON public.users (fcm_token);
CREATE INDEX IF NOT EXISTS idx_users_token_active ON public.users (token_active);
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users (phone);
CREATE INDEX IF NOT EXISTS idx_users_organization_token ON public.users (organization_token);
CREATE INDEX IF NOT EXISTS idx_users_is_available_for_calls ON public.users (is_available_for_calls);
CREATE INDEX IF NOT EXISTS idx_users_current_call_id ON public.users (current_call_id);
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON public.users (last_seen);
CREATE INDEX IF NOT EXISTS idx_users_organization_id ON public.users (organization_id);
CREATE INDEX IF NOT EXISTS idx_users_features ON public.users USING gin (features);
CREATE INDEX IF NOT EXISTS idx_users_lead_statuses ON public.users USING gin (lead_statuses);
CREATE INDEX IF NOT EXISTS idx_users_callerdesk_extension ON public.users (callerdesk_extension);
CREATE INDEX IF NOT EXISTS idx_users_employee_id ON public.users (employee_id)
  WHERE employee_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_department ON public.users (department)
  WHERE department IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_designation ON public.users (designation)
  WHERE designation IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_employment_type ON public.users (employment_type)
  WHERE employment_type IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_employment_status ON public.users (employment_status)
  WHERE employment_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_reporting_manager_id ON public.users (reporting_manager_id)
  WHERE reporting_manager_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_hr_manager_id ON public.users (hr_manager_id)
  WHERE hr_manager_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_biometric_id ON public.users (biometric_id)
  WHERE biometric_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_onboarding_status ON public.users (onboarding_status)
  WHERE onboarding_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_source ON public.users (source)
  WHERE source IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_resume_path ON public.users (resume_path)
  WHERE resume_path IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_tata_extension ON public.users (tata_extension);
CREATE INDEX IF NOT EXISTS idx_users_profile_type ON public.users (profile_type);
CREATE INDEX IF NOT EXISTS idx_users_google_id ON public.users (google_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_auth_provider ON public.users (auth_provider);
CREATE INDEX IF NOT EXISTS idx_users_system_role ON public.users (system_role);
CREATE INDEX IF NOT EXISTS idx_users_account_class ON public.users (account_class);
CREATE INDEX IF NOT EXISTS idx_users_designation_id ON public.users (designation_id);
CREATE INDEX IF NOT EXISTS idx_users_manager_id ON public.users (manager_id);
CREATE INDEX IF NOT EXISTS idx_users_hrms_team_only ON public.users (organization_id, hrms_team_only)
  WHERE hrms_team_only = true;
CREATE INDEX IF NOT EXISTS idx_users_uan_number ON public.users (uan_number)
  WHERE uan_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_esi_number ON public.users (esi_number)
  WHERE esi_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_date_of_exit ON public.users (date_of_exit)
  WHERE date_of_exit IS NOT NULL;

-- Migration: Modify public.fn_validate_user_hierarchy trigger function to allow flexible hierarchy mapping while preventing self-reference and circular dependency.
CREATE OR REPLACE FUNCTION public.fn_validate_user_hierarchy()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Prevent self-reference
  IF NEW.id = NEW.parent_id THEN
    RAISE EXCEPTION 'A user cannot be their own parent/manager';
  END IF;
  IF NEW.id = NEW.reporting_manager_id THEN
    RAISE EXCEPTION 'A user cannot report to themselves';
  END IF;

  -- Circular dependency check
  IF NEW.parent_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.users WHERE id = NEW.parent_id AND parent_id = NEW.id) THEN
      RAISE EXCEPTION 'Circular parent reference detected';
    END IF;
  END IF;

  IF NEW.reporting_manager_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.users WHERE id = NEW.reporting_manager_id AND reporting_manager_id = NEW.id) THEN
      RAISE EXCEPTION 'Circular reporting manager reference detected';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_users_touch_updated_at BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE OR REPLACE TRIGGER trg_users_validate_hierarchy BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.fn_validate_user_hierarchy();

COMMENT ON COLUMN public.users.hrms_team_only IS 'When true, user has team HRMS management only (no My Attendance/My Leaves, excluded from attendance & leave rosters).';

COMMIT;
