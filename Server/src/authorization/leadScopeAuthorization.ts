import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { shouldEnforceNewAuthorization } from './authMode.js';
import { isModuleActionAllowed } from './serviceAuthorization.js';
import { isOrgOrAdminAccount } from './scopeAuthorization.js';
import { HierarchyService } from './HierarchyService.js';

/** How broadly a user may see leads in list/single-lead queries. */
export type LeadVisibilityTier = 'platform' | 'organization' | 'team' | 'own';

export async function resolveLeadVisibilityTier(ctx: AuthContext): Promise<LeadVisibilityTier> {
  if (ctx.legacyRole === 'administrator') {
    return 'platform';
  }
  if (ctx.legacyRole === 'organization') {
    return 'organization';
  }

  const orgId = ctx.organizationId ?? '';
  let descendantIds: string[] = [];
  if (orgId) {
    descendantIds = await HierarchyService.getVisibleTeamUserIds(orgId, ctx.userId);
  } else {
    // legacy fallback
    descendantIds = [];
  }
  const hasTeamVisibility = descendantIds.length > 0;

  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (shouldEnforceNewAuthorization(mode)) {
    if (isOrgOrAdminAccount(ctx)) {
      return 'organization';
    }
    if (hasTeamVisibility && (await isModuleActionAllowed(ctx, 'leads', 'view'))) {
      return 'team';
    }
    return 'own';
  }

  if (hasTeamVisibility) {
    return 'team';
  }
  return 'own';
}

export async function canViewOrganizationLeads(ctx: AuthContext): Promise<boolean> {
  const tier = await resolveLeadVisibilityTier(ctx);
  return tier === 'platform' || tier === 'organization';
}
