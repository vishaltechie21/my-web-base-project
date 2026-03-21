-- Add unique constraint to phone_number column in whatsapp_data table
-- This allows upsert operations using ON CONFLICT (phone_number)

ALTER TABLE public.whatsapp_data 
ADD CONSTRAINT whatsapp_data_phone_number_unique UNIQUE (phone_number);
