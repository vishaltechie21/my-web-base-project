-- Add form_data column to leads table
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS form_data jsonb DEFAULT '{}'::jsonb;

-- Add comment to explain the field
COMMENT ON COLUMN public.leads.form_data IS 'Generic JSON field to store all form submission data (especially for Meta/Google Ads)';

-- Create index for better performance (optional, but good for JSONB if we query it)
CREATE INDEX IF NOT EXISTS leads_form_data_idx ON public.leads USING gin (form_data);
