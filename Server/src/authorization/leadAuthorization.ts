import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { isModuleActionAllowed } from './serviceAuthorization.js';
import { shouldEnforceNewAuthorization } from './authMode.js';
import type { LeadAccessContext } from '../services/leadAccess.js';

/**
 * Phase 2 helpers: permission-aware lead operations alongside legacy role checks.
 * On dual/new_only orgs, permission alone decides access; legacy_only keeps role shortcuts.
 */
export async function canAssignLeads(ctx: AuthContext): Promise<boolean> {
  if (!(await isModuleActionAllowed(ctx, 'leads', 'update'))) {
    return false;
  }

  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (shouldEnforceNewAuthorization(mode)) {
    return true;
  }

  return ['administrator', 'organization', 'manager'].includes(ctx.legacyRole);
}

export async function canFilterLeadsByAgent(ctx: AuthContext): Promise<boolean> {
  if (!(await isModuleActionAllowed(ctx, 'leads', 'update'))) {
    return false;
  }

  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (shouldEnforceNewAuthorization(mode)) {
    return true;
  }

  return ['administrator', 'organization', 'manager', 'channel_partner'].includes(ctx.legacyRole);
}

export function toLeadAccessContext(ctx: AuthContext): LeadAccessContext {
  return {
    userId: ctx.userId,
    userRole: ctx.legacyRole,
    organizationId: ctx.organizationId,
  };
}

export function userCanReceiveLeadTransfers(user: {
  role: string;
  permissions?: string[] | null;
}): boolean {
  if (user.role === 'organization' || user.role === 'administrator') {
    return true;
  }
  return Array.isArray(user.permissions) && user.permissions.includes('assign_lead');
}

/** Users who create leads and can hold assignments get the lead assigned to themselves. */
export function shouldAutoAssignLeadToCreator(permissions: string[] | null | undefined): boolean {
  return Array.isArray(permissions) && permissions.includes('assign_lead');
}
