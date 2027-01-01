-- 146_fac_masters.sql
-- Factory: table fac_masters

BEGIN;

SET LOCAL search_path = public, extensions;

CREATE TABLE IF NOT EXISTS public.fac_masters (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  kind text NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  unit text,
  reorder_level numeric(14,3) NOT NULL DEFAULT 0,
  parent_id uuid,
  party_ledger_id uuid,
  user_id uuid,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fac_masters_pkey PRIMARY KEY (id),
  CONSTRAINT fac_masters_organization_id_kind_code_key UNIQUE (organization_id, kind, code),
  CONSTRAINT fac_masters_organization_id_id_key UNIQUE (organization_id, id),
  CONSTRAINT fac_masters_kind_check CHECK (kind ~ '^[a-z][a-z_]{1,30}$'),
  CONSTRAINT fac_masters_reorder_level_check CHECK (reorder_level >= 0),
  CONSTRAINT fac_masters_data_check CHECK (jsonb_typeof(data) = 'object'),
  CONSTRAINT fac_masters_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT fac_masters_party_ledger_id_fkey FOREIGN KEY (party_ledger_id) REFERENCES public.acc_ledgers(id),
  CONSTRAINT fac_masters_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT fac_masters_organization_id_parent_id_fkey FOREIGN KEY (organization_id, parent_id) REFERENCES public.fac_masters(organization_id, id)
);

CREATE INDEX IF NOT EXISTS idx_fac_masters_list ON public.fac_masters (organization_id, kind, name)
  WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_fac_masters_name ON public.fac_masters USING gin (name gin_trgm_ops);

ALTER TABLE public.fac_masters ENABLE ROW LEVEL SECURITY;

COMMIT;
