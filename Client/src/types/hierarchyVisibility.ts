export interface HierarchyVisibilityGrant {
  id: string
  organization_id: string
  viewer_id: string
  anchor_id: string
  include_subtree: boolean
  granted_by: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface CreateHierarchyVisibilityGrantInput {
  viewerId: string
  anchorId: string
  includeSubtree?: boolean
  notes?: string | null
}
