import { supabase } from '../config/database.js';

const memoryCache = new Map<string, { features: Set<string>; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Feature/module gates read from users.features[] on the organization user row.
 * organization_module_entitlements table is deferred to a later phase.
 */
export class EntitlementService {
  static async getEnabledModules(organizationId: string | null): Promise<Set<string>> {
    if (!organizationId) {
      return new Set();
    }

    const cached = memoryCache.get(organizationId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.features;
    }

    const features = new Set<string>();

    const { data: orgUser } = await supabase
      .from('users')
      .select('features')
      .eq('id', organizationId)
      .eq('role', 'organization')
      .maybeSingle();

    const rawFeatures = (orgUser?.features as string[] | null) ?? [];
    for (const feature of rawFeatures) {
      const normalized = feature === 'inventory_management' ? 'units' : feature;
      features.add(normalized);
    }

    memoryCache.set(organizationId, {
      features,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return features;
  }

  static async isModuleEnabled(organizationId: string | null, moduleKey: string): Promise<boolean> {
    const features = await this.getEnabledModules(organizationId);
    return features.has(moduleKey);
  }

  static clearCache(organizationId?: string): void {
    if (organizationId) {
      memoryCache.delete(organizationId);
      return;
    }
    memoryCache.clear();
  }
}
