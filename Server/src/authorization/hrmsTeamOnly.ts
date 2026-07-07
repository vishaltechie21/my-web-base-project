import { supabase } from '../config/database.js';

export function isHrmsTeamOnlyUser(user: { hrms_team_only?: boolean | null } | null | undefined): boolean {
  return user?.hrms_team_only === true;
}

export async function getHrmsTeamOnlyFlag(userId: string): Promise<boolean> {
  const { data } = await supabase
    .from('users')
    .select('hrms_team_only')
    .eq('id', userId)
    .maybeSingle();
  return data?.hrms_team_only === true;
}

export async function excludeHrmsTeamOnlyFromIds(userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) {
    return userIds;
  }
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .in('id', userIds)
    .neq('hrms_team_only', true);

  if (error) {
    console.error('[hrmsTeamOnly] excludeHrmsTeamOnlyFromIds error:', error);
    return userIds;
  }

  return (data || []).map((row) => row.id);
}

export async function assertPersonalHrmsSelfAccess(
  targetUserId: string,
  requesterId: string
): Promise<{ allowed: true } | { allowed: false; message: string }> {
  if (targetUserId !== requesterId) {
    return { allowed: true };
  }

  if (await getHrmsTeamOnlyFlag(requesterId)) {
    return {
      allowed: false,
      message: 'Personal HRMS access is disabled for this account',
    };
  }

  return { allowed: true };
}

export function canAssignHrmsTeamOnly(input: {
  role: string;
  permissions?: string[] | null;
}): boolean {
  if (input.role === 'manager') {
    return true;
  }
  const perms = input.permissions ?? [];
  return (
    perms.includes('approve_leaves') ||
    perms.includes('manage_attendance') ||
    perms.includes('accept_leave_request')
  );
}
