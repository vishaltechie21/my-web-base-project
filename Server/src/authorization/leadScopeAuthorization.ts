import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { shouldEnforceNewAuthorization } from './authMode.js';
import { isModuleActionAllowed } from './serviceAuthorization.js';
import { isOrgOrAdminAccount } from './scopeAuthorization.js';

/** How broadly a user may see leads in list/single-lead queries. */
export type LeadVisibilityTier = 'platform' | 'organization' | 'team' | 'own';

export async function resolveLeadVisibilityTier(ctx: AuthContext): Promise<LeadVisibilityTier> {
  if (ctx.legacyRole === 'administrator') {
    return 'platform';
  }
  if (ctx.legacyRole === 'organization' || ctx.legacyRole === 'other') {
    return 'organization';
  }

  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (shouldEnforceNewAuthorization(mode)) {
    if (isOrgOrAdminAccount(ctx)) {
      return 'organization';
    }
    if (ctx.legacyRole === 'manager' && (await isModuleActionAllowed(ctx, 'leads', 'view'))) {
      return 'team';
    }
    return 'own';
  }

  if (ctx.legacyRole === 'manager') {
    return 'team';
  }
  return 'own';
}

export async function canViewOrganizationLeads(ctx: AuthContext): Promise<boolean> {
  const tier = await resolveLeadVisibilityTier(ctx);
  return tier === 'platform' || tier === 'organization';
}
