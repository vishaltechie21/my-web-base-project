/**
 * The stages a deal goes through. Each company may rename, add, order and switch them off.
 *
 * `key` is what `leads.deal_stage` holds and never changes. `label` is what people see.
 * The keys of the six system stages are used all over the CRM (unit holds, expiry,
 * won and lost), so a company that calls Closed Won "Loan Disbursed" still works.
 */

import { fail, text } from '../utils/inputChecks.js';

/** What is asked when a deal is moved to the stage. */
export type StageForm = 'none' | 'project' | 'visit' | 'quotation' | 'unit_hold' | 'won_unit' | 'won_amount' | 'lost';

export interface DealStage {
  key: string;
  label: string;
  form: StageForm;
  color: string;
  active: boolean;
}

export const FIRST_STAGE = 'Qualified';
export const VISIT_STAGE = 'Site Visit';
export const CLOSED_STAGES = ['Closed Won', 'Closed Lost'];

/** What a company has that never changed its stages. */
export const DEFAULT_STAGES: readonly DealStage[] = [
  { key: FIRST_STAGE, label: FIRST_STAGE, form: 'project', color: 'success', active: true },
  { key: VISIT_STAGE, label: VISIT_STAGE, form: 'visit', color: 'primary', active: true },
  { key: 'Quotation', label: 'Quotation', form: 'quotation', color: 'info', active: true },
  { key: 'Negotiation', label: 'Negotiation', form: 'unit_hold', color: 'warning', active: true },
  { key: 'Closed Won', label: 'Closed Won', form: 'won_unit', color: 'success', active: true },
  { key: 'Closed Lost', label: 'Closed Lost', form: 'lost', color: 'error', active: true },
];

/** The stages where a company can choose what is asked. The first one is used when nothing is sent. */
const FORMS: Record<string, StageForm[]> = {
  [FIRST_STAGE]: ['project', 'none'],
  'Closed Won': ['won_unit', 'won_amount'],
};
const SYSTEM_FORMS = new Map(DEFAULT_STAGES.map(({ key, form }) => [key, form]));
const ALWAYS_ON = [FIRST_STAGE, ...CLOSED_STAGES];
const COLORS = ['success', 'primary', 'info', 'warning', 'error', 'purple', 'neutral'];
/** Words the Deals page uses for something else. */
const RESERVED = ['all', 'other', 'null', 'not set'];
const MAX_ACTIVE = 12;
const MAX_STORED = 60;
/** No commas, quotes or brackets: a key is part of an address and of a filter. */
const LABEL = /^[\p{L}\p{M}\p{N} /&-]{2,40}$/u;

const plain = (value: string) => value.trim().toLowerCase();
export const isClosedStage = (key: unknown) => CLOSED_STAGES.includes(String(key));
/** A stage nobody knows is shown by its key, never as a blank. */
export const labelOf = (key: string | null | undefined, stages: readonly DealStage[]) =>
  stages.find((stage) => stage.key === (key || FIRST_STAGE))?.label ?? String(key);
export const isActive = (key: string, stages: readonly DealStage[]) => stages.some((stage) => stage.key === key && stage.active);
/** Where a deal goes back to when its units are released. */
export const stageWithoutUnits = (stages: readonly DealStage[]) => (isActive(VISIT_STAGE, stages) ? VISIT_STAGE : FIRST_STAGE);

/** The first stage, then the company's own order, then won and lost. */
const rank = ({ key }: DealStage) => (key === FIRST_STAGE ? 0 : isClosedStage(key) ? 2 + CLOSED_STAGES.indexOf(key) : 1);

/**
 * Checks what was sent and gives the list to save. A new stage comes without a key
 * and gets its first name as key. A stage that was left out stays, switched off, so
 * old deals and history can still be read.
 */
export function cleanStages(input: unknown, saved: readonly DealStage[]): DealStage[] {
  if (!Array.isArray(input) || input.length > MAX_STORED) return fail('Send the list of stages');
  const known = new Map([...DEFAULT_STAGES, ...saved].map((stage) => [stage.key, stage]));
  const usedKeys = new Set([...RESERVED, ...[...known.keys()].map(plain)]);
  const seen = new Set<string>();

  const stages = input.map((value): DealStage => {
    const row = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    const label = text(row['label'], 60).replace(/\s+/g, ' ');
    if (!LABEL.test(label)) return fail(`"${label}": a stage name has 2 to 40 letters, numbers, spaces, - / or &`);

    let key = text(row['key'], 60);
    if (!key) {
      key = label;
      if (usedKeys.has(plain(key))) return fail(`"${label}" is already a stage. Switch that one on, or choose another name.`);
      usedKeys.add(plain(key));
    } else if (!known.has(key)) return fail(`The stage "${label}" was not found. Open the page again.`);
    if (seen.has(key)) return fail(`"${label}" is there twice`);
    seen.add(key);

    const forms = FORMS[key] ?? [SYSTEM_FORMS.get(key) ?? 'none'];
    return {
      key,
      label,
      form: forms.find((form) => form === row['form']) ?? forms[0]!,
      color: COLORS.find((color) => color === row['color']) ?? known.get(key)?.color ?? 'neutral',
      active: ALWAYS_ON.includes(key) || row['active'] !== false,
    };
  });
  for (const stage of known.values()) {
    if (!seen.has(stage.key)) stages.push({ ...stage, active: ALWAYS_ON.includes(stage.key) });
  }

  const active = stages.filter((stage) => stage.active);
  if (active.length > MAX_ACTIVE) return fail(`At most ${MAX_ACTIVE} stages can be on`);
  const twice = active.find((stage, index) => active.findIndex(({ label }) => plain(label) === plain(stage.label)) !== index);
  if (twice) return fail(`Two stages are called "${twice.label}"`);
  // Otherwise a unit could stay on hold after its deal is won.
  const holdsUnits = active.find(({ form }) => form === 'quotation' || form === 'unit_hold');
  if (holdsUnits && active.some(({ form }) => form === 'won_amount')) {
    return fail(`"${holdsUnits.label}" works with units, so winning a deal must ask for the unit too`);
  }
  return stages.sort((a, b) => rank(a) - rank(b));
}
