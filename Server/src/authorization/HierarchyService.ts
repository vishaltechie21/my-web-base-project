import { supabase } from '../config/database.js';

const memoryCache = new Map<string, { descendants: string[]; expiresAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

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

    const { data, error } = await supabase
      .from('reporting_closure')
      .select('descendant_id')
      .eq('organization_id', organizationId)
      .eq('ancestor_id', ancestorUserId)
      .gt('depth', 0);

    if (error || !data || data.length === 0) {
      const fallback = await this.getDescendantUserIdsFallback(ancestorUserId);
      memoryCache.set(cacheKey, { descendants: fallback, expiresAt: Date.now() + CACHE_TTL_MS });
      return fallback;
    }

    const descendants = data.map((row) => String(row.descendant_id));
    memoryCache.set(cacheKey, { descendants, expiresAt: Date.now() + CACHE_TTL_MS });
    return descendants;
  }

  /**
   * Fallback when reporting_closure table has no data.
   * Fetches ALL direct reports regardless of role — any user with parent_id pointing
   * to this manager is a team member, regardless of their system role.
   */
  private static async getDescendantUserIdsFallback(managerUserId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('parent_id', managerUserId);

    if (error) {
      return [];
    }

    return (data ?? []).map((row) => String(row.id));
  }

  static clearCache(): void {
    memoryCache.clear();
  }
}
