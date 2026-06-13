import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { getOrganizationAuthMode } from './authContextLoader.js';
import { shouldEnforceNewAuthorization } from './authMode.js';

/**
 * Phase 2 service-layer gate: uses AuthorizationService on dual/new_only orgs,
 * returns true on legacy_only/shadow (route middleware + legacy role checks remain authoritative).
 */
export async function isModuleActionAllowed(
  ctx: AuthContext,
  module: string,
  action: string
): Promise<boolean> {
  const orgId = ctx.legacyRole === 'organization' ? ctx.userId : ctx.organizationId;
  const mode = await getOrganizationAuthMode(orgId ?? null);

  if (!shouldEnforceNewAuthorization(mode)) {
    return true;
  }

  return AuthorizationService.can(ctx, module, action);
}

export async function assertModuleAction(
  ctx: AuthContext,
  module: string,
  action: string
): Promise<void> {
  const allowed = await isModuleActionAllowed(ctx, module, action);
  if (!allowed) {
    throw new Error('Forbidden: Insufficient permissions');
  }
}
