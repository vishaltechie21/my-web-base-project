-- 082_hrms_documents.sql
-- HRMS: table hrms_documents

BEGIN;

CREATE TABLE IF NOT EXISTS public.hrms_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  document_type public.hrms_document_type NOT NULL,
  title text NOT NULL,
  file_path text,
  file_name text NOT NULL,
  file_size bigint NOT NULL,
  mime_type text NOT NULL,
  uploaded_by uuid NOT NULL,
  is_confidential boolean NOT NULL DEFAULT false,
  expiry_date date,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  file_data text,
  CONSTRAINT hrms_documents_pkey PRIMARY KEY (id),
  CONSTRAINT hrms_documents_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT hrms_documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hrms_documents_user_id ON public.hrms_documents (user_id);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_document_type ON public.hrms_documents (document_type);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_user_type ON public.hrms_documents (user_id, document_type);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_uploaded_by ON public.hrms_documents (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_expiry_date ON public.hrms_documents (expiry_date)
  WHERE expiry_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hrms_documents_is_confidential ON public.hrms_documents (is_confidential)
  WHERE is_confidential = true;
CREATE INDEX IF NOT EXISTS idx_hrms_documents_created_at ON public.hrms_documents (created_at DESC);

CREATE OR REPLACE TRIGGER trg_hrms_documents_touch_updated_at BEFORE UPDATE ON public.hrms_documents
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;
