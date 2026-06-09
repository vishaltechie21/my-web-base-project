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
export { LegacyCompatLayer } from './LegacyCompatLayer.js';
export { loadAuthContext, getOrganizationAuthMode } from './authContextLoader.js';
export { authorize } from './middleware/authorize.js';
