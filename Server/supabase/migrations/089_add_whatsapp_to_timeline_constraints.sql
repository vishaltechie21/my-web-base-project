-- Add whatsapp to the allowed event types and subtypes in timeline_events
-- This allows proper categorization of WhatsApp messages in the timeline

-- First, drop the old constraints
ALTER TABLE IF EXISTS public.timeline_events DROP CONSTRAINT IF EXISTS timeline_events_event_type_check;
ALTER TABLE IF EXISTS public.timeline_events DROP CONSTRAINT IF EXISTS timeline_events_event_subtype_check;

-- Add new constraints with 'whatsapp' included
ALTER TABLE public.timeline_events 
ADD CONSTRAINT timeline_events_event_type_check 
CHECK (event_type IN ('call', 'email', 'meeting', 'status_change', 'task', 'document', 'assignment', 'whatsapp'));

ALTER TABLE public.timeline_events 
ADD CONSTRAINT timeline_events_event_subtype_check 
CHECK (event_subtype IN ('inbound_call', 'outbound_call', 'email_sent', 'email_received', 'meeting_scheduled', 'meeting_completed', 'status_updated', 'task_created', 'task_completed', 'document_uploaded', 'lead_assigned', 'lead_reassigned', 'whatsapp_sent', 'whatsapp_received'));

-- Update any existing WhatsApp events that were incorrectly labeled as 'email'
-- (Optional, but good for data integrity if they were already using it)
-- UPDATE public.timeline_events 
-- SET event_type = 'whatsapp', 
--     event_subtype = CASE WHEN event_subtype = 'email_received' THEN 'whatsapp_received' ELSE 'whatsapp_sent' END
-- WHERE metadata->>'platform' = 'whatsapp';
