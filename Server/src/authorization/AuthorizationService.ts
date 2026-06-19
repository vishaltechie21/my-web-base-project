import type { AuthContext, EffectivePermission, OrgAuthMode, ResourceRef } from './types.js';
import { isPartnerAccountClass } from './accountClass.js';
import { shouldEnforceNewAuthorization, shouldRunShadowComparison } from './authMode.js';
import { getOrganizationAuthMode } from './authContextLoader.js';
import { LegacyPermissionEvaluator } from './LegacyPermissionEvaluator.js';
import { PartnerAccessAdapter } from './PartnerAccessAdapter.js';
import { PermissionResolver } from './PermissionResolver.js';
import { ALL_LEGACY_PERMISSION_KEYS, legacyPermissionToKey } from './legacyPermissionMap.js';
import {
  evaluateLegacyModuleAction,
  getLegacyPermissionsForModuleAction,
} from './moduleActionMap.js';

export class AuthorizationService {
  static async getOrgAuthMode(ctx: AuthContext): Promise<OrgAuthMode> {
    const orgId = ctx.legacyRole === 'organization' ? ctx.userId : ctx.organizationId;
    return getOrganizationAuthMode(orgId);
  }

  static async can(
    ctx: AuthContext,
    module: string,
    action: string,
    resource?: ResourceRef
  ): Promise<boolean> {
    const mode = await this.getOrgAuthMode(ctx);

    if (isPartnerAccountClass(ctx.accountClass)) {
      return PartnerAccessAdapter.can(ctx, module, action, resource);
    }

    const legacyPermissions = getLegacyPermissionsForModuleAction(module, action);
    const legacyResult =
      legacyPermissions.length === 0
        ? true
        : evaluateLegacyModuleAction(module, action, (legacyPermission) =>
            LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, legacyPermission)
          );
    const legacyPermission = legacyPermissions[0] ?? null;

    const newResult = await PermissionResolver.canPermissionKey(
      ctx,
      `${module}.${action}`
    );

    if (shouldRunShadowComparison(mode) && !shouldEnforceNewAuthorization(mode)) {
      if (legacyPermission && legacyResult !== newResult) {
        console.warn('[AuthZ Shadow] Permission mismatch', {
          userId: ctx.userId,
          module,
          action,
          legacyPermission,
          legacyResult,
          newResult,
        });
      }
      return legacyResult;
    }

    if (shouldEnforceNewAuthorization(mode)) {
      if (legacyPermission && legacyResult !== newResult) {
        console.warn('[AuthZ Dual] Falling back to legacy (mismatch)', {
          userId: ctx.userId,
          legacyPermission,
          legacyResult,
          newResult,
        });
        return legacyResult;
      }
      return newResult;
    }

    return legacyResult;
  }

  static async assert(
    ctx: AuthContext,
    module: string,
    action: string,
    resource?: ResourceRef
  ): Promise<void> {
    const allowed = await this.can(ctx, module, action, resource);
    if (!allowed) {
      throw new Error('Forbidden: Insufficient permissions');
    }
  }

  static async getEffectivePermissions(ctx: AuthContext): Promise<EffectivePermission[]> {
    return PermissionResolver.resolveEffectivePermissions(ctx);
  }

  /** Effective allowed legacy permission strings (single source for UI + API). */
  static getAllowedLegacyPermissionKeys(ctx: AuthContext): string[] {
    return ALL_LEGACY_PERMISSION_KEYS.filter((legacyPermission) =>
      LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, legacyPermission)
    );
  }

  static async runParityCheck(ctx: AuthContext): Promise<
    Array<{ legacyPermission: string; legacyResult: boolean; newResult: boolean }>
  > {
    const mismatches: Array<{
      legacyPermission: string;
      legacyResult: boolean;
      newResult: boolean;
    }> = [];

    for (const legacyPermission of ALL_LEGACY_PERMISSION_KEYS) {
      const legacyResult = LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(
        ctx,
        legacyPermission
      );
      const key = legacyPermissionToKey(legacyPermission);
      const newResult = key
        ? await PermissionResolver.canPermissionKey(ctx, key, {
            specificLegacyPermission: legacyPermission,
          })
        : false;

      if (legacyResult !== newResult) {
        mismatches.push({ legacyPermission, legacyResult, newResult });
      }
    }

    return mismatches;
  }

  static getLegacyPermissionsForAction(module: string, action: string): string[] {
    return getLegacyPermissionsForModuleAction(module, action);
  }
}
