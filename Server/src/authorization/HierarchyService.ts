import { supabase } from '../config/database.js';

const memoryCache = new Map<string, { descendants: string[]; expiresAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

type UserHierarchyRow = {
  id: string;
  parent_id: string | null;
  reporting_manager_id: string | null;
  manager_id?: string | null;
};

/** Align with UI / legacy hierarchy: parent_id is authoritative for team trees. */
export function resolveReportingParentId(user: UserHierarchyRow): string | null {
  return user.parent_id ?? user.reporting_manager_id ?? user.manager_id ?? null;
}

export class HierarchyService {
  static async getDescendantUserIds(
    organizationId: string,
    ancestorUserId: string
  ): Promise<string[]> {
    const cacheKey = `${organizationId}:${ancestorUserId}`;
    const cached = memoryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.descendants;
    }

    const descendants = await this.getDescendantUserIdsFromUsersTable(
      organizationId,
      ancestorUserId
    );

    memoryCache.set(cacheKey, { descendants, expiresAt: Date.now() + CACHE_TTL_MS });
    return descendants;
  }

  /**
   * Walk the full reporting tree using parent_id / reporting_manager_id (all depths).
   */
  private static async getDescendantUserIdsFromUsersTable(
    organizationId: string,
    ancestorUserId: string
  ): Promise<string[]> {
    const { data: users, error } = await supabase
      .from('users')
      .select('id, parent_id, reporting_manager_id, manager_id')
      .eq('organization_id', organizationId);

    if (error || !users) {
      return this.getDescendantUserIdsRecursive(ancestorUserId);
    }

    return this.collectDescendantsFromRows(users as UserHierarchyRow[], ancestorUserId);
  }

  private static collectDescendantsFromRows(
    users: UserHierarchyRow[],
    ancestorUserId: string
  ): string[] {
    const childrenByParent = new Map<string, string[]>();

    for (const user of users) {
      const parentId = resolveReportingParentId(user);
      if (!parentId) {
        continue;
      }
      const children = childrenByParent.get(parentId) ?? [];
      children.push(String(user.id));
      childrenByParent.set(parentId, children);
    }

    const descendants: string[] = [];
    const queue = [...(childrenByParent.get(ancestorUserId) ?? [])];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const userId = queue.shift()!;
      if (visited.has(userId)) {
        continue;
      }
      visited.add(userId);
      descendants.push(userId);
      queue.push(...(childrenByParent.get(userId) ?? []));
    }

    return descendants;
  }

  /**
   * Fallback when organization_id is unavailable — recursive BFS via parent links.
   */
  static async getDescendantUserIdsRecursive(ancestorUserId: string): Promise<string[]> {
    const descendants: string[] = [];
    const queue = [ancestorUserId];
    const visited = new Set<string>([ancestorUserId]);

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const { data, error } = await supabase
        .from('users')
        .select('id, parent_id, reporting_manager_id, manager_id')
        .or(`parent_id.eq.${currentId},reporting_manager_id.eq.${currentId}`);

      if (error) {
        break;
      }

      for (const row of (data ?? []) as UserHierarchyRow[]) {
        const childId = String(row.id);
        if (visited.has(childId)) {
          continue;
        }
        visited.add(childId);
        descendants.push(childId);
        queue.push(childId);
      }
    }

    return descendants;
  }

  /**
   * True when candidateId is ancestorUserId or any user in their reporting subtree.
   */
  static async isDescendantOf(
    organizationId: string,
    ancestorUserId: string,
    candidateId: string
  ): Promise<boolean> {
    if (ancestorUserId === candidateId) {
      return true;
    }

    const descendants = await this.getDescendantUserIds(organizationId, ancestorUserId);
    return descendants.includes(candidateId);
  }

  static clearCache(): void {
    memoryCache.clear();
  }
}
