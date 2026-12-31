-- Migration: Add pending value to public.crm_user_status enum type
-- Action: modify_enum public.crm_user_status

ALTER TYPE public.crm_user_status ADD VALUE IF NOT EXISTS 'pending';
ALTER TYPE public.crm_user_status ADD VALUE IF NOT EXISTS 'active';