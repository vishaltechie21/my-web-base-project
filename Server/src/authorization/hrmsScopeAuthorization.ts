import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { shouldEnforceNewAuthorization } from './authMode.js';
import { isModuleActionAllowed } from './serviceAuthorization.js';
import { isOrgOrAdminAccount } from './scopeAuthorization.js';
import type { LeaveRequestStatus } from '../types/hrms.js';
import { getHrmsTeamOnlyFlag } from './hrmsTeamOnly.js';
import { HierarchyService } from './HierarchyService.js';

export interface LeaveRequestFilterInput {
  status?: LeaveRequestStatus | undefined;
  startDate?: string | undefined;
  endDate?: string | undefined;
  userIds?: string[] | undefined;
  userId?: string | undefined;
  organizationId?: string | undefined;
}

export interface LeaveRequestFilters {
  userId?: string;
  userIds?: string[];
  organizationId?: string;
  managerId?: string;
  hrManagerId?: string;
  status?: LeaveRequestStatus;
  startDate?: string;
  endDate?: string;
}

function pickDefinedFilters(input: LeaveRequestFilterInput): LeaveRequestFilters {
  const filters: LeaveRequestFilters = {};
  if (input.status !== undefined) filters.status = input.status;
  if (input.startDate !== undefined) filters.startDate = input.startDate;
  if (input.endDate !== undefined) filters.endDate = input.endDate;
  if (input.userIds !== undefined) filters.userIds = input.userIds;
  if (input.userId !== undefined) filters.userId = input.userId;
  if (input.organizationId !== undefined) filters.organizationId = input.organizationId;
  return filters;
}

/**
 * Data-scope filters for leave request lists (route authz already enforced).
 * Agents/self-service users see own rows; managers see team; HR/org see broader sets.
 */
export async function resolveLeaveRequestFilters(
  ctx: AuthContext,
  query: LeaveRequestFilterInput
): Promise<LeaveRequestFilters> {
  const filters = pickDefinedFilters(query);

  const canApprove = await isModuleActionAllowed(ctx, 'hrms', 'leaves.approve');
  const mode = await AuthorizationService.getOrgAuthMode(ctx);

  if (ctx.legacyRole === 'manager') {
    filters.managerId = ctx.userId;
    if (query.userId) {
      filters.userId = query.userId;
    }
    return filters;
  }

  if (ctx.legacyRole === 'hr') {
    filters.hrManagerId = ctx.userId;
    if (query.userId) {
      filters.userId = query.userId;
    }
    return filters;
  }

  const orgId = ctx.organizationId ?? '';
  if (orgId) {
    const visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(orgId, ctx.userId);
    if (visibleTeamIds.length > 0) {
      if (query.userId) {
        if (query.userId === ctx.userId || visibleTeamIds.includes(query.userId)) {
          filters.userId = query.userId;
        } else {
          filters.userId = ctx.userId;
        }
        return filters;
      }
      filters.userIds = visibleTeamIds;
      return filters;
    }
  }

  if (ctx.legacyRole === 'agent') {
    filters.userId = ctx.userId;
    return filters;
  }

  if (shouldEnforceNewAuthorization(mode) && !canApprove && !isOrgOrAdminAccount(ctx)) {
    filters.userId = query.userId || ctx.userId;
    return filters;
  }

  filters.organizationId = query.organizationId || ctx.organizationId || ctx.userId;
  if (query.userId) {
    filters.userId = query.userId;
  }
  return filters;
}

/** Self-only balance init unless caller can approve leaves org-wide. */
export async function canInitializeLeaveBalanceForUser(
  ctx: AuthContext,
  targetUserId: string
): Promise<boolean> {
  if (ctx.userId === targetUserId) {
    if (await getHrmsTeamOnlyFlag(targetUserId)) {
      return false;
    }
    return true;
  }
  return isModuleActionAllowed(ctx, 'hrms', 'leaves.approve');
}
