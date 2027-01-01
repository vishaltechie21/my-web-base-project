-- 101: print formats, and the Hospital-only subscription plan.
-- Safe to run more than once.

-- One row per organization and document. The `default` row is the letterhead
-- every document starts from; a document's own row holds only what differs.
CREATE TABLE IF NOT EXISTS public.print_formats (
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  document_key text NOT NULL,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, document_key)
);

-- Read and written only by the API, which uses the service role. With row level
-- security on and no policy, the browser's own key cannot touch it.
ALTER TABLE public.print_formats ENABLE ROW LEVEL SECURITY;

-- The hospital add-on and a plan that holds nothing else, for organizations
-- that may use only the Hospital module.
INSERT INTO public.subscription_catalog (item_type, key, name, description, price, icon, category, is_active)
SELECT 'addon', 'hospital', 'Hospital Management',
       'Patients, appointments, admissions, laboratory, pharmacy and hospital billing.',
       0, 'fas fa-house-medical', 'crm', true
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.subscription_catalog (item_type, key, name, description, price, included_modules, max_users, display_order, is_active)
SELECT 'plan', 'hospital-only', 'Hospital Only',
       'Hospital module only: patients, appointments, admissions, laboratory, pharmacy and billing.',
       0, ARRAY['hospital']::text[], 0, 40, true
ON CONFLICT (key) DO NOTHING;
