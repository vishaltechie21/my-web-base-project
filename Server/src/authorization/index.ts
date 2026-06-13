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
export { assertModuleAction, isModuleActionAllowed } from './serviceAuthorization.js';
export { LegacyCompatLayer } from './LegacyCompatLayer.js';
export {
  loadAuthContext,
  getOrganizationAuthMode,
  clearAuthorizationCaches,
} from './authContextLoader.js';
export { authorize } from './middleware/authorize.js';
export { UserProvisioningService } from './UserProvisioningService.js';
export { DesignationService } from './DesignationService.js';
export { ReportingClosureService } from './ReportingClosureService.js';
