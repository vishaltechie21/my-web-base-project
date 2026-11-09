import { supabase } from '../../../lib/supabase';
import type { StatutoryConfig, StatutoryType } from '../../../types/payroll';
import { StatutoryConfigInputSchema } from '../../../lib/payroll/validation';

export class StatutoryConfigService {
  /**
   * Fetch statutory configurations for an organization
   */
  static async getConfigs(organizationId: string): Promise<Record<StatutoryType, StatutoryConfig<any> | null>> {
    const result: Record<StatutoryType, StatutoryConfig<any> | null> = {
      PF: null,
      ESI: null,
      PT: null,
      LWF: null,
      TDS: null,
    };

    if (!organizationId) return result;

    const { data, error } = await supabase
      .from('statutory_config')
      .select('*')
      .eq('organization_id', organizationId)
      .order('effective_from', { ascending: false });

    if (error) {
      console.error('Error fetching statutory configs:', error);
      return result;
    }

    if (data) {
      for (const row of data) {
        const type = row.type as StatutoryType;
        if (!result[type]) {
          result[type] = row as StatutoryConfig<any>;
        }
      }
    }

    return result;
  }

  /**
   * Save statutory config for a specific type (PF, ESI, PT, LWF, TDS)
   */
  static async saveConfig(
    organizationId: string,
    type: StatutoryType,
    config: Record<string, unknown>,
    effectiveFrom: string = new Date().toISOString().split('T')[0]
  ): Promise<StatutoryConfig<any>> {
    const validated = StatutoryConfigInputSchema.parse({
      organization_id: organizationId,
      type,
      config,
      effective_from: effectiveFrom,
    });

    const { data, error } = await supabase
      .from('statutory_config')
      .insert([{
        organization_id: validated.organization_id,
        type: validated.type,
        config: validated.config,
        effective_from: validated.effective_from,
      }])
      .select()
      .single();

    if (error) throw new Error(error.message || `Failed to update ${type} config`);
    return data as StatutoryConfig<any>;
  }
}
