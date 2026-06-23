import { supabase } from '../config/database.js';

export type HierarchyVisibilityGrantRow = {
  id: string;
  organization_id: string;
  viewer_id: string;
  anchor_id: string;
  include_subtree: boolean;
  granted_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateHierarchyVisibilityGrantInput = {
  organizationId: string;
  viewerId: string;
  anchorId: string;
  includeSubtree?: boolean;
  grantedBy?: string | null;
  notes?: string | null;
};

export class HierarchyVisibilityService {
  static async listGrantsForViewer(
    organizationId: string,
    viewerId: string
  ): Promise<HierarchyVisibilityGrantRow[]> {
    const { data, error } = await supabase
      .from('hierarchy_visibility_grants')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('viewer_id', viewerId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []) as HierarchyVisibilityGrantRow[];
  }

  static async listGrantsForOrganization(
    organizationId: string
  ): Promise<HierarchyVisibilityGrantRow[]> {
    const { data, error } = await supabase
      .from('hierarchy_visibility_grants')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []) as HierarchyVisibilityGrantRow[];
  }

  static async createGrant(
    input: CreateHierarchyVisibilityGrantInput
  ): Promise<HierarchyVisibilityGrantRow> {
    const { data, error } = await supabase
      .from('hierarchy_visibility_grants')
      .insert({
        organization_id: input.organizationId,
        viewer_id: input.viewerId,
        anchor_id: input.anchorId,
        include_subtree: input.includeSubtree ?? true,
        granted_by: input.grantedBy ?? null,
        notes: input.notes ?? null,
        updated_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Failed to create hierarchy visibility grant');
    }

    return data as HierarchyVisibilityGrantRow;
  }

  static async deleteGrant(
    organizationId: string,
    grantId: string
  ): Promise<{ viewerId: string }> {
    const { data: existing, error: fetchError } = await supabase
      .from('hierarchy_visibility_grants')
      .select('viewer_id')
      .eq('organization_id', organizationId)
      .eq('id', grantId)
      .maybeSingle();

    if (fetchError) {
      throw new Error(fetchError.message);
    }
    if (!existing) {
      throw new Error('Grant not found');
    }

    const { error } = await supabase
      .from('hierarchy_visibility_grants')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', grantId);

    if (error) {
      throw new Error(error.message);
    }

    return { viewerId: existing.viewer_id as string };
  }
}
