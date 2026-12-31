/** The lines of a paper about materials. Its kind decides which boxes each line has. */
import { useRef, type CSSProperties } from 'react';
import { Button, Input, Select } from '@shared/components/ui';
import { cn } from '@shared/utils/cn';
import { formatCount, formatMoney } from '@shared/utils/formatters';
import type { DocumentKind, FactorySettings, LineColumn } from '../factoryTypes';
import { lineAmount, newLine, type DraftLine } from '../documentDraft';
import MaterialPicker from './MaterialPicker';

const COLUMN: Record<Exclude<LineColumn, 'size'>, { label: string; width: string }> = {
  lot: { label: 'Lot', width: '5.5rem' },
  qty: { label: 'Quantity', width: '5.5rem' },
  rejected: { label: 'Rejected', width: '5rem' },
  reject_reason: { label: 'Reason', width: '7.5rem' },
  rate: { label: 'Rate', width: '5.5rem' },
  counted: { label: 'Counted', width: '6rem' },
};

export default function DocumentLines({
  kind,
  lines,
  settings,
  placeId,
  fromOrder,
  onChange,
}: {
  kind: DocumentKind;
  lines: DraftLine[];
  settings: FactorySettings | null;
  placeId: string;
  /** Lines come from an order: its materials are fixed, but a line may arrive in several lots. */
  fromOrder: boolean;
  onChange: (change: (lines: DraftLine[]) => DraftLine[]) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const columns = kind.lineColumns.filter((column) => column !== 'size');
  const isCount = columns.includes('counted');
  const hasRejects = columns.includes('rejected');
  const hasRate = columns.includes('rate');
  const { takesStock, rateLabel } = kind;
  const labelOf = (column: keyof typeof COLUMN) => {
    if (column === 'rate' && rateLabel) return rateLabel;
    return column === 'qty' && hasRejects ? 'Accepted' : COLUMN[column].label;
  };
  const template = ['minmax(10rem,1fr)', ...columns.map((column) => COLUMN[column].width), ...(hasRate ? ['6rem'] : []), '3.75rem'].join(' ');
  const style = { '--line-columns': template } as CSSProperties;

  const patch = (key: number, change: (line: DraftLine) => DraftLine) =>
    onChange((current) => current.map((line) => (line.key === key ? change(line) : line)));
  const type = (key: number, column: LineColumn, value: string) =>
    patch(key, (line) => ({ ...line, values: { ...line.values, [column]: value } }));

  const focusLine = (key: number) =>
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-line="${key}"] input`)?.focus());

  const addLine = () => {
    const line = newLine();
    onChange((current) => [...current, line]);
    focusLine(line.key);
  };

  const splitLine = (source: DraftLine) => {
    const line = newLine({ ...source, values: { rate: source.values.rate } });
    onChange((current) => current.flatMap((entry) => (entry.key === source.key ? [entry, line] : [entry])));
  };

  const hint = (line: DraftLine) => {
    if (!line.item) return null;
    const known = line.known === undefined ? '' : ` · ${fromOrder ? 'to come' : isCount ? 'on record' : 'in stock'} ${formatCount(line.known)}`;
    return `${[line.item.code, line.item.unit].filter(Boolean).join(' · ')}${known}`;
  };

  const difference = (line: DraftLine) => {
    if (!isCount || line.known === undefined || !line.values.counted?.trim()) return null;
    const change = Number((Number(line.values.counted) - line.known).toFixed(3));
    if (!Number.isFinite(change)) return null;
    return (
      <span className={cn('block text-[11px] font-semibold tabular-nums', change === 0 ? 'text-emerald-700' : 'text-amber-700')}>
        {change === 0 ? 'Same' : `${change > 0 ? '+' : ''}${formatCount(change)}`}
      </span>
    );
  };

  return (
    <div className="@container mt-3 rounded-lg border border-neutral-200" style={style}>
      <div className="hidden gap-1.5 rounded-t-lg bg-neutral-50 px-2 py-1.5 text-[11px] font-semibold text-neutral-600 @min-[52rem]:grid @min-[52rem]:grid-cols-(--line-columns)">
        <span>Material</span>
        {columns.map((column) => <span key={column}>{labelOf(column)}</span>)}
        {hasRate && <span className="text-right">Amount</span>}
        <span />
      </div>
      <ul ref={listRef}>
        {lines.map((line, index) => (
          <li
            key={line.key}
            data-line={line.key}
            className="grid grid-cols-2 items-start gap-1.5 border-t border-neutral-100 p-2 first:border-t-0 @min-[52rem]:grid-cols-(--line-columns)"
          >
            <div className="col-span-2 min-w-0 @min-[52rem]:col-span-1">
              {fromOrder ? (
                <p className="truncate pt-1 text-xs font-semibold text-neutral-900">{line.item?.name}</p>
              ) : (
                <MaterialPicker
                  item={line.item}
                  placeId={placeId}
                  label={`Material on line ${index + 1}`}
                  onChange={(item, inStock) => patch(line.key, (current) => ({ ...current, item, known: takesStock || isCount ? inStock : undefined }))}
                />
              )}
              <span className="block truncate text-[11px] text-neutral-500">{hint(line)}</span>
            </div>
            {columns.map((column, position) => {
              const label = `${labelOf(column)} on line ${index + 1}`;
              const value = line.values[column] ?? '';
              return (
                <div key={column} className="min-w-0">
                  <span className="block text-[11px] text-neutral-500 @min-[52rem]:hidden">{labelOf(column)}</span>
                  {column === 'reject_reason' ? (
                    <Select
                      aria-label={label}
                      value={value}
                      disabled={!Number(line.values.rejected)}
                      options={[{ value: '', label: 'Choose' }, ...(settings?.reject_reasons ?? []).map((reason) => ({ value: reason, label: reason }))]}
                      onChange={(event) => type(line.key, column, event.target.value)}
                    />
                  ) : (
                    <Input
                      aria-label={label}
                      {...(column === 'lot'
                        ? { type: 'text', maxLength: 40, placeholder: takesStock ? 'Oldest first' : '' }
                        : { type: 'number', min: 0, step: 'any', inputMode: 'decimal' as const })}
                      value={value}
                      onChange={(event) => type(line.key, column, event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        const next = lines[index + 1];
                        if (position === columns.length - 1 && !next && !fromOrder) addLine();
                        else if (isCount && next) listRef.current?.querySelector<HTMLElement>(`[data-line="${next.key}"] input[type="number"]`)?.focus();
                      }}
                    />
                  )}
                  {column === 'counted' && difference(line)}
                </div>
              );
            })}
            {hasRate && (
              <div className="self-center text-right text-xs font-semibold tabular-nums @min-[52rem]:pt-1">{formatMoney(lineAmount(line))}</div>
            )}
            <div className="flex justify-end gap-0.5 self-center">
              {fromOrder && <Button variant="ghost" size="xs" icon="fa-solid fa-clone" title="Came in more than one lot" aria-label={`Split line ${index + 1} into another lot`} onClick={() => splitLine(line)} />}
              <Button variant="ghost" size="xs" icon="fa-solid fa-trash" aria-label={`Remove line ${index + 1}`} onClick={() => onChange((current) => current.filter(({ key }) => key !== line.key))} />
            </div>
          </li>
        ))}
      </ul>
      {!fromOrder && (
        <div className="border-t border-neutral-100 p-2">
          <Button variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={addLine}>Add material</Button>
        </div>
      )}
    </div>
  );
}
