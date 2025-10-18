-- Detach public.users.id from auth.users(id) to allow application-managed identities
-- and enable creating Super Admin / Sub Admin / User rows directly.

-- Ensure pgcrypto for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Drop foreign key to auth.users
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_id_fkey;

-- Ensure id has a default so inserts without explicit id still work
ALTER TABLE public.users
  ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Optional: re-validate existing data (no-op if already valid)
-- SELECT 1;


