-- Step 1: Add new enum values only
-- This migration adds the new role values to the enum type

ALTER TYPE public.crm_role ADD VALUE 'organization';
ALTER TYPE public.crm_role ADD VALUE 'manager';
ALTER TYPE public.crm_role ADD VALUE 'agent';

