import type { SystemRole } from './types.js';
import { isPartnerLegacyRole } from './accountClass.js';

export function mapLegacyRoleToSystemRole(role: string | null | undefined): SystemRole | null {
  const normalized = (role ?? '').toLowerCase().trim();

  if (isPartnerLegacyRole(normalized)) {
    return null;
  }

  switch (normalized) {
    case 'administrator':
    case 'admin':
      return 'administrator';
    case 'organization':
    case 'super_admin':
    case 'superadmin':
      return 'organization';
    case 'manager':
    case 'sub_admin':
    case 'subadmin':
    case 'hr_manager':
    case 'agent':
    case 'user':
    case 'employee':
    case 'hr':
    case 'other':
      return 'user';
    default:
      return 'user';
  }
}
