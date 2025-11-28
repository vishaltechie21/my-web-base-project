-- Add employee-specific fields to users table for HRMS functionality
-- This extends the existing users table with HRMS employee data

-- 1) Create employment_type enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'employment_type') THEN
    CREATE TYPE public.employment_type AS ENUM ('full_time', 'part_time', 'contract', 'intern');
  END IF;
END $$;

-- 2) Create employment_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'employment_status') THEN
    CREATE TYPE public.employment_status AS ENUM ('active', 'on_leave', 'terminated', 'resigned');
  END IF;
END $$;

-- 3) Add employee fields to users table
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS employee_id text UNIQUE,
ADD COLUMN IF NOT EXISTS date_of_joining date,
ADD COLUMN IF NOT EXISTS date_of_birth date,
ADD COLUMN IF NOT EXISTS department text,
ADD COLUMN IF NOT EXISTS designation text,
ADD COLUMN IF NOT EXISTS employment_type public.employment_type,
ADD COLUMN IF NOT EXISTS employment_status public.employment_status DEFAULT 'active',
ADD COLUMN IF NOT EXISTS salary numeric(12, 2),
ADD COLUMN IF NOT EXISTS bank_account_number text,
ADD COLUMN IF NOT EXISTS bank_ifsc text,
ADD COLUMN IF NOT EXISTS pan_number text,
ADD COLUMN IF NOT EXISTS aadhaar_number text,
ADD COLUMN IF NOT EXISTS emergency_contact_name text,
ADD COLUMN IF NOT EXISTS emergency_contact_phone text,
ADD COLUMN IF NOT EXISTS emergency_contact_relation text,
ADD COLUMN IF NOT EXISTS address text,
ADD COLUMN IF NOT EXISTS city text,
ADD COLUMN IF NOT EXISTS state text,
ADD COLUMN IF NOT EXISTS pincode text,
ADD COLUMN IF NOT EXISTS reporting_manager_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS hr_manager_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS biometric_id text,
ADD COLUMN IF NOT EXISTS last_attendance_sync timestamptz;

-- 4) Create indexes for employee fields
CREATE INDEX IF NOT EXISTS idx_users_employee_id ON public.users(employee_id) WHERE employee_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_department ON public.users(department) WHERE department IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_designation ON public.users(designation) WHERE designation IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_employment_type ON public.users(employment_type) WHERE employment_type IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_employment_status ON public.users(employment_status) WHERE employment_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_reporting_manager_id ON public.users(reporting_manager_id) WHERE reporting_manager_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_hr_manager_id ON public.users(hr_manager_id) WHERE hr_manager_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_biometric_id ON public.users(biometric_id) WHERE biometric_id IS NOT NULL;

-- 5) Add comments for documentation
COMMENT ON COLUMN public.users.employee_id IS 'Unique employee ID/Code for HRMS';
COMMENT ON COLUMN public.users.date_of_joining IS 'Date when employee joined the organization';
COMMENT ON COLUMN public.users.date_of_birth IS 'Employee date of birth';
COMMENT ON COLUMN public.users.department IS 'Employee department';
COMMENT ON COLUMN public.users.designation IS 'Employee job title/designation';
COMMENT ON COLUMN public.users.employment_type IS 'Type of employment: full_time, part_time, contract, intern';
COMMENT ON COLUMN public.users.employment_status IS 'Current employment status: active, on_leave, terminated, resigned';
COMMENT ON COLUMN public.users.salary IS 'Base salary amount';
COMMENT ON COLUMN public.users.bank_account_number IS 'Bank account number (should be encrypted in application layer)';
COMMENT ON COLUMN public.users.bank_ifsc IS 'Bank IFSC code';
COMMENT ON COLUMN public.users.pan_number IS 'PAN card number';
COMMENT ON COLUMN public.users.aadhaar_number IS 'Aadhaar number (should be encrypted in application layer)';
COMMENT ON COLUMN public.users.emergency_contact_name IS 'Emergency contact person name';
COMMENT ON COLUMN public.users.emergency_contact_phone IS 'Emergency contact phone number';
COMMENT ON COLUMN public.users.emergency_contact_relation IS 'Relationship with emergency contact';
COMMENT ON COLUMN public.users.address IS 'Employee residential address';
COMMENT ON COLUMN public.users.city IS 'City';
COMMENT ON COLUMN public.users.state IS 'State';
COMMENT ON COLUMN public.users.pincode IS 'PIN code';
COMMENT ON COLUMN public.users.reporting_manager_id IS 'Reference to reporting manager (user id)';
COMMENT ON COLUMN public.users.hr_manager_id IS 'Reference to assigned HR manager (user id)';
COMMENT ON COLUMN public.users.biometric_id IS 'Biometric device ID for attendance tracking';
COMMENT ON COLUMN public.users.last_attendance_sync IS 'Last time attendance was synced from biometric device';

