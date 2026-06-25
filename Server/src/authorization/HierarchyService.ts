import { supabase } from '../config/database.js';

const memoryCache = new Map<string, { descendants: string[]; expiresAt: number }>();
const visibleTeamCache = new Map<string, { userIds: string[]; expiresAt: number }>();
const grantedCache = new Map<string, { userIds: string[]; expiresAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;
const GRANTED_CACHE_TTL_MS = 5 * 60 * 1000;

type UserHierarchyRow = {
  id: string;
  parent_id: string | null;
  reporting_manager_id: string | null;
  manager_id?: string | null;
  hr_manager_id?: string | null;
  role?: string | null;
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
      .select('id, parent_id, reporting_manager_id, manager_id, hr_manager_id, role')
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

    const addChild = (parentId: string, childId: string) => {
      const children = childrenByParent.get(parentId) ?? [];
      if (!children.includes(childId)) {
        children.push(childId);
        childrenByParent.set(parentId, children);
      }
    };

    for (const user of users) {
      const childId = String(user.id);
      
      const parentId = resolveReportingParentId(user);
      if (parentId) {
        addChild(parentId, childId);
      }

      if (user.hr_manager_id) {
        const hrManager = users.find((u) => u.id === user.hr_manager_id);
        if (hrManager?.role === 'hr') {
          addChild(user.hr_manager_id, childId);
        }
      }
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
    const userRoles = new Map<string, string>();

    // Fetch the role of the ancestor user first to know if we check hr_manager_id
    const { data: ancestorUser } = await supabase
      .from('users')
      .select('role')
      .eq('id', ancestorUserId)
      .maybeSingle();
    if (ancestorUser?.role) {
      userRoles.set(ancestorUserId, ancestorUser.role);
    }

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const currentRole = userRoles.get(currentId);

      const orClause = `parent_id.eq.${currentId},reporting_manager_id.eq.${currentId}${
        currentRole === 'hr' ? `,hr_manager_id.eq.${currentId}` : ''
      }`;

      const { data, error } = await supabase
        .from('users')
        .select('id, parent_id, reporting_manager_id, manager_id, hr_manager_id, role')
        .or(orClause);

      if (error) {
        break;
      }

      for (const row of (data ?? []) as UserHierarchyRow[]) {
        const childId = String(row.id);
        if (visited.has(childId)) {
          continue;
        }

        if (row.role) {
          userRoles.set(childId, row.role);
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
  /**
   * True when candidateId is ancestorUserId or any user in their structural reporting subtree.
   * Use for management actions (assign-under, transfer, delete).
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

  /**
   * True when candidateId is the viewer or in their visible team (structural + grants).
   * Use for data visibility checks.
   */
  static async isVisibleTeamMember(
    organizationId: string,
    viewerUserId: string,
    candidateId: string
  ): Promise<boolean> {
    if (viewerUserId === candidateId) {
      return true;
    }
    const visible = await this.getVisibleTeamUserIds(organizationId, viewerUserId);
    return visible.includes(candidateId);
  }

  /**
   * Structural reporting descendants only (parent_id / reporting_manager_id tree).
   * Use for management actions: transfer, delete, assign-under, etc.
   */
  static async getStructuralDescendantUserIds(
    organizationId: string,
    ancestorUserId: string
  ): Promise<string[]> {
    return this.getDescendantUserIds(organizationId, ancestorUserId);
  }

  /**
   * User IDs visible via explicit grants (anchors + optional subtrees).
   * Does not include structural reporting descendants.
   */
  static async getGrantedVisibleUserIds(
    organizationId: string,
    viewerId: string
  ): Promise<string[]> {
    const cacheKey = `${organizationId}:${viewerId}:granted`;
    const cached = grantedCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.userIds;
    }

    const { data: grants, error } = await supabase
      .from('hierarchy_visibility_grants')
      .select('anchor_id, include_subtree')
      .eq('organization_id', organizationId)
      .eq('viewer_id', viewerId);

    if (error || !grants || grants.length === 0) {
      grantedCache.set(cacheKey, { userIds: [], expiresAt: Date.now() + GRANTED_CACHE_TTL_MS });
      return [];
    }

    const visible = new Set<string>();

    for (const grant of grants) {
      const anchorId = String(grant.anchor_id);
      visible.add(anchorId);

      if (grant.include_subtree) {
        const subtree = await this.getDescendantUserIds(organizationId, anchorId);
        for (const id of subtree) {
          visible.add(id);
        }
      }
    }

    visible.delete(viewerId);

    const userIds = Array.from(visible);
    grantedCache.set(cacheKey, { userIds, expiresAt: Date.now() + GRANTED_CACHE_TTL_MS });
    return userIds;
  }

  /**
   * Structural descendants + delegated grants for data scoping (leads, calls, tasks, counts).
   * Falls back to direct parent_id children when organizationId is unavailable.
   */
  static async resolveDataScopeUserIds(
    organizationId: string | null | undefined,
    viewerUserId: string
  ): Promise<string[]> {
    const orgId = organizationId ?? null;
    if (orgId) {
      return this.getVisibleTeamUserIds(orgId, viewerUserId);
    }

    const { data: legacyDescendants } = await supabase
      .from('users')
      .select('id')
      .eq('parent_id', viewerUserId);

    return (legacyDescendants || []).map((u) => String(u.id));
  }

  /**
   * All team members the user may view: structural descendants + delegated visibility grants.
   * Use for data visibility: leads, attendance, leaves, my-team, dashboards.
   */
  static async getVisibleTeamUserIds(
    organizationId: string,
    viewerUserId: string
  ): Promise<string[]> {
    const cacheKey = `${organizationId}:${viewerUserId}:visible`;
    const cached = visibleTeamCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.userIds;
    }

    const [structural, granted] = await Promise.all([
      this.getDescendantUserIds(organizationId, viewerUserId),
      this.getGrantedVisibleUserIds(organizationId, viewerUserId),
    ]);

    const merged = Array.from(new Set([...structural, ...granted]));
    visibleTeamCache.set(cacheKey, { userIds: merged, expiresAt: Date.now() + CACHE_TTL_MS });
    return merged;
  }

  static clearCacheForUser(organizationId: string, userId: string): void {
    memoryCache.delete(`${organizationId}:${userId}`);
    visibleTeamCache.delete(`${organizationId}:${userId}:visible`);
    grantedCache.delete(`${organizationId}:${userId}:granted`);
  }

  static clearCache(): void {
    memoryCache.clear();
    visibleTeamCache.clear();
    grantedCache.clear();
  }
}
