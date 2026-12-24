/** Single KPI tile used by the hospital dashboard stat grid. */

export type StatTone = 'primary' | 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'neutral';

const TONE_CLASSES: Record<StatTone, string> = {
  primary: 'bg-primary-50 text-primary',
  blue: 'bg-sky-50 text-sky-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  purple: 'bg-purple-50 text-purple-700',
  neutral: 'bg-neutral-100 text-neutral-600',
};

export interface StatCardProps {
  label: string;
  value: string;
  icon: string;
  tone?: StatTone;
  hint?: string;
  onClick?: () => void;
}

export default function StatCard({
  label,
  value,
  icon,
  tone = 'primary',
  hint,
  onClick,
}: StatCardProps) {
  const body = (
    <>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${TONE_CLASSES[tone]}`}
        aria-hidden
      >
        <i className={`fa-solid ${icon} text-sm`} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
          {label}
        </span>
        <span className="mt-0.5 block truncate text-lg font-bold leading-tight text-neutral-900">
          {value}
        </span>
        {hint && <span className="mt-0.5 block truncate text-[10px] text-neutral-400">{hint}</span>}
      </span>
    </>
  );

  const shellClass =
    'flex w-full items-center gap-3 rounded-xl border border-neutral-200/80 bg-white p-3.5 text-left shadow-2xs';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${shellClass} cursor-pointer transition-all hover:border-primary/50 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50`}
      >
        {body}
      </button>
    );
  }

  return <div className={shellClass}>{body}</div>;
}
