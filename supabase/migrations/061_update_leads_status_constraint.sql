-- Migration: Expand allowed lead statuses
-- This migration updates the leads_status_check constraint so that
-- all UI-configured lead statuses are accepted by the database.

-- Drop existing constraint if present
ALTER TABLE public.leads
DROP CONSTRAINT IF EXISTS leads_status_check;

-- Recreate constraint with expanded status list
ALTER TABLE public.leads
ADD CONSTRAINT leads_status_check
CHECK (status IN (
  'Not Contacted',
  'Contacted',
  'Attempted to Contact',
  'No Response',
  'Wrong Number',
  'Callback Requested',
  'Unqualified',
  'Cold Lead',
  'Warm Lead',
  'Hot Lead',
  'Pending Review',
  'Interested',
  'Not Interested',
  'Follow Up Required',
  'On Hold',
  'Meeting Scheduled',
  'Meeting Completed',
  'Proposal Sent',
  'Requires Approval',
  'Converted',
  'Rejected',
  'Junk Lead',
  'Do Not Contact'
));

