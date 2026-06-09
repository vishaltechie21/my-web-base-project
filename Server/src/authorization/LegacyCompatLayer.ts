import { supabase } from '../config/database.js';
import type { AuthContext } from './types.js';
import { loadAuthContext } from './authContextLoader.js';

export interface EnrichedUserResponse {
  user_id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  permissions: string[];
  organization_id: string | null;
  system_role?: string | null;
  account_class?: string;
  designation_id?: string | null;
  manager_id?: string | null;
}

export class LegacyCompatLayer {
  /**
   * Adds new authorization fields without removing or renaming existing response keys.
   * Safe when migration tables/columns are not yet applied (returns base user only).
   */
  static async enrichUserResponse(
    baseUser: EnrichedUserResponse
  ): Promise<EnrichedUserResponse> {
    try {
      const ctx = await loadAuthContext(baseUser.user_id, baseUser.role, baseUser.organization_id);
      if (!ctx) {
        return baseUser;
      }

      const { data: extra } = await supabase
        .from('users')
        .select('manager_id, designation_id, system_role, account_class')
        .eq('id', baseUser.user_id)
        .maybeSingle();

      if (!extra) {
        return baseUser;
      }

      return {
        ...baseUser,
        permissions: baseUser.permissions ?? ctx.permissions ?? [],
        system_role: (extra.system_role as string | null) ?? ctx.systemRole,
        account_class: (extra.account_class as string | undefined) ?? ctx.accountClass,
        designation_id: (extra.designation_id as string | null) ?? ctx.designationId,
        manager_id: (extra.manager_id as string | null) ?? null,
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
      legacyRole: userRole,
      permissions: [],
      features: [],
      isApproved: null,
    };
  }
}
