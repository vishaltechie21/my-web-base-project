import type { AuthContext } from './types.js';
import { loadAuthContext, getOrganizationAuthMode } from './authContextLoader.js';
import { AuthorizationService } from './AuthorizationService.js';

export interface EnrichedUserResponse {
  user_id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  permissions: string[];
  features?: string[];
  organization_id: string | null;
  system_role?: string | null;
  account_class?: string;
  designation_id?: string | null;
  manager_id?: string | null;
  auth_mode?: string;
}

export class LegacyCompatLayer {
  /**
   * Adds new authorization fields without removing or renaming existing response keys.
   * Permissions/features reflect effective entitlements (same as AuthorizationService).
   */
  static async enrichUserResponse(
    baseUser: EnrichedUserResponse
  ): Promise<EnrichedUserResponse> {
    try {
      const ctx = await loadAuthContext(
        baseUser.user_id,
        baseUser.role,
        baseUser.organization_id
      );
      if (!ctx) {
        return baseUser;
      }

      const allowedPermissions = AuthorizationService.getAllowedLegacyPermissionKeys(ctx);
      const orgId = ctx.legacyRole === 'organization' ? ctx.userId : ctx.organizationId;
      const authMode = await getOrganizationAuthMode(orgId ?? null);

      return {
        ...baseUser,
        permissions: allowedPermissions,
        features: ctx.features,
        system_role: ctx.systemRole,
        account_class: ctx.accountClass,
        designation_id: ctx.designationId,
        manager_id: ctx.managerId,
        auth_mode: authMode,
      };
    } catch {
      return baseUser;
    }
  }

  static buildAuthContextFromJwt(
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): AuthContext {
    return {
      userId,
      userRole,
      systemRole: null,
      accountClass: userRole === 'channel_partner'
        ? 'channel_partner'
        : userRole === 'independent_agent'
          ? 'independent_agent'
          : 'internal',
      organizationId: organizationId ?? null,
      designationId: null,
      managerId: null,
      legacyRole: userRole,
      permissions: [],
      features: [],
      isApproved: null,
    };
  }
}
