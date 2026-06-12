import type { CrmUserProfile } from '../types/user';
import { hasTeamAdminPermission } from './teamAccess';
import {
  canUserViewInventoryDashboard,
  canUserViewInventoryProjects,
  canUserViewOverduePriceUnits,
  canUserViewOverdueUnits,
} from './unitsAccess';
import {
  canUserViewCallerDesk,
  canUserViewClosedTasks,
  canUserViewDeals,
  canUserViewIvrWale,
  canUserViewLeads,
  canUserViewLostDeals,
  canUserViewOpenTasks,
  canUserViewReopenRequests,
  canUserViewTaskPerformance,
  canUserViewWonDeals,
} from './crmAccess';
import type { CRMFeature, OrganizationPermission } from '../types/user';

type PermissionCheck = (permission: OrganizationPermission) => boolean;
type FeatureCheck = (feature: CRMFeature) => boolean;
type ModuleCheck = (module: string, action: string) => boolean;

export function getSidebarAccess(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
) {
  const role = profile?.role;
  const isManager = role === 'manager';

  const canAccessLeads = canUserViewLeads(profile, hasPermission, hasFeature);
  const showOpenTasks = canUserViewOpenTasks(profile, hasPermission, hasFeature);
  const showClosedTasks = canUserViewClosedTasks(profile, hasPermission, hasFeature);
  const showTaskPerformance = canUserViewTaskPerformance(profile, hasPermission, hasFeature);
  const canAccessTasks = showOpenTasks || showClosedTasks || showTaskPerformance;

  const showCallerDesk = canUserViewCallerDesk(profile, hasPermission, hasFeature);
  const showIvrWale = canUserViewIvrWale(profile, hasPermission, hasFeature);
  const canAccessCalling =
    (showCallerDesk || showIvrWale) && role !== 'administrator' && hasFeature('calling');

  const showDeals = canUserViewDeals(profile, hasPermission, hasFeature);
  const showWonDeals = canUserViewWonDeals(profile, hasPermission, hasFeature);
  const showLostDeals = canUserViewLostDeals(profile, hasPermission, hasFeature);
  const showReopenRequests = canUserViewReopenRequests(profile, hasPermission, hasFeature);
  const showUnitReleaseRequests = role === 'agent' || role === 'channel_partner';
  const canAccessDealsMenu =
    showDeals ||
    showWonDeals ||
    showLostDeals ||
    showReopenRequests ||
    showUnitReleaseRequests;

  const managerLeadsAccess = !isManager || can('leads', 'module');
  const managerDealsAccess = !isManager || can('deals', 'module');
  const managerCallsAccess = !isManager || can('calling', 'module');
  const managerTasksAccess = !isManager || can('tasks', 'module');
  const managerInventoryAccess =
    !isManager ||
    can('units', 'module') ||
    hasPermission('access_units_table_view') ||
    hasPermission('access_units_grid_view');
  const managerTeamAccess = !isManager || can('users', 'team.module');

  const hasTeamManagementFeature = hasFeature('team_management');
  const teamAdminAccess = hasTeamAdminPermission(hasPermission);
  const showTeamSection = role === 'organization' || teamAdminAccess;
  const showScopedTeamLink =
    (role === 'manager' && managerTeamAccess) ||
    (role === 'agent' && can('users', 'team.module')) ||
    (role === 'other' && can('users', 'team.module'));
  const canAccessTeamManagement =
    hasTeamManagementFeature &&
    (showTeamSection || showScopedTeamLink);

  const canCreateLeads =
    role !== 'administrator' && (role === 'organization' || can('leads', 'create'));
  const canImportLeads = role === 'organization' || can('leads', 'export');

  const canAccessWhatsapp =
    role === 'organization' || can('integrations', 'whatsapp');
  const canAccessGoogleAds =
    role === 'organization' || can('integrations', 'google_ads');

  const showOrgSection =
    role === 'administrator' && hasFeature('organizations_management');

  return {
    canAccessLeads,
    showOpenTasks,
    showClosedTasks,
    showTaskPerformance,
    canAccessTasks,
    showCallerDesk,
    showIvrWale,
    canAccessCalling,
    showDeals,
    showWonDeals,
    showLostDeals,
    showReopenRequests,
    showUnitReleaseRequests,
    canAccessDealsMenu,
    managerLeadsAccess,
    managerDealsAccess,
    managerCallsAccess,
    managerTasksAccess,
    managerInventoryAccess,
    managerTeamAccess,
    canAccessTeamManagement,
    teamAdminAccess,
    showScopedTeamLink,
    canCreateLeads,
    canImportLeads,
    canAccessWhatsapp,
    canAccessGoogleAds,
    showOrgSection,
    hasAssignmentRulesFeature: hasFeature('assignment_rules'),
    hasIntegrationsFeature: hasFeature('integrations'),
    // Bypass feature flag when the user has any units permission explicitly granted.
    // Mirrors AuthorizedRoute FEATURE_PERMISSION_BYPASS['units'] so that granting
    // access_units_grid_view / access_units_table_view / module_access_inventory is enough
    // to show the Inventory Management section even if the org feature flag is somehow missing.
    hasInventoryManagementFeature:
      hasFeature('units') ||
      hasPermission('module_access_inventory') ||
      hasPermission('access_units_table_view') ||
      hasPermission('access_units_grid_view') ||
      hasPermission('view_tooltip_available') ||
      hasPermission('view_tooltip_hold') ||
      hasPermission('view_tooltip_strong_hold') ||
      hasPermission('view_tooltip_sold') ||
      hasPermission('view_tooltip_registry') ||
      hasPermission('view_tooltip_resell') ||
      hasPermission('can_see_overdue_price'),
    hasLiveMessagesFeature: hasFeature('live_messages'),
    showInventoryDashboard: canUserViewInventoryDashboard(profile, hasFeature),
    showInventoryProjects: canUserViewInventoryProjects(profile, hasPermission, hasFeature, can),
    showOverdueUnits: canUserViewOverdueUnits(profile, hasPermission, hasFeature, can),
    showOverduePriceUnits: canUserViewOverduePriceUnits(hasPermission),
  };
}
