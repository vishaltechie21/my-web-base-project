-- 093_payroll_settings.sql
-- HRMS: table payroll_settings

BEGIN;

CREATE TABLE IF NOT EXISTS public.payroll_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  financial_year_start_month integer NOT NULL DEFAULT 4,
  pay_cycle text NOT NULL DEFAULT 'monthly',
  days_basis text NOT NULL DEFAULT 'calendar',
  rounding_rule text NOT NULL DEFAULT 'round_half_up',
  round_net_to_whole_rupee boolean NOT NULL DEFAULT true,
  pay_day integer NOT NULL DEFAULT 1,
  lop_from_attendance boolean NOT NULL DEFAULT true,
  include_weekly_off_as_paid boolean NOT NULL DEFAULT true,
  currency text NOT NULL DEFAULT 'INR',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  statutory_configs jsonb NOT NULL DEFAULT '{}'::jsonb,
  payslip_templates jsonb NOT NULL DEFAULT '[]'::jsonb,
  form16_employer jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT payroll_settings_pkey PRIMARY KEY (id),
  CONSTRAINT payroll_settings_org_unique UNIQUE (organization_id),
  CONSTRAINT payroll_settings_financial_year_start_month_check CHECK (financial_year_start_month >= 1 AND financial_year_start_month <= 12),
  CONSTRAINT payroll_settings_pay_cycle_check CHECK (pay_cycle IN ('monthly', 'bi_weekly', 'weekly')),
  CONSTRAINT payroll_settings_days_basis_check CHECK (days_basis IN ('calendar', 'fixed_30', 'working_days')),
  CONSTRAINT payroll_settings_rounding_rule_check CHECK (rounding_rule IN ('round_half_up', 'round_up', 'round_down', 'nearest_whole_rupee', 'none')),
  CONSTRAINT payroll_settings_pay_day_check CHECK (pay_day >= 1 AND pay_day <= 31),
  CONSTRAINT payroll_settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_payroll_settings_org ON public.payroll_settings (organization_id);

CREATE OR REPLACE TRIGGER trg_payroll_settings_updated_at BEFORE UPDATE ON public.payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;
