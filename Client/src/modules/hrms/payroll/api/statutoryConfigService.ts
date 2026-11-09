import { supabase } from '@core/supabase/client';
import type { StatutoryConfig, StatutoryType, PFConfig, ESIConfig, PTConfig } from '../types';
import { StatutoryConfigInputSchema } from '../engine/validation';

export type StatutoryConfigsMap = {
  PF: StatutoryConfig<PFConfig> | null;
  ESI: StatutoryConfig<ESIConfig> | null;
  PT: StatutoryConfig<PTConfig> | null;
  LWF: StatutoryConfig<Record<string, unknown>> | null;
  TDS: StatutoryConfig<Record<string, unknown>> | null;
};

export class StatutoryConfigService {
  /**
   * Fetch latest statutory configurations for an organization.
   */
  static async getConfigs(organizationId: string): Promise<StatutoryConfigsMap> {
    const result: StatutoryConfigsMap = {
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
      .order('effective_from', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching statutory configs:', error);
      return result;
    }

    if (data) {
      for (const row of data) {
        const type = row.type as StatutoryType;
        if (type === 'PF' && !result.PF) result.PF = row as StatutoryConfig<PFConfig>;
        if (type === 'ESI' && !result.ESI) result.ESI = row as StatutoryConfig<ESIConfig>;
        if (type === 'PT' && !result.PT) result.PT = row as StatutoryConfig<PTConfig>;
        if (type === 'LWF' && !result.LWF) result.LWF = row as StatutoryConfig<Record<string, unknown>>;
        if (type === 'TDS' && !result.TDS) result.TDS = row as StatutoryConfig<Record<string, unknown>>;
      }
    }

    return result;
  }

  /**
   * Save statutory config revision for PF, ESI, PT, LWF, or TDS.
   */
  static async saveConfig(
    organizationId: string,
    type: StatutoryType,
    config: Record<string, unknown>,
    effectiveFrom: string = new Date().toISOString().split('T')[0],
    userId?: string | null
  ): Promise<StatutoryConfig<Record<string, unknown>>> {
    const validated = StatutoryConfigInputSchema.parse({
      organization_id: organizationId,
      type,
      config,
      effective_from: effectiveFrom,
    });

    const { data, error } = await supabase
      .from('statutory_config')
      .insert([
        {
          organization_id: validated.organization_id,
          type: validated.type,
          config: validated.config,
          effective_from: validated.effective_from,
        },
      ])
      .select()
      .single();

    if (error) throw new Error(error.message || `Failed to update ${type} config`);

    if (userId && data?.id) {
      await supabase.from('payroll_audit_log').insert([
        {
          organization_id: organizationId,
          entity: 'statutory_config',
          entity_id: data.id,
          action: `STATUTORY_${type}_UPDATED`,
          new_value: { effective_from: validated.effective_from, config: validated.config },
          user_id: userId,
        },
      ]);
    }

    return data as StatutoryConfig<Record<string, unknown>>;
  }
}
