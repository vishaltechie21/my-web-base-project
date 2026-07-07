import type { AuthContext } from './types.js';
import { isModuleActionAllowed } from './serviceAuthorization.js';
import type { LeadAccessContext } from '../services/leadAccess.js';
import { HierarchyService } from './HierarchyService.js';

export function userHasAssignLeadPermission(permissions: string[] | null | undefined): boolean {
  return Array.isArray(permissions) && permissions.includes('assign_lead');
}

/** User can work with leads and initiate assignment (not role-based). */
export function userCanInitiateLeadAssignment(permissions: string[] | null | undefined): boolean {
  if (!Array.isArray(permissions)) {
    return false;
  }
  return permissions.includes('assign_lead') || permissions.includes('access_leads');
}

async function hasAssignableDescendants(ctx: AuthContext): Promise<boolean> {
  const orgId =
    ctx.legacyRole === 'organization'
      ? ctx.userId
      : (ctx.organizationId ?? null);
  if (!orgId) {
    return false;
  }
  const descendants = await HierarchyService.getVisibleTeamUserIds(orgId, ctx.userId);
  return descendants.length > 0;
}

/**
 * True when the user may assign/reassign leads to others in their reporting subtree.
 * Organization/administrator: org-wide. Everyone else: lead permission + at least one descendant.
 */
export async function canAssignLeads(ctx: AuthContext): Promise<boolean> {
  if (!(await isModuleActionAllowed(ctx, 'leads', 'update'))) {
    return false;
  }

  if (ctx.legacyRole === 'organization' || ctx.legacyRole === 'administrator') {
    return true;
  }

  if (!userCanInitiateLeadAssignment(ctx.permissions)) {
    return false;
  }

  return hasAssignableDescendants(ctx);
}

export async function canFilterLeadsByAgent(ctx: AuthContext): Promise<boolean> {
  if (!(await isModuleActionAllowed(ctx, 'leads', 'update'))) {
    return false;
  }

  if (ctx.legacyRole === 'organization' || ctx.legacyRole === 'administrator') {
    return true;
  }

  if (!userCanInitiateLeadAssignment(ctx.permissions)) {
    return false;
  }

  return hasAssignableDescendants(ctx);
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
export function shouldAutoAssignLeadToCreator(
  permissions: string[] | null | undefined,
  role?: string
): boolean {
  if (!Array.isArray(permissions)) {
    return false;
  }
  if (role === 'organization') {
    return permissions.includes('assign_leads_to_organization') && !permissions.includes('assign_leads_to_organization:false');
  }
  return permissions.includes('assign_lead');
}

