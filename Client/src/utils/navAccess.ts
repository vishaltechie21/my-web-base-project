import type { CrmUserProfile } from '../types/user';
import { hasTeamAdminPermission } from './teamAccess';
import {
  canUserViewInventoryDashboard,
  canUserViewInventoryProjects,
  canUserViewOverduePriceUnits,
  canUserViewOverdueUnits,
} from './unitsAccess';
import {
  canUserViewCallHistory,
  canUserViewCallerDesk,
  canUserViewClosedTasks,
  canUserViewDeals,
  canUserViewIvrWale,
  canUserViewLeads,
  canUserViewLiveCalls,
  canUserViewLostDeals,
  canUserViewOpenTasks,
  canUserViewReopenRequests,
  canUserViewTaskPerformance,
  canUserViewWonDeals,
} from './crmAccess';
import { canAccessFeatureModule } from './featureAccess';
import type { CRMFeature, OrganizationPermission } from '../types/user';

type PermissionCheck = (permission: OrganizationPermission) => boolean;
type FeatureCheck = (feature: CRMFeature) => boolean;
type ModuleCheck = (module: string, action: string) => boolean;

export function getSidebarAccess(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck,
  hasTeamMembers: boolean = false
) {
  const role = profile?.role;

  const canAccessLeads = canUserViewLeads(profile, hasPermission, hasFeature);
  const showOpenTasks = canUserViewOpenTasks(profile, hasPermission, hasFeature);
  const showClosedTasks = canUserViewClosedTasks(profile, hasPermission, hasFeature);
  const showTaskPerformance = canUserViewTaskPerformance(
    profile,
    hasPermission,
    hasFeature,
    { hasTeamMembers }
  );
  const canAccessTasks = showOpenTasks || showClosedTasks || showTaskPerformance;

  const showCallHistory = canUserViewCallHistory(profile, hasPermission, hasFeature);
  const showCallerDesk = canUserViewCallerDesk(profile, hasPermission, hasFeature);
  const showIvrWale = canUserViewIvrWale(profile, hasPermission, hasFeature);
  const showLiveCalls = canUserViewLiveCalls(profile, hasPermission, hasFeature);
  const canAccessCalling =
    (showCallHistory || showLiveCalls) && role !== 'administrator' && hasFeature('calling');

  const showDeals = canUserViewDeals(profile, hasPermission, hasFeature);
  const showWonDeals = canUserViewWonDeals(profile, hasPermission, hasFeature);
  const showLostDeals = canUserViewLostDeals(profile, hasPermission, hasFeature);
  const showReopenRequests = canUserViewReopenRequests(profile, hasPermission, hasFeature);
  const showUnitReleaseRequests =
    (role === 'agent' || role === 'channel_partner') &&
    canAccessFeatureModule('deals', hasFeature, hasPermission);
  const showManagerUnitReleaseRequests =
    role === 'manager' && canUserViewDeals(profile, hasPermission, hasFeature);
  const canAccessDealsMenu =
    showDeals ||
    showWonDeals ||
    showLostDeals ||
    showReopenRequests ||
    showUnitReleaseRequests;

  const hasTeamManagementFeature = hasFeature('team_management');
  const teamAdminAccess = hasTeamAdminPermission(hasPermission);
  const showTeamSection = role === 'organization' || teamAdminAccess;
  const showScopedTeamLink =
    (canAccessFeatureModule('team_management', hasFeature, hasPermission) &&
      hasPermission('module_access_team')) ||
    hasTeamMembers;
  const showOrgTeamPage = role === 'organization';
  const showMyTeamLink = showScopedTeamLink && role !== 'organization';
  const canAccessTeamManagement =
    hasTeamManagementFeature && (showTeamSection || showScopedTeamLink);

  const canCreateLeads =
    role !== 'administrator' &&
    hasFeature('leads') &&
    can('leads', 'create');
  const canImportLeads = hasFeature('leads') && can('leads', 'export');

  const canAccessWhatsapp =
    role === 'organization' || (hasFeature('integrations') && can('integrations', 'whatsapp'));
  const canAccessGoogleAds =
    role === 'organization' || (hasFeature('integrations') && can('integrations', 'google_ads'));

  const showOrgSection =
    role === 'administrator' && hasFeature('organizations_management');

  const hasInventoryManagementFeature =
    role === 'organization' ||
    canAccessFeatureModule('units', hasFeature, hasPermission) ||
    hasPermission('module_access_inventory') ||
    hasPermission('access_units_table_view') ||
    hasPermission('access_units_grid_view') ||
    hasPermission('view_plot_available') ||
    hasPermission('view_tooltip_available') ||
    hasPermission('view_plot_hold') ||
    hasPermission('view_tooltip_hold') ||
    hasPermission('view_plot_strong_hold') ||
    hasPermission('view_tooltip_strong_hold') ||
    hasPermission('view_plot_sold') ||
    hasPermission('view_tooltip_sold') ||
    hasPermission('view_plot_registry') ||
    hasPermission('view_tooltip_registry') ||
    hasPermission('view_plot_resell') ||
    hasPermission('view_tooltip_resell') ||
    hasPermission('can_see_overdue_price');

  return {
    canAccessLeads,
    showOpenTasks,
    showClosedTasks,
    showTaskPerformance,
    canAccessTasks,
    showCallerDesk,
    showIvrWale,
    showCallHistory,
    showLiveCalls,
    canAccessCalling,
    showDeals,
    showWonDeals,
    showLostDeals,
    showReopenRequests,
    showUnitReleaseRequests,
    showManagerUnitReleaseRequests,
    canAccessDealsMenu,
    canAccessTeamManagement,
    teamAdminAccess,
    showScopedTeamLink,
    showOrgTeamPage,
    showMyTeamLink,
    canCreateLeads,
    canImportLeads,
    canAccessWhatsapp,
    canAccessGoogleAds,
    showOrgSection,
    hasAssignmentRulesFeature:
      hasFeature('assignment_rules') &&
      canAccessFeatureModule('assignment_rules', hasFeature, hasPermission),
    hasIntegrationsFeature:
      hasFeature('integrations') &&
      (role === 'organization' ||
        role === 'administrator' ||
        canAccessFeatureModule('integrations', hasFeature, hasPermission)),
    hasInventoryManagementFeature,
    hasLiveMessagesFeature: hasFeature('live_messages'),
    // All users can access support tickets page to see their own tickets
    canAccessSupportTickets: true,
    showInventoryDashboard: canUserViewInventoryDashboard(profile, hasPermission, hasFeature),
    showInventoryProjects: canUserViewInventoryProjects(profile, hasPermission, hasFeature, can),
    showOverdueUnits: canUserViewOverdueUnits(profile, hasPermission, hasFeature, can),
    showOverduePriceUnits: canUserViewOverduePriceUnits(profile, hasPermission),
  };
}
