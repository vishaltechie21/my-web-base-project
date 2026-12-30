import { supabase } from '../config/database.js';

const USERS = 'users';

export type SessionViewer = {
  id: string;
  role: string;
  organization_id: string | null;
};

export async function loadViewerById(userId: string): Promise<SessionViewer | null> {
  const { data, error } = await supabase
    .from(USERS)
    .select('id, role, organization_id')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return data as SessionViewer;
}

/** Who may read an organization account row (users.id = org user id, role = organization). */
export function canAccessOrganizationContext(viewer: SessionViewer, organizationUserId: string): boolean {
  if (viewer.role === 'administrator') {
    return true;
  }
  if (viewer.role === 'organization' && viewer.id === organizationUserId) {
    return true;
  }
  if (['manager', 'agent', 'hr', 'other'].includes(viewer.role) && viewer.organization_id === organizationUserId) {
    return true;
  }
  return false;
}

export class SessionContextService {
  static async getOrganizationProfile(organizationUserId: string, viewerUserId: string): Promise<Record<string, unknown> | null> {
    const viewer = await loadViewerById(viewerUserId);
    if (!viewer) {
      throw new Error('Unauthorized');
    }
    if (!canAccessOrganizationContext(viewer, organizationUserId)) {
      throw new Error('Forbidden');
    }

    const { data, error } = await supabase
      .from(USERS)
      .select('*')
      .eq('id', organizationUserId)
      .eq('role', 'organization')
      .maybeSingle();

    if (error) {
      throw new Error(error.message || 'Failed to load organization');
    }
    if (!data) return null;
    // Everyone in the organization reads this, so the owner's credentials stay here.
    const { password_hash, temp_password, ...profile } = data as Record<string, unknown>;
    return profile;
  }

  static async countOrganizations(viewerUserId: string): Promise<number> {
    const viewer = await loadViewerById(viewerUserId);
    if (!viewer || viewer.role !== 'administrator') {
      throw new Error('Forbidden');
    }

    const { count, error } = await supabase
      .from(USERS)
      .select('id', { count: 'exact', head: true })
      .eq('role', 'organization');

    if (error) {
      throw new Error(error.message || 'Failed to count organizations');
    }
    return count ?? 0;
  }

  static async listOrganizationsSummary(viewerUserId: string): Promise<Array<{ id: string; name: string | null; email: string | null }>> {
    const viewer = await loadViewerById(viewerUserId);
    if (!viewer || viewer.role !== 'administrator') {
      throw new Error('Forbidden');
    }

    const { data, error } = await supabase
      .from(USERS)
      .select('id, name, email')
      .eq('role', 'organization')
      .order('name', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Failed to list organizations');
    }
    return (data || []) as Array<{ id: string; name: string | null; email: string | null }>;
  }

  static async getOrganizationPermissionsColumn(organizationUserId: string, viewerUserId: string): Promise<unknown[]> {
    const viewer = await loadViewerById(viewerUserId);
    if (!viewer) {
      throw new Error('Unauthorized');
    }
    if (!canAccessOrganizationContext(viewer, organizationUserId)) {
      throw new Error('Forbidden');
    }

    const { data, error } = await supabase
      .from(USERS)
      .select('permissions')
      .eq('id', organizationUserId)
      .eq('role', 'organization')
      .maybeSingle();

    if (error) {
      throw new Error(error.message || 'Failed to load permissions');
    }
    if (!data) {
      return [];
    }
    return (data.permissions as unknown[]) || [];
  }

  static async getOrganizationFeaturesColumn(organizationUserId: string, viewerUserId: string): Promise<unknown[]> {
    const viewer = await loadViewerById(viewerUserId);
    if (!viewer) {
      throw new Error('Unauthorized');
    }
    if (!canAccessOrganizationContext(viewer, organizationUserId)) {
      throw new Error('Forbidden');
    }

    const { data, error } = await supabase
      .from(USERS)
      .select('features')
      .eq('id', organizationUserId)
      .eq('role', 'organization')
      .maybeSingle();

    if (error) {
      throw new Error(error.message || 'Failed to load features');
    }
    if (!data) {
      return [];
    }
    return (data.features as unknown[]) || [];
  }
}
