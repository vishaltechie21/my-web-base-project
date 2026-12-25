/**
 * Logins for hospital staff.
 *
 * There is no staff table: a login is a row in the shared `users` table, so
 * sign-in, sessions and HRMS see it like any other employee. A doctor also gets
 * the clinical profile (`hms_doctors`) that appointments and prescriptions need.
 *
 * Every write first loads the target through `loadManagedAccount`, which only
 * ever returns a hospital-only account of the caller's own organization.
 */
import { supabase } from '../config/database.js';
import { invalidateSessionCache } from '../middleware/auth.js';
import { clearAuthorizationCaches } from '../authorization/authContextLoader.js';
import {
  DOCTOR_ROLE_KEY,
  findStaffRole,
  findStaffRoleByLabel,
  HOSPITAL_STAFF_ROLES,
  holdsOnlyHospitalPermissions,
  MANAGER_ROLE_KEY,
  type HospitalStaffRole,
} from '../authorization/hospitalStaffRoles.js';
import { ReportingClosureService } from '../authorization/ReportingClosureService.js';
import { UserProvisioningService } from '../authorization/UserProvisioningService.js';
import { hashPassword } from '../utils/passwordHash.js';
import { paginate, resolvePage, sanitizeSearch, ServiceError } from '../utils/serviceHelpers.js';
import type { PaginatedResult } from '../utils/serviceHelpers.js';
import { HospitalDoctorService } from './hospitalDoctorService.js';
import { NotificationSocketService } from './notificationSocketService.js';

export class HospitalStaffError extends ServiceError {
  constructor(message: string, status = 400) {
    super(message, status);
    this.name = 'HospitalStaffError';
  }
}

export interface StaffCaller {
  userId: string;
  role: string;
  organizationId: string;
}

export interface HospitalStaffMember {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  role: string;
  role_label: string;
  created_at: string | null;
}

export interface StaffListFilters {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  role?: string | undefined;
  status?: string | undefined;
}

interface StaffRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  designation: string | null;
  created_at: string | null;
}

const STAFF_SELECT = 'id, name, email, phone, status, designation, created_at';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readName(value: unknown): string {
  const name = text(value);
  if (!name) throw new HospitalStaffError('Name is required');
  return name;
}

/** The same 8 to 16 characters the sign-in form accepts. */
function readPassword(value: unknown): string {
  const password = typeof value === 'string' ? value : '';
  if (password.length < 8 || password.length > 16) {
    throw new HospitalStaffError('Password must be 8 to 16 characters');
  }
  return password;
}

function readRole(value: unknown): HospitalStaffRole {
  const role = findStaffRole(value);
  if (!role) throw new HospitalStaffError('Choose a valid staff role');
  return role;
}

function toMember(row: StaffRow): HospitalStaffMember {
  const role = findStaffRoleByLabel(row.designation);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    role: role?.key ?? '',
    role_label: row.designation ?? '',
    created_at: row.created_at,
  };
}

/** A manager runs the staff list, but only the owner decides who is a manager. */
function assertMayManageRole(caller: StaffCaller, role: HospitalStaffRole): void {
  const isOwner = caller.role === 'organization' || caller.role === 'administrator';
  if (role.key === MANAGER_ROLE_KEY && !isOwner) {
    throw new HospitalStaffError('Only the organization can manage Hospital Manager logins', 403);
  }
}

async function buildEntitlements(
  organizationId: string,
  userId: string,
  managerId: string,
  role: HospitalStaffRole
): Promise<Record<string, unknown>> {
  const fields = await UserProvisioningService.buildUserInsertFields({
    userId,
    legacyRole: 'other',
    organizationId,
    managerId,
    designationName: role.label,
    permissions: [...role.permissions],
    features: ['hospital'],
    explicitEntitlements: true,
  });

  // Features are capped by what the organization has, so without the module
  // the login would be created with no access at all.
  if (!Array.isArray(fields['features']) || !fields['features'].includes('hospital')) {
    throw new HospitalStaffError('The Hospital module is not enabled for this organization', 409);
  }
  return fields;
}

export class HospitalStaffService {
  static roles(): Array<{ key: string; label: string }> {
    return HOSPITAL_STAFF_ROLES.map(({ key, label }) => ({ key, label }));
  }

  static async list(
    organizationId: string,
    filters: StaffListFilters
  ): Promise<PaginatedResult<HospitalStaffMember>> {
    const page = resolvePage(filters);
    const labels = filters.role
      ? [readRole(filters.role).label]
      : HOSPITAL_STAFF_ROLES.map((role) => role.label);

    let query = supabase
      .from('users')
      .select(STAFF_SELECT, { count: 'exact' })
      .eq('organization_id', organizationId)
      .eq('role', 'other')
      .in('designation', labels)
      .contains('features', ['hospital'])
      .order('name', { ascending: true })
      .range(page.from, page.to);

    if (filters.status === 'active' || filters.status === 'inactive') {
      query = query.eq('status', filters.status);
    }
    const search = sanitizeSearch(filters.search);
    if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);

