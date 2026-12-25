import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';

/**
 * A single headline figure — the tiles that sit above a worklist or a stock
 * page.
 *
 * This replaces three copies: lab and pharmacy each had an identical one, and
 * the doctor detail page had a slimmer design of its own. Rather than force
 * one look on all of them, the slim one is kept as `variant="compact"`, so
 * every page shares the component without any of them changing appearance.
 */
export interface StatTileProps {
  label: string;
  value: ReactNode;
  icon: string;
  hint?: string;
  /** Tailwind classes for the icon bubble, e.g. `bg-rose-50 text-rose-600`. */
  accentClass?: string;
  /** `compact` stacks label above value with a small inline icon. */
  variant?: 'default' | 'compact';
}

export function StatTile({
  label,
  value,
  icon,
  hint,
  accentClass = 'bg-primary-50 text-primary',
  variant = 'default',
}: StatTileProps) {
  if (variant === 'compact') {
    return (
      <div className="rounded-xl border border-neutral-200/80 bg-white px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
          <i className={cn('fa-solid', icon, 'text-[10px] text-primary')} aria-hidden="true" />
          <span className="truncate">{label}</span>
        </p>
        <p className="mt-1 truncate text-sm font-bold tabular-nums text-neutral-900">{value}</p>
        {hint && <p className="mt-0.5 truncate text-[11px] text-neutral-500">{hint}</p>}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-200/80 bg-white p-3 shadow-2xs">
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
          accentClass
        )}
        aria-hidden
      >
        <i className={cn('fa-solid', icon, 'text-sm')} />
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

export default StatTile;
