import type { CrmUserProfile } from '@shared/types/user';
import { isSwitchedOff, ownerOpensModule } from './permissions';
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
import type { CRMFeature, OrganizationPermission } from '@shared/types/user';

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
  const isSystemAdmin = role === 'administrator';
  const ownerOpens = (feature: CRMFeature) => role === 'organization' && ownerOpensModule(feature, hasFeature);

  const canAccessLeads = !isSystemAdmin && canUserViewLeads(profile, hasPermission, hasFeature);
  const showOpenTasks = !isSystemAdmin && canUserViewOpenTasks(profile, hasPermission, hasFeature);
  const showClosedTasks = !isSystemAdmin && canUserViewClosedTasks(profile, hasPermission, hasFeature);
  const showTaskPerformance = !isSystemAdmin && canUserViewTaskPerformance(
    profile,
    hasPermission,
    hasFeature,
    { hasTeamMembers }
  );
  const canAccessTasks = !isSystemAdmin && (showOpenTasks || showClosedTasks || showTaskPerformance);

  const showCallHistory = !isSystemAdmin && canUserViewCallHistory(profile, hasPermission, hasFeature);
  const showCallerDesk = !isSystemAdmin && canUserViewCallerDesk(profile, hasPermission, hasFeature);
  const showIvrWale = !isSystemAdmin && canUserViewIvrWale(profile, hasPermission, hasFeature);
  const showLiveCalls = !isSystemAdmin && canUserViewLiveCalls(profile, hasPermission, hasFeature);
  const canAccessCalling =
    !isSystemAdmin && (showCallHistory || showLiveCalls) && hasFeature('calling');

  const showDeals = !isSystemAdmin && canUserViewDeals(profile, hasPermission, hasFeature);
  const showWonDeals = !isSystemAdmin && canUserViewWonDeals(profile, hasPermission, hasFeature);
  const showLostDeals = !isSystemAdmin && canUserViewLostDeals(profile, hasPermission, hasFeature);
  const showReopenRequests = !isSystemAdmin && canUserViewReopenRequests(profile, hasPermission, hasFeature);
  const showUnitReleaseRequests =
    !isSystemAdmin &&
    (role === 'agent' || role === 'channel_partner') &&
    canAccessFeatureModule('deals', hasFeature, hasPermission);
  const showManagerUnitReleaseRequests =
    !isSystemAdmin && role === 'manager' && canUserViewDeals(profile, hasPermission, hasFeature);
  const canAccessDealsMenu =
    !isSystemAdmin &&
    (showDeals ||
    showWonDeals ||
    showLostDeals ||
    showReopenRequests ||
    showUnitReleaseRequests);

  const hasTeamManagementFeature = !isSystemAdmin && hasFeature('team_management');
  const teamAdminAccess = !isSystemAdmin && hasTeamAdminPermission(hasPermission);
  const showTeamSection = !isSystemAdmin && (role === 'organization' || teamAdminAccess);
  const showScopedTeamLink =
    !isSystemAdmin &&
    ((canAccessFeatureModule('team_management', hasFeature, hasPermission) &&
      hasPermission('module_access_team')) ||
    hasTeamMembers);
  const showOrgTeamPage = !isSystemAdmin && role === 'organization';
  const showMyTeamLink = !isSystemAdmin && showScopedTeamLink && role !== 'organization';
  const canAccessTeamManagement =
    !isSystemAdmin && hasTeamManagementFeature && (showTeamSection || showScopedTeamLink);

  const canCreateLeads =
    !isSystemAdmin &&
    hasFeature('leads') &&
    can('leads', 'create');
  const canImportLeads = !isSystemAdmin && hasFeature('leads') && can('leads', 'export');

  const canAccessWhatsapp =
    !isSystemAdmin &&
    ((ownerOpens('integrations') && !isSwitchedOff('access_whatsapp')) ||
      (hasFeature('integrations') && can('integrations', 'whatsapp')));
  const canAccessGoogleAds =
    !isSystemAdmin &&
    ((ownerOpens('integrations') && !isSwitchedOff('access_google_ads')) ||
      (hasFeature('integrations') && can('integrations', 'google_ads')));

  const showOrgSection = isSystemAdmin;

  const hasInventoryManagementFeature =
    !isSystemAdmin &&
    (ownerOpens('units') ||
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
    hasPermission('can_see_overdue_price'));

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
