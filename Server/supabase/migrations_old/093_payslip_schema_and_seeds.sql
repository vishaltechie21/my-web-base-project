-- ============================================================================
-- Migration: 093_payslip_schema_and_seeds.sql
-- Description: Payslip templates, payslips, and organization seed procedure
-- ============================================================================

-- 1. Payslip Templates
CREATE TABLE IF NOT EXISTS public.payslip_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  layout JSONB NOT NULL DEFAULT '{
    "header": { "showLogo": true, "companyName": true, "showAddress": true },
    "employeeDetails": { "showPan": true, "showUan": true, "showEsi": true, "showBank": true, "showDoj": true, "showDepartment": true, "showDesignation": true },
    "attendance": { "showPresent": true, "showLop": true, "showHolidays": true, "showWeeklyOffs": true },
    "earnings": { "title": "Earnings", "showArrears": true },
    "deductions": { "title": "Deductions" },
    "contributions": { "title": "Employer Contributions", "show": false },
    "netPay": { "showInWords": true, "currencySymbol": "₹" },
    "footer": { "note": "This is a computer-generated payslip and does not require a signature.", "showSignatory": false }
  }'::jsonb,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payslip_templates_org_name UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_payslip_templates_org ON public.payslip_templates(organization_id);

-- 2. Payslips
CREATE TABLE IF NOT EXISTS public.payslips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_employee_id UUID NOT NULL REFERENCES public.payroll_run_employees(id) ON DELETE CASCADE,
  template_id UUID NULL REFERENCES public.payslip_templates(id) ON DELETE SET NULL,
  pdf_path TEXT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  emailed_at TIMESTAMPTZ NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payslips_run_emp_unique UNIQUE (run_employee_id)
);

CREATE INDEX IF NOT EXISTS idx_payslips_run_emp ON public.payslips(run_employee_id);

-- 3. Procedure to Seed Default Payroll Setup for an Organization
CREATE OR REPLACE FUNCTION public.seed_default_payroll_data(p_org_id UUID)
RETURNS void AS $$
DECLARE
  v_structure_id UUID;
  v_basic_id UUID;
  v_hra_id UUID;
  v_da_id UUID;
  v_conv_id UUID;
  v_special_id UUID;
  v_pf_ee_id UUID;
  v_esi_ee_id UUID;
  v_pt_id UUID;
  v_tds_id UUID;
  v_lop_id UUID;
  v_advance_id UUID;
  v_pf_er_id UUID;
  v_esi_er_id UUID;
  v_edli_id UUID;
  v_admin_id UUID;
  v_gratuity_id UUID;
