-- 129_hms_lab_order_items.sql
-- Hospital: table hms_lab_order_items

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_lab_order_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  lab_order_id uuid NOT NULL,
  lab_test_id uuid,
  line_no integer NOT NULL DEFAULT 1,
  test_name text NOT NULL,
  price numeric(12,2) NOT NULL DEFAULT 0.00,
  status public.hms_lab_order_status NOT NULL DEFAULT 'ordered',
  result_value text,
  result_unit text,
  reference_range text,
  is_abnormal boolean,
  result_notes text,
  resulted_at timestamptz,
  resulted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  package_name text,
  sample_type text,
  method text,
  CONSTRAINT hms_lab_order_items_pkey PRIMARY KEY (id),
  CONSTRAINT hms_lab_order_items_seq_key UNIQUE (lab_order_id, line_no),
  CONSTRAINT hms_lab_order_items_price_check CHECK (price >= 0),
  CONSTRAINT hms_lab_order_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_order_items_lab_order_id_fkey FOREIGN KEY (lab_order_id) REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_order_items_lab_test_id_fkey FOREIGN KEY (lab_test_id) REFERENCES public.hms_lab_tests(id) ON DELETE SET NULL,
  CONSTRAINT hms_lab_order_items_resulted_by_fkey FOREIGN KEY (resulted_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_order_items_order ON public.hms_lab_order_items (lab_order_id);
CREATE INDEX IF NOT EXISTS idx_hms_lab_order_items_abnormal ON public.hms_lab_order_items (organization_id, is_abnormal)
  WHERE is_abnormal = true;

CREATE OR REPLACE TRIGGER trg_hms_lab_order_items_touch_updated_at BEFORE UPDATE ON public.hms_lab_order_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_lab_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_lab_order_items_org_policy" ON public.hms_lab_order_items;
CREATE POLICY "hms_lab_order_items_org_policy" ON public.hms_lab_order_items FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;
