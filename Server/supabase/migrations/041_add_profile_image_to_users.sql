-- Adds optional base64 avatar storage for CRM users while keeping existing data intact
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS profile_image text;

COMMENT ON COLUMN public.users.profile_image
IS 'Optional base64-encoded profile image (data URL; recommended max size ~2MB).';

