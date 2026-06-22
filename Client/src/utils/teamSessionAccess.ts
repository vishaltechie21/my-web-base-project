import type { CrmUserProfile, OrganizationPermission } from '../types/user';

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
