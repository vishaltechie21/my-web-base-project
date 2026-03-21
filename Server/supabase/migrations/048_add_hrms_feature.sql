-- Add HRMS feature to the system
-- Note: Features are stored as text[] in users.features column

COMMENT ON COLUMN public.users.features IS 'Array of enabled features. Available features include: leads, deals, calling, tasks, integrations, analytics, team_management, assignment_rules, inventory_management, hrms';

