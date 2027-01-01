/** Whose records a person may work on in HRMS. Everybody but an administrator stays in their own company. */

import { supabase } from '../config/database.js';
import type { CustomRequest } from '../middleware/auth.js';
import { isUuid } from '../utils/inputChecks.js';
import { resolveOrganizationScope } from '../utils/requestScope.js';
import { ServiceError } from '../utils/serviceHelpers.js';
import { getRequestAuthContext } from './requestAuthContext.js';

/** Roles that look after other people. Others need one of the permissions of the action. */
const STAFF_ROLES = new Set(['administrator', 'organization', 'hr', 'manager']);

export const LEAVE_PERMISSIONS = ['approve_leaves', 'accept_leave_request'];
// Not `manage_attendance` and `receive_leave`: every worker has those for their own entries.
export const ATTENDANCE_PERMISSIONS = ['manage_manual_attendance'];
export const SCHEDULE_PERMISSIONS = ['working_shift', 'working_days'];

const NOT_ALLOWED = 'You do not have permission to do this';

/** The company to read from. `null` is an administrator who named none. */
export const companyOf = (req: CustomRequest, requested?: unknown): string | null =>
  resolveOrganizationScope(req.userRole, req.userId ?? '', req.organizationId, requested).organizationId;

/** The company to write into. Naming another company than your own is refused. */
export function companyToWrite(req: CustomRequest, requested?: unknown): string {
  const company = companyOf(req, requested);
  if (!company) throw new ServiceError('Choose a company first', 400);
  if (requested && requested !== company) throw new ServiceError('You can only do this in your own company', 403);
  return company;
}

/** Refuses a person who does not look after staff. */
export async function assertManagesStaff(req: CustomRequest, permissions: string[]): Promise<void> {
  if (STAFF_ROLES.has(req.userRole ?? '')) return;
  const context = await getRequestAuthContext(req);
  if (!context?.permissions.some((permission) => permissions.includes(permission))) throw new ServiceError(NOT_ALLOWED, 403);
}

export interface StaffMember {
  id: string;
  organization_id: string | null;
}

/** The company a person works for. The company itself is a user too. */
export const companyOfPerson = (person: StaffMember): string => person.organization_id ?? person.id;

/** One person, when the caller's company has them. */
export async function findStaff(req: CustomRequest, personId: unknown): Promise<StaffMember> {
  const missing = new ServiceError('Employee not found', 404);
  if (!isUuid(personId)) throw missing;
  const { data, error } = await supabase.from('users').select('id, organization_id, parent_id').eq('id', personId).maybeSingle();
  if (error) throw error;
  if (!data) throw missing;
  const company = companyOf(req);
  // An administrator has no company. The parent is for accounts from before companies were kept.
  const isAdministrator = req.userRole === 'administrator';
  if (!isAdministrator && data.id !== req.userId && ![data.id, data.organization_id, data.parent_id].includes(company)) throw missing;
  return data;
}

/** The person an entry is for: yourself, or somebody of your company when you look after staff. */
export async function personToWriteFor(req: CustomRequest, requested: unknown, permissions: string[]): Promise<string> {
  const personId = requested || req.userId;
  if (personId === req.userId) return String(personId);
  await assertManagesStaff(req, permissions);
  return (await findStaff(req, personId)).id;
}