BEGIN
  -- 3.1 Default Payroll Settings
  INSERT INTO public.payroll_settings (
    organization_id, financial_year_start_month, pay_cycle, days_basis,
    rounding_rule, round_net_to_whole_rupee, pay_day, lop_from_attendance,
    include_weekly_off_as_paid, currency
  )
  VALUES (
    p_org_id, 4, 'monthly', 'calendar',
    'round_half_up', true, 1, true,
    true, 'INR'
  )
  ON CONFLICT (organization_id) DO NOTHING;

  -- 3.2 Default Salary Components
  -- BASIC (Income, 40% of CTC or 50% of Gross)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'BASIC', 'Basic Salary', 'income', 'percentage', 'CTC', 40.00, NULL,
    true, true, true, true, true, 10
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_basic_id;

  -- HRA (Income, 50% of BASIC)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'HRA', 'House Rent Allowance', 'income', 'percentage', 'BASIC', 50.00, NULL,
    true, false, true, true, true, 20
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_hra_id;

  -- DA (Income, Dearness Allowance)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'DA', 'Dearness Allowance', 'income', 'fixed', NULL, 0.00, NULL,
    true, true, true, true, true, 30
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_da_id;

  -- CONV (Income, Conveyance)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'CONV', 'Conveyance Allowance', 'income', 'fixed', NULL, 1600.00, NULL,
    true, false, true, true, true, 40
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_conv_id;

  -- SPECIAL (Income, Balancing figure in CTC solve)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'SPECIAL', 'Special Allowance', 'income', 'formula', NULL, 0.00, 'MAX(0, (CTC / 12) - (BASIC + HRA + DA + CONV + PF_ER + ESI_ER + GRATUITY))',
    true, false, true, true, true, 50
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_special_id;

  -- PF_EE (Deduction, 12% of BASIC + DA capped at 15,000 ceiling unless actual)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PF_EE', 'Provident Fund (Employee)', 'deduction', 'formula', NULL, 0.00, 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    false, true, false, false, true, 100
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pf_ee_id;

  -- ESI_EE (Deduction, 0.75% of Gross if Gross <= 21,000)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ESI_EE', 'ESI (Employee)', 'deduction', 'formula', NULL, 0.00, 'IF(GROSS <= 21000, CEIL(0.0075 * GROSS), 0)',
    false, true, false, false, true, 110
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_esi_ee_id;

  -- PT (Deduction, Professional Tax by state slab)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PT', 'Professional Tax', 'deduction', 'slab', NULL, 200.00, NULL,
    false, true, false, false, true, 120
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pt_id;

  -- TDS (Deduction, Tax Deducted at Source)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'TDS', 'Income Tax (TDS)', 'deduction', 'fixed', NULL, 0.00, NULL,
    false, true, false, false, true, 130
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_tds_id;

  -- LOP (Deduction, Loss of Pay based on unpaid days)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'LOP', 'Loss of Pay Deduction', 'deduction', 'attendance_based', NULL, 0.00, NULL,
    false, false, false, false, true, 140
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_lop_id;

  -- ADVANCE (Deduction, Salary Advance Recovery)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ADVANCE', 'Advance / Loan Recovery', 'deduction', 'fixed', NULL, 0.00, NULL,
    false, false, false, false, true, 150
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_advance_id;

  -- PF_ER (Contribution, 12% employer PF: 8.33% EPS + 3.67% EPF)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PF_ER', 'Provident Fund (Employer)', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 200
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pf_er_id;

  -- ESI_ER (Contribution, 3.25% employer ESI)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ESI_ER', 'ESI (Employer)', 'contribution', 'formula', NULL, 0.00, 'IF(GROSS <= 21000, CEIL(0.0325 * GROSS), 0)',
    false, true, true, false, false, 210
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_esi_er_id;

  -- EDLI (Contribution, 0.5% EDLI)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'EDLI', 'EDLI (Employer)', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 220
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_edli_id;

  -- EPF_ADMIN (Contribution, 0.5% Admin charge)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'EPF_ADMIN', 'EPF Admin Charges', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 230
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_admin_id;

  -- GRATUITY (Contribution, 4.81% of BASIC)
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'GRATUITY', 'Gratuity Accrual', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.0481 * BASIC, 2)',
    false, true, true, false, false, 240
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_gratuity_id;

  -- 3.3 Default Salary Structure
  INSERT INTO public.salary_structures (
    organization_id, name, description, is_active
  ) VALUES (
    p_org_id, 'Standard Indian CTC Structure', 'Standard Indian salary breakdown with PF, ESI, Gratuity and balancing Special Allowance.', true
  ) ON CONFLICT (organization_id, name) DO UPDATE SET description = EXCLUDED.description
  RETURNING id INTO v_structure_id;

  -- Bind components to structure in calculation sort order
  IF v_structure_id IS NOT NULL THEN
    INSERT INTO public.salary_structure_components (structure_id, component_id, sort_order)
    VALUES
      (v_structure_id, v_basic_id, 1),
      (v_structure_id, v_hra_id, 2),
      (v_structure_id, v_da_id, 3),
      (v_structure_id, v_conv_id, 4),
      (v_structure_id, v_pf_er_id, 5),
      (v_structure_id, v_esi_er_id, 6),
      (v_structure_id, v_edli_id, 7),
      (v_structure_id, v_admin_id, 8),
      (v_structure_id, v_gratuity_id, 9),
      (v_structure_id, v_special_id, 10),
      (v_structure_id, v_pf_ee_id, 11),
      (v_structure_id, v_esi_ee_id, 12),
      (v_structure_id, v_pt_id, 13),
      (v_structure_id, v_tds_id, 14),
      (v_structure_id, v_lop_id, 15),
      (v_structure_id, v_advance_id, 16)
    ON CONFLICT (structure_id, component_id) DO NOTHING;
  END IF;

  -- 3.4 Statutory Configurations (Default Indian Statutory Slabs - Notice: verify before use)
  -- PF
  INSERT INTO public.statutory_config (organization_id, type, config, effective_from)
  VALUES (
    p_org_id, 'PF', '{
      "ee_rate_percent": 12.0,
      "er_rate_percent": 12.0,
      "wage_ceiling": 15000,
      "eps_rate_percent": 8.33,
      "epf_diff_rate_percent": 3.67,
      "edli_rate_percent": 0.5,
      "admin_rate_percent": 0.5,
      "allow_actual_wage": false,
      "notice": "Standard EPFO rates. Verify before use."
    }'::jsonb,
    CURRENT_DATE
  );

  -- ESI
  INSERT INTO public.statutory_config (organization_id, type, config, effective_from)
  VALUES (
    p_org_id, 'ESI', '{
      "ee_rate_percent": 0.75,
      "er_rate_percent": 3.25,
      "wage_ceiling": 21000,
      "round_rule": "round_up_to_next_rupee",
      "notice": "Standard ESIC rates. Verify before use."
    }'::jsonb,
    CURRENT_DATE
  );

  -- PT (Maharashtra default with Feb extra, and general fallback)
  INSERT INTO public.statutory_config (organization_id, type, config, effective_from)
  VALUES (
    p_org_id, 'PT', '{
      "states": {
        "Maharashtra": {
          "male_slabs": [
            { "min_gross": 0, "max_gross": 7500, "tax": 0 },
            { "min_gross": 7501, "max_gross": 10000, "tax": 175 },
            { "min_gross": 10001, "max_gross": null, "tax": 200, "february_tax": 300 }
          ],
          "female_slabs": [
            { "min_gross": 0, "max_gross": 25000, "tax": 0 },
            { "min_gross": 25001, "max_gross": null, "tax": 200, "february_tax": 300 }
          ]
        },
        "Karnataka": {
          "slabs": [
            { "min_gross": 0, "max_gross": 14999, "tax": 0 },
            { "min_gross": 15000, "max_gross": null, "tax": 200 }
          ]
        },
        "Default": {
          "slabs": [
            { "min_gross": 0, "max_gross": 15000, "tax": 0 },
            { "min_gross": 15001, "max_gross": null, "tax": 200 }
          ]
        }
      },
      "notice": "State specific PT slabs. Verify with current government notification."
    }'::jsonb,
    CURRENT_DATE
  );

  -- 3.5 Default Payslip Template
  INSERT INTO public.payslip_templates (
    organization_id, name, is_default
  ) VALUES (
    p_org_id, 'Standard Payslip Template', true
  ) ON CONFLICT (organization_id, name) DO NOTHING;

END;
$$ LANGUAGE plpgsql;

-- Touch updated_at triggers
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'fn_touch_updated_at') THEN
    CREATE OR REPLACE TRIGGER trg_payslip_templates_updated_at BEFORE UPDATE ON public.payslip_templates FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_payslips_updated_at BEFORE UPDATE ON public.payslips FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
  END IF;
END $$;
