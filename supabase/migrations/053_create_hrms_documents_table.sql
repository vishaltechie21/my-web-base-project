-- Create HRMS documents table for secure document storage
-- Documents are stored in Supabase Storage, this table tracks metadata

-- 1) Create document_type enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'hrms_document_type') THEN
    CREATE TYPE public.hrms_document_type AS ENUM (
      'offer_letter',
      'id_proof',
      'address_proof',
      'experience_certificate',
      'salary_slip',
      'policy',
      'other'
    );
  END IF;
END $$;

-- 2) Create hrms_documents table
CREATE TABLE IF NOT EXISTS public.hrms_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  document_type public.hrms_document_type NOT NULL,
  title text NOT NULL,
  file_path text NOT NULL,
  file_name text NOT NULL,
  file_size bigint NOT NULL,
  mime_type text NOT NULL,
  uploaded_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  is_confidential boolean NOT NULL DEFAULT false,
  expiry_date date NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Create indexes
CREATE INDEX IF NOT EXISTS idx_hrms_documents_user_id ON public.hrms_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_document_type ON public.hrms_documents(document_type);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_user_type ON public.hrms_documents(user_id, document_type);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_uploaded_by ON public.hrms_documents(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_hrms_documents_expiry_date ON public.hrms_documents(expiry_date) WHERE expiry_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hrms_documents_is_confidential ON public.hrms_documents(is_confidential) WHERE is_confidential = true;
CREATE INDEX IF NOT EXISTS idx_hrms_documents_created_at ON public.hrms_documents(created_at DESC);

-- 4) Create updated_at trigger
DROP TRIGGER IF EXISTS trg_hrms_documents_touch_updated_at ON public.hrms_documents;
CREATE TRIGGER trg_hrms_documents_touch_updated_at
BEFORE UPDATE ON public.hrms_documents
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 5) Add comments
COMMENT ON TABLE public.hrms_documents IS 'HRMS document metadata - files stored in Supabase Storage';
COMMENT ON COLUMN public.hrms_documents.file_path IS 'Supabase Storage path to the document file';
COMMENT ON COLUMN public.hrms_documents.file_name IS 'Original file name';
COMMENT ON COLUMN public.hrms_documents.file_size IS 'File size in bytes';
COMMENT ON COLUMN public.hrms_documents.mime_type IS 'MIME type of the document';
COMMENT ON COLUMN public.hrms_documents.is_confidential IS 'Whether document is confidential (restricted access)';
COMMENT ON COLUMN public.hrms_documents.expiry_date IS 'Expiry date for contracts, IDs, etc. (used for renewal reminders)';
COMMENT ON COLUMN public.hrms_documents.metadata IS 'Additional document metadata in JSON format';

