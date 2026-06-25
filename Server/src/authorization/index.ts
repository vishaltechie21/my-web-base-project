export type {
  AuthContext,
  AccountClass,
  SystemRole,
  OrgAuthMode,
  PermissionScope,
  EffectivePermission,
  ResourceRef,
} from './types.js';

export { AuthorizationService } from './AuthorizationService.js';
export { canAssignLeads, canFilterLeadsByAgent, toLeadAccessContext } from './leadAuthorization.js';
export {
  resolveLeadVisibilityTier,
  canViewOrganizationLeads,
  type LeadVisibilityTier,
} from './leadScopeAuthorization.js';
export {
  resolveLeaveRequestFilters,
  canInitializeLeaveBalanceForUser,
  type LeaveRequestFilters,
} from './hrmsScopeAuthorization.js';
export { assertModuleAction, isModuleActionAllowed } from './serviceAuthorization.js';
export {
  requireAuthContext,
  assertControllerAction,
  handleControllerAuthError,
  ControllerAuthError,
} from './controllerAuthorization.js';
export {
  canViewEmployeeRecord,
  canManageOrgSessions,
  hasHrmsEmployeeAccess,
  hasTeamDirectoryAccess,
  isOrgOrAdminAccount,
} from './scopeAuthorization.js';
export { LegacyCompatLayer } from './LegacyCompatLayer.js';
export { HierarchyVisibilityService } from './HierarchyVisibilityService.js';
export { HierarchyService, resolveReportingParentId } from './HierarchyService.js';
export {
  loadAuthContext,
  getOrganizationAuthMode,
  clearAuthorizationCaches,
} from './authContextLoader.js';
export { authorize } from './middleware/authorize.js';
export { UserProvisioningService } from './UserProvisioningService.js';
export { DesignationService } from './DesignationService.js';
export { ReportingClosureService } from './ReportingClosureService.js';
