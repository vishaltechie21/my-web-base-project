/** Small presentational pieces shared by the laboratory pages. */
import type { ReactNode } from 'react';
import StatusBadge from '@shared/components/ui/StatusBadge';
import type { HmsLabOrderStatus, HmsLabPriority } from '@hospital/types';
import { priorityMeta, statusMeta } from './labFormat';

export interface PriorityBadgeProps {
  priority: HmsLabPriority | string | null | undefined;
  /** `lg` is used where priority is the first thing the bench should see. */
  size?: 'sm' | 'lg';
  className?: string;
}

/** Priority is the loudest thing on the worklist: stat red, urgent amber,
 *  routine neutral. */
export function PriorityBadge({ priority, size = 'sm', className = '' }: PriorityBadgeProps) {
  const meta = priorityMeta(priority);
  const sizeClass =
    size === 'lg' ? 'px-2.5 py-1 text-[11px] gap-1.5' : 'px-2 py-0.5 text-[10px] gap-1';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-bold uppercase tracking-wide whitespace-nowrap ${sizeClass} ${meta.chipClass} ${className}`}
    >
      <i className={`fa-solid ${meta.icon} text-[9px] shrink-0`} aria-hidden />
      <span>{meta.label}</span>
    </span>
  );
}

export interface LabStatusChipProps {
  status: HmsLabOrderStatus | string | null | undefined;
  size?: 'sm' | 'md';
}

export function LabStatusChip({ status, size = 'sm' }: LabStatusChipProps) {
  const meta = statusMeta(status);
  return <StatusBadge tone={meta.tone} label={meta.label} size={size} />;
}

export interface StatTileProps {
  label: string;
  value: ReactNode;
  icon: string;
  hint?: string;
  /** Tailwind classes for the icon bubble, e.g. `bg-rose-50 text-rose-600`. */
  accentClass?: string;
}

export function StatTile({
  label,
  value,
  icon,
  hint,
  accentClass = 'bg-primary-50 text-primary',
}: StatTileProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-200/80 bg-white p-3 shadow-2xs">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accentClass}`}
        aria-hidden
      >
        <i className={`fa-solid ${icon} text-sm`} />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
          {label}
        </p>
        <p className="truncate text-base font-bold leading-tight text-neutral-900">{value}</p>
        {hint && <p className="truncate text-[11px] text-neutral-500">{hint}</p>}
      </div>
    </div>
  );
}

export interface ServerPaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
}

/** Footer for server-paged lists. The shared DataTable paginates whatever it is
 *  handed, so each page is fetched at full size and this drives the server. */
export function ServerPagination({
  page,
  totalPages,
  total,
  limit,
  loading = false,
  onPageChange,
}: ServerPaginationProps) {
  if (totalPages <= 1) return null;

  const first = total === 0 ? 0 : (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-600 shadow-2xs">
      <span>
        Showing <strong className="text-neutral-900">{first}</strong>&ndash;
        <strong className="text-neutral-900">{last}</strong> of{' '}
        <strong className="text-neutral-900">{total}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1 || loading}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <i className="fa-solid fa-chevron-left text-[10px]" aria-hidden />
          <span className="hidden sm:inline">Prev</span>
        </button>
        <span className="px-1.5 text-neutral-700">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages || loading}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="hidden sm:inline">Next</span>
          <i className="fa-solid fa-chevron-right text-[10px]" aria-hidden />
        </button>
      </div>
    </div>
  );
}
