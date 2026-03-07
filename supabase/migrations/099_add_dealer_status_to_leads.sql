-- Step 1: Sanitize data - Reset any status values that don't match our allowed list to 'Not Contacted'
-- This prevents the 'violated by some row' error during the migration
UPDATE public.leads
SET status = 'Not Contacted'
WHERE status NOT IN (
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
  'Lost Lead'
) AND status IS NOT NULL;

-- Step 2: Drop existing constraint
ALTER TABLE public.leads
DROP CONSTRAINT IF EXISTS leads_status_check;

-- Step 3: Recreate constraint including new statuses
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
  'Lost Lead'
));
