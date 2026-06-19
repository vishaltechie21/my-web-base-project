import { supabase } from '../config/database.js';
import { mapLegacyRoleToSystemRole } from './systemRoleMap.js';
import { inferAccountClassFromLegacyRole, isPartnerLegacyRole } from './accountClass.js';
import { DesignationService } from './DesignationService.js';
import { ReportingClosureService } from './ReportingClosureService.js';
import { slugify } from './utils/slugify.js';
import { clearAuthorizationCaches } from './authContextLoader.js';
import { EntitlementService } from './EntitlementService.js';
import { resolveMemberEntitlements, normalizeOrgFeatureList } from './roleEntitlementDefaults.js';

export interface ProvisionUserInput {
  userId: string;
  legacyRole: string;
  organizationId: string | null;
  managerId?: string | null;
  designationName?: string | null;
  permissions?: string[] | null;
  features?: string[] | null;
  /** Both arrays were sent from Create/Edit User — persist exact selections. */
  explicitEntitlements?: boolean;
}

export interface ProvisionOrganizationInput {
  organizationId: string;
  name: string;
  organizationToken?: string | null;
  status?: string;
}

export interface OrgEntitlements {
  permissions: string[];
  features: string[];
}

export interface SyncUserRow {
  id: string;
  role: string;
  organization_id: string | null;
  parent_id: string | null;
  reporting_manager_id: string | null;
  manager_id: string | null;
  permissions: string[] | null;
  features: string[] | null;
  designation: string | null;
}

