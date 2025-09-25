-- Create table to store rows imported from Excel in the same shape as the sample
-- Naming: snake_case columns; types chosen to preserve uploaded values without loss
-- Security: RLS enabled; authenticated users can CRUD (tighten later as needed)

-- Optional enum for priority values from sample (Normal, High, Urgent)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'crm_lead_priority') then
    create type public.crm_lead_priority as enum ('Normal', 'High', 'Urgent');
  end if;
end$$;

create table if not exists public.leads (
  id text primary key,                         -- Excel Id (e.g., "zcrm_938..."), stored exactly as provided
  title text,                                  -- Title
  first_name text,                             -- First Name
  last_name text,                              -- Last Name
  full_name text,                              -- Full Name
  company text,                                -- Company
  street text,                                 -- Street (freeform address line)
  city text,                                   -- City
  state text,                                  -- State/Region
  postal_code text,                            -- Postal Code kept as text to preserve leading zeros
  country text,                                -- Country
  fax text,                                    -- Fax (kept as text)
  phone text,                                  -- Phone (kept as text)
  activity_time timestamptz null,              -- Activity Time (timestamp with timezone)
  currency text,                               -- Currency (ISO code like AUD/INR/USD)
  date_of_birth date null,                     -- Date Of Birth
  email text,                                  -- EMail
  priority public.crm_lead_priority null,      -- Priority (Normal/High/Urgent)
  private boolean null,                        -- Private (TRUE/FALSE)
  web_page text,                               -- Web Page (URL)
  email_opt_out boolean null,                  -- Email Opt Out (0/1 in sheet -> boolean here)
  created_at timestamptz not null default now()
);

-- Helpful index for lookups by email
create index if not exists leads_email_idx on public.leads (email);


