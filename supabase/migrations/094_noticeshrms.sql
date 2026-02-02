-- Create notices table for HRMS announcements
CREATE TABLE IF NOT EXISTS public.notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_notices_organization_id ON public.notices(organization_id);
CREATE INDEX IF NOT EXISTS idx_notices_is_active ON public.notices(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_notices_created_at ON public.notices(created_at DESC);


-- Add comments
COMMENT ON TABLE public.notices IS 'Company notices and announcements managed by HR or Organization';
