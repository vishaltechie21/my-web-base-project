import { supabase } from '../config/database.js';
import { HierarchyService } from './HierarchyService.js';
import { isPartnerLegacyRole } from './accountClass.js';

export class ReportingClosureService {
  static async rebuildForOrganization(organizationId: string): Promise<void> {
    const { data: users, error } = await supabase
      .from('users')
      .select('id, role, organization_id, parent_id, reporting_manager_id, manager_id')
      .or(`id.eq.${organizationId},organization_id.eq.${organizationId}`);

    if (error || !users) {
      console.error('[ReportingClosureService] fetch users failed:', error?.message);
      return;
    }

    // Clear existing reporting closure rows for this organization
    const { error: deleteError } = await supabase
      .from('reporting_closure')
      .delete()
      .eq('organization_id', organizationId);

    if (deleteError) {
      console.error('[ReportingClosureService] delete failed:', deleteError.message);
      return;
    }

    const members = users
      .filter((user) => !isPartnerLegacyRole(String(user.role ?? '')))
      .map((user) => {
        const legacyRole = String(user.role ?? '');
        const managerId =
          (user.parent_id as string | null) ??
          (user.reporting_manager_id as string | null) ??
          (user.manager_id as string | null);

        return {
          id: String(user.id),
          managerId: managerId as string | null,
        };
      });

    const parentMap = new Map<string, string | null>();
    for (const member of members) {
      parentMap.set(member.id, member.managerId);
    }

    for (const member of members) {
      await supabase.from('reporting_closure').upsert(
        {
          organization_id: organizationId,
          ancestor_id: member.id,
          descendant_id: member.id,
          depth: 0,
        },
        { onConflict: 'organization_id,ancestor_id,descendant_id' }
      );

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
        await supabase.from('reporting_closure').upsert(
          {
            organization_id: organizationId,
            ancestor_id: parentId,
            descendant_id: member.id,
            depth,
          },
          { onConflict: 'organization_id,ancestor_id,descendant_id' }
        );
        currentId = parentId;
      }
    }

    HierarchyService.clearCache();
  }
}
