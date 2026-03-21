
-- Migration: Add 'Location Issue' to allowed lead statuses
-- This migration updates the leads_status_check constraint to include 'Location Issue'

-- Step 1: Drop existing constraint
ALTER TABLE public.leads
DROP CONSTRAINT IF EXISTS leads_status_check;

-- Step 2: Recreate constraint including 'Location Issue'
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
  'Low Budget',
  'Dealer',
  'Associate Disposition',
  'Pending Review',
  'Interested',
  'Not Interested',
  'Follow Up Required',
  'Follow Up',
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
  'Lost Lead',
  'Location Issue'
));
