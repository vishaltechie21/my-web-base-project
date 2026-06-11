import type { OrganizationPermission } from '../types/user';

const TEAM_ADD_PERMISSIONS: OrganizationPermission[] = [
  'add_agents',
  'add_managers',
  'create_employees',
];

const TEAM_ADMIN_PERMISSIONS: OrganizationPermission[] = [
  'transfer_agents',
  ...TEAM_ADD_PERMISSIONS,
  'delete_managers',
  'delete_agents',
];

export function hasTeamAddPermission(
  check: (permission: OrganizationPermission) => boolean
): boolean {
  return TEAM_ADD_PERMISSIONS.some((permission) => check(permission));
}

export function hasTeamTransferPermission(
  check: (permission: OrganizationPermission) => boolean
): boolean {
  return check('transfer_agents');
}

export function hasTeamAdminPermission(
  check: (permission: OrganizationPermission) => boolean
): boolean {
  return TEAM_ADMIN_PERMISSIONS.some((permission) => check(permission));
}