    const { data, error, count } = await query;
    if (error) throw new HospitalStaffError(error.message, 500);
    return paginate(((data ?? []) as StaffRow[]).map(toMember), count ?? 0, page);
  }

  static async create(
    caller: StaffCaller,
    body: Record<string, unknown>
  ): Promise<HospitalStaffMember> {
    const role = readRole(body['role']);
    assertMayManageRole(caller, role);

    const name = readName(body['name']);
    const email = text(body['email']).toLowerCase();
    if (!EMAIL.test(email)) throw new HospitalStaffError('Enter a valid email address');
    const password = readPassword(body['password']);

    const { data: taken, error: takenError } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    if (takenError) throw new HospitalStaffError(takenError.message, 500);
    if (taken) throw new HospitalStaffError('This email already has a login', 409);

    const entitlements = await buildEntitlements(
      caller.organizationId,
      '',
      caller.organizationId,
      role
    );

    const { data, error } = await supabase
      .from('users')
      .insert({
        ...entitlements,
        name,
        email,
        phone: text(body['phone']) || null,
        password_hash: hashPassword(password),
        role: 'other',
        status: 'active',
        organization_id: caller.organizationId,
        parent_id: caller.organizationId,
        reporting_manager_id: caller.organizationId,
      })
      .select(STAFF_SELECT)
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new HospitalStaffError('This email already has a login', 409);
      }
      throw new HospitalStaffError(error.message, 500);
    }
    const created = data as StaffRow;

    if (role.key === DOCTOR_ROLE_KEY) {
      const clinical = body['doctor'];
      try {
        await HospitalDoctorService.createForUser(caller.organizationId, {
          ...(clinical && typeof clinical === 'object' ? (clinical as Record<string, unknown>) : {}),
          user_id: created.id,
        });
      } catch (profileError) {
        // A doctor login without a clinical profile cannot be booked, and its
        // email would block the retry. Undo it rather than leave half a doctor.
        const { error: undoError } = await supabase.from('users').delete().eq('id', created.id);
        if (undoError) {
          console.error('[HospitalStaffService] could not undo login:', undoError.message);
        }
        throw profileError;
      }
    }

    // The login already works; the reporting tree is a derived index.
    try {
      await ReportingClosureService.rebuildForOrganization(caller.organizationId);
    } catch (closureError) {
      console.error('[HospitalStaffService] reporting tree rebuild failed:', closureError);
    }

    return toMember(created);
  }

  static async update(
    caller: StaffCaller,
    id: string,
    body: Record<string, unknown>
  ): Promise<HospitalStaffMember> {
    const current = await this.loadManagedAccount(caller, id);
    const changes: Record<string, unknown> = {};

    if ('name' in body) changes['name'] = readName(body['name']);
    if ('phone' in body) changes['phone'] = text(body['phone']) || null;

    if ('status' in body) {
      if (body['status'] !== 'active' && body['status'] !== 'inactive') {
        throw new HospitalStaffError('Status must be active or inactive');
      }
      changes['status'] = body['status'];
    }

    if ('role' in body && body['role'] !== current.role) {
      const role = readRole(body['role']);
      assertMayManageRole(caller, role);
      // A doctor's appointments and prescriptions hang off the clinical
      // profile, so that role is fixed when the login is created.
      if (role.key === DOCTOR_ROLE_KEY || current.role === DOCTOR_ROLE_KEY) {
        throw new HospitalStaffError('Create a separate login to change to or from Doctor', 409);
      }
      Object.assign(
        changes,
        await buildEntitlements(caller.organizationId, id, caller.organizationId, role)
      );
    }

    if (Object.keys(changes).length === 0) return current;

    const updated = await this.write(caller, id, changes);
    clearAuthorizationCaches();
    if (updated.status !== 'active') await this.endSessions(id);
    return updated;
  }

  static async resetPassword(caller: StaffCaller, id: string, password: unknown): Promise<void> {
    await this.loadManagedAccount(caller, id);
    await this.write(caller, id, { password_hash: hashPassword(readPassword(password)) });
    await this.endSessions(id);
  }

  /** The one gate for touching an existing login. */
  private static async loadManagedAccount(
    caller: StaffCaller,
    id: string
  ): Promise<HospitalStaffMember> {
    if (id === caller.userId) {
      throw new HospitalStaffError('You cannot change your own login here', 403);
    }

    const { data, error } = await supabase
      .from('users')
      .select(`${STAFF_SELECT}, permissions`)
      .eq('id', id)
      .eq('organization_id', caller.organizationId)
      .eq('role', 'other')
      .maybeSingle();
    if (error) throw new HospitalStaffError(error.message, 500);

    const row = data as (StaffRow & { permissions: unknown }) | null;
    const role = findStaffRoleByLabel(row?.designation);
    if (!row || !role) throw new HospitalStaffError('Staff login not found', 404);

    // Someone who also has CRM, HRMS or accounts rights is managed there.
    // Otherwise resetting their password would be a way into those modules.
    if (!holdsOnlyHospitalPermissions(row.permissions)) {
      throw new HospitalStaffError(
        'This person also has access to other modules. Edit them from Team Management.',
        403
      );
    }
    assertMayManageRole(caller, role);
    return toMember(row);
  }

  private static async write(
    caller: StaffCaller,
    id: string,
    changes: Record<string, unknown>
  ): Promise<HospitalStaffMember> {
    const { data, error } = await supabase
      .from('users')
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('organization_id', caller.organizationId)
      .select(STAFF_SELECT)
      .single();
    if (error) throw new HospitalStaffError(error.message, 500);
    return toMember(data as StaffRow);
  }

  /** Signs the account out everywhere, so an old password or role stops working now. */
  private static async endSessions(userId: string): Promise<void> {
    const { error } = await supabase
      .from('user_sessions')
      .update({ is_active: false, logout_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('is_active', true);
    if (error) {
      throw new HospitalStaffError('Saved, but their open sessions could not be signed out', 500);
    }
    invalidateSessionCache(undefined, userId);
    NotificationSocketService.emitSessionRevoked(userId, 'all');
  }
}
