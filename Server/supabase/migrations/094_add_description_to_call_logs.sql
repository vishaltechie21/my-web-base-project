-- Migration to add description to call_logs
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS description text;

COMMENT ON COLUMN public.call_logs.description IS 'Detailed description or notes for the call';

-- for the feedback of the call recording 
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS rating integer;
COMMENT ON COLUMN public.call_logs.rating IS 'Call quality rating (1-5 stars)';


-- // for leads
ALTER TABLE leads ADD COLUMN IF NOT EXISTS purpose_of_buying text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS interested_in_location text;
