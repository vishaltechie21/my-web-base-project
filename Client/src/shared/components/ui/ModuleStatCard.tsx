import React from 'react';

export type ModuleStatTone =
  | 'primary'
  | 'blue'
  | 'sky'
  | 'emerald'
  | 'success'
  | 'amber'
  | 'warning'
  | 'rose'
  | 'error'
  | 'purple'
  | 'indigo'
  | 'neutral';

const TONE_ICON_CLASS: Record<ModuleStatTone, string> = {
  primary: 'bg-primary-50 text-primary',
  blue: 'bg-sky-50 text-sky-700',
  sky: 'bg-sky-50 text-sky-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  success: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  warning: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  error: 'bg-rose-50 text-rose-700',
  purple: 'bg-purple-50 text-purple-700',
  indigo: 'bg-indigo-50 text-indigo-700',
  neutral: 'bg-neutral-100 text-neutral-600',
};

const TONE_ALIASES: Record<string, ModuleStatTone> = {
  primary: 'primary',
  teal: 'primary',
  info: 'sky',
  blue: 'blue',
  sky: 'sky',
  success: 'emerald',
  emerald: 'emerald',
  green: 'emerald',
  warning: 'amber',
  amber: 'amber',
  orange: 'amber',
  error: 'rose',
  danger: 'rose',
  rose: 'rose',
  red: 'rose',
  purple: 'purple',
  violet: 'purple',
  indigo: 'indigo',
  neutral: 'neutral',
  slate: 'neutral',
  gray: 'neutral',
};

function resolveModuleStatTone(input?: string): ModuleStatTone {
  if (!input) return 'primary';
  return TONE_ALIASES[input.toLowerCase()] ?? 'primary';
}

function normalizeIconClass(icon: string): string {
  const trimmed = icon.trim();
  if (!trimmed) return '';
  if (/(^|\s)(fa-solid|fa-regular|fa-brands|fas|far|fab|fal|fad)(\s|$)/.test(trimmed)) {
    return trimmed;
  }
  return `fa-solid ${trimmed}`;
}

export interface ModuleStatCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  icon?: string;
  tone?: ModuleStatTone | string;
  hint?: React.ReactNode;
  badge?: React.ReactNode;
  badgePositive?: boolean;
  onClick?: () => void;
  isActive?: boolean;
  loading?: boolean;
  className?: string;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnter?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (e: React.DragEvent<HTMLDivElement>) => void;
  isDragging?: boolean;
  isDragOver?: boolean;
}

export default function ModuleStatCard({
  label,
  value,
  icon,
  tone = 'primary',
  hint,
  badge,
  badgePositive,
  onClick,
  isActive = false,
  loading = false,
  className = '',
  draggable,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  onDragEnter,
  onDragLeave,
  isDragging,
  isDragOver,
}: ModuleStatCardProps) {
  const resolvedTone = resolveModuleStatTone(tone);
  const iconCls = icon ? normalizeIconClass(icon) : '';

  if (loading) {
    return (
      <div
        className={`flex h-full min-h-[76px] w-full items-center gap-3 rounded-2xl border border-neutral-200/80 bg-white p-4 animate-pulse ${className}`}
        aria-busy="true"
      >
        <div className="h-10 w-10 shrink-0 rounded-xl bg-neutral-100" />
        <div className="flex-1 space-y-2">
          <div className="h-2.5 w-20 rounded bg-neutral-100" />
          <div className="h-5 w-14 rounded bg-neutral-200" />
        </div>
      </div>
    );
  }

  const shellClass = [
    'group flex h-full min-h-[76px] w-full items-center gap-2.5 rounded-2xl border bg-white p-3 text-left sm:gap-3.5 sm:p-4 transition-all duration-200',
    isActive
      ? 'border-primary ring-2 ring-primary/20 shadow-sm'
      : 'border-neutral-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
    onClick && !isDragging
      ? 'cursor-pointer hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
      : '',
    draggable ? 'cursor-grab active:cursor-grabbing' : '',
    isDragging ? 'opacity-40 scale-95 border-dashed border-neutral-400 !shadow-none' : '',
    isDragOver ? 'scale-[1.02] !border-primary border-dashed ring-2 ring-primary/20 z-20 shadow-md' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {icon && (
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 ${
            onClick && !isDragging ? 'group-hover:scale-105' : ''
          } ${TONE_ICON_CLASS[resolvedTone]}`}
          aria-hidden="true"
        >
          <i className={`${iconCls} text-sm`} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 min-w-0">
          {draggable && (
            <i
              className="fas fa-grip-vertical shrink-0 text-[9px] text-neutral-300 opacity-60 transition-opacity group-hover:opacity-100"
              title="Drag to reorder"
            />
          )}
          <span className="block truncate text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
            {label}
          </span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 min-w-0">
          <span className="truncate text-xl font-bold leading-tight text-neutral-900">
            {value}
          </span>
          {badge !== undefined && badge !== null && badge !== '' && (
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                badgePositive === undefined
                  ? 'bg-neutral-100 text-neutral-600'
                  : badgePositive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {badge}
            </span>
          )}
        </span>
        {hint && (
          <span className="mt-0.5 block truncate text-[11px] text-neutral-400">
            {hint}
          </span>
        )}
      </span>
    </>
  );

  if (draggable || !onClick) {
    return (
      <div
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
        draggable={draggable}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDrop={onDrop}
        onDragEnter={onDragEnter}
        onDragLeave={onDragLeave}
        className={shellClass}
      >
        {content}
      </div>
    );
  }

  return (
    <button type="button" onClick={onClick} className={shellClass}>
      {content}
    </button>
  );
}
