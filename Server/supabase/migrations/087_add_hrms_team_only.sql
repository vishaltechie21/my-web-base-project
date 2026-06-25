-- Team-only HRMS: managers/supervisors manage team attendance & leaves
-- without personal self-service or roster presence.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS hrms_team_only boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.users.hrms_team_only IS
  'When true, user has team HRMS management only (no My Attendance/My Leaves, excluded from attendance & leave rosters).';

CREATE INDEX IF NOT EXISTS idx_users_hrms_team_only
  ON public.users (organization_id, hrms_team_only)
  WHERE hrms_team_only = true;
