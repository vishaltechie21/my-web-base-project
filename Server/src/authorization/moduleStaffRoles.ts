import { PERMISSION_TO_FEATURE } from './roleEntitlementDefaults.js';

/**
 * A job a staff login can be created for.
 *
 * A caller picks a role by key and never sends permissions, so nobody can use
 * the staff screen to hand out more than the job needs. The role is kept on the
 * shared `users` row: `role = 'other'`, `designation` = the label below.
 */
export interface StaffRole {
  key: string;
  label: string;
  /** What the person can do, in one short line. */
  description?: string;
  permissions: readonly string[];
}

/** The jobs of one module. */
export interface ModuleStaffRoles {
  /** The feature an organization must have. */
  module: string;
  moduleLabel: string;
  roles: readonly StaffRole[];
  /** Only the owner gives or takes away this one. */
  managerRole: string;
  /** Chosen when the login is made, and never changed after that. */
  fixedRole?: string;
}

export const permissionsOfModule = (module: string): string[] =>
  Object.keys(PERMISSION_TO_FEATURE).filter((permission) => PERMISSION_TO_FEATURE[permission] === module);

/** True when an account holds nothing outside the module. */
export function holdsOnlyModule(module: string, permissions: unknown): boolean {
  return (
    Array.isArray(permissions) &&
    permissions.every((permission) => PERMISSION_TO_FEATURE[String(permission)] === module)
  );
}
