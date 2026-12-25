/** Small presentational pieces shared by the laboratory pages. */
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

