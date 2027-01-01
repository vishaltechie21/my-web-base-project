import crypto from 'crypto';
import { supabase } from '../config/database.js';
import { clearAuthorizationCaches } from '../authorization/authContextLoader.js';
import { EntitlementService } from '../authorization/EntitlementService.js';
import { readBlockedPermissions } from '../authorization/blockedPermissions.js';
import { stripPermissionsForFeatures } from '../authorization/roleEntitlementDefaults.js';
import { slugify } from '../authorization/utils/slugify.js';
import { hashPassword } from '../utils/passwordHash.js';

const PAGE_SIZE = 1000;
const KEY_PATTERN = /^[a-z][a-z0-9_]{1,79}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STATUSES = ['active', 'suspended'];

export class OrganizationAdminError extends Error {
  constructor(message: string, readonly statusCode: number) {
    super(message);
  }
}

interface OrganizationRow {
  id: string;
  name: string;
  email: string;
  status: string;
  features: string[] | null;
  permissions: string[] | null;
  organization_token: string | null;
  created_at: string;
}

export interface ManagedOrganization {
  id: string;
  name: string;
  email: string;
  status: string;
  features: string[];
  permissions: string[];
  /** What the administrator switched off inside the modules above. Null: access was never saved. */
  blocked_permissions: string[] | null;
  organization_token: string | null;
  created_at: string;
  managers: number;
  agents: number;
  leads: number;
}

export interface OrganizationAccess {
  features: string[];
  permissions: string[];
  blockedPermissions: string[];
}

export interface OrganizationDetails {
  name?: string;
  email?: string;
  status?: string;
  password?: string;
}

const ORGANIZATION_COLUMNS = 'id, name, email, status, features, permissions, organization_token, created_at';

/** Module and permission names from a request, without repeats. */
export function cleanKeys(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((key) => typeof key !== 'string' || !KEY_PATTERN.test(key))) {
    throw new OrganizationAdminError(`${label} must be a list of names`, 400);
  }
  return [...new Set(value as string[])];
}

/** A permission is only kept with its module, and is either given or blocked, never both. */
export function cleanAccess(input: {
  features?: unknown;
  permissions?: unknown;
  blockedPermissions?: unknown;
}): OrganizationAccess {
  const features = cleanKeys(input.features, 'features');
  const permissions = stripPermissionsForFeatures(cleanKeys(input.permissions, 'permissions'), features);
  const blockedPermissions = stripPermissionsForFeatures(
    cleanKeys(input.blockedPermissions ?? [], 'blockedPermissions'),
    features
  ).filter((permission) => !permissions.includes(permission));
  return { features, permissions, blockedPermissions };
}

/** Managers and agents of each organization. Read in pages, as one read stops at 1000 rows. */
async function countStaff(): Promise<Map<string, { managers: number; agents: number }>> {
  const counts = new Map<string, { managers: number; agents: number }>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('users')
      .select('id, role, organization_id')
      .in('role', ['manager', 'agent'])
      .order('id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    for (const user of data ?? []) {
      if (!user.organization_id) continue;
      const count = counts.get(user.organization_id) ?? { managers: 0, agents: 0 };
      if (user.role === 'manager') count.managers += 1;
      else count.agents += 1;
      counts.set(user.organization_id, count);
    }
    if ((data ?? []).length < PAGE_SIZE) return counts;
  }
}

async function countLeads(organizationId: string): Promise<number> {
  const { count, error } = await supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId);
  if (error) throw error;
  return count ?? 0;
}

async function findOrganization(organizationId: string): Promise<OrganizationRow> {
  const { data, error } = await supabase
    .from('users')
    .select(ORGANIZATION_COLUMNS)
    .eq('id', organizationId)
    .eq('role', 'organization')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new OrganizationAdminError('Organization not found', 404);
  return data as OrganizationRow;
}

const newOrganizationRow = ({ id, name }: OrganizationRow) => ({
  id,
  name,
  // Two organizations may share a name, but not a slug.
  slug: `${slugify(name, id)}-${id.slice(0, 8)}`,
  owner_user_id: id,
});

/** Older companies have no row in `organizations`, and `portal_settings` needs one. */
export async function ensureOrganizationRow(organizationId: string): Promise<void> {
  const { data, error } = await supabase.from('organizations').select('id').eq('id', organizationId).maybeSingle();
  if (error) throw error;
  if (data) return;
  const { error: insertError } = await supabase.from('organizations').insert(newOrganizationRow(await findOrganization(organizationId)));
  if (insertError && insertError.code !== '23505') throw insertError;
}

/** What a platform administrator does to any organization. */
export class OrganizationAdminService {
  static async list(): Promise<ManagedOrganization[]> {
    const { data, error } = await supabase
      .from('users')
      .select(ORGANIZATION_COLUMNS)
      .eq('role', 'organization')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data ?? []) as OrganizationRow[];

