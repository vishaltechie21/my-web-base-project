import type { CrmUserProfile } from '@shared/types/user';
import { supabase } from '@core/supabase/client';

/** Structural supervisor — has direct/indirect reports in the org tree. */
export function isStructuralSupervisor(profile: CrmUserProfile | null | undefined): boolean {
  return profile?.is_supervisor === true;
}

/** Resolved visible team member IDs (structural descendants + delegated grants). */
export function getVisibleTeamIds(profile: CrmUserProfile | null | undefined): string[] {
  if (!profile) {
    return [];
  }
  if (profile.visible_team_ids && profile.visible_team_ids.length > 0) {
    return profile.visible_team_ids;
  }
  return profile.descendant_ids ?? [];
}

/** Can see team data (leads, attendance, leaves, my-team) for others in the org. */
export function hasTeamVisibility(profile: CrmUserProfile | null | undefined): boolean {
  if (!profile) {
    return false;
  }
  if (profile.has_team_visibility === true) {
    return true;
  }
  return getVisibleTeamIds(profile).length > 0;
}

/** Agent filter scope: self plus anyone in the visible team. */
export function getTeamScopeUserIds(profile: CrmUserProfile | null | undefined): string[] {
  if (!profile) {
    return [];
  }
  const teamIds = getVisibleTeamIds(profile);
  if (teamIds.length === 0) {
    return [profile.id];
  }
  return Array.from(new Set([profile.id, ...teamIds]));
}

type TeamUserSelect = 'id, name, phone, parent_id' | 'id, phone' | 'id' | '*';

type TeamUserRow = { id: string; name?: string | null; phone?: string | null; parent_id?: string | null };

/** Fetch user rows for everyone in the viewer's visible team (grants + structural). */
export async function fetchVisibleTeamUsers(
  profile: CrmUserProfile | null | undefined,
  select: TeamUserSelect = 'id, name, phone, parent_id'
): Promise<TeamUserRow[]> {
  if (!hasTeamVisibility(profile)) {
    return [];
  }
  const teamIds = getVisibleTeamIds(profile);
  if (teamIds.length === 0) {
    return [];
  }
  const { data, error } = await supabase.from('users').select(select).in('id', teamIds);
  if (error) {
    console.error('fetchVisibleTeamUsers:', error);
    return [];
  }
  return (data ?? []) as unknown as TeamUserRow[];
}
