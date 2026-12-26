import React, { useState, useMemo } from 'react';

export interface AccountsTableColumn<T> {
  key: string;
  header: string;
  render?: (item: T, index: number) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  width?: string;
  sortable?: boolean;
}

export interface AccountsTableViewProps<T> {
  data: T[];
  columns: AccountsTableColumn<T>[];
  keyExtractor: (item: T) => string | number;
  onRowClick?: (item: T) => void;
  isLoading?: boolean;
  searchPlaceholder?: string;
  searchKeys?: (keyof T | string)[];
  statusOptions?: { label: string; value: string }[];
  selectedStatus?: string;
  onStatusChange?: (status: string) => void;
  emptyTitle?: string;
  emptySubtitle?: string;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
  defaultPerPage?: number;
}

export function AccountsTableView<T extends Record<string, any>>({
  data,
  columns,
  keyExtractor,
  onRowClick,
  isLoading = false,
  searchPlaceholder = 'Search records by voucher no, party, reference...',
  searchKeys = [],
  statusOptions,
  selectedStatus = 'all',
  onStatusChange,
  emptyTitle = 'No records found',
  emptySubtitle = 'There are no entries recorded yet for this selection.',
  onEmptyAction,
  emptyActionLabel = '+ Record First Entry',
  defaultPerPage = 15
}: AccountsTableViewProps<T>) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(defaultPerPage);

  // Search filter
  const filteredData = useMemo(() => {
    let result = [...data];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((item) => {
        if (searchKeys.length > 0) {
          return searchKeys.some((k) => {
            const val = item[k as string];
            return val != null && String(val).toLowerCase().includes(q);
          });
        }
        // Fallback: check all string/number fields
        return Object.values(item).some(
          (val) => val != null && String(val).toLowerCase().includes(q)
        );
      });
    }

    if (sortKey) {
      result.sort((a, b) => {
        const valA = a[sortKey];
        const valB = b[sortKey];
        if (valA === valB) return 0;
        if (valA == null) return 1;
        if (valB == null) return -1;
        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        return sortDirection === 'asc' ? 1 : -1;
      });
    }

    return result;
  }, [data, searchQuery, searchKeys, sortKey, sortDirection]);

  // Pagination calculation
  const totalItems = filteredData.length;
  const totalPages = Math.ceil(totalItems / perPage) || 1;
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * perPage;
    return filteredData.slice(start, start + perPage);
  }, [filteredData, currentPage, perPage]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  return (
    <div className="rounded-xl border border-neutral-200/90 bg-white shadow-xs overflow-hidden">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 border-b border-neutral-200/70 p-3.5 sm:flex-row sm:items-center sm:justify-between bg-neutral-50/50">
        <div className="relative flex-1 max-w-md">
          <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={searchPlaceholder}
            className="w-full rounded-lg border border-neutral-200 bg-white py-1.5 pl-8 pr-3 text-xs text-neutral-800 placeholder-neutral-400 transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Status Pills / Quick Filters */}
        {statusOptions && statusOptions.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {statusOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onStatusChange?.(opt.value);
                  setCurrentPage(1);
                }}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  selectedStatus === opt.value
                    ? 'bg-neutral-900 text-white shadow-xs'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={{ width: col.width }}
                  onClick={() => col.sortable !== false && handleSort(col.key)}
                  className={`px-4 py-3 ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                  } ${
                    col.sortable !== false
                      ? 'cursor-pointer select-none hover:text-neutral-900'
                      : ''
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 ${
                      col.align === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <span>{col.header}</span>
                    {col.sortable !== false && (
                      <i
                        className={`fa-solid text-[9px] ${
                          sortKey === col.key
                            ? sortDirection === 'asc'
                              ? 'fa-sort-up text-primary'
                              : 'fa-sort-down text-primary'
                            : 'fa-sort text-neutral-300'
                        }`}
                      />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 bg-white">
            {isLoading ? (
              <tr>
                <td colSpan={columns.length} className="py-12 text-center text-neutral-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <i className="fa-solid fa-circle-notch fa-spin text-xl text-primary" />
                    <span>Loading accounting records...</span>
                  </div>
                </td>
              </tr>
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-16 text-center">
                  <div className="mx-auto flex max-w-sm flex-col items-center justify-center gap-2">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
                      <i className="fa-solid fa-folder-open text-lg" />
                    </div>
                    <p className="font-semibold text-neutral-800">{emptyTitle}</p>
                    <p className="text-xs text-neutral-500">{emptySubtitle}</p>
                    {onEmptyAction && (
                      <button
                        type="button"
                        onClick={onEmptyAction}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-primary-dark cursor-pointer"
                      >
                        {emptyActionLabel}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedData.map((item, index) => (
                <tr
                  key={keyExtractor(item)}
                  onClick={() => onRowClick?.(item)}
                  className={`transition-colors ${
                    onRowClick
                      ? 'cursor-pointer hover:bg-neutral-50/80'
                      : 'hover:bg-neutral-50/40'
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 text-neutral-700 ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      }`}
                    >
                      {col.render ? col.render(item, index) : item[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {!isLoading && totalItems > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-neutral-200/80 bg-neutral-50/40 px-4 py-2.5 sm:flex-row text-xs text-neutral-600">
          <div className="flex items-center gap-2">
            <span>
              Showing <span className="font-bold text-neutral-900">{(currentPage - 1) * perPage + 1}</span> to{' '}
              <span className="font-bold text-neutral-900">
                {Math.min(currentPage * perPage, totalItems)}
              </span>{' '}
              of <span className="font-bold text-neutral-900">{totalItems}</span> records
            </span>
            <span className="text-neutral-300">|</span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="rounded border border-neutral-200 bg-white px-2 py-0.5 text-xs text-neutral-700 focus:outline-none"
            >
              <option value={10}>10 / page</option>
              <option value={15}>15 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              className="rounded-md border border-neutral-200 bg-white px-2.5 py-1 font-medium hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <i className="fa-solid fa-chevron-left text-[10px]" />
            </button>
            <span className="px-2 font-semibold">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              className="rounded-md border border-neutral-200 bg-white px-2.5 py-1 font-medium hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <i className="fa-solid fa-chevron-right text-[10px]" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AccountsTableView;