    const [staff, settings, leads] = await Promise.all([
      countStaff(),
      supabase.from('organizations').select('id, settings'),
      Promise.all(rows.map((row) => countLeads(row.id))),
    ]);
    if (settings.error) throw settings.error;
    const settingsById = new Map((settings.data ?? []).map((row) => [String(row.id), row.settings]));

    return rows.map((row, index) => ({
      ...row,
      features: row.features ?? [],
      permissions: row.permissions ?? [],
      blocked_permissions: readBlockedPermissions(settingsById.get(row.id)),
      managers: staff.get(row.id)?.managers ?? 0,
      agents: staff.get(row.id)?.agents ?? 0,
      leads: leads[index] ?? 0,
    }));
  }

  /** The modules and permissions of an organization, in effect for its next request. */
  static async updateAccess(organizationId: string, access: OrganizationAccess): Promise<OrganizationAccess> {
    const organization = await findOrganization(organizationId);

    const { data: existing, error: readError } = await supabase
      .from('organizations')
      .select('settings')
      .eq('id', organizationId)
      .maybeSingle();
    if (readError) throw readError;

    // Blocked first: if the second write fails, nobody is left with more than was chosen.
    const settings = {
      ...((existing?.settings as Record<string, unknown> | null) ?? {}),
      blocked_permissions: access.blockedPermissions,
    };
    const updatedAt = new Date().toISOString();
    const { error: settingsError } = existing
      ? await supabase.from('organizations').update({ settings, updated_at: updatedAt }).eq('id', organizationId)
      : await supabase.from('organizations').insert({ ...newOrganizationRow(organization), settings });
    if (settingsError) throw settingsError;

    const { error } = await supabase
      .from('users')
      .update({ features: access.features, permissions: access.permissions, updated_at: updatedAt })
      .eq('id', organizationId)
      .eq('role', 'organization');
    if (error) throw error;

    clearAuthorizationCaches();
    EntitlementService.clearCache(organizationId);
    return access;
  }

  static async updateDetails(organizationId: string, input: OrganizationDetails): Promise<void> {
    await findOrganization(organizationId);
    const updates: Record<string, string> = {};

    if (input.name !== undefined) {
      const name = String(input.name).trim();
      if (name.length < 2) throw new OrganizationAdminError('Name must have at least 2 letters', 400);
      updates.name = name;
    }
    if (input.status !== undefined) {
      if (!STATUSES.includes(input.status)) throw new OrganizationAdminError('Status must be active or suspended', 400);
      updates.status = input.status;
    }
    // `organizations` keeps a copy of these two.
    const shared = { ...updates };

    if (input.email !== undefined) {
      const email = String(input.email).trim().toLowerCase();
      if (!EMAIL_PATTERN.test(email)) throw new OrganizationAdminError('Invalid email format', 400);
      const { data: taken, error } = await supabase
        .from('users')
        .select('id')
        .ilike('email', email.replace(/[\\%_]/g, '\\$&'))
        .neq('id', organizationId)
        .limit(1);
      if (error) throw error;
      if (taken?.length) throw new OrganizationAdminError('This email is already used by another login', 409);
      updates.email = email;
    }
    if (input.password !== undefined) {
      const { length } = String(input.password);
      if (length < 8 || length > 16) {
        throw new OrganizationAdminError('Password must be between 8 and 16 characters', 400);
      }
      updates.password_hash = hashPassword(String(input.password));
    }
    if (Object.keys(updates).length === 0) throw new OrganizationAdminError('Nothing to update', 400);

    const updatedAt = new Date().toISOString();
    const { error } = await supabase
      .from('users')
      .update({ ...updates, updated_at: updatedAt })
      .eq('id', organizationId)
      .eq('role', 'organization');
    if (error) throw error;

    if (Object.keys(shared).length > 0) {
      const { error: copyError } = await supabase
        .from('organizations')
        .update({ ...shared, updated_at: updatedAt })
        .eq('id', organizationId);
      if (copyError) throw copyError;
    }
    clearAuthorizationCaches();
  }

  /** The token a website uses to send leads. An existing one is kept, as websites already use it. */
  static async createToken(organizationId: string): Promise<string> {
    const organization = await findOrganization(organizationId);
    if (organization.organization_token) return organization.organization_token;

    const prefix = organization.name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 3) || 'org';
    const token = `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
    const { error } = await supabase
      .from('users')
      .update({ organization_token: token, updated_at: new Date().toISOString() })
      .eq('id', organizationId)
      .eq('role', 'organization');
    if (error) throw error;

    const { error: copyError } = await supabase
      .from('organizations')
      .update({ organization_token: token })
      .eq('id', organizationId);
    if (copyError) throw copyError;
    return token;
  }
}
