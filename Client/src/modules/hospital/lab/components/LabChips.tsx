/** Small presentational pieces shared by the laboratory pages. */
import StatusBadge from '@shared/components/ui/StatusBadge';
import InvoiceStatusBadge from '@hospital/billing/components/InvoiceStatusBadge';
import type { HmsLabFlag, HmsLabOrder, HmsLabPriority } from '@hospital/types';
import { FLAG_LABELS, isCritical, priorityMeta, statusMeta } from './labFormat';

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

export function LabStatusChip({ order, size = 'sm' }: { order: HmsLabOrder; size?: 'sm' | 'md' }) {
  const meta = statusMeta(order);
  return <StatusBadge tone={meta.tone} label={meta.label} size={size} />;
}

/** Paid or not, from the order's own bill. */
export function LabBillChip({ order, size }: { order: HmsLabOrder; size?: 'sm' | 'md' }) {
  if (!order.bill) return <span className="text-[11px] text-neutral-400">{order.status === 'cancelled' ? '--' : 'No bill'}</span>;
  return <InvoiceStatusBadge status={order.bill.payment_status} size={size} />;
}

/** Low, High and the like, in words. Critical values are filled, so they stand out. */
export function FlagChip({ flag }: { flag: HmsLabFlag | undefined }) {
  if (!flag) return null;
  return (
    <span
      className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold ${
        isCritical(flag) ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700'
      }`}
    >
      {FLAG_LABELS[flag]}
    </span>
  );
}
