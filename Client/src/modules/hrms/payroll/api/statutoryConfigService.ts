import { supabase } from '@core/supabase/client';
import type { StatutoryConfig, StatutoryType, PFConfig, ESIConfig, PTConfig } from '../types';
import { StatutoryConfigInputSchema } from '../engine/validation';
import { PayrollSettingsService } from './payrollSettingsService';
import { createPayrollId } from '../utils/id';

export type StatutoryConfigsMap = {
  PF: StatutoryConfig<PFConfig> | null;
  ESI: StatutoryConfig<ESIConfig> | null;
  PT: StatutoryConfig<PTConfig> | null;
  LWF: StatutoryConfig<Record<string, unknown>> | null;
  TDS: StatutoryConfig<Record<string, unknown>> | null;
};

function normalizeStatutoryEntry<T>(
  raw: unknown,
  organizationId: string,
  type: StatutoryType
): StatutoryConfig<T> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  const hasEnvelope = 'config' in obj && obj.config && typeof obj.config === 'object';
  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : `${organizationId}:${type}`,
    organization_id: typeof obj.organization_id === 'string' ? obj.organization_id : organizationId,
    type,
    config: (hasEnvelope ? obj.config : obj) as T,
    effective_from:
      typeof obj.effective_from === 'string' && obj.effective_from
        ? obj.effective_from
        : nowIso.split('T')[0],
    effective_to: typeof obj.effective_to === 'string' ? obj.effective_to : null,
    created_at: typeof obj.created_at === 'string' && obj.created_at ? obj.created_at : nowIso,
    updated_at: typeof obj.updated_at === 'string' && obj.updated_at ? obj.updated_at : nowIso,
  };
}

export class StatutoryConfigService {
  /**
   * Fetch latest statutory configurations stored in payroll_settings.statutory_configs.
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
      .from('payroll_settings')
      .select('statutory_configs')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching statutory configs:', error);
      return result;
    }

    const rawMap = (data?.statutory_configs || {}) as Partial<Record<StatutoryType, unknown>>;
    result.PF = normalizeStatutoryEntry<PFConfig>(rawMap.PF, organizationId, 'PF');
    result.ESI = normalizeStatutoryEntry<ESIConfig>(rawMap.ESI, organizationId, 'ESI');
    result.PT = normalizeStatutoryEntry<PTConfig>(rawMap.PT, organizationId, 'PT');
    result.LWF = normalizeStatutoryEntry<Record<string, unknown>>(rawMap.LWF, organizationId, 'LWF');
    result.TDS = normalizeStatutoryEntry<Record<string, unknown>>(rawMap.TDS, organizationId, 'TDS');

    return result;
  }

  /**
   * Save statutory config revision for PF, ESI, PT, LWF, or TDS into payroll_settings.statutory_configs.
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

    const settingsRow = await PayrollSettingsService.getSettings(organizationId);
    const existingMap = (settingsRow?.statutory_configs || {}) as Record<string, unknown>;
    const previousEntry = existingMap[validated.type] as Record<string, unknown> | undefined;

    const nowIso = new Date().toISOString();
    const nextEntry: StatutoryConfig<Record<string, unknown>> = {
      id: createPayrollId(),
      organization_id: validated.organization_id,
      type: validated.type,
      config: validated.config,
      effective_from: validated.effective_from,
      effective_to: null,
      created_at:
        typeof previousEntry?.created_at === 'string' && previousEntry.created_at
          ? previousEntry.created_at
          : nowIso,
      updated_at: nowIso,
    };

    const nextMap = {
      ...existingMap,
      [validated.type]: nextEntry,
    };

    const { error } = await supabase
      .from('payroll_settings')
      .update({
        statutory_configs: nextMap,
        updated_at: nowIso,
      })
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || `Failed to update ${type} config`);

    if (userId) {
      await supabase.from('payroll_audit_log').insert([
        {
          organization_id: organizationId,
          entity: 'statutory_config',
          entity_id: nextEntry.id,
          action: `STATUTORY_${type}_UPDATED`,
          old_value: previousEntry ? (previousEntry as Record<string, unknown>) : null,
          new_value: { effective_from: validated.effective_from, config: validated.config },
          user_id: userId,
        },
      ]);
    }

    return nextEntry;
  }
}
