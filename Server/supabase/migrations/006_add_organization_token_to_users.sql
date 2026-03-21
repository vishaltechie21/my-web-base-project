-- Add organization_token column to users table for website integration
-- This allows each super_admin to have a unique token for website lead submissions

-- Add organization_token column
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS organization_token text NULL UNIQUE;

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_users_organization_token ON public.users(organization_token);

-- Add comment for documentation
COMMENT ON COLUMN public.users.organization_token IS 'Unique token for website lead submissions (super_admin only)';

-- Generate tokens for existing super_admins
DO $$
DECLARE
    super_admin_record RECORD;
    token_value TEXT;
BEGIN
    FOR super_admin_record IN 
        SELECT id, name FROM public.users WHERE role = 'super_admin' AND organization_token IS NULL
    LOOP
        -- Generate a unique token: first 3 chars of name + random string
        token_value := LOWER(SUBSTRING(super_admin_record.name, 1, 3)) || '_' || 
                      SUBSTRING(MD5(RANDOM()::TEXT), 1, 8);
        
        -- Ensure uniqueness
        WHILE EXISTS (SELECT 1 FROM public.users WHERE organization_token = token_value) LOOP
            token_value := LOWER(SUBSTRING(super_admin_record.name, 1, 3)) || '_' || 
                          SUBSTRING(MD5(RANDOM()::TEXT), 1, 8);
        END LOOP;
        
        UPDATE public.users 
        SET organization_token = token_value 
        WHERE id = super_admin_record.id;
        
        RAISE NOTICE 'Generated token for %: %', super_admin_record.name, token_value;
    END LOOP;
END $$;
