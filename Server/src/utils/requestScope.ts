/** Which organization a request may touch. The same rule for every module. */

export interface OrganizationScope {
  /** `null` only for an administrator who named no organization. */
  organizationId: string | null;
  actorId: string;
}

/**
 * An `administrator` may name one organization. Everybody else is held to their
 * own, whatever the request asks for.
 */
export function resolveOrganizationScope(
  userRole: string | undefined,
  userId: string,
  userOrganizationId: string | undefined,
  requestedOrganizationId?: unknown
): OrganizationScope {
  if (userRole === 'administrator') {
    const requested = typeof requestedOrganizationId === 'string' ? requestedOrganizationId.trim() : '';
    return { organizationId: requested || null, actorId: userId };
  }
  return { organizationId: userOrganizationId || userId, actorId: userId };
}
