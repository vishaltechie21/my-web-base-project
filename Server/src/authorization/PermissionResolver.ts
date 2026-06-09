import type { AuthContext, EffectivePermission, PermissionScope } from './types.js';
import { LegacyPermissionEvaluator } from './LegacyPermissionEvaluator.js';
import {
  ALL_LEGACY_PERMISSION_KEYS,
  legacyPermissionToKey,
  permissionKeyToLegacy,
} from './legacyPermissionMap.js';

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

  static async canPermissionKey(ctx: AuthContext, permissionKey: string): Promise<boolean> {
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
