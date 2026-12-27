import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';
import {
  TABLE_CELL,
  TABLE_HEADER,
  TABLE_HEADER_CELL,
  TABLE_ROW,
  TABLE_ROW_SELECTED,
} from '../tokens';

/**
 * The dense record list.
 *
 * Distinct from `DataTable`, which owns its own paging, bulk actions and card
 * layout and is the right choice for a dashboard panel. This one is the ERP
 * list: a tight grid, a dark header, one selected row at a time, and sorting
 * and paging driven by the server through `SearchPane`.
 */
export type SortDirection = 'asc' | 'desc';

export interface RecordSort {
  key: string;
  direction: SortDirection;
}

export interface RecordColumn<T> {
  key: string;
  header: string;
  /** Defaults to the row's value for `key`. */
  cell?: (row: T) => ReactNode;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  /** Fixed width in pixels; otherwise the column sizes to its content. */
  width?: number;
  /** Start hidden — the user can switch it on in the column chooser. */
  hiddenByDefault?: boolean;
}

export interface RecordTableProps<T> {
  columns: RecordColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Column keys to show, in order. Omit to show every column. */
  visibleKeys?: string[];
  selectedKey?: string | null;
  onSelect?: (row: T) => void;
  /** Double-click, or Enter on the selected row. */
  onOpen?: (row: T) => void;
  sort?: RecordSort | null;
  onSortChange?: (sort: RecordSort) => void;
  loading?: boolean;
  emptyMessage?: string;
  className?: string;
}

const ALIGN: Record<'left' | 'right' | 'center', string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

/** A phone, or any screen worked by finger. */
const TOUCH = '(max-width: 767px), (pointer: coarse)';

export function RecordTable<T>({
  columns,
  rows,
  rowKey,
  visibleKeys,
  selectedKey,
  onSelect,
  onOpen,
  sort,
  onSortChange,
  loading = false,
  emptyMessage = 'Nothing matched your search.',
  className,
}: RecordTableProps<T>) {
  const shown = visibleKeys
    ? (visibleKeys
        .map((key) => columns.find((column) => column.key === key))
        .filter(Boolean) as RecordColumn<T>[])
    : columns.filter((column) => !column.hiddenByDefault);

  const selectable = Boolean(onSelect);

  const toggleSort = (column: RecordColumn<T>) => {
    if (!column.sortable || !onSortChange) return;
    const direction: SortDirection =
      sort?.key === column.key && sort.direction === 'asc' ? 'desc' : 'asc';
    onSortChange({ key: column.key, direction });
  };

  return (
    <div className={cn('table-fit overflow-x-auto rounded-lg border border-neutral-200 bg-white', className)}>
      <table className="w-full border-collapse">
        <thead className={TABLE_HEADER}>
          <tr>
            {selectable && <th scope="col" className={cn(TABLE_HEADER_CELL, 'w-8')} />}
            {shown.map((column) => {
              const sorted = sort?.key === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  style={column.width ? { width: column.width } : undefined}
                  aria-sort={
                    sorted ? (sort?.direction === 'asc' ? 'ascending' : 'descending') : undefined
                  }
                  className={cn(TABLE_HEADER_CELL, ALIGN[column.align ?? 'left'])}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column)}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-white/80"
                    >
                      {column.header}
                      <i
                        className={cn(
                          'text-[9px]',
                          sorted
                            ? sort?.direction === 'asc'
                              ? 'fa-solid fa-arrow-up-short-wide'
                              : 'fa-solid fa-arrow-down-wide-short'
                            : 'fa-solid fa-sort opacity-40'
                        )}
                        aria-hidden
                      />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={shown.length + (selectable ? 1 : 0)}
                className="px-3 py-10 text-center text-xs text-neutral-500"
              >
                {loading ? 'Loading…' : emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const key = rowKey(row);
              const selected = key === selectedKey;
              return (
                <tr
                  key={key}
                  onClick={() => {
                    onSelect?.(row);
                    // There is no double-click on a touch screen: a tap opens.
                    if (window.matchMedia(TOUCH).matches) onOpen?.(row);
                  }}
                  onDoubleClick={() => onOpen?.(row)}
                  tabIndex={onOpen ? 0 : undefined}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && event.target === event.currentTarget) onOpen?.(row);
                  }}
                  className={cn(
                    TABLE_ROW,
                    selectable && 'cursor-pointer',
                    selected && TABLE_ROW_SELECTED
                  )}
                >
                  {selectable && (
                    <td className={cn(TABLE_CELL, 'w-8')}>
                      <span
                        className={cn(
                          'flex h-3.5 w-3.5 items-center justify-center rounded-full border',
                          selected ? 'border-primary bg-white' : 'border-neutral-300'
                        )}
                        aria-hidden
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                      </span>
                    </td>
                  )}
                  {shown.map((column) => (
                    <td
                      key={column.key}
                      className={cn(TABLE_CELL, ALIGN[column.align ?? 'left'], 'max-w-56 truncate')}
                    >
                      {column.cell
                        ? column.cell(row)
                        : String((row as Record<string, unknown>)[column.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default RecordTable;
