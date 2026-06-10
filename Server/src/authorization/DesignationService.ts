import { supabase } from '../config/database.js';
import { slugify } from './utils/slugify.js';

export class DesignationService {
  static defaultNameForLegacyRole(legacyRole: string): string {
    switch (legacyRole.toLowerCase()) {
      case 'organization':
        return 'Organization Administrator';
      case 'manager':
        return 'Manager';
      case 'agent':
        return 'Agent';
      case 'hr':
        return 'HR Executive';
      case 'administrator':
        return 'Administrator';
      default:
        return 'Team Member';
    }
  }

  static async getOrCreate(
    organizationId: string,
    name: string
  ): Promise<{ id: string; name: string } | null> {
    const trimmed = name.trim();
    if (!trimmed || !organizationId) {
      return null;
    }

    const titleSlug = slugify(trimmed, trimmed);

    const { data: existing, error: lookupError } = await supabase
      .from('designations')
      .select('id, name')
      .eq('organization_id', organizationId)
      .eq('slug', titleSlug)
      .maybeSingle();

    if (lookupError) {
      console.error('[DesignationService] lookup failed:', lookupError.message);
      return null;
    }

    if (existing?.id) {
      return { id: String(existing.id), name: String(existing.name) };
    }

    const { data: inserted, error: insertError } = await supabase
      .from('designations')
      .insert({
        organization_id: organizationId,
        name: trimmed,
        slug: titleSlug,
        is_active: true,
        updated_at: new Date().toISOString(),
      })
      .select('id, name')
      .single();

    if (insertError || !inserted?.id) {
      console.error('[DesignationService] insert failed:', insertError?.message);
      return null;
    }

    return { id: String(inserted.id), name: String(inserted.name) };
  }

  /** In-memory cache for bulk sync — key: `${organizationId}:${slug}` */
  static async getOrCreateCached(
    cache: Map<string, string>,
    organizationId: string,
    name: string
  ): Promise<string | null> {
    const trimmed = name.trim();
    if (!trimmed || !organizationId) {
      return null;
    }

    const titleSlug = slugify(trimmed, trimmed);
    const cacheKey = `${organizationId}:${titleSlug}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const designation = await this.getOrCreate(organizationId, trimmed);
    if (!designation?.id) {
      return null;
    }

    cache.set(cacheKey, designation.id);
    return designation.id;
  }
}
