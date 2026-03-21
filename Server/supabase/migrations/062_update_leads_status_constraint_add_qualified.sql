-- Migration: include legacy statuses required by application logic
-- Adds 'Qualified' and 'Lost Lead' back into the leads_status_check constraint.

-- Drop existing constraint
ALTER TABLE public.leads
DROP CONSTRAINT IF EXISTS leads_status_check;

-- Recreate constraint including newly required statuses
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
  'Do Not Contact',
  'Qualified',
  'Lost Lead'
));

