-- Create holidays table for HRMS
-- Allows organizations and HR to manage holidays visible to all employees

CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  date date NOT NULL,
  description text NULL,
  is_recurring boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure unique holiday dates per organization (one holiday per organization per date)
  UNIQUE(organization_id, date)
);

-- Create indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_holidays_organization_id ON public.holidays(organization_id);
CREATE INDEX IF NOT EXISTS idx_holidays_date ON public.holidays(date);
CREATE INDEX IF NOT EXISTS idx_holidays_organization_date ON public.holidays(organization_id, date);

-- Add comment to table
COMMENT ON TABLE public.holidays IS 'Organization holidays visible to all employees in the leave calendar';

