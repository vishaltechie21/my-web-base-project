import { assertCanViewLead } from '../services/leadAccess.js';
import type { AuthContext, ResourceRef } from './types.js';

/**
 * Preserves existing channel_partner / independent_agent behavior.
 * Does not use designation or permission_grants.
 */
export class PartnerAccessAdapter {
  static can(ctx: AuthContext, module: string, action: string, resource?: ResourceRef): boolean {
    const role = ctx.legacyRole;

    if (role === 'independent_agent' && ctx.isApproved === false) {
      return false;
    }

    if (module === 'leads' && (action === 'view' || action === 'edit')) {
      if (!resource || resource.type !== 'lead') {
        return true;
      }
      try {
        assertCanViewLead(
          {
            organization_id: resource.organizationId ?? null,
            assigned_to: resource.assignedTo ?? null,
          },
          {
            userId: ctx.userId,
            userRole: ctx.legacyRole,
            organizationId: ctx.organizationId,
          }
        );
        return true;
      } catch {
        return false;
      }
    }

    if (module === 'leads' && action === 'view') {
      return ctx.permissions.includes('access_leads')
        || ctx.permissions.includes('access_leads_readonly')
        || role === 'channel_partner'
        || role === 'independent_agent';
    }

    return ctx.permissions.includes(`${module}.${action}`)
      || ctx.permissions.some((p) => p.startsWith(`access_${module}`));
  }
}
