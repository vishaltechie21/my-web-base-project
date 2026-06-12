import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { getOrganizationAuthMode } from './authContextLoader.js';
import { shouldEnforceNewAuthorization } from './authMode.js';
import type { LeadAccessContext } from '../services/leadAccess.js';

/**
 * Phase 2 helpers: permission-aware lead operations alongside legacy role checks.
 * When org auth_mode is legacy_only, falls back to role-based rules.
 */
export async function canAssignLeads(ctx: AuthContext): Promise<boolean> {
  const orgId = ctx.legacyRole === 'organization' ? ctx.userId : ctx.organizationId;
  const mode = await getOrganizationAuthMode(orgId ?? null);

  if (!shouldEnforceNewAuthorization(mode)) {
    return ['administrator', 'organization', 'manager', 'channel_partner'].includes(ctx.legacyRole);
  }

  if (['administrator', 'organization', 'manager'].includes(ctx.legacyRole)) {
    return true;
  }

  return AuthorizationService.can(ctx, 'leads', 'update');
}

export async function canFilterLeadsByAgent(ctx: AuthContext): Promise<boolean> {
  const orgId = ctx.legacyRole === 'organization' ? ctx.userId : ctx.organizationId;
  const mode = await getOrganizationAuthMode(orgId ?? null);

  if (!shouldEnforceNewAuthorization(mode)) {
    return ['administrator', 'organization', 'manager', 'channel_partner'].includes(ctx.legacyRole);
  }

  if (['administrator', 'organization', 'manager', 'channel_partner'].includes(ctx.legacyRole)) {
    return true;
  }

  return AuthorizationService.can(ctx, 'leads', 'update');
}

export function toLeadAccessContext(ctx: AuthContext): LeadAccessContext {
  return {
    userId: ctx.userId,
    userRole: ctx.legacyRole,
    organizationId: ctx.organizationId,
  };
}
