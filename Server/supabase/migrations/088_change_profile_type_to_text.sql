-- Change profile_type column from ENUM to TEXT to allow any value
-- This allows flexibility for the 'other' role's profile type

DO $$
BEGIN
    -- 1. Alter the column to simple text, dropping the enum constraint
    ALTER TABLE public.users 
    ALTER COLUMN profile_type TYPE text USING profile_type::text;
END $$;
