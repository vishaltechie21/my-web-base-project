import type { CrmUserProfile } from '@shared/types/user'
import { hasTeamVisibility } from './teamVisibility'

/** User is restricted to team HRMS management only (no personal attendance/leaves). */
export function isHrmsTeamOnly(profile: CrmUserProfile | null | undefined): boolean {
  return profile?.hrms_team_only === true
}

/** Exclude team-only users from attendance / leave employee rosters. */
export function shouldExcludeFromHrmsRoster(
  user: Pick<CrmUserProfile, 'hrms_team_only'> | null | undefined
): boolean {
  return user?.hrms_team_only === true
}

export function filterHrmsRosterEmployees<T extends Pick<CrmUserProfile, 'hrms_team_only'>>(
  employees: T[]
): T[] {
  return employees.filter((employee) => !shouldExcludeFromHrmsRoster(employee))
}

/**
 * Whether the user should see personal HRMS self-service (My Attendance, My Leaves, check-in, apply leave).
 */
export function hasPersonalHrmsSelfService(profile: CrmUserProfile | null | undefined): boolean {
  if (!profile || isHrmsTeamOnly(profile)) {
    return false
  }

  const isPersonalRole =
    profile.role === 'agent' ||
    profile.role === 'other' ||
    profile.role === 'hr'

  if (isPersonalRole) {
    return true
  }

  if (profile.role === 'manager' || hasTeamVisibility(profile)) {
    return true
  }

  return false
}

/** Show the team-only HRMS toggle when editing users who can have team HRMS access. */
export function canConfigureHrmsTeamOnly(input: {
  role: CrmUserProfile['role']
  permissions: string[]
}): boolean {
  if (input.role === 'manager') {
    return true
  }
  return (
    input.permissions.includes('approve_leaves') ||
    input.permissions.includes('manage_attendance') ||
    input.permissions.includes('accept_leave_request')
  )
}
