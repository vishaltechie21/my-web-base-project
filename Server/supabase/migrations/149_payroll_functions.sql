-- 149_payroll_functions.sql
-- HRMS: payroll start data and Form 16

BEGIN;

SET LOCAL check_function_bodies = off;

-- Rewrite seed_default_payroll_data(p_org_id UUID) for Consolidated Schema
CREATE OR REPLACE FUNCTION public.seed_default_payroll_data(p_org_id UUID)
RETURNS void AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_today TEXT := CURRENT_DATE::text;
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
  v_default_statutory JSONB;
  v_default_template JSONB;
BEGIN
  -- 12.1 Ensure Payroll Settings Row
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

  -- Default Indian Statutory Slabs (PF, ESI, PT) merged non-destructively
  v_default_statutory := jsonb_build_object(
    'PF', jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'type', 'PF',
      'effective_from', v_today,
      'effective_to', NULL,
      'created_at', v_now,
      'updated_at', v_now,
      'config', '{
        "ee_rate_percent": 12.0,
        "er_rate_percent": 12.0,
        "wage_ceiling": 15000,
        "eps_rate_percent": 8.33,
        "epf_diff_rate_percent": 3.67,
        "edli_rate_percent": 0.5,
        "admin_rate_percent": 0.5,
        "allow_actual_wage": false,
        "notice": "Standard EPFO rates. Verify before use."
      }'::jsonb
    ),
    'ESI', jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'type', 'ESI',
      'effective_from', v_today,
      'effective_to', NULL,
      'created_at', v_now,
      'updated_at', v_now,
      'config', '{
        "ee_rate_percent": 0.75,
        "er_rate_percent": 3.25,
        "wage_ceiling": 21000,
        "round_rule": "round_up_to_next_rupee",
        "notice": "Standard ESIC rates. Verify before use."
      }'::jsonb
    ),
    'PT', jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'type', 'PT',
      'effective_from', v_today,
      'effective_to', NULL,
      'created_at', v_now,
      'updated_at', v_now,
      'config', '{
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
      }'::jsonb
    )
  );

  v_default_template := jsonb_build_array(
    jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'name', 'Standard Payslip Template',
      'is_default', true,
      'created_at', v_now,
      'updated_at', v_now,
      'layout', '{
        "header": { "showLogo": true, "companyName": true, "showAddress": true },
        "employeeDetails": { "showPan": true, "showUan": true, "showEsi": true, "showBank": true, "showDoj": true, "showDepartment": true, "showDesignation": true },
        "attendance": { "showPresent": true, "showLop": true, "showHolidays": true, "showWeeklyOffs": true },
        "earnings": { "title": "Earnings", "showArrears": true },
        "deductions": { "title": "Deductions" },
        "contributions": { "title": "Employer Contributions", "show": false },
        "netPay": { "showInWords": true, "currencySymbol": "₹" },
        "footer": { "note": "This is a computer-generated payslip and does not require a signature.", "showSignatory": false }
      }'::jsonb
    )
  );

  UPDATE public.payroll_settings
  SET
    statutory_configs = v_default_statutory || COALESCE(statutory_configs, '{}'::jsonb),
    payslip_templates = CASE
      WHEN jsonb_array_length(COALESCE(payslip_templates, '[]'::jsonb)) = 0 THEN v_default_template
      ELSE payslip_templates
    END
  WHERE organization_id = p_org_id;

  -- 12.2 Default Salary Components
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'BASIC', 'Basic Salary', 'income', 'percentage', 'CTC', 40.00, NULL,
    true, true, true, true, true, 10
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_basic_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'HRA', 'House Rent Allowance', 'income', 'percentage', 'BASIC', 50.00, NULL,
    true, false, true, true, true, 20
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_hra_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'DA', 'Dearness Allowance', 'income', 'fixed', NULL, 0.00, NULL,
    true, true, true, true, true, 30
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_da_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'CONV', 'Conveyance Allowance', 'income', 'fixed', NULL, 1600.00, NULL,
    true, false, true, true, true, 40
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_conv_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'SPECIAL', 'Special Allowance', 'income', 'formula', NULL, 0.00, 'MAX(0, (CTC / 12) - (BASIC + HRA + DA + CONV + PF_ER + ESI_ER + GRATUITY))',
    true, false, true, true, true, 50
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_special_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PF_EE', 'Provident Fund (Employee)', 'deduction', 'formula', NULL, 0.00, 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    false, true, false, false, true, 100
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pf_ee_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ESI_EE', 'ESI (Employee)', 'deduction', 'formula', NULL, 0.00, 'IF(GROSS <= 21000, CEIL(0.0075 * GROSS), 0)',
    false, true, false, false, true, 110
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_esi_ee_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PT', 'Professional Tax', 'deduction', 'slab', NULL, 200.00, NULL,
    false, true, false, false, true, 120
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pt_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'TDS', 'Income Tax (TDS)', 'deduction', 'fixed', NULL, 0.00, NULL,
    false, true, false, false, true, 130
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_tds_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'LOP', 'Loss of Pay Deduction', 'deduction', 'attendance_based', NULL, 0.00, NULL,
    false, false, false, false, true, 140
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_lop_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ADVANCE', 'Advance / Loan Recovery', 'deduction', 'fixed', NULL, 0.00, NULL,
    false, false, false, false, true, 150
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_advance_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PF_ER', 'Provident Fund (Employer)', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 200
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pf_er_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ESI_ER', 'ESI (Employer)', 'contribution', 'formula', NULL, 0.00, 'IF(GROSS <= 21000, CEIL(0.0325 * GROSS), 0)',
    false, true, true, false, false, 210
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_esi_er_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'EDLI', 'EDLI (Employer)', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 220
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_edli_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'EPF_ADMIN', 'EPF Admin Charges', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 230
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_admin_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'GRATUITY', 'Gratuity Accrual', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.0481 * BASIC, 2)',
    false, true, true, false, false, 240
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_gratuity_id;

  -- 12.3 Default Salary Structure (+ embedded components JSONB)
  INSERT INTO public.salary_structures (
    organization_id, name, description, is_active, components
  ) VALUES (
    p_org_id,
    'Standard Indian CTC Structure',
    'Standard Indian salary breakdown with PF, ESI, Gratuity and balancing Special Allowance.',
    true,
    '[]'::jsonb
  ) ON CONFLICT (organization_id, name) DO UPDATE SET description = EXCLUDED.description
  RETURNING id INTO v_structure_id;

  IF v_structure_id IS NOT NULL THEN
    UPDATE public.salary_structures
    SET components = jsonb_build_array(
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_basic_id,    'sort_order', 1,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_hra_id,      'sort_order', 2,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_da_id,       'sort_order', 3,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_conv_id,     'sort_order', 4,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_pf_er_id,    'sort_order', 5,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_esi_er_id,   'sort_order', 6,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_edli_id,     'sort_order', 7,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_admin_id,    'sort_order', 8,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_gratuity_id, 'sort_order', 9,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_special_id,  'sort_order', 10, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_pf_ee_id,    'sort_order', 11, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_esi_ee_id,   'sort_order', 12, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_pt_id,       'sort_order', 13, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_tds_id,      'sort_order', 14, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_lop_id,      'sort_order', 15, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_advance_id,  'sort_order', 16, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now)
    )
    WHERE id = v_structure_id
      AND jsonb_array_length(COALESCE(components, '[]'::jsonb)) = 0;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- The Form 16 list for one year: everyone with finalized payroll or a saved
