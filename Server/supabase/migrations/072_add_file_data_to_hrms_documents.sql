-- Add file_data column to hrms_documents table for base64 storage
-- This allows storing documents directly in the database instead of Supabase Storage

-- Add file_data column (text type to store base64 encoded files)
ALTER TABLE public.hrms_documents 
ADD COLUMN IF NOT EXISTS file_data text NULL;

-- Make file_path nullable since we can now store data directly
ALTER TABLE public.hrms_documents 
ALTER COLUMN file_path DROP NOT NULL;

-- Add comment
COMMENT ON COLUMN public.hrms_documents.file_data IS 'Base64 encoded file data (for images and PDFs stored directly in database)';
COMMENT ON COLUMN public.hrms_documents.file_path IS 'Supabase Storage path (optional if file_data is used)';

