import '../config/env.js';
import { supabase } from '../config/database.js';
import { mapLegacyRoleToSystemRole } from '../authorization/systemRoleMap.js';
import { inferAccountClassFromLegacyRole, isPartnerLegacyRole } from '../authorization/accountClass.js';

export interface MigrationResult {
  dryRun: boolean;
  organizationsCreated: number;
  usersUpdated: number;
  designationsCreated: number;
  designationsLinked: number;
  closureRowsCreated: number;
  skippedPartners: number;
  errors: string[];
}

function slugify(name: string, id: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return base || `org-${id.slice(0, 8)}`;
}

export async function runAuthorizationDataMigration(options: {
  dryRun?: boolean;
}): Promise<MigrationResult> {
  const dryRun = options.dryRun ?? false;
  const result: MigrationResult = {
    dryRun,
    organizationsCreated: 0,
    usersUpdated: 0,
    designationsCreated: 0,
    designationsLinked: 0,
    closureRowsCreated: 0,
    skippedPartners: 0,
    errors: [],
  };

  const { data: orgUsers, error: orgError } = await supabase
    .from('users')
    .select('id, name, email, status, organization_token')
    .eq('role', 'organization');

  if (orgError) {
    result.errors.push(orgError.message);
    return result;
  }

  for (const orgUser of orgUsers ?? []) {
    const orgId = String(orgUser.id);
    const slug = slugify(String(orgUser.name ?? 'org'), orgId);

    if (!dryRun) {
      const { error } = await supabase.from('organizations').upsert(
        {
          id: orgId,
          name: orgUser.name,
          slug,
          status: orgUser.status ?? 'active',
          organization_token: orgUser.organization_token,
          owner_user_id: orgId,
          settings: { auth_mode: 'legacy_only' },
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (error) {
        result.errors.push(`org ${orgId}: ${error.message}`);
        continue;
      }
    }
    result.organizationsCreated += 1;
  }

  const { data: allUsers, error: usersError } = await supabase
    .from('users')
    .select('id, role, organization_id, parent_id, reporting_manager_id, designation');

  if (usersError) {
    result.errors.push(usersError.message);
    return result;
  }

  for (const user of allUsers ?? []) {
    const legacyRole = String(user.role ?? 'other');
    const accountClass = inferAccountClassFromLegacyRole(legacyRole);
    const managerId = user.reporting_manager_id ?? user.parent_id ?? null;

    if (isPartnerLegacyRole(legacyRole)) {
      if (!dryRun) {
        await supabase
          .from('users')
          .update({
            account_class: accountClass,
            manager_id: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id);
      }
      result.skippedPartners += 1;
      continue;
    }

    const systemRole = mapLegacyRoleToSystemRole(legacyRole);

    if (!dryRun) {
      const { error } = await supabase
        .from('users')
        .update({
          system_role: systemRole,
          account_class: 'internal',
          manager_id: managerId,
          designation_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) {
        result.errors.push(`user ${user.id}: ${error.message}`);
        continue;
      }
    }
    result.usersUpdated += 1;
  }

  const designationIdByOrgAndSlug = new Map<string, string>();

  for (const orgUser of orgUsers ?? []) {
    const orgId = String(orgUser.id);
    const orgMembers = (allUsers ?? []).filter((u) => {
      const role = String(u.role ?? '');
      if (isPartnerLegacyRole(role)) {
        return false;
      }
      return role === 'organization' ? String(u.id) === orgId : u.organization_id === orgId;
    });

    const uniqueTitles = new Set<string>();
    for (const member of orgMembers) {
      const title = typeof member.designation === 'string' ? member.designation.trim() : '';
      if (title.length > 0) {
        uniqueTitles.add(title);
      }
    }

    for (const title of uniqueTitles) {
      const titleSlug = slugify(title, title);
      const mapKey = `${orgId}:${titleSlug}`;

      if (!designationIdByOrgAndSlug.has(mapKey)) {
        if (!dryRun) {
          const { data: inserted, error } = await supabase
            .from('designations')
            .upsert(
              {
                organization_id: orgId,
                name: title,
                slug: titleSlug,
                is_active: true,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'organization_id,slug' }
            )
            .select('id')
            .single();

          if (error) {
            result.errors.push(`designation ${orgId}/${titleSlug}: ${error.message}`);
            continue;
          }
          if (inserted?.id) {
            designationIdByOrgAndSlug.set(mapKey, String(inserted.id));
          }
        }
        result.designationsCreated += 1;
      }
    }

    for (const member of orgMembers) {
      const title = typeof member.designation === 'string' ? member.designation.trim() : '';
      if (!title) {
        continue;
      }
      const titleSlug = slugify(title, title);
      const mapKey = `${orgId}:${titleSlug}`;
      if (dryRun) {
        result.designationsLinked += 1;
        continue;
      }

      const designationId = designationIdByOrgAndSlug.get(mapKey);
      if (!designationId) {
        continue;
      }

      const { error } = await supabase
        .from('users')
        .update({
          designation_id: designationId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', member.id);

      if (error) {
        result.errors.push(`link designation ${member.id}: ${error.message}`);
        continue;
      }
      result.designationsLinked += 1;
    }
  }

  const usersByOrg = new Map<string, Array<{ id: string; managerId: string | null }>>();

  for (const user of allUsers ?? []) {
    const legacyRole = String(user.role ?? 'other');
    if (isPartnerLegacyRole(legacyRole)) {
      continue;
    }

    const orgId =
      legacyRole === 'organization'
        ? String(user.id)
        : (user.organization_id as string | null);

    if (!orgId) {
      continue;
    }

    const managerId = user.reporting_manager_id ?? user.parent_id ?? null;
    const list = usersByOrg.get(orgId) ?? [];
    list.push({ id: String(user.id), managerId: managerId as string | null });
    usersByOrg.set(orgId, list);
  }

  for (const [orgId, members] of usersByOrg) {
    const parentMap = new Map<string, string | null>();
    for (const member of members) {
      parentMap.set(member.id, member.managerId);
    }

    for (const member of members) {
      if (!dryRun) {
        await supabase.from('reporting_closure').upsert(
          {
            organization_id: orgId,
            ancestor_id: member.id,
            descendant_id: member.id,
            depth: 0,
          },
          { onConflict: 'organization_id,ancestor_id,descendant_id' }
        );
      }
      result.closureRowsCreated += 1;

      let currentId: string | null = member.id;
      let depth = 0;
      const visited = new Set<string>();

      while (currentId && !visited.has(currentId)) {
        visited.add(currentId);
        const parentId: string | null = parentMap.get(currentId) ?? null;
        if (!parentId) {
          break;
        }
        depth += 1;
        if (!dryRun) {
          await supabase.from('reporting_closure').upsert(
            {
              organization_id: orgId,
              ancestor_id: parentId,
              descendant_id: member.id,
              depth,
            },
            { onConflict: 'organization_id,ancestor_id,descendant_id' }
          );
        }
        result.closureRowsCreated += 1;
        currentId = parentId;
      }
    }
  }

  return result;
}

const isMain = process.argv[1]?.includes('migrateAuthorizationData');
if (isMain) {
  const dryRun = process.argv.includes('--dry-run');
  runAuthorizationDataMigration({ dryRun })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.errors.length > 0 ? 1 : 0);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
