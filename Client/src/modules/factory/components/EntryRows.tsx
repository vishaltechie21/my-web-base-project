/** Rows of number boxes, large enough for a phone: sizes of a product, or materials of a challan. */
import type { CSSProperties, ReactNode } from 'react';
import { Input, Select } from '@shared/components/ui';
import { cn } from '@shared/utils/cn';
import { toNumber } from '@shared/utils/formatters';
import { useFactorySetup } from '../factoryQueries';

/** What was typed, by row and box. */
export type Entries = Record<number, Record<string, string | undefined>>;

export interface EntryRow {
  key: number;
  label: string;
  note?: string;
  /** Read out with the name of each box. */
  name: string;
  /** What a box means while it is empty, by box. */
  placeholders?: Record<string, string>;
}

export default function EntryRows({
  title,
  action,
  boxes,
  rows,
  values,
  onType,
  reasonFor = [],
  isWide = false,
}: {
  title: ReactNode;
  action?: ReactNode;
  boxes: Array<{ key: string; label: string }>;
  rows: EntryRow[];
  values: Entries;
  onType: (row: number, box: string, value: string) => void;
  /** Boxes that ask why, once something is typed in them. */
  reasonFor?: string[];
  /** For long names: they get a line of their own on a phone. */
  isWide?: boolean;
}) {
  const { settings } = useFactorySetup();
  return (
    <div className="mt-3 rounded-lg border border-neutral-200" style={{ '--boxes': boxes.length } as CSSProperties}>
      <div className="flex min-h-9 items-center justify-between gap-2 rounded-t-lg border-b border-neutral-100 bg-neutral-50 px-2 py-1.5">
        <span className="text-xs font-semibold text-neutral-700">{title}</span>
        {action}
      </div>
      <ul>
        {rows.map(({ key, label, note, name, placeholders = {} }) => {
          const entry = values[key] ?? {};
          return (
            <li
              key={key}
              className={cn(
                'grid items-end gap-1.5 border-t border-neutral-100 p-2 first:border-t-0',
                isWide
                  ? 'grid-cols-[repeat(var(--boxes),minmax(0,1fr))] sm:grid-cols-[minmax(10rem,1fr)_repeat(var(--boxes),7rem)]'
                  : 'grid-cols-[4.5rem_repeat(var(--boxes),minmax(0,1fr))] sm:grid-cols-[6rem_repeat(var(--boxes),7rem)_12rem]',
              )}
            >
              <p className={cn('min-w-0 pb-1 font-bold text-neutral-900', isWide ? 'col-span-full text-xs sm:col-span-1' : 'text-sm')}>
                {label}
                {note && <span className="block text-[11px] font-normal text-neutral-500">{note}</span>}
              </p>
              {boxes.map((box) => (
                <label key={box.key} className="min-w-0">
                  <span className="block text-[11px] text-neutral-500">{box.label}</span>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    className="text-center"
                    aria-label={`${box.label}, ${name}`}
                    placeholder={placeholders[box.key]}
                    value={entry[box.key] ?? ''}
                    onChange={(event) => onType(key, box.key, event.target.value)}
                  />
                </label>
              ))}
              {reasonFor.some((box) => toNumber(entry[box]) > 0) && (
                <Select
                  className="col-span-3 col-start-2 sm:col-auto"
                  aria-label={`Reason, ${name}`}
                  value={entry.reject_reason ?? ''}
                  options={[{ value: '', label: 'Why?' }, ...(settings?.reject_reasons ?? []).map((reason) => ({ value: reason, label: reason }))]}
                  onChange={(event) => onType(key, 'reject_reason', event.target.value)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
