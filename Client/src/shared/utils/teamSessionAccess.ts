import type { CrmUserProfile, OrganizationPermission } from '@shared/types/user';

export function canViewTeamSessions(
  profile: CrmUserProfile | null | undefined,
  hasPermission: (permission: OrganizationPermission) => boolean
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.role === 'organization' || profile.role === 'administrator') {
    return true;
  }
  if (hasPermission('access_team_sessions')) {
    return true;
  }
  // Fallback when auth bundle has not yet picked up a freshly saved permission.
  return (profile.permissions ?? []).includes('access_team_sessions');
}

export function canRevokeTeamSessions(
  profile: CrmUserProfile | null | undefined,
  hasPermission: (permission: OrganizationPermission) => boolean
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.role === 'organization' || profile.role === 'administrator') {
    return true;
  }
  return hasPermission('revoke_team_sessions');
}

export function isOrgWideSessionViewer(profile: CrmUserProfile | null | undefined): boolean {
  return profile?.role === 'organization' || profile?.role === 'administrator';
}

export function canViewPerformanceReports(
  profile: CrmUserProfile | null | undefined,
  hasPermission: (permission: OrganizationPermission) => boolean
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.role === 'organization' || profile.role === 'administrator') {
    return true;
  }
  if (hasPermission('access_performance_reports')) {
    return true;
  }
  return (profile.permissions ?? []).includes('access_performance_reports');
}

export function canSelectPerformanceReportUsers(
  profile: CrmUserProfile | null | undefined,
  hasPermission: (permission: OrganizationPermission) => boolean,
  userCount: number
): boolean {
  if (isOrgWideSessionViewer(profile)) {
    return true;
  }
  return canViewPerformanceReports(profile, hasPermission) && userCount > 1;
}
