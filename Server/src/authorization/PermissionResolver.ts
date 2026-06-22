import type { AuthContext, EffectivePermission, PermissionScope } from './types.js';
import { LegacyPermissionEvaluator } from './LegacyPermissionEvaluator.js';
import {
  ALL_LEGACY_PERMISSION_KEYS,
  legacyPermissionToKey,
  permissionKeyToLegacy,
} from './legacyPermissionMap.js';
import { MODULE_ACTION_TO_LEGACY } from './moduleActionMap.js';

const DEFAULT_SCOPE: PermissionScope = 'organization';

/**
 * Resolves permissions from users.permissions[] (and org inheritance rules).
 * No permission_definitions / permission_grants tables — legacy columns stay authoritative.
 */
export class PermissionResolver {
  static async resolveEffectivePermissions(ctx: AuthContext): Promise<EffectivePermission[]> {
    return ALL_LEGACY_PERMISSION_KEYS.map((legacyKey) => {
      const key = legacyPermissionToKey(legacyKey) ?? legacyKey;
      const allowed = LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, legacyKey);
      return {
        key,
        legacyKey,
        allowed,
        scope: DEFAULT_SCOPE,
        effect: allowed ? 'allow' : 'deny',
      } as EffectivePermission;
    });
  }

  static async canPermissionKey(
    ctx: AuthContext,
    permissionKey: string,
    options?: { specificLegacyPermission?: string }
  ): Promise<boolean> {
    if (options?.specificLegacyPermission) {
      return LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(
        ctx,
        options.specificLegacyPermission
      );
    }

    const routeMapped = MODULE_ACTION_TO_LEGACY[permissionKey];
    if (routeMapped) {
      const legacyKeys = Array.isArray(routeMapped) ? routeMapped : [routeMapped];
      return legacyKeys.some((legacyKey) =>
        LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, legacyKey)
      );
    }

    const legacyKey = permissionKeyToLegacy(permissionKey);
    if (!legacyKey) {
      return false;
    }
    return LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, legacyKey);
  }

  static legacyToModuleAction(legacyPermission: string): { module: string; action: string } | null {
    const key = legacyPermissionToKey(legacyPermission);
    if (!key) {
      return null;
    }
    const parts = key.split('.');
    return { module: parts[0] ?? '', action: parts.slice(1).join('.') || 'view' };
  }
}
