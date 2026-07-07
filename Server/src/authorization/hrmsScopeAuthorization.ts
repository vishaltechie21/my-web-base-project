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

export interface DocumentQueryInput {
  userId?: string | string[];
  documentType?: string;
  organizationId?: string;
  managerId?: string;
}

export interface ResolvedDocumentQuery {
  organizationId?: string;
  userIds?: string[];
  documentType?: string;
}

function normalizeDocumentUserIds(userId: unknown): string[] {
  if (!userId) {
    return [];
  }
  const ids = Array.isArray(userId) ? userId : [userId];
  return ids.filter(
    (id): id is string =>
      typeof id === 'string' &&
      id.length > 30 &&
      id !== '[object Object]' &&
      !id.includes('[object')
  );
}

function hasDocumentManagePermission(ctx: AuthContext): boolean {
  return (
    ctx.permissions.includes('manage_documents') ||
    ctx.legacyRole === 'administrator' ||
    ctx.legacyRole === 'organization'
  );
}

function buildDocumentQuery(partial: {
  organizationId?: string;
  userIds?: string[];
  documentType?: string;
}): ResolvedDocumentQuery {
  const result: ResolvedDocumentQuery = {};
  if (partial.organizationId !== undefined) {
    result.organizationId = partial.organizationId;
  }
  if (partial.userIds !== undefined) {
    result.userIds = partial.userIds;
  }
  if (partial.documentType !== undefined) {
    result.documentType = partial.documentType;
  }
  return result;
}

function withDocumentType(documentType?: string) {
  return documentType !== undefined ? { documentType } : {};
}

function resolveTeamScopedDocumentUserIds(
  ctx: AuthContext,
  visibleTeamIds: string[],
  requestedUserId: string | string[] | undefined,
  documentType?: string
): ResolvedDocumentQuery {
  const scopeIds = Array.from(new Set([ctx.userId, ...visibleTeamIds]));
  const requested = normalizeDocumentUserIds(requestedUserId);

  if (requested.length === 1) {
    const id = requested[0] as string;
    return buildDocumentQuery({
      userIds: scopeIds.includes(id) ? [id] : [ctx.userId],
      ...withDocumentType(documentType),
    });
  }

  if (requested.length > 1) {
    const allowed = requested.filter((id) => scopeIds.includes(id));
    return buildDocumentQuery({
      userIds: allowed.length > 0 ? allowed : scopeIds,
      ...withDocumentType(documentType),
    });
  }

  return buildDocumentQuery({
    userIds: scopeIds,
    ...withDocumentType(documentType),
  });
}

async function resolveManagerDocumentScope(
  ctx: AuthContext,
  managerId: string,
  requestedUserId: string | string[] | undefined,
  documentType?: string
): Promise<ResolvedDocumentQuery> {
  const orgId = ctx.organizationId ?? '';
  const visibleTeamIds = orgId
    ? await HierarchyService.getVisibleTeamUserIds(orgId, managerId)
    : [];
  return resolveTeamScopedDocumentUserIds(
    { ...ctx, userId: managerId },
    visibleTeamIds,
    requestedUserId,
    documentType
  );
}

/**
 * Data-scope filters for HRMS document lists.
 * Supervisors see structural team documents; delegated visibility grants are included.
 */
export async function resolveDocumentQueryFilters(
  ctx: AuthContext,
  query: DocumentQueryInput
): Promise<ResolvedDocumentQuery> {
  const documentType = query.documentType;

  if (hasDocumentManagePermission(ctx)) {
    if (query.organizationId) {
      const resolved = buildDocumentQuery({
        organizationId: String(query.organizationId),
        ...withDocumentType(documentType),
      });
      const requested = normalizeDocumentUserIds(query.userId);
      if (requested.length === 1) {
        resolved.userIds = [requested[0] as string];
      } else if (requested.length > 1) {
        resolved.userIds = requested;
      }
      return resolved;
    }

    if (query.managerId) {
      return resolveManagerDocumentScope(
        ctx,
        String(query.managerId),
        query.userId,
        documentType
      );
    }

    const requested = normalizeDocumentUserIds(query.userId);
    if (requested.length > 0) {
      return buildDocumentQuery({
        userIds: requested,
        ...withDocumentType(documentType),
      });
    }

    return buildDocumentQuery(withDocumentType(documentType));
  }

  if (ctx.legacyRole === 'manager') {
    return resolveManagerDocumentScope(ctx, ctx.userId, query.userId, documentType);
  }

  const orgId = ctx.organizationId ?? '';
  if (orgId) {
    const visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(orgId, ctx.userId);
    if (visibleTeamIds.length > 0) {
      return resolveTeamScopedDocumentUserIds(ctx, visibleTeamIds, query.userId, documentType);
    }
  }

  const requested = normalizeDocumentUserIds(query.userId);
  if (requested.length === 1 && requested[0] === ctx.userId) {
    return buildDocumentQuery({
      userIds: [ctx.userId],
      ...withDocumentType(documentType),
    });
  }

  return buildDocumentQuery({
    userIds: [ctx.userId],
    ...withDocumentType(documentType),
  });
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
