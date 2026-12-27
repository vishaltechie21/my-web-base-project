/** The values of a test as typed in its form, and back. */
import type { HmsLabParameter, HmsLabRange } from '@hospital/types';
import { codesOf, formulaProblem } from './labMath';

/** Every field of a range is text while it is typed. */
export type RangeDraft = Record<keyof HmsLabRange, string>;

export type ParameterDraft = Record<
  'name' | 'code' | 'section' | 'unit' | 'decimals' | 'method' | 'formula' | 'normal' | 'choices',
  string
> & {
  /** Its id once saved; made up until then. */
  key: string;
  type: HmsLabParameter['type'];
  /** Never empty: the first is edited in the row itself while it is for everyone. */
  ranges: RangeDraft[];
};

const NUMBERS = ['age_from', 'age_to', 'low', 'high', 'critical_low', 'critical_high'] as const;

export const emptyRange = (): RangeDraft => ({
  sex: '',
  age_unit: 'years',
  age_from: '',
  age_to: '',
  low: '',
  high: '',
  critical_low: '',
  critical_high: '',
  text: '',
});

export const emptyParameter = (name = ''): ParameterDraft => ({
  key: crypto.randomUUID(),
  name,
  code: '',
  section: '',
  type: 'number',
  unit: '',
  decimals: '',
  method: '',
  formula: '',
  normal: '',
  choices: '',
  ranges: [emptyRange()],
});

const shown = (value: string | number | undefined) => (value === undefined ? '' : String(value));

export function draftOf(parameter: HmsLabParameter): ParameterDraft {
  const ranges = parameter.ranges.map((range): RangeDraft => {
    const draft = emptyRange();
    for (const key of Object.keys(range) as Array<keyof HmsLabRange>) draft[key] = shown(range[key]);
    return draft;
  });
  return {
    key: parameter.id,
    name: parameter.name,
    code: parameter.code ?? '',
    section: parameter.section ?? '',
    type: parameter.type,
    unit: parameter.unit ?? '',
    decimals: shown(parameter.decimals),
    method: parameter.method ?? '',
    formula: parameter.formula ?? '',
    normal: parameter.normal ?? '',
    choices: parameter.choices?.join(', ') ?? '',
    ranges: ranges.length > 0 ? ranges : [emptyRange()],
  };
}

const answersOf = (choices: string) => choices.split(',').map((choice) => choice.trim()).filter(Boolean);

/** What is sent. The server checks it and leaves out what does not apply. */
export function parameterFrom({ key, choices, ranges, decimals, ...draft }: ParameterDraft): HmsLabParameter {
  return {
    ...draft,
    id: key,
    decimals: decimals === '' ? undefined : Number(decimals),
    choices: answersOf(choices),
    ranges: ranges
      .filter((range) => range.text.trim() || NUMBERS.some((name) => range[name].trim()))
      .map((range) => ({
        ...(range.sex && { sex: range.sex as HmsLabRange['sex'] }),
        age_unit: range.age_unit as HmsLabRange['age_unit'],
        text: range.text,
        ...Object.fromEntries(NUMBERS.filter((name) => range[name].trim()).map((name) => [name, Number(range[name])])),
      })),
  };
}

/** One range for everyone, so it can be typed in the row itself. */
export const isForEveryone = (ranges: RangeDraft[]) =>
  ranges.length === 1 && !ranges[0].sex && !ranges[0].age_from.trim() && !ranges[0].age_to.trim();

/** The first thing to correct before saving, in words, or null. */
export function draftProblem(drafts: ParameterDraft[]): string | null {
  const codes = codesOf(drafts);
  for (const [index, draft] of drafts.entries()) {
    const name = draft.name.trim();
    if (!name) return `Value ${index + 1} needs a name`;
    if (draft.type === 'choice' && answersOf(draft.choices).length === 0) return `${name}: write the answers to choose from`;
    if (draft.type === 'number' && draft.formula.trim()) {
      const problem = formulaProblem(draft.formula, codes);
      if (problem) return `${name}: ${problem}`;
    }
    for (const range of draft.ranges) {
      if (NUMBERS.some((key) => range[key].trim() && !Number.isFinite(Number(range[key])))) {
        return `${name}: ranges and ages must be numbers`;
      }
      if (range.low.trim() && range.high.trim() && Number(range.low) > Number(range.high)) {
        return `${name}: the low end of the range is above the high end`;
      }
    }
  }
  return null;
}
