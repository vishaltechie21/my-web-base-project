import { cn } from '@shared/utils/cn';
import { Button } from './Button';

/**
 * Server-side pagination footer.
 *
 * Built for lists the API pages for you: it is told the total and the current
 * page and reports clicks back, never slicing data itself. (`DataTable` has
 * its own pager for the arrays it holds in memory — use that one there, and
 * this one when the server decides what a page contains.)
 */
export interface PaginationProps {
  page: number;
  limit: number;
  /** Total matching rows on the server, not the length of the current page. */
  total: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  limitOptions?: number[];
  /** What the rows are, for the summary line: "1–25 of 213 patients". */
  itemLabel?: string;
  loading?: boolean;
  className?: string;
}

/**
 * Page numbers to show, with `null` marking a gap.
 *
 * Always yields a stable count once there are enough pages, so the control
 * doesn't change width as someone clicks through it.
 */
function pageItems(current: number, totalPages: number): Array<number | null> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, null, totalPages];
  }
  if (current >= totalPages - 3) {
    return [1, null, totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, null, current - 1, current, current + 1, null, totalPages];
}

export function Pagination({
  page,
  limit,
  total,
  onPageChange,
  onLimitChange,
  limitOptions = [25, 50, 100],
  itemLabel = 'results',
  loading = false,
  className,
}: PaginationProps) {
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const current = Math.min(Math.max(1, page), totalPages);

  const first = total === 0 ? 0 : (current - 1) * safeLimit + 1;
  const last = Math.min(total, current * safeLimit);

  return (
    <div
      className={cn(
        'flex flex-col gap-2 border-t border-neutral-200 px-3 py-2 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="flex items-center gap-3">
        <p className="text-[11px] text-neutral-500" aria-live="polite">
          {total === 0 ? (
            <>No {itemLabel}</>
          ) : (
            <>
              <span className="font-semibold text-neutral-700">
                {first.toLocaleString('en-IN')}–{last.toLocaleString('en-IN')}
              </span>{' '}
              of <span className="font-semibold text-neutral-700">{total.toLocaleString('en-IN')}</span>{' '}
              {itemLabel}
            </>
          )}
        </p>

        {onLimitChange && (
          <label className="flex items-center gap-1 text-[11px] text-neutral-500">
            <span className="hidden sm:inline">Rows</span>
            <select
              value={safeLimit}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              disabled={loading}
              className="cursor-pointer rounded-md border border-neutral-300 bg-white px-1.5 py-0.5 text-[11px] text-neutral-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed"
            >
              {limitOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <Button
            variant="ghost"
            size="xs"
            iconOnly
            icon="fa-solid fa-chevron-left"
            aria-label="Previous page"
            disabled={current <= 1 || loading}
            onClick={() => onPageChange(current - 1)}
          />

          {pageItems(current, totalPages).map((item, index) =>
            item === null ? (
              <span
                key={`gap-${index}`}
                className="px-1 text-[11px] text-neutral-400"
                aria-hidden
              >
                …
              </span>
            ) : (
              <Button
                key={item}
                variant={item === current ? 'primary' : 'ghost'}
                size="xs"
                aria-label={`Page ${item}`}
                aria-current={item === current ? 'page' : undefined}
                disabled={loading}
                onClick={() => onPageChange(item)}
                className="min-w-7"
              >
                {item}
              </Button>
            )
          )}

          <Button
            variant="ghost"
            size="xs"
            iconOnly
            icon="fa-solid fa-chevron-right"
            aria-label="Next page"
            disabled={current >= totalPages || loading}
            onClick={() => onPageChange(current + 1)}
          />
        </nav>
      )}
    </div>
  );
}

export default Pagination;
