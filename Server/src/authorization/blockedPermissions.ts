/**
 * Permissions an administrator switched off for one organization, kept in
 * `organizations.settings.blocked_permissions`.
 *
 * An owner may do everything inside the modules it has, so leaving a
 * permission out of `users.permissions` never took it away. This list does,
 * for the owner and for everyone in the organization.
 *
 * Null until an administrator saves the access of the organization. Until then
 * its owner also keeps a few modules that were never given, such as units.
 */
export function readBlockedPermissions(settings: unknown): string[] | null {
  if (!settings || typeof settings !== 'object') return null;
  const blocked = (settings as Record<string, unknown>).blocked_permissions;
  return Array.isArray(blocked) ? blocked.map(String) : null;
}
