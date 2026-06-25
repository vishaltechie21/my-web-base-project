-- Migration: Create calling_platforms table for multi-tenant integrations
-- Action: create_table public.calling_platforms
-- Sequential Number: 109

CREATE TABLE IF NOT EXISTS public.calling_platforms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    platform_name TEXT NOT NULL,
    provider TEXT NOT NULL, -- e.g. 'ivrwale'
    api_token TEXT,
    did_number TEXT,
    virtual_number TEXT,
    webhook_url TEXT,
    webhook_secret TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Indexing for lookup performance in webhook resolution and query routing
CREATE INDEX IF NOT EXISTS idx_calling_platforms_webhook_secret ON public.calling_platforms(webhook_secret);
CREATE INDEX IF NOT EXISTS idx_calling_platforms_organization_id ON public.calling_platforms(organization_id);
CREATE INDEX IF NOT EXISTS idx_calling_platforms_provider ON public.calling_platforms(provider);
