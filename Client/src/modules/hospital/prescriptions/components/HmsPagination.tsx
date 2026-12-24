interface HmsPaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
}

/**
 * Footer for a server-paginated list. DataTable only paginates the rows it is
 * handed, so pages that fetch one server page at a time drive this instead.
 */
export default function HmsPagination({
  page,
  totalPages,
  total,
  limit,
  loading = false,
  onPageChange,
}: HmsPaginationProps) {
  if (total === 0) return null;

  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);
  const canGoBack = page > 1 && !loading;
  const canGoForward = page < totalPages && !loading;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1 py-3">
      <p className="text-xs text-neutral-600 font-medium">
        Showing <span className="tabular-nums font-semibold text-neutral-800">{first}</span>–
        <span className="tabular-nums font-semibold text-neutral-800">{last}</span> of{' '}
        <span className="tabular-nums font-semibold text-neutral-800">{total}</span>
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={!canGoBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <i className="fa-solid fa-chevron-left text-[10px]" aria-hidden="true" />
          <span>Previous</span>
        </button>

        <span className="px-2.5 py-1.5 text-xs font-semibold text-neutral-700 tabular-nums whitespace-nowrap">
          Page {page} / {Math.max(totalPages, 1)}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={!canGoForward}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <span>Next</span>
          <i className="fa-solid fa-chevron-right text-[10px]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
