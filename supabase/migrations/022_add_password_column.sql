-- Add password_hash column to users table and remove passwords table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS password_hash text;

-- Drop the separate passwords table if it exists
DROP TABLE IF EXISTS public.passwords CASCADE;
