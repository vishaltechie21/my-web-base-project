-- 049_quotations.sql
-- CRM: table quotations

BEGIN;

CREATE TABLE IF NOT EXISTS public.quotations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lead_id text NOT NULL,
  project_id uuid NOT NULL,
  quotation_number text,
  quotation_date date NOT NULL DEFAULT CURRENT_DATE,
  expiry_date date,
  total_amount numeric(15,2) NOT NULL,
  notes text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT quotations_pkey PRIMARY KEY (id),
  CONSTRAINT quotations_quotation_number_key UNIQUE (quotation_number),
  CONSTRAINT quotations_total_amount_check CHECK (total_amount >= 0),
  CONSTRAINT quotations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT quotations_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE,
  CONSTRAINT quotations_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_quotations_lead_id ON public.quotations (lead_id);
CREATE INDEX IF NOT EXISTS idx_quotations_project_id ON public.quotations (project_id);
CREATE INDEX IF NOT EXISTS idx_quotations_date ON public.quotations (quotation_date DESC);
CREATE INDEX IF NOT EXISTS idx_quotations_number ON public.quotations (quotation_number)
  WHERE quotation_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_quotations_created_by ON public.quotations (created_by);

COMMIT;
