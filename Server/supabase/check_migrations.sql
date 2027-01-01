-- Which migration files has this database not seen yet? Only reads, changes nothing.
-- Paste it into the Supabase SQL editor. Run the files marked MISSING from the
-- folder migrations_old, from top to bottom. A new database uses the folder migrations instead, see README.md.
-- Each file is known by one thing that only it creates. Files 091 to 093 are left out: 096 replaces them.
WITH marks(file, kind, name, col) AS (VALUES
  ('090_subscription_v2_schema.sql', 'table', 'subscription_catalog', NULL),
  ('094_add_user_payroll_fields.sql', 'column', 'users', 'date_of_exit'),
  ('095_accounts_module_core_schema.sql', 'table', 'acc_vouchers', NULL),
  ('096_consolidate_payroll_schema.sql', 'column', 'payroll_settings', 'payslip_templates'),
  ('097_hospital_module_core_schema.sql', 'table', 'hms_appointments', NULL),
  ('098_hospital_inventory_stock_rollup.sql', 'column', 'hms_inventory_items', 'is_low_stock'),
  ('099_accounts_cross_module_links.sql', 'column', 'acc_vouchers', 'source_module'),
  ('100_performance_indexes.sql', 'table', 'idx_leads_org_created', NULL),
  ('101_print_formats.sql', 'table', 'print_formats', NULL),
  ('102_form16.sql', 'function', 'form16_register', NULL),
  ('103_hospital_pharmacy_counter.sql', 'column', 'hms_inventory_items', 'rack_location'),
  ('104_hospital_lab_reports.sql', 'column', 'hms_lab_orders', 'report_token'),
  ('105_vishray_lab_simple_updates.sql', 'column', 'hms_lab_orders', 'sample_status'),
  ('106_hrms_asset_management.sql', 'table', 'hrms_asset_activities', NULL),
  ('107_factory_core.sql', 'table', 'fac_masters', NULL),
  ('108_factory_reads.sql', 'function', 'fn_fac_on_order', NULL),
  ('109_factory_production.sql', 'function', 'fn_fac_save_style', NULL),
  ('110_factory_job_work.sql', 'function', 'fn_fac_work_order_away', NULL),
  ('111_factory_wages.sql', 'function', 'fn_fac_close_wages', NULL),
  ('112_factory_dispatch.sql', 'function', 'fn_fac_post_bill', NULL),
  ('113_factory_reports.sql', 'function', 'fn_fac_costs', NULL),
  ('114_hrms_departments_by_company.sql', 'column', 'departments', 'organization_id'),
  ('115_crm_deal_stages.sql', 'function', 'fn_crm_check_deal_stage', NULL),
  ('20260712090000_database_studio.sql', 'table', 'database_studio_audit_logs', NULL),
  ('20261115_portal_settings.sql', 'table', 'portal_settings', NULL)
)
SELECT file, CASE WHEN CASE kind
    WHEN 'table' THEN to_regclass('public.' || name) IS NOT NULL
    WHEN 'function' THEN EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = name)
    ELSE EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = name AND column_name = col)
  END THEN 'done' ELSE 'MISSING' END AS status
FROM marks ORDER BY file;
