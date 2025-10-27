-- Migration: Create Websites Table for Lead Source Configuration
-- This migration creates a table to store website URL configurations with rule assignments
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- 1. Create Websites Table
CREATE TABLE IF NOT EXISTS public.websites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  website_name text NOT NULL,
  website_url text NOT NULL,
  organization_token text NOT NULL, -- Used for incoming lead matching
  rule_id uuid REFERENCES public.assignment_rules(id) ON DELETE SET NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  UNIQUE(organization_id, website_url) -- Prevent duplicate URLs per organization
);

-- 2. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_websites_organization_id ON public.websites(organization_id);
CREATE INDEX IF NOT EXISTS idx_websites_organization_token ON public.websites(organization_token);
CREATE INDEX IF NOT EXISTS idx_websites_website_url ON public.websites(website_url);
CREATE INDEX IF NOT EXISTS idx_websites_rule_id ON public.websites(rule_id);
CREATE INDEX IF NOT EXISTS idx_websites_is_active ON public.websites(is_active);

-- 3. Add helpful comments for documentation
COMMENT ON TABLE public.websites IS 'Website URL configurations with assignment rule mappings for automatic lead routing';
COMMENT ON COLUMN public.websites.organization_id IS 'Reference to the organization that owns this website configuration';
COMMENT ON COLUMN public.websites.website_name IS 'Display name for this website source';
COMMENT ON COLUMN public.websites.website_url IS 'Full URL or path (e.g., xyz.com/contact-us) where leads originate from';
COMMENT ON COLUMN public.websites.organization_token IS 'Organization token used to match incoming leads to this website config';
COMMENT ON COLUMN public.websites.rule_id IS 'Assignment rule linked to this website - leads from this URL will be assigned using this rule';
COMMENT ON COLUMN public.websites.is_active IS 'Whether this website configuration is currently active';
COMMENT ON COLUMN public.websites.id IS 'Unique identifier for this website configuration';
COMMENT ON COLUMN public.websites.created_at IS 'Timestamp when this website configuration was created';
COMMENT ON COLUMN public.websites.updated_at IS 'Timestamp when this website configuration was last modified - updated by application layer';
