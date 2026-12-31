/** Quantities by size, side by side, the way a job card shows them. Read only. */
import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';
import { formatCount } from '@shared/utils/formatters';

export interface SizeRow {
  key: string;
  label: ReactNode;
  note?: ReactNode;
  bySize: Record<string, number>;
  /** Cells after the total, such as rate and amount. */
  extra?: ReactNode[];
  isStrong?: boolean;
}

export default function SizeTable({
  heading,
  sizes,
  rows,
  extraHeaders = [],
  extraClass,
}: {
  heading: string;
  sizes: string[];
  rows: SizeRow[];
  extraHeaders?: string[];
  extraClass?: string;
}) {
  const hasSizes = sizes.some(Boolean);
  const cell = 'px-2 py-1.5 text-right tabular-nums';
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200">
      <table className="w-full border-collapse text-xs">
        <thead className="bg-neutral-50 text-[11px] text-neutral-600">
          <tr>
            <th scope="col" className="px-2 py-1.5 text-left font-semibold">{heading}</th>
            {hasSizes && sizes.map((size) => <th key={size} scope="col" className={cn(cell, 'font-semibold')}>{size}</th>)}
            <th scope="col" className={cn(cell, 'font-semibold')}>Total</th>
            {extraHeaders.map((header) => <th key={header} scope="col" className={cn(cell, 'font-semibold', extraClass)}>{header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, note, bySize, extra = [], isStrong }) => (
            <tr key={key} className={cn('border-t border-neutral-100', isStrong && 'font-semibold text-neutral-900')}>
              <th scope="row" className="px-2 py-1.5 text-left font-semibold text-neutral-900">
                {label}
                {note && <span className="block text-[11px] font-normal text-neutral-500">{note}</span>}
              </th>
              {hasSizes && sizes.map((size) => <td key={size} className={cn(cell, !bySize[size] && 'text-neutral-400')}>{formatCount(bySize[size] ?? 0)}</td>)}
              <td className={cn(cell, 'font-semibold')}>{formatCount(sizes.reduce((sum, size) => sum + (bySize[size] ?? 0), 0))}</td>
              {extra.map((value, index) => <td key={extraHeaders[index]} className={cn(cell, extraClass)}>{value}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
