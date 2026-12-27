/** The values a test reports: one row each, with the rarely needed settings folded away. */
import { useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import FormField from '@shared/components/ui/FormField';
import { Input, Select, Textarea } from '@shared/components/ui/Input';
import { emptyParameter, emptyRange, isForEveryone, type ParameterDraft, type RangeDraft } from '../parameterDraft';

interface ParameterRowsProps {
  rows: ParameterDraft[];
  onChange: (rows: ParameterDraft[]) => void;
  disabled?: boolean;
}

const RANGE_FIELDS = [
  ['age_from', 'Age from'],
  ['age_to', 'Age to'],
  ['low', 'Low'],
  ['high', 'High'],
  ['critical_low', 'Critical low'],
  ['critical_high', 'Critical high'],
] as const;

export default function ParameterRows({ rows, onChange, disabled = false }: ParameterRowsProps) {
  const [openKey, setOpenKey] = useState<string | null>(null);

  const patch = (key: string, changes: Partial<ParameterDraft>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  const patchRange = (row: ParameterDraft, index: number, changes: Partial<RangeDraft>) =>
    patch(row.key, { ranges: row.ranges.map((range, at) => (at === index ? { ...range, ...changes } : range)) });
  const moveUp = (index: number) =>
    onChange(rows.flatMap((row, at) => (at === index - 1 ? [rows[index], row] : at === index ? [] : [row])));

  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[minmax(0,1fr)_8rem_6rem_6rem_5rem] gap-2 px-2 text-[11px] font-semibold text-neutral-500 sm:grid">
        <span>Value</span>
        <span>Unit</span>
        <span>Normal from</span>
        <span>to</span>
        <span />
      </div>

      {rows.map((row, index) => {
        const open = openKey === row.key;
        const label = row.name.trim() || `value ${index + 1}`;
        return (
          <div key={row.key} className="rounded-lg border border-neutral-200 p-2">
            <div className="grid grid-cols-6 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_6rem_6rem_5rem]">
              <Input
                aria-label={`Name of value ${index + 1}`}
                value={row.name}
                onChange={(event) => patch(row.key, { name: event.target.value })}
                placeholder="Name, e.g. Haemoglobin"
                disabled={disabled}
                className="order-1 col-span-4 sm:order-none sm:col-span-1"
              />
              <Input
                aria-label={`Unit of ${label}`}
                value={row.unit}
                onChange={(event) => patch(row.key, { unit: event.target.value })}
                placeholder="Unit"
                disabled={disabled}
                className="order-3 col-span-2 sm:order-none sm:col-span-1"
              />
              {row.type !== 'number' ? (
                <Input
                  aria-label={`Normal answer of ${label}`}
                  value={row.normal}
                  onChange={(event) => patch(row.key, { normal: event.target.value })}
                  placeholder="Normal answer"
                  disabled={disabled}
                  className="order-3 col-span-4 sm:order-none sm:col-span-2"
                />
              ) : isForEveryone(row.ranges) ? (
                (['low', 'high'] as const).map((end) => (
                  <Input
                    key={end}
                    aria-label={`${end === 'low' ? 'Lowest' : 'Highest'} normal ${label}`}
                    inputMode="decimal"
                    value={row.ranges[0][end]}
                    onChange={(event) => patchRange(row, 0, { [end]: event.target.value })}
                    placeholder={end === 'low' ? 'Low' : 'High'}
                    disabled={disabled}
                    className="order-3 col-span-2 sm:order-none sm:col-span-1"
                  />
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => setOpenKey(open ? null : row.key)}
                  className="order-3 col-span-4 rounded-lg bg-neutral-100 px-2 py-1.5 text-left text-xs font-semibold text-neutral-700 hover:bg-neutral-200 sm:order-none sm:col-span-2"
                >
                  {row.ranges.length} ranges by age or gender
                </button>
              )}
              <div className="order-2 col-span-2 flex justify-end gap-1 sm:order-none sm:col-span-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  iconOnly
                  icon={`fa-solid ${open ? 'fa-chevron-up' : 'fa-sliders'}`}
                  aria-label={`${open ? 'Close' : 'Open'} more settings of ${label}`}
                  aria-expanded={open}
                  onClick={() => setOpenKey(open ? null : row.key)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  iconOnly
                  icon="fa-solid fa-xmark"
                  aria-label={`Remove ${label}`}
                  disabled={disabled || rows.length === 1}
                  onClick={() => onChange(rows.filter((other) => other.key !== row.key))}
                />
              </div>
            </div>

            {open && (
              <div className="mt-2 space-y-3 border-t border-neutral-100 pt-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <FormField label="Answer is">
                    <Select
                      value={row.type}
                      onChange={(event) => patch(row.key, { type: event.target.value as ParameterDraft['type'] })}
                    >
                      <option value="number">A number</option>
                      <option value="choice">Chosen from a list</option>
                      <option value="text">Written in words</option>
                    </Select>
                  </FormField>
                  <FormField label="Heading on report">
                    <Input value={row.section} onChange={(event) => patch(row.key, { section: event.target.value })} placeholder="e.g. Red cells" />
                  </FormField>
                  <FormField label="Method">
                    <Input value={row.method} onChange={(event) => patch(row.key, { method: event.target.value })} />
                  </FormField>
                  {row.type === 'number' && (
                    <>
                      <FormField label="Decimals">
                        <Input inputMode="numeric" value={row.decimals} onChange={(event) => patch(row.key, { decimals: event.target.value })} placeholder="e.g. 1" />
                      </FormField>
                      <FormField label="Short name" hint="Used in formulas">
                        <Input value={row.code} onChange={(event) => patch(row.key, { code: event.target.value.toUpperCase() })} placeholder="e.g. HB" />
                      </FormField>
                      <FormField label="Formula" className="col-span-2 sm:col-span-3" hint="Leave empty if it is measured. Uses the short names of this test, e.g. TC - HDL - TG / 5">
                        <Input value={row.formula} onChange={(event) => patch(row.key, { formula: event.target.value.toUpperCase() })} />
                      </FormField>
                    </>
                  )}
                  {row.type === 'choice' && (
                    <FormField label="Answers to choose from" className="col-span-2 sm:col-span-4" hint="Separate them with commas, e.g. Negative, Positive">
                      <Input value={row.choices} onChange={(event) => patch(row.key, { choices: event.target.value })} />
                    </FormField>
                  )}
                </div>

                {row.ranges.map((range, at) => (
                  <div key={at} className="grid grid-cols-2 gap-2 rounded-lg bg-neutral-50 p-2 sm:grid-cols-4">
                    <FormField label="Normal range for">
                      <Select value={range.sex} onChange={(event) => patchRange(row, at, { sex: event.target.value })}>
                        <option value="">Anyone</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                      </Select>
                    </FormField>
                    <FormField label="Age in">
                      <Select value={range.age_unit} onChange={(event) => patchRange(row, at, { age_unit: event.target.value })}>
                        <option value="years">Years</option>
                        <option value="months">Months</option>
                        <option value="days">Days</option>
                      </Select>
                    </FormField>
                    {RANGE_FIELDS.filter(([key]) => row.type === 'number' || key.startsWith('age')).map(([key, name]) => (
                      <FormField key={key} label={name}>
                        <Input inputMode="decimal" value={range[key]} onChange={(event) => patchRange(row, at, { [key]: event.target.value })} />
                      </FormField>
                    ))}
                    <FormField label="Printed instead of the numbers" className="col-span-2 sm:col-span-3">
                      <Textarea rows={2} value={range.text} onChange={(event) => patchRange(row, at, { text: event.target.value })} placeholder="e.g. Desirable: below 200" />
                    </FormField>
                    {row.ranges.length > 1 && (
                      <div className="flex items-end justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          icon="fa-solid fa-trash"
                          onClick={() => patch(row.key, { ranges: row.ranges.filter((_, other) => other !== at) })}
                        >
                          Remove range
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap justify-between gap-2">
                  <Button type="button" variant="ghost" size="sm" icon="fa-solid fa-plus" onClick={() => patch(row.key, { ranges: [...row.ranges, emptyRange()] })}>
                    Another range by age or gender
                  </Button>
                  {index > 0 && (
                    <Button type="button" variant="ghost" size="sm" icon="fa-solid fa-arrow-up" onClick={() => moveUp(index)}>
                      Move up
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}

      <Button
        type="button"
        variant="secondary"
        size="sm"
        icon="fa-solid fa-plus"
        disabled={disabled}
        onClick={() => onChange([...rows, { ...emptyParameter(), section: rows.at(-1)?.section ?? '' }])}
      >
        Add value
      </Button>
    </div>
  );
}
