/** Reads and saves the deal stages of a company. They are one row of `portal_settings`. */

import { supabase } from '../config/database.js';
import { ServiceError } from '../utils/serviceHelpers.js';
import { cleanStages, DEFAULT_STAGES, FIRST_STAGE, isActive, isClosedStage, labelOf, type DealStage } from './dealStageRules.js';
import { ensureOrganizationRow } from './organizationAdminService.js';

const SETTING = 'crm_deal_stages';
const CHANGED = 'Somebody else changed the stages at the same time. Open the page again.';
const TIMELINE_BATCH = 500;

export interface DealStageSettings {
  stages: DealStage[];
  /** `null` while the company has never changed its stages. */
  updatedAt: string | null;
}
export interface DealStageChange {
  stages: unknown;
  /** Where the deals of a stage go that is switched off: from key to key. */
  moves?: Record<string, string>;
  updatedAt?: string | null;
}

interface StageDeals {
  key: string;
  label: string;
  deals: number;
}

export class DealStageService {
  static async getSettings(organizationId: string): Promise<DealStageSettings> {
    const { data, error } = await supabase
      .from('portal_settings')
      .select('value, updated_at')
      .eq('organization_id', organizationId)
      .eq('key', SETTING)
      .maybeSingle();
    if (error) throw error;
    const saved = (data?.value as { stages?: DealStage[] } | null)?.stages;
    return { stages: Array.isArray(saved) ? saved : [...DEFAULT_STAGES], updatedAt: data?.updated_at ?? null };
  }

  /** For the rest of the CRM, which must go on working when the settings cannot be read. */
  static async getStages(organizationId: string | null | undefined): Promise<DealStage[]> {
    if (!organizationId) return [...DEFAULT_STAGES];
    try {
      return (await this.getSettings(organizationId)).stages;
    } catch (error) {
      console.error('Deal stages could not be read, the usual ones are used:', error);
      return [...DEFAULT_STAGES];
    }
  }

  /** The stages of the company, when a deal may go to this one. */
  static async assertCanMoveTo(organizationId: string | null | undefined, key: string): Promise<DealStage[]> {
    const stages = await this.getStages(organizationId);
    if (!isActive(key, stages)) throw new ServiceError(`The stage "${labelOf(key, stages)}" is not in use. Choose another one.`, 400);
    return stages;
  }

  static async save(organizationId: string, actorId: string, change: DealStageChange): Promise<DealStageSettings> {
    const current = await this.getSettings(organizationId);
    if ((change.updatedAt ?? null) !== current.updatedAt) throw new ServiceError(CHANGED, 409);
    const stages = cleanStages(change.stages, current.stages);
    const moves = await this.checkMoves(organizationId, current.stages, stages, change.moves ?? {});

    // Saved before the deals are moved: nobody can put a deal in the old stage any more.
    const updatedAt = await this.write(organizationId, actorId, stages, current.updatedAt);
    for (const [from, to] of moves) await this.moveDeals(organizationId, actorId, from, to, stages);
    return { stages, updatedAt };
  }

  /** Every stage that is switched off and still has deals needs a stage for them. */
  private static async checkMoves(
    organizationId: string,
    before: DealStage[],
    after: DealStage[],
    moves: Record<string, string>
  ): Promise<[from: string, to: string][]> {
    const closing = before.filter(({ key, active }) => active && !isActive(key, after));
    const counted = await Promise.all(
      closing.map(async ({ key, label }) => ({ key, label, ...(await this.countDeals(organizationId, key)) }))
    );
    const withDeals = counted.filter(({ deals }) => deals > 0);

    const withUnits = withDeals.find(({ units }) => units > 0);
    if (withUnits) {
      throw new ServiceError(`${withUnits.units} deals in "${withUnits.label}" hold a unit. Release the units first.`, 409);
    }
    const isTarget = (key: string | undefined) => key !== undefined && isActive(key, after) && !isClosedStage(key);
    const open: StageDeals[] = withDeals.filter(({ key }) => !isTarget(moves[key])).map(({ key, label, deals }) => ({ key, label, deals }));
    if (open.length > 0) {
      const names = open.map(({ label, deals }) => `"${label}" (${deals})`).join(', ');
      throw new ServiceError(`Choose where the deals of ${names} go`, 409, { stages: open });
    }
    return withDeals.map(({ key }) => [key, moves[key]!]);
  }

  private static async countDeals(organizationId: string, key: string): Promise<{ deals: number; units: number }> {
    const count = () =>
      supabase.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId).eq('deal_stage', key);
    const [all, units] = await Promise.all([count(), count().or('plot_id.not.is.null,primary_plot_id.not.is.null,plot_ids.neq.{}')]);
    if (all.error) throw all.error;
    if (units.error) throw units.error;
    return { deals: all.count ?? 0, units: units.count ?? 0 };
  }

  private static async write(organizationId: string, actorId: string, stages: DealStage[], before: string | null): Promise<string> {
    const row = { value: { stages }, updated_by: actorId, updated_at: new Date().toISOString() };
    if (before === null) await ensureOrganizationRow(organizationId);
    const table = supabase.from('portal_settings');
    const { data, error } = await (before === null
      ? table.insert({ ...row, organization_id: organizationId, key: SETTING })
      : table.update(row).eq('organization_id', organizationId).eq('key', SETTING).eq('updated_at', before)
    ).select('updated_at');
    if (error && error.code !== '23505') throw error;
    const updatedAt = data?.[0]?.updated_at;
    if (!updatedAt) throw new ServiceError(CHANGED, 409);
    return updatedAt;
  }

  private static async moveDeals(organizationId: string, actorId: string, from: string, to: string, stages: DealStage[]): Promise<void> {
    const { data, error } = await supabase
      .from('leads')
      .update({ deal_stage: to })
      .eq('organization_id', organizationId)
      .eq('deal_stage', from)
      .is('plot_id', null)
      .is('primary_plot_id', null)
      .select('id');
    if (error) throw error;
    const events = data.map(({ id }) => stageEvent({ leadId: id, organizationId, actorId, from, to, stages, note: 'The stage was switched off.' }));
    for (let start = 0; start < events.length; start += TIMELINE_BATCH) {
      const { error: eventError } = await supabase.from('timeline_events').insert(events.slice(start, start + TIMELINE_BATCH));
      if (eventError) console.error('The history of moved deals could not be saved:', eventError);
    }
  }
}

/** The line in the history of a deal. The title keeps the keys, because other code finds events by them. */
export function stageEvent(change: {
  leadId: string;
  organizationId: string | null;
  actorId: string;
  from: string | null | undefined;
  to: string;
  stages: readonly DealStage[];
  note?: string;
}) {
  const from = change.from || FIRST_STAGE;
  return {
    lead_id: change.leadId,
    organization_id: change.organizationId,
    agent_id: change.actorId,
    event_type: 'status_change',
    event_subtype: 'stage_updated',
    title: `Deal Stage changed from ${from} to ${change.to}`,
    description: [`Deal stage was updated to ${labelOf(change.to, change.stages)}`, change.note].filter(Boolean).join('. '),
    metadata: { old_stage: from, new_stage: change.to },
    is_system: true,
  };
}
