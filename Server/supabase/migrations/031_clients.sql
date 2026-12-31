-- 031_clients.sql
-- CRM: table clients

BEGIN;

CREATE TABLE IF NOT EXISTS public.clients (
  id uuid NOT NULL,
  role text NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  password_hash text NOT NULL,
  company_name text,
  preferred_city text,
  budget_range text,
  pan_number text,
  gst_number text,
  bank_account_number text,
  bank_ifsc text,
  business_documents text,
  status text DEFAULT 'active',
  is_approved boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  budget numeric,
  city text,
  profile_image text,
  CONSTRAINT clients_pkey PRIMARY KEY (id),
  CONSTRAINT clients_email_key UNIQUE (email),
  CONSTRAINT clients_phone_key UNIQUE (phone),
  CONSTRAINT clients_role_check CHECK (role IN ('owner', 'buyer'))
);

CREATE INDEX IF NOT EXISTS idx_clients_email ON public.clients (email);
CREATE INDEX IF NOT EXISTS idx_clients_phone ON public.clients (phone);
CREATE INDEX IF NOT EXISTS idx_clients_role ON public.clients (role);

COMMIT;
