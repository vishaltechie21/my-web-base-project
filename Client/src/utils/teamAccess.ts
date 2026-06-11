import type { OrganizationPermission } from '../types/user';

const TEAM_ADMIN_PERMISSIONS: OrganizationPermission[] = [
  'transfer_agents',
  'add_managers',
  'add_agents',
  'delete_managers',
  'delete_agents',
];

export function hasTeamAdminPermission(
  check: (permission: OrganizationPermission) => boolean
): boolean {
  return TEAM_ADMIN_PERMISSIONS.some((permission) => check(permission));
}
