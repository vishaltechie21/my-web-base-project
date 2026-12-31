-- 140_hms_lab_result_history.sql
-- Hospital: table hms_lab_result_history

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_lab_result_history (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  lab_order_id uuid NOT NULL,
  lab_order_item_id uuid,
  action text NOT NULL,
  reason text,
  changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_result_history_pkey PRIMARY KEY (id),
  CONSTRAINT hms_lab_result_history_action_check CHECK (action IN (
    'sample_collected', 'sample_rejected', 'results_saved', 'approved', 'reopened', 'cancelled'
  )),
  CONSTRAINT hms_lab_result_history_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_result_history_lab_order_id_fkey FOREIGN KEY (lab_order_id) REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_result_history_lab_order_item_id_fkey FOREIGN KEY (lab_order_item_id) REFERENCES public.hms_lab_order_items(id) ON DELETE SET NULL,
  CONSTRAINT hms_lab_result_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_result_history_order ON public.hms_lab_result_history (lab_order_id, changed_at DESC);

ALTER TABLE public.hms_lab_result_history ENABLE ROW LEVEL SECURITY;

COMMIT;
