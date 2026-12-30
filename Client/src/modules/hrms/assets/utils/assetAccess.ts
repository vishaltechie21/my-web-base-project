import type { CrmUserProfile, OrganizationPermission } from '@shared/types/user';

/** Any one of these opens the asset pages. */
const ASSET_PAGE_PERMISSIONS: OrganizationPermission[] = [
  'view_hrms_assets',
  'manage_hrms_assets',
  'assign_hrms_assets',
  'approve_hrms_asset_requests',
  'manage_hrms_asset_maintenance',
  'manage_hrms_asset_audits',
  'view_hrms_asset_reports',
  'configure_hrms_assets',
];

/** Used by the menu and by the pages, so a visible link always opens. */
export function canOpenAssets(
  profile: CrmUserProfile | null | undefined,
  hasPermission: (permission: OrganizationPermission) => boolean
): boolean {
  if (!profile) return false;
  return profile.role === 'hr' || ASSET_PAGE_PERMISSIONS.some(hasPermission);
}
