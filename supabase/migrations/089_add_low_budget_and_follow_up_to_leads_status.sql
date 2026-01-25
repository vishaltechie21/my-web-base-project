-- Migration: Add 'Low Budget' and 'Follow Up' to lead status constraint
-- Adds 'Low Budget' and 'Follow Up' to the leads_status_check constraint.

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
  'Follow Up',
  'Low Budget',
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
