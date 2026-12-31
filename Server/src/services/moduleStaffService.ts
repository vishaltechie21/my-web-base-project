/**
 * Staff logins of one module, such as Hospital or Factory.
 *
 * There is no staff table: a login is a row in the shared `users` table, so
 * sign-in, sessions and HRMS see it like any other employee.
 *
 * Every write first loads the target through `loadManagedAccount`, which only
 * ever returns an account of the caller's own organization that has nothing
 * outside this module.
 */
import { supabase } from '../config/database.js';
import { invalidateSessionCache } from '../middleware/auth.js';
import { clearAuthorizationCaches } from '../authorization/authContextLoader.js';
import { holdsOnlyModule, type ModuleStaffRoles, type StaffRole } from '../authorization/moduleStaffRoles.js';
import { ReportingClosureService } from '../authorization/ReportingClosureService.js';
import { UserProvisioningService } from '../authorization/UserProvisioningService.js';
import { hashPassword } from '../utils/passwordHash.js';
import { paginate, resolvePage, sanitizeSearch, ServiceError } from '../utils/serviceHelpers.js';
import type { PaginatedResult } from '../utils/serviceHelpers.js';
import { NotificationSocketService } from './notificationSocketService.js';

export class StaffError extends ServiceError {
  constructor(message: string, status = 400) {
    super(message, status);
    this.name = 'StaffError';
  }
}

export interface StaffCaller {
  userId: string;
  role: string;
  organizationId: string;
}

export interface StaffMember {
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
  if (!name) throw new StaffError('Name is required');
  return name;
}

/** The same 8 to 16 characters the sign-in form accepts. */
function readPassword(value: unknown): string {
  const password = typeof value === 'string' ? value : '';
  if (password.length < 8 || password.length > 16) {
    throw new StaffError('Password must be 8 to 16 characters');
  }
  return password;
}

export interface ModuleStaffOptions extends ModuleStaffRoles {
  /** Finishes a new login. If it throws, the login is removed again. */
  afterCreate?: (organizationId: string, userId: string, role: StaffRole, body: Record<string, unknown>) => Promise<void>;
}

export class ModuleStaffService {
  constructor(private readonly options: ModuleStaffOptions) {}

  private readRole(value: unknown): StaffRole {
    const role = this.options.roles.find(({ key }) => key === value);
    if (!role) throw new StaffError('Choose a valid staff role');
    return role;
  }

  private roleByLabel(label: unknown): StaffRole | undefined {
    return this.options.roles.find((role) => role.label === label);
  }

