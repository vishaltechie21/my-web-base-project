import type { AuthContext } from './types.js';
import { AuthorizationService } from './AuthorizationService.js';
import { shouldEnforceNewAuthorization } from './authMode.js';
import { isModuleActionAllowed } from './serviceAuthorization.js';

/** Organization or platform administrator account. */
export function isOrgOrAdminAccount(ctx: AuthContext): boolean {
  return ctx.legacyRole === 'organization' || ctx.legacyRole === 'administrator';
}

/** Any internal org member with HRMS employee visibility. */
export async function hasHrmsEmployeeAccess(ctx: AuthContext): Promise<boolean> {
  if (isOrgOrAdminAccount(ctx)) {
    return true;
  }
  return isModuleActionAllowed(ctx, 'hrms', 'employees.view');
}

/** Team / user directory visibility (managers, HR, org). */
export async function hasTeamDirectoryAccess(ctx: AuthContext): Promise<boolean> {
  if (isOrgOrAdminAccount(ctx) || ctx.legacyRole === 'hr' || ctx.legacyRole === 'manager') {
    return true;
  }
  if (await isModuleActionAllowed(ctx, 'users', 'view')) {
    return true;
  }
  return false;
}

/** Can view another employee's HRMS record (self always allowed). */
export async function canViewEmployeeRecord(
  ctx: AuthContext,
  targetEmployeeId: string
): Promise<boolean> {
  if (ctx.userId === targetEmployeeId) {
    return true;
  }
  if (await isModuleActionAllowed(ctx, 'hrms', 'attendance.manage')) {
    return true;
  }
  if (await isModuleActionAllowed(ctx, 'hrms', 'employees.view')) {
    return true;
  }
  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (!shouldEnforceNewAuthorization(mode)) {
    return ['organization', 'administrator', 'hr', 'manager'].includes(ctx.legacyRole);
  }
  return false;
}

/** Use organization-scoped session / user admin operations. */
export async function canManageOrgSessions(ctx: AuthContext): Promise<boolean> {
  if (ctx.legacyRole === 'organization') {
    return true;
  }
  if (await isModuleActionAllowed(ctx, 'users', 'view')) {
    return true;
  }
  const mode = await AuthorizationService.getOrgAuthMode(ctx);
  if (!shouldEnforceNewAuthorization(mode)) {
    return ctx.legacyRole === 'organization';
  }
  return false;
}

export async function assertOrgDashboardAccess(ctx: AuthContext): Promise<void> {
  if (isOrgOrAdminAccount(ctx)) {
    return;
  }
  const allowed = await isModuleActionAllowed(ctx, 'hrms', 'employees.view');
  if (!allowed) {
    throw new Error('Forbidden: Insufficient permissions');
  }
}

export async function assertHrDashboardAccess(ctx: AuthContext): Promise<void> {
  const allowed = await hasHrmsEmployeeAccess(ctx);
  if (!allowed) {
    throw new Error('Forbidden: Insufficient permissions');
  }
}

export async function assertManagerDashboardAccess(ctx: AuthContext): Promise<void> {
  const allowed = await hasTeamDirectoryAccess(ctx);
  if (!allowed) {
    throw new Error('Forbidden: Insufficient permissions');
  }
}

export async function assertAgentDashboardAccess(ctx: AuthContext): Promise<void> {
  const hasHrmsFeature = ctx.features.includes('hrms') || ctx.features.includes('personal_hrms') || ctx.features.some(f => f.startsWith('hrms_'));
  if (!hasHrmsFeature && !isOrgOrAdminAccount(ctx)) {
    throw new Error('Forbidden: Insufficient permissions');
  }
}

export async function assertHrmsWidgetAccess(ctx: AuthContext): Promise<void> {
  const hasHrmsFeature = ctx.features.includes('hrms') || ctx.features.includes('personal_hrms') || ctx.features.some(f => f.startsWith('hrms_'));
  if (!hasHrmsFeature && !isOrgOrAdminAccount(ctx)) {
    throw new Error('Forbidden: Insufficient permissions');
  }
}
