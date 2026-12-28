/**
 * Typing results: Enter goes to the next value and saves after the last one.
 * High/low marks and calculated values appear as they are typed, with the
 * patient's last result beside them.
 */
import { useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import { Button } from '@shared/components/ui/Button';
import { EntryForm } from '@shared/components/ui/EntryForm';
import { Input, Select } from '@shared/components/ui/Input';
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt';
import type { HmsLabField, HmsLabOrder, HmsLabOrderItem, HmsLabResult } from '@hospital/types';
import { flagOf, isMistyped, typedFrom, withCalculated } from '../labMath';
import { FlagChip } from './LabChips';
import { errorMessage, formatDate, isSampleRejected } from './labFormat';

interface Draft {
  typed: Record<string, string>;
  notes: string;
}

const savedDraft = (item: HmsLabOrderItem): Draft => ({
  typed: typedFrom(item.fields ?? [], Object.fromEntries(item.results.map((result) => [result.id, result.value]))),
  notes: item.result_notes ?? '',
});

const ROW = 'grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1.4fr)_11rem_5.5rem_minmax(0,1.2fr)_minmax(0,1fr)]';

export interface ResultEntryProps {
  order: HmsLabOrder;
  canEnter: boolean;
  onSaved: (order: HmsLabOrder) => void;
  /** Offers "Save and review" to someone who may approve. */
  onReview?: () => void;
}

export default function ResultEntry({ order, canEnter, onSaved, onReview }: ResultEntryProps) {
  /** Only the tests that were touched, so a refresh never undoes typing. */
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [changeReason, setChangeReason] = useState('');
  const [saving, setSaving] = useState(false);
  const sampleRejected = isSampleRejected(order);
  const items = useMemo(() => order.items ?? [], [order.items]);
  const changed = items.filter((item) => drafts[item.id]);
  const editingExisting = changed.some((item) => item.results.length > 0);

  useUnsavedChangesPrompt({
    active: changed.length > 0,
    message: 'The results you typed are not saved yet.',
    confirmText: 'Leave without saving',
    source: 'lab-results',
  });

  const patch = (item: HmsLabOrderItem, change: (draft: Draft) => Draft) =>
    setDrafts((current) => ({ ...current, [item.id]: change(current[item.id] ?? savedDraft(item)) }));

  const save = async (): Promise<HmsLabOrder | null> => {
    if (changed.length === 0) return order;
    const entries = changed.map((item) => ({
      item,
      notes: drafts[item.id].notes,
      values: withCalculated(item.fields ?? [], drafts[item.id].typed),
    }));
    const wrong = entries.flatMap(({ item, values }) =>
      (item.fields ?? []).filter((field) => isMistyped(values[field.id], field.type)),
    )[0];
    if (wrong) {
      toast.error(`${wrong.name} is not a number. Write NA if it was not measured.`, { toastId: 'lab-result' });
      return null;
    }
    setSaving(true);
    try {
      const saved = await hospitalLabApi.saveResults(
        order.id,
        entries.map(({ item, values, notes }) => ({ id: item.id, values, notes })),
        changeReason.trim() || undefined,
      );
      setDrafts({});
      setChangeReason('');
      onSaved(saved);
      toast.success(saved.results_ready_at ? 'Saved. Every result is in.' : 'Results saved', { toastId: 'lab-result' });
      return saved;
    } catch (err) {
      toast.error(errorMessage(err), { toastId: 'lab-result' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const review = async () => {
    const saved = await save();
    if (!saved) return;
    if (saved.results_ready_at) onReview?.();
    else toast.info('Fill every missing value first (write NA if not measured). A remark alone does not complete a test.');
  };

  return (
    <EntryForm
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!saving) void save();
      }}
      className="space-y-3"
    >
      {items.map((item, index) => (
        <section key={item.id} className="rounded-lg border border-neutral-200 bg-white">
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-neutral-200 bg-neutral-50 px-3 py-2">
            <h3 className="text-xs font-bold text-neutral-900">{item.test_name}</h3>
            <p className="text-[11px] text-neutral-500">
              {[item.package_name, item.sample_type].filter(Boolean).join(' · ')}
            </p>
            {item.lab_note && <p className="w-full text-[11px] text-neutral-600">{item.lab_note}</p>}
          </header>
          <TestFields
            item={item}
            draft={drafts[item.id]}
            isFirst={index === 0}
            disabled={!canEnter || saving || sampleRejected}
            onType={(fieldId, value) => patch(item, (draft) => ({ ...draft, typed: { ...draft.typed, [fieldId]: value } }))}
            onNotes={(notes) => patch(item, (draft) => ({ ...draft, notes }))}
          />
        </section>
      ))}

      {canEnter && !sampleRejected && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-lg border border-neutral-200 bg-white/95 px-3 py-2 shadow-sm">
          {editingExisting ? (
            <div className="mr-auto w-full sm:w-80">
              <Input
                value={changeReason}
                maxLength={300}
                onChange={(event) => setChangeReason(event.target.value)}
                placeholder="Reason for editing saved value (optional)"
                aria-label="Reason for editing saved value"
              />
            </div>
          ) : (
            <p className="mr-auto text-[11px] text-neutral-500">
              {changed.length > 0 ? 'Not saved yet · write NA if not measured' : 'Enter: next value. Ctrl+S: save.'}
            </p>
          )}
          <Button
            type="submit"
            size="sm"
            variant={onReview ? 'secondary' : 'primary'}
            icon="fa-solid fa-floppy-disk"
            loading={saving}
            disabled={changed.length === 0}
          >
            Save
          </Button>
          {onReview && (
            <Button size="sm" icon="fa-solid fa-file-signature" disabled={saving} onClick={() => void review()}>
              Approve report
            </Button>
          )}
        </div>
      )}
    </EntryForm>
  );
}

interface TestFieldsProps {
  item: HmsLabOrderItem;
  /** Undefined while nothing was changed. */
  draft: Draft | undefined;
  isFirst: boolean;
  disabled: boolean;
  onType: (fieldId: string, value: string) => void;
  onNotes: (notes: string) => void;
}

function TestFields({ item, draft, isFirst, disabled, onType, onNotes }: TestFieldsProps) {
  const fields = useMemo(() => item.fields ?? [], [item.fields]);
  const saved = useMemo(() => savedDraft(item), [item]);
  const { typed, notes } = draft ?? saved;
  const values = useMemo(() => withCalculated(fields, typed), [fields, typed]);
  const [remarkOpen, setRemarkOpen] = useState(false);
  const previous = new Map(item.previous?.results.map((result) => [result.id, result]));

  return (
    <div className="divide-y divide-neutral-100 px-3 py-1">
      <div className={`${ROW} !hidden py-1.5 text-[11px] font-semibold text-neutral-500 sm:!grid`} aria-hidden>
        <span>Value</span>
        <span>Result</span>
        <span />
        <span>Normal range</span>
        <span>{item.previous ? `Last time, ${formatDate(item.previous.reported_at)}` : 'Last time'}</span>
      </div>
      {fields.map((field, index) => (
        <div key={field.id}>
          {field.section && field.section !== fields[index - 1]?.section && (
            <p className="pt-2 text-[11px] font-bold text-primary-700">{field.section}</p>
          )}
          <FieldRow
            field={field}
            value={values[field.id]}
            isCalculated={Boolean(field.formula) && !typed[field.id]?.trim()}
            last={previous.get(field.id)}
            autoFocus={isFirst && index === 0}
            disabled={disabled}
            onChange={(value) => onType(field.id, value)}
          />
        </div>
      ))}
      <div className="py-1.5">
        {remarkOpen || notes ? (
          <Input
            aria-label={`Remark on ${item.test_name}`}
            value={notes}
            maxLength={1000}
            disabled={disabled}
            onChange={(event) => onNotes(event.target.value)}
            placeholder="Remark, printed on the report"
          />
        ) : (
          !disabled && (
            <button type="button" onClick={() => setRemarkOpen(true)} className="text-[11px] font-semibold text-primary hover:underline">
              Add a remark
            </button>
          )
        )}
      </div>
    </div>
  );
}

interface FieldRowProps {
  field: HmsLabField;
  value: string;
  isCalculated: boolean;
  last: HmsLabResult | undefined;
  autoFocus: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}

function FieldRow({ field, value, isCalculated, last, autoFocus, disabled, onChange }: FieldRowProps) {
  const flag = flagOf(value, field);
  const control = {
    'aria-label': [field.name, field.unit].filter(Boolean).join(', '),
    value,
    disabled,
    autoFocus,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    className: flag ? 'font-bold !text-rose-700' : 'font-semibold',
    // Enter passes over a value that is already worked out.
    tabIndex: isCalculated && value ? -1 : undefined,
  };
  const lastText = last && [last.value, last.flag && `(${last.flag})`].filter(Boolean).join(' ');

  return (
    <div className={`${ROW} py-1.5`}>
      <div className="min-w-0">
        <p className="text-xs font-medium text-neutral-900">{field.name}</p>
        {isCalculated && <p className="text-[11px] text-neutral-500">Calculated{value ? '' : ' by itself'}</p>}
        <p className="whitespace-pre-line text-[11px] leading-snug text-neutral-500 sm:hidden">
          {[field.range && `Normal: ${field.range}`, lastText && `Last time: ${lastText}`].filter(Boolean).join('\n')}
        </p>
        <div className="sm:hidden"><FlagChip flag={flag} /></div>
      </div>
      {field.type === 'choice' ? (
        <Select {...control}>
          <option value="" />
          {[...new Set([...(field.choices ?? []), ...(value ? [value] : []), 'NA'])].map((choice) => (
            <option key={choice}>{choice}</option>
          ))}
        </Select>
      ) : (
        <div className="flex items-center gap-2">
          <Input
            {...control}
            type="text"
            inputMode={field.type === 'number' ? 'decimal' : undefined}
            invalid={isMistyped(value, field.type)}
            maxLength={500}
            autoComplete="off"
          />
          {field.unit && <span className="w-14 shrink-0 text-[11px] leading-tight text-neutral-500">{field.unit}</span>}
        </div>
      )}
      <div className="hidden sm:block"><FlagChip flag={flag} /></div>
      <p className="hidden whitespace-pre-line text-[11px] leading-snug text-neutral-600 sm:block">{field.range}</p>
      <p className={`hidden text-[11px] sm:block ${last?.flag ? 'font-semibold text-rose-700' : 'text-neutral-600'}`}>{lastText ?? '--'}</p>
    </div>
  );
}