export interface SyncAuthorizationResult {
  dryRun: boolean;
  usersSynced: number;
  orgsActivated: number;
  closureOrgsRebuilt: number;
  skippedPartners: number;
  errors: string[];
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
      features: Array.isArray(data.features)
        ? normalizeOrgFeatureList(data.features.map(String))
        : [],
    };
  }

  private static isExplicitEntitlements(value: string[] | null | undefined): value is string[] {
    return value !== null && value !== undefined;
  }

  /**
   * Legacy rows often store `[]` before provisioning — treat as inherit-from-org, not deny-all.
   * Used by sync backfill only; Create/Edit User provisioning keeps `[]` as intentional via isExplicitEntitlements.
   */
  static normalizeLegacyExplicitEntitlements(
    value: string[] | null | undefined
  ): string[] | null {
    if (value === null || value === undefined) {
      return null;
    }
    if (!Array.isArray(value) || value.length === 0) {
      return null;
    }
    return value.map(String);
  }

  /** True when the user row has a non-empty per-user entitlement override (Create/Edit User or partial grant). */
  static hasUserLevelEntitlementOverride(
    permissions: string[] | null | undefined,
    features: string[] | null | undefined
  ): boolean {
    return (
      (Array.isArray(permissions) && permissions.length > 0) ||
      (Array.isArray(features) && features.length > 0)
    );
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
      const resolved = resolveMemberEntitlements({
        role,
        orgPermissions,
        orgFeatures: [],
        userPermissions: this.isExplicitEntitlements(explicit) ? explicit : null,
        userFeatures: null,
      });
      return resolved.permissions;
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
      const resolved = resolveMemberEntitlements({
        role,
        orgPermissions: [],
        orgFeatures,
        userPermissions: null,
        userFeatures: this.isExplicitEntitlements(explicit) ? explicit : null,
      });
      return resolved.features;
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

    const memberResolved = resolveMemberEntitlements({
      role: legacyRole,
      orgPermissions: orgEntitlements.permissions,
      orgFeatures: orgEntitlements.features,
      userPermissions: input.permissions ?? null,
      userFeatures: input.features ?? null,
      useExplicitEntitlements: input.explicitEntitlements === true,
    });
    const permissions = memberResolved.permissions;
    const features = memberResolved.features;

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
        settings: { auth_mode: 'dual' },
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

    clearAuthorizationCaches();
    EntitlementService.clearCache();

    if (options?.rebuildReportingClosure !== false) {
      await ReportingClosureService.rebuildForOrganization(organizationId);
    }
  }

  static buildSyncFields(
    row: SyncUserRow,
    orgEntitlements: OrgEntitlements
  ): Record<string, unknown> | null {
    const legacyRole = String(row.role ?? 'other').toLowerCase();
    if (isPartnerLegacyRole(legacyRole)) {
      return null;
    }

    const organizationId =
      legacyRole === 'organization' ? row.id : row.organization_id;
    const managerId =
      row.manager_id ?? row.reporting_manager_id ?? row.parent_id ?? null;

    const { permissions, features } = resolveMemberEntitlements({
      role: legacyRole,
      orgPermissions: orgEntitlements.permissions,
      orgFeatures: orgEntitlements.features,
      userPermissions: row.permissions,
      userFeatures: row.features,
    });

    const designationName =
      (typeof row.designation === 'string' && row.designation.trim()) ||
      DesignationService.defaultNameForLegacyRole(legacyRole);

    const fields: Record<string, unknown> = {
      permissions,
      features,
      designation: designationName,
      system_role: mapLegacyRoleToSystemRole(legacyRole),
      account_class: 'internal',
      manager_id: legacyRole === 'organization' ? null : managerId,
      updated_at: new Date().toISOString(),
    };

    return fields;
  }

  static async syncAllInternalUsers(options?: {
    dryRun?: boolean;
    activateDual?: boolean;
  }): Promise<SyncAuthorizationResult> {
    const dryRun = options?.dryRun ?? false;
    const activateDual = options?.activateDual ?? true;
    const result: SyncAuthorizationResult = {
      dryRun,
      usersSynced: 0,
      orgsActivated: 0,
      closureOrgsRebuilt: 0,
      skippedPartners: 0,
      errors: [],
    };

    const { data: orgUsers, error: orgError } = await supabase
      .from('users')
      .select('id, permissions, features')
      .eq('role', 'organization');

    if (orgError) {
      result.errors.push(orgError.message);
      return result;
    }

    const orgEntitlementsById = new Map<string, OrgEntitlements>();
    for (const org of orgUsers ?? []) {
      orgEntitlementsById.set(String(org.id), {
        permissions: Array.isArray(org.permissions) ? org.permissions.map(String) : [],
        features: Array.isArray(org.features) ? org.features.map(String) : [],
      });
    }

    const { data: allUsers, error: usersError } = await supabase
      .from('users')
      .select(
        'id, role, organization_id, parent_id, reporting_manager_id, manager_id, permissions, features, designation'
      );

    if (usersError) {
      result.errors.push(usersError.message);
      return result;
    }

    const designationCache = new Map<string, string>();
    const orgIdsForClosure = new Set<string>();

    for (const org of orgUsers ?? []) {
      const orgId = String(org.id);
      const members = (allUsers ?? []).filter((user) => {
        const role = String(user.role ?? '');
        if (isPartnerLegacyRole(role)) {
          return false;
        }
        return role === 'organization' ? String(user.id) === orgId : user.organization_id === orgId;
      });

      const uniqueTitles = new Set<string>();
      for (const member of members) {
        const role = String(member.role ?? '');
        const title =
          (typeof member.designation === 'string' && member.designation.trim()) ||
          DesignationService.defaultNameForLegacyRole(role);
        uniqueTitles.add(title);
      }

      if (!dryRun) {
        for (const title of uniqueTitles) {
          await DesignationService.getOrCreateCached(designationCache, orgId, title);
        }
      }
    }

    for (const user of allUsers ?? []) {
      const legacyRole = String(user.role ?? 'other');
      if (isPartnerLegacyRole(legacyRole)) {
        result.skippedPartners += 1;
        continue;
      }

      const organizationId =
        legacyRole === 'organization' ? String(user.id) : (user.organization_id as string | null);
      const orgEntitlements = organizationId
        ? orgEntitlementsById.get(organizationId) ?? { permissions: [], features: [] }
        : { permissions: [], features: [] };

      const fields = this.buildSyncFields(user as SyncUserRow, orgEntitlements);

      if (!fields) {
        continue;
      }

      if (!dryRun) {
        const row = user as SyncUserRow;
        const designationName =
          (typeof row.designation === 'string' && row.designation.trim()) ||
          DesignationService.defaultNameForLegacyRole(legacyRole);

        if (organizationId && designationName && !fields.designation_id) {
          const designationId = await DesignationService.getOrCreateCached(
            designationCache,
            organizationId,
            designationName
          );
          if (designationId) {
            fields.designation_id = designationId;
          }
        }

        const { error } = await supabase.from('users').update(fields).eq('id', user.id);
        if (error) {
          result.errors.push(`user ${user.id}: ${error.message}`);
          continue;
        }
      }

      if (organizationId) {
        orgIdsForClosure.add(organizationId);
      }
      result.usersSynced += 1;
    }

    if (!dryRun) {
      for (const orgId of orgIdsForClosure) {
        await ReportingClosureService.rebuildForOrganization(orgId);
        result.closureOrgsRebuilt += 1;
      }

      if (activateDual) {
        for (const org of orgUsers ?? []) {
          const orgId = String(org.id);
          const { data: existing } = await supabase
            .from('organizations')
            .select('settings')
            .eq('id', orgId)
            .maybeSingle();

          const settings =
            existing?.settings && typeof existing.settings === 'object'
              ? (existing.settings as Record<string, unknown>)
              : {};

          const { error } = await supabase
            .from('organizations')
            .update({
              settings: { ...settings, auth_mode: 'dual' },
              updated_at: new Date().toISOString(),
            })
            .eq('id', orgId);

          if (error) {
            result.errors.push(`org activate ${orgId}: ${error.message}`);
            continue;
          }
          result.orgsActivated += 1;
        }
      }
    } else if (activateDual) {
      result.orgsActivated = orgUsers?.length ?? 0;
    }

    if (!dryRun) {
      clearAuthorizationCaches();
      EntitlementService.clearCache();
    }

    return result;
  }
}
