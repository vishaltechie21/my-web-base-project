import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { shouldEnforceNewAuthorization } from './authMode.js';
import { isModuleActionAllowed } from './serviceAuthorization.js';
import { isOrgOrAdminAccount } from './scopeAuthorization.js';
import { HierarchyService } from './HierarchyService.js';
import { supabase } from '../config/database.js';
import { ControllerAuthError } from './controllerAuthorization.js';

export type SessionAccessScope =
  | { type: 'organization'; organizationId: string }
  | { type: 'users'; userIds: string[] };

export async function canViewSessions(ctx: AuthContext): Promise<boolean> {
  if (ctx.legacyRole === 'organization' || ctx.legacyRole === 'administrator') {
    return true;
  }

  if (await isModuleActionAllowed(ctx, 'sessions', 'view')) {
    return true;
  }

  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (!shouldEnforceNewAuthorization(mode)) {
    return ctx.legacyRole === 'organization';
  }

  return false;
}

export async function canRevokeSessions(ctx: AuthContext): Promise<boolean> {
  if (ctx.legacyRole === 'organization' || ctx.legacyRole === 'administrator') {
    return true;
  }

  if (await isModuleActionAllowed(ctx, 'sessions', 'revoke')) {
    return true;
  }

  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (!shouldEnforceNewAuthorization(mode)) {
    return ctx.legacyRole === 'organization';
  }

  return false;
}

export async function canViewPerformanceReports(ctx: AuthContext): Promise<boolean> {
  if (ctx.legacyRole === 'organization' || ctx.legacyRole === 'administrator') {
    return true;
  }

  if (await isModuleActionAllowed(ctx, 'sessions', 'reports')) {
    return true;
  }

  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (!shouldEnforceNewAuthorization(mode)) {
    return ctx.legacyRole === 'organization';
  }

  return false;
}

/** Alias for performance report target-user checks (same visible team as sessions). */
export async function resolvePerformanceReportAccessScope(
  ctx: AuthContext
): Promise<SessionAccessScope | null> {
  if (!(await canViewPerformanceReports(ctx))) {
    return null;
  }

  if (ctx.legacyRole === 'organization') {
    return { type: 'organization', organizationId: ctx.userId };
  }

  const orgId = ctx.organizationId ?? null;
  if (!orgId) {
    return { type: 'users', userIds: [ctx.userId] };
  }

  const visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(orgId, ctx.userId);
  const userIds = Array.from(new Set([ctx.userId, ...visibleTeamIds]));
  return { type: 'users', userIds };
}

export async function assertPerformanceReportUserInScope(
  ctx: AuthContext,
  targetUserId: string
): Promise<void> {
  const scope = await resolvePerformanceReportAccessScope(ctx);
  if (!scope) {
    throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions');
  }

  if (scope.type === 'users') {
    if (!scope.userIds.includes(targetUserId)) {
      throw new ControllerAuthError(403, 'Forbidden: User is outside your visible team');
    }
    return;
  }

  const { data: profile, error } = await supabase
    .from('users')
    .select('organization_id')
    .eq('id', targetUserId)
    .maybeSingle();

  if (error || !profile || profile.organization_id !== scope.organizationId) {
    throw new ControllerAuthError(403, 'Forbidden: User is outside your organization');
  }
}

/** Who the caller may see sessions for (self + visible team, or full org). */
export async function resolveSessionAccessScope(
  ctx: AuthContext
): Promise<SessionAccessScope | null> {
  if (!(await canViewSessions(ctx))) {
    return null;
  }

  if (ctx.legacyRole === 'organization') {
    return { type: 'organization', organizationId: ctx.userId };
  }

  const orgId = ctx.organizationId ?? null;
  if (!orgId) {
    return { type: 'users', userIds: [ctx.userId] };
  }

  const visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(orgId, ctx.userId);
  const userIds = Array.from(new Set([ctx.userId, ...visibleTeamIds]));
  return { type: 'users', userIds };
}

export async function assertSessionUserInScope(
  ctx: AuthContext,
  targetUserId: string
): Promise<void> {
  const scope = await resolveSessionAccessScope(ctx);
  if (!scope) {
    throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions');
  }

  if (scope.type === 'users') {
    if (!scope.userIds.includes(targetUserId)) {
      throw new ControllerAuthError(403, 'Forbidden: Session user is outside your visible team');
    }
    return;
  }

  const { data: profile, error } = await supabase
    .from('users')
    .select('organization_id')
    .eq('id', targetUserId)
    .maybeSingle();

  if (error || !profile || profile.organization_id !== scope.organizationId) {
    throw new ControllerAuthError(403, 'Forbidden: Session user is outside your organization');
  }
}

export function isOrgWideSessionScope(scope: SessionAccessScope | null): boolean {
  return scope?.type === 'organization';
}

export function isOrgOrAdminViewer(ctx: AuthContext): boolean {
  return isOrgOrAdminAccount(ctx);
}
