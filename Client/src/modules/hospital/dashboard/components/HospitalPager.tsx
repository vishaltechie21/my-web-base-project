/**
 * Footer pager for the hospital list pages.
 *
 * The shared DataTable paginates whatever array it is handed, but the hospital
 * lists are paginated by the server, so the page state lives in the page
 * component and this renders the controls for it.
 */

export interface HospitalPagerProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
}

export default function HospitalPager({
  page,
  totalPages,
  total,
  limit,
  loading = false,
  onPageChange,
}: HospitalPagerProps) {
  if (total === 0) return null;

  const safePages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safePages);
  const first = (safePage - 1) * limit + 1;
  const last = Math.min(safePage * limit, total);

  const buttonClass =
    'flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-300 bg-white transition-all hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50';

  return (
    <div className="mt-3 flex flex-col items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-white px-4 py-3 text-xs font-semibold text-neutral-600 sm:flex-row">
      <span>
        Showing <strong className="text-neutral-900">{first}</strong>
        {'–'}
        <strong className="text-neutral-900">{last}</strong> of{' '}
        <strong className="text-neutral-900">{total}</strong>
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={loading || safePage === 1}
          aria-label="First page"
          className={buttonClass}
        >
          <i className="fa-solid fa-angles-left text-[10px] text-neutral-700" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={loading || safePage === 1}
          aria-label="Previous page"
          className={buttonClass}
        >
          <i className="fa-solid fa-chevron-left text-[10px] text-neutral-700" aria-hidden />
        </button>

        <span className="px-2 text-neutral-700">
          Page <strong className="text-neutral-900">{safePage}</strong> of{' '}
          <strong className="text-neutral-900">{safePages}</strong>
        </span>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={loading || safePage >= safePages}
          aria-label="Next page"
          className={buttonClass}
        >
          <i className="fa-solid fa-chevron-right text-[10px] text-neutral-700" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(safePages)}
          disabled={loading || safePage >= safePages}
          aria-label="Last page"
          className={buttonClass}
        >
          <i className="fa-solid fa-angles-right text-[10px] text-neutral-700" aria-hidden />
        </button>
      </div>
    </div>
  );
}