  private toMember(row: StaffRow): StaffMember {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      role: this.roleByLabel(row.designation)?.key ?? '',
      role_label: row.designation ?? '',
      created_at: row.created_at,
    };
  }

  /** A manager runs the staff list, but only the owner decides who is a manager. */
  private assertMayManageRole(caller: StaffCaller, role: StaffRole): void {
    const isOwner = caller.role === 'organization' || caller.role === 'administrator';
    if (role.key === this.options.managerRole && !isOwner) {
      throw new StaffError(`Only the organization can manage ${role.label} logins`, 403);
    }
  }

  private async buildEntitlements(
    organizationId: string,
    userId: string,
    role: StaffRole
  ): Promise<Record<string, unknown>> {
    const { module, moduleLabel } = this.options;
    const fields = await UserProvisioningService.buildUserInsertFields({
      userId,
      legacyRole: 'other',
      organizationId,
      managerId: organizationId,
      designationName: role.label,
      permissions: [...role.permissions],
      features: [module],
      explicitEntitlements: true,
    });

    // Features are capped by what the organization has, so without the module
    // the login would be created with no access at all.
    if (!Array.isArray(fields['features']) || !fields['features'].includes(module)) {
      throw new StaffError(`The ${moduleLabel} module is not enabled for this organization`, 409);
    }
    return fields;
  }

  /** What the screen offers. It never learns the permissions behind a role. */
  roles(): Array<Omit<StaffRole, 'permissions'>> {
    return this.options.roles.map(({ permissions: _permissions, ...role }) => role);
  }

  async list(
    organizationId: string,
    filters: StaffListFilters
  ): Promise<PaginatedResult<StaffMember>> {
    const page = resolvePage(filters);
    const labels = filters.role
      ? [this.readRole(filters.role).label]
      : this.options.roles.map((role) => role.label);

    let query = supabase
      .from('users')
      .select(STAFF_SELECT, { count: 'exact' })
      .eq('organization_id', organizationId)
      .eq('role', 'other')
      .in('designation', labels)
      .contains('features', [this.options.module])
      .order('name', { ascending: true })
      .range(page.from, page.to);

    if (filters.status === 'active' || filters.status === 'inactive') {
      query = query.eq('status', filters.status);
    }
    const search = sanitizeSearch(filters.search);
    if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);

    const { data, error, count } = await query;
    if (error) throw new StaffError(error.message, 500);
    return paginate(((data ?? []) as StaffRow[]).map((row) => this.toMember(row)), count ?? 0, page);
  }

  async create(
    caller: StaffCaller,
    body: Record<string, unknown>
  ): Promise<StaffMember> {
    const role = this.readRole(body['role']);
    this.assertMayManageRole(caller, role);

    const name = readName(body['name']);
    const email = text(body['email']).toLowerCase();
    if (!EMAIL.test(email)) throw new StaffError('Enter a valid email address');
    const password = readPassword(body['password']);

    const { data: taken, error: takenError } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    if (takenError) throw new StaffError(takenError.message, 500);
    if (taken) throw new StaffError('This email already has a login', 409);

    const entitlements = await this.buildEntitlements(caller.organizationId, '', role);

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
        throw new StaffError('This email already has a login', 409);
      }
      throw new StaffError(error.message, 500);
    }
    const created = data as StaffRow;

    if (this.options.afterCreate) {
      try {
        await this.options.afterCreate(caller.organizationId, created.id, role, body);
      } catch (afterError) {
        // Half a login would still block its email for the retry, so undo it.
        const { error: undoError } = await supabase.from('users').delete().eq('id', created.id);
        if (undoError) console.error('[ModuleStaffService] could not undo login:', undoError.message);
        throw afterError;
      }
    }

    // The login already works; the reporting tree is a derived index.
    try {
      await ReportingClosureService.rebuildForOrganization(caller.organizationId);
    } catch (closureError) {
      console.error('[ModuleStaffService] reporting tree rebuild failed:', closureError);
    }

    return this.toMember(created);
  }

  async update(
    caller: StaffCaller,
    id: string,
    body: Record<string, unknown>
  ): Promise<StaffMember> {
    const current = await this.loadManagedAccount(caller, id);
    const changes: Record<string, unknown> = {};

    if ('name' in body) changes['name'] = readName(body['name']);
    if ('phone' in body) changes['phone'] = text(body['phone']) || null;

    if ('status' in body) {
      if (body['status'] !== 'active' && body['status'] !== 'inactive') {
        throw new StaffError('Status must be active or inactive');
      }
      changes['status'] = body['status'];
    }

    if ('role' in body && body['role'] !== current.role) {
      const role = this.readRole(body['role']);
      this.assertMayManageRole(caller, role);
      const fixed = this.options.roles.find(({ key }) => key === this.options.fixedRole);
      if (fixed && (role === fixed || current.role === fixed.key)) {
        throw new StaffError(`Create a separate login to change to or from ${fixed.label}`, 409);
      }
      Object.assign(
        changes,
        await this.buildEntitlements(caller.organizationId, id, role)
      );
    }

    if (Object.keys(changes).length === 0) return current;

    const updated = await this.write(caller, id, changes);
    clearAuthorizationCaches();
    if (updated.status !== 'active') await this.endSessions(id);
    return updated;
  }

  async resetPassword(caller: StaffCaller, id: string, password: unknown): Promise<void> {
    await this.loadManagedAccount(caller, id);
    await this.write(caller, id, { password_hash: hashPassword(readPassword(password)) });
    await this.endSessions(id);
  }

  /** The one gate for touching an existing login. */
  private async loadManagedAccount(
    caller: StaffCaller,
    id: string
  ): Promise<StaffMember> {
    if (id === caller.userId) {
      throw new StaffError('You cannot change your own login here', 403);
    }

    const { data, error } = await supabase
      .from('users')
      .select(`${STAFF_SELECT}, permissions`)
      .eq('id', id)
      .eq('organization_id', caller.organizationId)
      .eq('role', 'other')
      .contains('features', [this.options.module])
      .maybeSingle();
    if (error) throw new StaffError(error.message, 500);

    const row = data as (StaffRow & { permissions: unknown }) | null;
    const role = this.roleByLabel(row?.designation);
    if (!row || !role) throw new StaffError('Staff login not found', 404);

    // Someone who also has CRM, HRMS or accounts rights is managed there.
    // Otherwise resetting their password would be a way into those modules.
    if (!holdsOnlyModule(this.options.module, row.permissions)) {
      throw new StaffError(
        'This person also has access to other modules. Edit them from Team Management.',
        403
      );
    }
    this.assertMayManageRole(caller, role);
    return this.toMember(row);
  }

  private async write(
    caller: StaffCaller,
    id: string,
    changes: Record<string, unknown>
  ): Promise<StaffMember> {
    const { data, error } = await supabase
      .from('users')
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('organization_id', caller.organizationId)
      .select(STAFF_SELECT)
      .single();
    if (error) throw new StaffError(error.message, 500);
    return this.toMember(data as StaffRow);
  }

  /** Signs the account out everywhere, so an old password or role stops working now. */
  private async endSessions(userId: string): Promise<void> {
    const { error } = await supabase
      .from('user_sessions')
      .update({ is_active: false, logout_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('is_active', true);
    if (error) {
      throw new StaffError('Saved, but their open sessions could not be signed out', 500);
    }
    invalidateSessionCache(undefined, userId);
    NotificationSocketService.emitSessionRevoked(userId, 'all');
  }
}
