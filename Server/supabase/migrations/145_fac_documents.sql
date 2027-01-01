-- 145_fac_documents.sql
-- Factory: table fac_documents

BEGIN;

CREATE TABLE IF NOT EXISTS public.fac_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  kind text NOT NULL,
  doc_no text NOT NULL,
  doc_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  status text NOT NULL DEFAULT 'open',
  progress numeric(5,1) NOT NULL DEFAULT 0,
  party_ledger_id uuid,
  parent_id uuid,
  voucher_id uuid,
  total_qty numeric(14,3) NOT NULL DEFAULT 0,
  total_amount numeric(16,2) NOT NULL DEFAULT 0,
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  request_key uuid NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fac_documents_pkey PRIMARY KEY (id),
  CONSTRAINT fac_documents_organization_id_kind_doc_no_key UNIQUE (organization_id, kind, doc_no),
  CONSTRAINT fac_documents_organization_id_request_key_key UNIQUE (organization_id, request_key),
  CONSTRAINT fac_documents_organization_id_id_key UNIQUE (organization_id, id),
  CONSTRAINT fac_documents_kind_check CHECK (kind ~ '^[a-z][a-z_]{1,30}$'),
  CONSTRAINT fac_documents_status_check CHECK (status IN ('draft', 'open', 'done', 'cancelled')),
  CONSTRAINT fac_documents_lines_check CHECK (jsonb_typeof(lines) = 'array'),
  CONSTRAINT fac_documents_data_check CHECK (jsonb_typeof(data) = 'object'),
  CONSTRAINT fac_documents_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT fac_documents_party_ledger_id_fkey FOREIGN KEY (party_ledger_id) REFERENCES public.acc_ledgers(id),
  CONSTRAINT fac_documents_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES public.acc_vouchers(id),
  CONSTRAINT fac_documents_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT fac_documents_organization_id_parent_id_fkey FOREIGN KEY (organization_id, parent_id) REFERENCES public.fac_documents(organization_id, id)
);

CREATE INDEX IF NOT EXISTS idx_fac_documents_list ON public.fac_documents (organization_id, kind, doc_date DESC, id);
CREATE INDEX IF NOT EXISTS idx_fac_documents_open ON public.fac_documents (organization_id, kind, due_date)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_fac_documents_party ON public.fac_documents (organization_id, party_ledger_id)
  WHERE party_ledger_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fac_documents_parent ON public.fac_documents (parent_id)
  WHERE parent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fac_documents_recent ON public.fac_documents (organization_id, created_at DESC);

ALTER TABLE public.fac_documents ENABLE ROW LEVEL SECURITY;

COMMIT;
