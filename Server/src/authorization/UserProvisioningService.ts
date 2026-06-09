import { supabase } from '../config/database.js';
import { mapLegacyRoleToSystemRole } from './systemRoleMap.js';
import { inferAccountClassFromLegacyRole, isPartnerLegacyRole } from './accountClass.js';
import { DesignationService } from './DesignationService.js';
import { ReportingClosureService } from './ReportingClosureService.js';
import { slugify } from './utils/slugify.js';

const MANAGER_DEFAULT_MODULE_PERMISSIONS = [
  'module_access_leads',
  'module_access_deals',
  'module_access_calls',
  'module_access_tasks',
  'module_access_inventory',
  'module_access_team',
] as const;

export interface ProvisionUserInput {
  userId: string;
  legacyRole: string;
  organizationId: string | null;
  managerId?: string | null;
  designationName?: string | null;
  permissions?: string[] | null;
  features?: string[] | null;
}

export interface ProvisionOrganizationInput {
  organizationId: string;
  name: string;
  organizationToken?: string | null;
  status?: string;
}

export class UserProvisioningService {
  static async getOrganizationEntitlements(
    organizationId: string
  ): Promise<{ permissions: string[]; features: string[] }> {
    const { data, error } = await supabase
      .from('users')
      .select('permissions, features')
      .eq('id', organizationId)
      .eq('role', 'organization')
      .maybeSingle();

    if (error || !data) {
      return { permissions: [], features: [] };
    }

    return {
      permissions: Array.isArray(data.permissions) ? data.permissions.map(String) : [],
      features: Array.isArray(data.features) ? data.features.map(String) : [],
    };
  }

  static resolvePermissionsForRole(
    legacyRole: string,
    explicit: string[] | null | undefined,
    orgPermissions: string[]
  ): string[] {
    const role = legacyRole.toLowerCase();

    if (role === 'organization' || role === 'administrator') {
      return explicit ?? [];
    }

    if (role === 'hr') {
      return explicit ?? [];
    }

    if (role === 'manager' || role === 'agent') {
      const base = explicit && explicit.length > 0 ? explicit : [...orgPermissions];
      if (role === 'manager') {
        const hasModulePerm = base.some((permission) => permission.startsWith('module_access_'));
        if (!hasModulePerm) {
          return Array.from(new Set([...base, ...MANAGER_DEFAULT_MODULE_PERMISSIONS]));
        }
      }
      return base;
    }

    return explicit ?? [];
  }

  static resolveFeaturesForRole(
    legacyRole: string,
    explicit: string[] | null | undefined,
    orgFeatures: string[]
  ): string[] {
    const role = legacyRole.toLowerCase();

    if (role === 'hr') {
      return ['hrms'];
    }

    if (role === 'organization' || role === 'administrator') {
      return explicit ?? [];
    }

    if (role === 'manager' || role === 'agent') {
      return explicit && explicit.length > 0 ? explicit : [...orgFeatures];
    }

    return explicit ?? [];
  }

  static async buildUserInsertFields(
    input: ProvisionUserInput,
    options?: { linkDesignation?: boolean }
  ): Promise<Record<string, unknown>> {
    const linkDesignation = options?.linkDesignation ?? true;
    const legacyRole = input.legacyRole.toLowerCase();
    const organizationId = input.organizationId;
    const managerId = input.managerId ?? null;

    const orgEntitlements =
      organizationId && legacyRole !== 'organization'
        ? await this.getOrganizationEntitlements(organizationId)
        : { permissions: [], features: [] };

    const permissions = this.resolvePermissionsForRole(
      legacyRole,
      input.permissions,
      orgEntitlements.permissions
    );
    const features = this.resolveFeaturesForRole(
      legacyRole,
      input.features,
      orgEntitlements.features
    );

    const designationName =
      (input.designationName?.trim() ||
        DesignationService.defaultNameForLegacyRole(legacyRole)) ?? null;

    const fields: Record<string, unknown> = {
      permissions,
      features,
      designation: designationName,
    };

    if (isPartnerLegacyRole(legacyRole)) {
      fields.account_class = inferAccountClassFromLegacyRole(legacyRole);
      fields.manager_id = null;
      return fields;
    }

    const systemRole = mapLegacyRoleToSystemRole(legacyRole);
    fields.system_role = systemRole;
    fields.account_class = 'internal';
    fields.manager_id = legacyRole === 'organization' ? null : managerId;

    if (linkDesignation && organizationId && designationName) {
      const designation = await DesignationService.getOrCreate(organizationId, designationName);
      if (designation) {
        fields.designation_id = designation.id;
      }
    }

    return fields;
  }

  static async afterOrganizationCreated(input: ProvisionOrganizationInput): Promise<void> {
    const slug = slugify(input.name, input.organizationId);

    const { error } = await supabase.from('organizations').upsert(
      {
        id: input.organizationId,
        name: input.name,
        slug,
        status: input.status ?? 'active',
        organization_token: input.organizationToken ?? null,
        owner_user_id: input.organizationId,
        settings: { auth_mode: 'legacy_only' },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      console.error('[UserProvisioningService] organization upsert failed:', error.message);
    }
  }

  static async afterUserCreated(
    input: ProvisionUserInput,
    options?: {
      organizationName?: string;
      organizationToken?: string | null;
      organizationStatus?: string;
      rebuildReportingClosure?: boolean;
    }
  ): Promise<void> {
    const legacyRole = input.legacyRole.toLowerCase();
    if (isPartnerLegacyRole(legacyRole)) {
      return;
    }

    const organizationId =
      legacyRole === 'organization' ? input.userId : input.organizationId;

    if (!organizationId) {
      return;
    }

    if (legacyRole === 'organization' && options?.organizationName) {
      await this.afterOrganizationCreated({
        organizationId: input.userId,
        name: options.organizationName,
        organizationToken: options.organizationToken ?? null,
        status: options.organizationStatus ?? 'active',
      });
    }

    const fields = await this.buildUserInsertFields(input, { linkDesignation: true });
    const { designation_id: designationId, ...updateFields } = fields;

    const { error } = await supabase
      .from('users')
      .update({
        ...updateFields,
        ...(designationId ? { designation_id: designationId } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.userId);

    if (error) {
      console.error('[UserProvisioningService] user update failed:', error.message);
      return;
    }

    if (options?.rebuildReportingClosure !== false) {
      await ReportingClosureService.rebuildForOrganization(organizationId);
    }
  }
}
