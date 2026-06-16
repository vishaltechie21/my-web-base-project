import type { CrmUserProfile, CRMFeature, OrganizationPermission } from '../types/user';
import { getRoleBasedRoute } from './roleBasedRoutes';

type PermissionCheck = (permission: OrganizationPermission) => boolean;
type FeatureCheck = (feature: CRMFeature) => boolean;
type ModuleCheck = (module: string, action: string) => boolean;

function hasUnitsModuleAccess(
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): boolean {
  return (
    can('units', 'module') ||
    hasPermission('module_access_inventory') ||
    hasPermission('access_units_table_view') ||
    hasPermission('access_units_grid_view')
  );
}

/** Inventory dashboard — administrator only */
export function canUserViewInventoryDashboard(
  profile: CrmUserProfile | null,
  hasFeature: FeatureCheck
): boolean {
  return profile?.role === 'administrator' && hasFeature('units');
}

/** Projects / manage-inventory list — org and scoped members with inventory permissions */
export function canUserViewInventoryProjects(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): boolean {
  if (!profile || profile.role === 'administrator') {
    return false;
  }
  if (profile.role === 'organization') {
    return true;
  }
  return hasUnitsModuleAccess(hasPermission, hasFeature, can);
}

/** Overdue units page — requires inventory view access, not just org feature flag */
export function canUserViewOverdueUnits(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.role === 'administrator') {
    return hasFeature('units');
  }
  if (profile.role === 'organization') {
    return true;
  }
  return can('units', 'view') || hasPermission('module_access_inventory');
}

export function canUserViewOverduePriceUnits(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck
): boolean {
  if (profile?.role === 'organization') {
    return true;
  }
  return hasPermission('can_see_overdue_price');
}

export function canUserViewUnitsTable(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  can: ModuleCheck
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.role === 'administrator' || profile.role === 'organization') {
    return true;
  }
  return (
    can('units', 'module') ||
    hasPermission('module_access_inventory') ||
    hasPermission('access_units_table_view')
  );
}

export function canUserViewUnitsGrid(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  can: ModuleCheck
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.role === 'administrator' || profile.role === 'organization') {
    return true;
  }
  return (
    can('units', 'module') ||
    hasPermission('module_access_inventory') ||
    hasPermission('access_units_grid_view')
  );
}

/** Deal-stage modals: show assigned project picker when user can work deals or inventory */
export function canSelectProjectInDealStage(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): boolean {
  if (!profile) return false;
  if (profile.role === 'organization') return true;
  if (profile.role === 'administrator') return hasFeature('units');
  return (
    can('deals', 'view') ||
    hasPermission('access_deals') ||
    hasPermission('access_leads') ||
    hasPermission('module_access_leads') ||
    hasFeature('units') ||
    hasUnitsModuleAccess(hasPermission, hasFeature, can)
  );
}

export function getInventoryProjectsPath(profile: CrmUserProfile | null | undefined): string {
  return getRoleBasedRoute('/projects', profile?.role);
}
