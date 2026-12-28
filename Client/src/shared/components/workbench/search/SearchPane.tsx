import { useMemo, useState, type ReactNode } from 'react';
import { Pagination } from '@shared/components/ui';
import { cn } from '@shared/utils/cn';
import { CountChips, type CountChip } from './CountChips';
import { ColumnChooser } from './ColumnChooser';
import { ExportMenu, type ExportFormat } from './ExportMenu';
import { SearchInput } from './SearchInput';
import { RecordTable, type RecordColumn, type RecordSort } from './RecordTable';

/**
 * The whole Search mode of a record page, assembled.
 *
 * This is where the "no duplicate code" promise is actually kept: search box,
 * quick-filter chips, column chooser, export, the dense table and the pager
 * are wired together once here, so a new entity supplies columns and chips
 * and gets the rest.
 *
 * Everything is driven from props rather than fetched here — paging, sorting
 * and filtering all belong to the server, and only the caller knows its API.
 * The one piece of state this owns is which columns are visible, because that
 * is a per-user view preference and no page should have to carry it.
 */
export interface SearchPaneProps<T> {
  // query
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;

  // quick filters
  chips?: CountChip[];
  chipValue?: string;
  onChipChange?: (key: string) => void;

  // table
  columns: RecordColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  selectedKey?: string | null;
  onSelect?: (row: T) => void;
  onOpen?: (row: T) => void;
  sort?: RecordSort | null;
  onSortChange?: (sort: RecordSort) => void;
  emptyMessage?: string;

  // paging
  page: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  itemLabel?: string;

  loading?: boolean;
  onExport?: (format: ExportFormat) => void;
  /** Extra controls on the right of the search row — an advanced filter. */
  toolbarExtra?: ReactNode;
  className?: string;
}

export function SearchPane<T>({
  search,
  onSearchChange,
  searchPlaceholder,
  chips,
  chipValue,
  onChipChange,
  columns,
  rows,
  rowKey,
  selectedKey,
  onSelect,
  onOpen,
  sort,
  onSortChange,
  emptyMessage,
  page,
  limit,
  total,
  onPageChange,
  onLimitChange,
  itemLabel = 'records',
  loading = false,
  onExport,
  toolbarExtra,
  className,
}: SearchPaneProps<T>) {
  const defaultVisible = useMemo(
    () => columns.filter((column) => !column.hiddenByDefault).map((column) => column.key),
    [columns]
  );
  const [visibleKeys, setVisibleKeys] = useState<string[]>(defaultVisible);

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {/* One bar: search and the count chips on the left, every action on the right. */}
      <div className="flex flex-col justify-between gap-x-3 gap-y-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-1 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput
            value={search}
            onChange={onSearchChange}
            {...(searchPlaceholder ? { placeholder: searchPlaceholder } : {})}
            className="sm:min-w-52 sm:max-w-xs"
          />
          {chips && chips.length > 0 && onChipChange && (
            <CountChips chips={chips} value={chipValue ?? chips[0]?.key ?? ''} onChange={onChipChange} />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {toolbarExtra}
          <ColumnChooser columns={columns} visibleKeys={visibleKeys} onChange={setVisibleKeys} />
          {onExport && <ExportMenu onExport={onExport} disabled={total === 0} />}
        </div>
      </div>

      <RecordTable
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        visibleKeys={visibleKeys}
        {...(selectedKey !== undefined ? { selectedKey } : {})}
        {...(onSelect ? { onSelect } : {})}
        {...(onOpen ? { onOpen } : {})}
        {...(sort !== undefined ? { sort } : {})}
        {...(onSortChange ? { onSortChange } : {})}
        {...(emptyMessage ? { emptyMessage } : {})}
        loading={loading}
      />

      <Pagination
        page={page}
        limit={limit}
        total={total}
        onPageChange={onPageChange}
        {...(onLimitChange ? { onLimitChange } : {})}
        itemLabel={itemLabel}
        loading={loading}
        className="rounded-lg border border-neutral-200 bg-white"
      />
    </div>
  );
}

export default SearchPane;