-- certificate. Added up here so the API does not fetch every payslip.
CREATE OR REPLACE FUNCTION public.form16_register(p_organization_id uuid, p_year integer)
RETURNS TABLE (
  employee_id uuid,
  name text,
  employee_code text,
  department text,
  pan_number text,
  months integer,
  gross numeric,
  tds numeric,
  status text,
  issued_at timestamptz
)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  WITH paid AS (
    SELECT pre.employee_id,
           count(*)::integer AS months,
           sum(pre.gross) AS gross,
           sum(COALESCE((
             SELECT sum((line->>'amount')::numeric)
             FROM jsonb_array_elements(
               CASE jsonb_typeof(pre.lines) WHEN 'array' THEN pre.lines ELSE '[]'::jsonb END
             ) AS line
             WHERE line->>'component_code' = 'TDS'
           ), 0)) AS tds
    FROM payroll_runs run
    JOIN payroll_run_employees pre ON pre.run_id = run.id
    WHERE run.organization_id = p_organization_id
      AND run.status IN ('approved', 'locked', 'paid')
      AND pre.status = 'ok'
      AND run.year * 12 + run.month BETWEEN p_year * 12 + 4 AND (p_year + 1) * 12 + 3
    GROUP BY pre.employee_id
  ), certificate AS (
    SELECT c.employee_id, c.status, c.issued_at
    FROM form16_certificates c
    WHERE c.organization_id = p_organization_id AND c.financial_year = p_year
  )
  SELECT u.id, u.name::text, u.employee_id::text, u.department::text, u.pan_number::text,
         COALESCE(paid.months, 0), COALESCE(paid.gross, 0), COALESCE(paid.tds, 0),
         COALESCE(certificate.status, 'not_prepared'), certificate.issued_at
  FROM paid
  FULL JOIN certificate ON certificate.employee_id = paid.employee_id
  JOIN users u ON u.id = COALESCE(paid.employee_id, certificate.employee_id)
  ORDER BY u.name, u.id
$$;

-- Only the server may call these functions
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN (
    'form16_register') LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

COMMIT;
