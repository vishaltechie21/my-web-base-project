-- RushClick CRM: leads table

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'lead_status') THEN
    CREATE TYPE public.lead_status AS ENUM ('Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  company text NOT NULL,
  salutation text NULL,
  first_name text NULL,
  last_name text NOT NULL,
  title text NULL,
  email text NULL,
  phone text NULL,
  mobile text NULL,
  website text NULL,
  lead_source text NULL,
  status public.lead_status NULL,
  industry text NULL,
  annual_revenue numeric NULL,
  employees integer NULL,
  rating text NULL,
  skype_id text NULL,
  secondary_email text NULL,
  twitter text NULL,
  street text NULL,
  city text NULL,
  state text NULL,
  zip text NULL,
  country text NULL,
  description text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leads_org ON public.leads(organization_id);
CREATE INDEX IF NOT EXISTS idx_leads_owner ON public.leads(owner_id);
CREATE INDEX IF NOT EXISTS idx_leads_status ON public.leads(status);

-- updated_at trigger
DROP TRIGGER IF EXISTS trg_leads_touch_updated_at ON public.leads;
CREATE TRIGGER trg_leads_touch_updated_at
BEFORE UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();


