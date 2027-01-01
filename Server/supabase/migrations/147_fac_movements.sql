-- 147_fac_movements.sql
-- Factory: table fac_movements

BEGIN;

CREATE TABLE IF NOT EXISTS public.fac_movements (
  id bigint GENERATED ALWAYS AS IDENTITY,
  organization_id uuid NOT NULL,
  document_id uuid NOT NULL,
  moved_on date NOT NULL,
  item_id uuid NOT NULL,
  size text NOT NULL DEFAULT '',
  lot text NOT NULL DEFAULT '',
  place_id uuid NOT NULL,
  qty numeric(14,3) NOT NULL,
  value numeric(16,2) NOT NULL DEFAULT 0,
  worker_id uuid,
  pay_amount numeric(12,2) NOT NULL DEFAULT 0,
  reason text,
  reverses_id bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fac_movements_pkey PRIMARY KEY (id),
  CONSTRAINT fac_movements_reverses_id_key UNIQUE (reverses_id),
  CONSTRAINT fac_movements_qty_check CHECK (qty <> 0),
  CONSTRAINT fac_movements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT fac_movements_reverses_id_fkey FOREIGN KEY (reverses_id) REFERENCES public.fac_movements(id),
  CONSTRAINT fac_movements_organization_id_document_id_fkey FOREIGN KEY (organization_id, document_id) REFERENCES public.fac_documents(organization_id, id),
  CONSTRAINT fac_movements_organization_id_item_id_fkey FOREIGN KEY (organization_id, item_id) REFERENCES public.fac_masters(organization_id, id),
  CONSTRAINT fac_movements_organization_id_place_id_fkey FOREIGN KEY (organization_id, place_id) REFERENCES public.fac_masters(organization_id, id),
  CONSTRAINT fac_movements_organization_id_worker_id_fkey FOREIGN KEY (organization_id, worker_id) REFERENCES public.fac_masters(organization_id, id)
);

CREATE INDEX IF NOT EXISTS idx_fac_movements_document ON public.fac_movements (document_id);
CREATE INDEX IF NOT EXISTS idx_fac_movements_item ON public.fac_movements (organization_id, item_id, moved_on DESC);
CREATE INDEX IF NOT EXISTS idx_fac_movements_date ON public.fac_movements (organization_id, moved_on DESC);
CREATE INDEX IF NOT EXISTS idx_fac_movements_worker ON public.fac_movements (organization_id, worker_id, moved_on)
  WHERE worker_id IS NOT NULL;

ALTER TABLE public.fac_movements ENABLE ROW LEVEL SECURITY;

COMMIT;
