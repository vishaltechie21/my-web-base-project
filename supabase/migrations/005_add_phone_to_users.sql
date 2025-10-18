-- Add phone column to users table for Tata Tele integration
-- This migration adds a phone column to store agent phone numbers for outbound calls

-- Add phone column to users table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS phone text;

-- Add comment to explain the column
COMMENT ON COLUMN public.users.phone IS 'Phone number for Tata Tele outbound calls';

-- Add index for phone column for better performance
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone);