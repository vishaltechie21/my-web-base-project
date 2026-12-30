import type { CrmUserProfile, CRMFeature, OrganizationPermission } from '@shared/types/user';
import { isSwitchedOff, ownerOpensModule } from './permissions';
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
    hasPermission('access_units_grid_view') ||
    hasPermission('view_own_held_units') ||
    hasPermission('view_own_strong_held_units') ||
    hasPermission('view_own_booked_units')
  );
}

/** Inventory dashboard — org/admin or explicit dashboard permission */
export function canUserViewInventoryDashboard(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck
): boolean {
  if (!profile) return false;
  if (!hasFeature('units')) return false;
  if (profile.role === 'administrator') {
    return true;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('access_inventory_dashboard');
  }
  return hasPermission('access_inventory_dashboard');
}

/** Whether a dashboard metric/status slice is visible in charts and cards */
export function canViewInventoryDashboardMetric(
  hasPermission: PermissionCheck,
  viewPerm: OrganizationPermission,
  editUnitPerm: OrganizationPermission,
  editTimelinePerm: OrganizationPermission
): boolean {
  if (hasPermission('access_inventory_dashboard')) return true;
  if (hasPermission('module_access_inventory')) return true;
  const viewPlotPerm = viewPerm.replace('view_tooltip_', 'view_plot_') as OrganizationPermission;
  return (
    hasPermission(viewPlotPerm) ||
    hasPermission(viewPerm) ||
    hasPermission(editUnitPerm) ||
    hasPermission(editTimelinePerm)
  );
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
    return ownerOpensModule('units', hasFeature);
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
    return ownerOpensModule('units', hasFeature);
  }
  return can('units', 'view') || hasPermission('module_access_inventory');
}

export function canUserViewOverduePriceUnits(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck
): boolean {
  if (profile?.role === 'organization') {
    return !isSwitchedOff('can_see_overdue_price');
  }
  return hasPermission('can_see_overdue_price');
}

export function canSeeAllAssignableUsers(profile: CrmUserProfile | null): boolean {
  if (!profile) {
    return false;
  }
  if (profile.role === 'administrator' || profile.role === 'organization') {
    return true;
  }
  return (profile.permissions ?? []).includes('access_all_org_agents_booked_by');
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
    hasPermission('access_units_grid_view') ||
    hasPermission('view_own_held_units') ||
    hasPermission('view_own_strong_held_units') ||
    hasPermission('view_own_booked_units')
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

export function isPlotHoldOwnedByUser(plot: { hold_by?: unknown }, profile: CrmUserProfile | null): boolean {
  if (!profile) return false;
  const userName = (profile.name || '').trim().toLowerCase();
  const userFullName = (profile.full_name || '').trim().toLowerCase();
  const holdBy = plot.hold_by;
  if (!holdBy) return false;

  if (Array.isArray(holdBy)) {
    return holdBy.some(h => {
      const val = String(h).trim().toLowerCase();
      return val === userName || val === userFullName;
    });
  }

  if (typeof holdBy === 'string' && holdBy.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(holdBy);
      if (Array.isArray(parsed)) {
        return parsed.some(h => {
          const name = typeof h === 'string' ? h : (typeof h === 'object' && h !== null && 'name' in h ? String((h as { name?: unknown }).name ?? '') : '');
          const val = name.trim().toLowerCase();
          return val === userName || val === userFullName;
        });
      }
    } catch {
      // Fall back
    }
  }

  const val = String(holdBy).trim().toLowerCase();
  return val === userName || val === userFullName;
}

export function isPlotSoldOwnedByUser(plot: { sold_by?: unknown }, profile: CrmUserProfile | null): boolean {
  if (!profile) return false;
  const userName = (profile.name || '').trim().toLowerCase();
  const userFullName = (profile.full_name || '').trim().toLowerCase();
  const soldBy = typeof plot.sold_by === 'string' ? plot.sold_by.trim().toLowerCase() : '';
  return soldBy === userName || soldBy === userFullName;
}
