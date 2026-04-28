create table public.clients (
  id uuid not null,
  role text not null,
  full_name text not null,
  email text not null,
  phone text not null,
  password_hash text not null,
  company_name text null,
  preferred_city text null,
  budget_range text null,
  pan_number text null,
  gst_number text null,
  bank_account_number text null,
  bank_ifsc text null,
  business_documents text null,
  status text null default 'active'::text,
  is_approved boolean null default false,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  budget numeric null,
  city text null,
  profile_image text null,
  constraint clients_pkey primary key (id),
  constraint clients_email_key unique (email),
  constraint clients_phone_key unique (phone),
  constraint clients_role_check check (
    (role = any (array['owner'::text, 'buyer'::text]))
  )
) TABLESPACE pg_default;

create index IF not exists idx_clients_email on public.clients using btree (email) TABLESPACE pg_default;

create index IF not exists idx_clients_phone on public.clients using btree (phone) TABLESPACE pg_default;

create index IF not exists idx_clients_role on public.clients using btree (role) TABLESPACE pg_default;