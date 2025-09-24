-- Create passwords table to store hashed passwords for CRM users
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.passwords (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.fn_passwords_touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_passwords_touch_updated_at ON public.passwords;
CREATE TRIGGER trg_passwords_touch_updated_at
BEFORE UPDATE ON public.passwords
FOR EACH ROW EXECUTE FUNCTION public.fn_passwords_touch_updated_at();


