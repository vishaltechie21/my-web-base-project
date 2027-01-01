/**
 * Who may give a user which role, in which organization.
 *
 * Creating and editing a user both accept `role` and `organization_id` from
 * the request body, and the routes only check that the caller may manage
 * users at all. Without this, anyone allowed to add an employee could add (or
 * promote someone to) a platform administrator, or write into another tenant.
 */

/** Roles that reach beyond one organization's staff. Administrators only. */
const PRIVILEGED_ROLES = new Set(['administrator', 'super_admin', 'sub_admin', 'organization']);

/** Roles a stranger may pick for themselves at public sign-up. */
const SELF_SIGNUP_ROLES = new Set(['user', 'agent', 'independent_agent', 'channel_partner']);

export interface AssignmentCaller {
  userId: string;
  role: string;
  organizationId?: string | null | undefined;
}

export function normalizeRole(role: unknown): string | null {
  const value = typeof role === 'string' ? role.trim().toLowerCase() : '';
  return value || null;
}

/** Every role the database knows. */
const KNOWN_ROLES = new Set([...PRIVILEGED_ROLES, ...SELF_SIGNUP_ROLES, 'hr', 'manager', 'other']);

export function isKnownRole(role: unknown): boolean {
  const value = normalizeRole(role);
  return value !== null && KNOWN_ROLES.has(value);
}

export function isPrivilegedRole(role: unknown): boolean {
  const value = normalizeRole(role);
  return value !== null && PRIVILEGED_ROLES.has(value);
}

/** Anything a stranger may not claim becomes a plain `user`. */
export function selfSignupRole(role: unknown): string {
  const value = normalizeRole(role);
  return value !== null && SELF_SIGNUP_ROLES.has(value) ? value : 'user';
}

/** The one organization a caller is pinned to. `null` for administrators. */
export function callerOrganization(caller: AssignmentCaller): string | null {
  if (caller.role === 'administrator') return null;
  return caller.organizationId || (caller.role === 'organization' ? caller.userId : null);
}

/** Returns the reason the assignment is refused, or `null` when it is allowed. */
export function refuseAssignment(
  caller: AssignmentCaller,
  requested: { role?: unknown; organizationId?: unknown }
): string | null {
  if (caller.role === 'administrator') return null;

  if (isPrivilegedRole(requested.role)) {
    return 'Only an administrator can assign that role';
  }

  const ownOrganization = callerOrganization(caller);
  if (!ownOrganization) return 'Your account is not linked to an organization';
  if (requested.organizationId && requested.organizationId !== ownOrganization) {
    return 'You can only manage users in your own organization';
  }
  return null;
}

/** Whether a caller may edit this existing account at all. */
export function canEditAccount(
  caller: AssignmentCaller,
  target: { id: string; role: unknown; organization_id: string | null }
): boolean {
  if (caller.role === 'administrator' || caller.userId === target.id) return true;
  if (isPrivilegedRole(target.role)) return false;
  const ownOrganization = callerOrganization(caller);
  return ownOrganization !== null && target.organization_id === ownOrganization;
}
