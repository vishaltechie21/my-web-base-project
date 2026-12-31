-- Migration: Add missing values to public.crm_role enum type
-- Action: modify_enum public.crm_role

ALTER TYPE public.crm_role ADD VALUE IF NOT EXISTS 'organization';
ALTER TYPE public.crm_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.crm_role ADD VALUE IF NOT EXISTS 'agent';
ALTER TYPE public.crm_role ADD VALUE IF NOT EXISTS 'hr';
ALTER TYPE public.crm_role ADD VALUE IF NOT EXISTS 'channel_partner';
ALTER TYPE public.crm_role ADD VALUE IF NOT EXISTS 'independent_agent';
