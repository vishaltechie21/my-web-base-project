import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';

/**
 * The handful of cell renderers every record list reaches for.
 *
 * Kept together in one file rather than one file each: they are a few lines
 * apiece, they are always imported as a set, and splitting them would mean
 * four imports at the top of every column definition.
 */

/** Deterministic initials, so the same person always gets the same chip. */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

export interface AvatarNameCellProps {
  name: string;
  imageUrl?: string | null;
  /** Second line under the name — a code, a department. */
  detail?: ReactNode;
}

export function AvatarNameCell({ name, imageUrl, detail }: AvatarNameCellProps) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-100 text-[9px] font-bold text-primary-800">
        {imageUrl ? (
          <img src={imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          initialsOf(name)
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium text-neutral-900">{name}</span>
        {detail && <span className="block truncate text-[10px] text-neutral-500">{detail}</span>}
      </span>
    </span>
  );
}

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const TONE_DOT: Record<StatusTone, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  neutral: 'bg-neutral-400',
  info: 'bg-sky-500',
};

export interface StatusDotCellProps {
  label: string;
  tone?: StatusTone;
}

export function StatusDotCell({ label, tone = 'neutral' }: StatusDotCellProps) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[tone])} aria-hidden />
      {label}
    </span>
  );
}

/**
 * A cell whose text may be long. The title attribute is the point: in a dense
 * list the truncated value is often the one you needed to read.
 */
export function TruncCell({ value }: { value: ReactNode }) {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
  if (text === undefined) return <>{value ?? '—'}</>;
  return (
    <span className="block truncate" title={text}>
      {text || '—'}
    </span>
  );
}

/** Right-aligned, tabular figures so decimal points line up down the column. */
export function NumberCell({ value }: { value: ReactNode }) {
  return <span className="block text-right tabular-nums">{value ?? '—'}</span>;
}
