-- Drop any existing columns first to avoid conflicts
DO $$ 
BEGIN
    ALTER TABLE leads DROP COLUMN IF EXISTS salutation;
    ALTER TABLE leads DROP COLUMN IF EXISTS lead_source;
    ALTER TABLE leads DROP COLUMN IF EXISTS status;
    ALTER TABLE leads DROP COLUMN IF EXISTS industry;
    ALTER TABLE leads DROP COLUMN IF EXISTS skype_id;
    ALTER TABLE leads DROP COLUMN IF EXISTS secondary_email;
    ALTER TABLE leads DROP COLUMN IF EXISTS twitter;
    ALTER TABLE leads DROP COLUMN IF EXISTS mobile;
    ALTER TABLE leads DROP COLUMN IF EXISTS website;
    
    -- Drop the constraint if it exists
    ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_status_check;
EXCEPTION
    WHEN undefined_column THEN 
        NULL;
    WHEN undefined_object THEN 
        NULL;
END $$;

-- Add new columns to leads table
ALTER TABLE leads
ADD COLUMN salutation text,
ADD COLUMN lead_source text,
ADD COLUMN status text DEFAULT 'Not Contacted',
ADD COLUMN industry text,
ADD COLUMN skype_id text,
ADD COLUMN secondary_email text,
ADD COLUMN twitter text,
ADD COLUMN mobile text,
ADD COLUMN website text;

-- Add constraint for status values
ALTER TABLE leads
ADD CONSTRAINT leads_status_check 
CHECK (status IN ('Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead'));
