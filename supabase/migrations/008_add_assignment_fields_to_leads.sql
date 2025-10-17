-- Add assigned_to and organization_id columns to leads table
-- This migration adds the necessary columns for lead assignment functionality

-- Add assigned_to column to track which user/sub-admin the lead is assigned to
ALTER TABLE public.leads 
ADD COLUMN IF NOT EXISTS assigned_to uuid NULL REFERENCES public.users(id) ON DELETE SET NULL;

-- Add organization_id column to track which organization the lead belongs to
ALTER TABLE public.leads 
ADD COLUMN IF NOT EXISTS organization_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON public.leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_organization_id ON public.leads(organization_id);

-- Add comments for documentation
COMMENT ON COLUMN public.leads.assigned_to IS 'User or sub-admin assigned to this lead';
COMMENT ON COLUMN public.leads.organization_id IS 'Organization this lead belongs to';
