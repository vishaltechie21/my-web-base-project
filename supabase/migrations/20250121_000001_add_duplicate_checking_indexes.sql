-- Add indexes for efficient duplicate lead checking
-- This migration adds indexes to optimize duplicate checking queries

-- Index for email-based duplicate checking (case-insensitive)
CREATE INDEX IF NOT EXISTS idx_leads_email_lower ON public.leads (LOWER(email)) WHERE email IS NOT NULL;

-- Index for phone-based duplicate checking
CREATE INDEX IF NOT EXISTS idx_leads_phone ON public.leads (phone) WHERE phone IS NOT NULL;

-- Index for mobile-based duplicate checking
CREATE INDEX IF NOT EXISTS idx_leads_mobile ON public.leads (mobile) WHERE mobile IS NOT NULL;

-- Composite index for organization + email duplicate checking
CREATE INDEX IF NOT EXISTS idx_leads_org_email ON public.leads (organization_id, LOWER(email)) 
WHERE organization_id IS NOT NULL AND email IS NOT NULL;

-- Composite index for organization + phone duplicate checking
CREATE INDEX IF NOT EXISTS idx_leads_org_phone ON public.leads (organization_id, phone) 
WHERE organization_id IS NOT NULL AND phone IS NOT NULL;

-- Composite index for organization + mobile duplicate checking
CREATE INDEX IF NOT EXISTS idx_leads_org_mobile ON public.leads (organization_id, mobile) 
WHERE organization_id IS NOT NULL AND mobile IS NOT NULL;

-- Index for created_at ordering (used in duplicate checking queries)
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads (created_at DESC);

-- Add comments for documentation
COMMENT ON INDEX idx_leads_email_lower IS 'Index for case-insensitive email duplicate checking';
COMMENT ON INDEX idx_leads_phone IS 'Index for phone number duplicate checking';
COMMENT ON INDEX idx_leads_mobile IS 'Index for mobile number duplicate checking';
COMMENT ON INDEX idx_leads_org_email IS 'Composite index for organization-specific email duplicate checking';
COMMENT ON INDEX idx_leads_org_phone IS 'Composite index for organization-specific phone duplicate checking';
COMMENT ON INDEX idx_leads_org_mobile IS 'Composite index for organization-specific mobile duplicate checking';
COMMENT ON INDEX idx_leads_created_at IS 'Index for ordering leads by creation date in duplicate checking';
