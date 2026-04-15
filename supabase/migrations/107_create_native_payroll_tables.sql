
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS per_day_salary numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS per_hour_salary numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS overtime_rate numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS deduction_per_late numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS salary_allowances jsonb DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS salary_deductions jsonb DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS pf_enabled boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS pf_amount numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS esi_enabled boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS esi_amount numeric(12, 2) DEFAULT 0;

-- 1) Create payroll table for monthly records (renamed from employee_payroll)
CREATE TABLE IF NOT EXISTS public.payroll (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  month integer NOT NULL CHECK (month BETWEEN 1 AND 12),
  year integer NOT NULL,
  
  -- Attendance Summary
  present_days numeric(5, 2) DEFAULT 0,
  absent_days numeric(5, 2) DEFAULT 0,
  half_days numeric(5, 2) DEFAULT 0,
  paid_leaves numeric(5, 2) DEFAULT 0,
  total_work_hours numeric(10, 2) DEFAULT 0,
  overtime_hours numeric(10, 2) DEFAULT 0,
  late_penalty_hours numeric(10, 2) DEFAULT 0,
  late_days integer DEFAULT 0,
  
  -- Calculation Breakdown
  base_pay numeric(12, 2) DEFAULT 0,
  overtime_pay numeric(12, 2) DEFAULT 0,
  allowances_total numeric(12, 2) DEFAULT 0,
  allowances_breakdown jsonb DEFAULT '[]'::jsonb,
  gross_salary numeric(12, 2) DEFAULT 0,
  
  late_penalty_deduction numeric(12, 2) DEFAULT 0,
  absent_deduction numeric(12, 2) DEFAULT 0,
  statutory_deductions_total numeric(12, 2) DEFAULT 0, -- PF, ESI
  other_deductions_total numeric(12, 2) DEFAULT 0,
  deductions_breakdown jsonb DEFAULT '[]'::jsonb,
  
  net_salary numeric(12, 2) DEFAULT 0,
  
  status text DEFAULT 'draft' CHECK (status IN ('draft', 'generated', 'admin_approved', 'org_approved', 'paid')),
  
  generated_at timestamptz DEFAULT now(),
  admin_approved_at timestamptz,
  admin_approved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  org_approved_at timestamptz,
  org_approved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  paid_at timestamptz,
  payment_reference text,
  
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  
  UNIQUE(user_id, month, year)
);

-- 4) Add indexes
CREATE INDEX IF NOT EXISTS idx_payroll_user_id ON public.payroll(user_id);
CREATE INDEX IF NOT EXISTS idx_payroll_month_year ON public.payroll(month, year);
CREATE INDEX IF NOT EXISTS idx_payroll_status ON public.payroll(status);

-- 5) Add trigger for updated_at
DROP TRIGGER IF EXISTS trg_payroll_updated_at ON public.payroll;
CREATE TRIGGER trg_payroll_updated_at
  BEFORE UPDATE ON public.payroll
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 6) Update comments
COMMENT ON TABLE public.payroll IS 'Stores monthly generated payroll records with approval stages';
