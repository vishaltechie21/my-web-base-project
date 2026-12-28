import { formatMoney, formatCount, formatDate, formatDateTime, toDate, toNumber, errorMessage } from '@shared/utils/formatters';
export { formatMoney, formatCount, formatDate, formatDateTime, toDate, toNumber, errorMessage };
/**
 * Formatting, labels and bench-workflow helpers shared by the laboratory pages.
 *
 * Kept beside the lab pages rather than in a cross-module util because the
 * hospital module ships its lab and pharmacy areas as self-contained folders.
 */
import { differenceInMinutes } from 'date-fns';
import type { HmsLabFlag, HmsLabOrder, HmsLabOrderStatus, HmsLabPriority } from '@hospital/types';

/** How long an order has been waiting on the bench, e.g. `2h 15m`. */
export function waitingFor(value: string | null | undefined): string {
  const parsed = toDate(value);
  if (!parsed) return '--';
  const minutes = Math.max(0, differenceInMinutes(new Date(), parsed));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

/** Minutes an order has been waiting, for sorting and overdue highlighting. */
export function waitingMinutes(value: string | null | undefined): number {
  const parsed = toDate(value);
  if (!parsed) return 0;
  return Math.max(0, differenceInMinutes(new Date(), parsed));
}

// ---------------------------------------------------------------------------
// Priority
// ---------------------------------------------------------------------------

export interface LabPriorityMeta {
  label: string;
  /** Lower sorts first: stat before urgent before routine. */
  rank: number;
  icon: string;
  chipClass: string;
  dotClass: string;
  rowClass: string;
}

export const LAB_PRIORITIES: HmsLabPriority[] = ['stat', 'urgent', 'routine'];

export const LAB_PRIORITY_META: Record<HmsLabPriority, LabPriorityMeta> = {
  stat: {
    label: 'STAT',
    rank: 0,
    icon: 'fa-bolt',
    chipClass: 'bg-rose-50 text-rose-700 border-rose-300',
    dotClass: 'bg-rose-500',
    rowClass: 'bg-rose-50/40',
  },
  urgent: {
    label: 'Urgent',
    rank: 1,
    icon: 'fa-triangle-exclamation',
    chipClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
    rowClass: 'bg-amber-50/30',
  },
  routine: {
    label: 'Routine',
    rank: 2,
    icon: 'fa-clock',
    chipClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
    dotClass: 'bg-neutral-400',
    rowClass: '',
  },
};

export function priorityMeta(value: HmsLabPriority | string | null | undefined): LabPriorityMeta {
  if (!value) return LAB_PRIORITY_META.routine;
  return LAB_PRIORITY_META[value as HmsLabPriority] ?? LAB_PRIORITY_META.routine;
}

// ---------------------------------------------------------------------------
// Order status
// ---------------------------------------------------------------------------

export const LAB_ORDER_STATUSES: HmsLabOrderStatus[] = [
  'ordered',
  'sample_collected',
  'in_progress',
  'completed',
  'cancelled',
];

export interface LabStatusMeta {
  label: string;
  /** Maps onto the shared StatusBadge tone palette. */
  tone: 'neutral' | 'blue' | 'purple' | 'teal' | 'amber' | 'rose';
  icon: string;
}

export const LAB_STATUS_META: Record<HmsLabOrderStatus, LabStatusMeta> = {
  ordered: { label: 'Ordered', tone: 'blue', icon: 'fa-file-circle-plus' },
  sample_collected: { label: 'Sample Collected', tone: 'purple', icon: 'fa-vial' },
  in_progress: { label: 'In Progress', tone: 'amber', icon: 'fa-flask' },
  completed: { label: 'Approved', tone: 'teal', icon: 'fa-circle-check' },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: 'fa-ban' },
};

type OrderProgress = Pick<HmsLabOrder, 'status'> &
  Partial<Pick<HmsLabOrder, 'results_ready_at' | 'report_version' | 'sample_status'>>;

/** Every result is in, waiting for the pathologist. */
export function isReadyToApprove(order: OrderProgress): boolean {
  return order.status === 'in_progress' && Boolean(order.results_ready_at);
}

/** An approved report that was opened again to correct it. */
export function isBeingRevised(order: OrderProgress): boolean {
  return order.status === 'in_progress' && (order.report_version ?? 0) > 0;
}

export function isSampleRejected(order: OrderProgress): boolean {
  return order.status !== 'cancelled' && order.status !== 'completed' && order.sample_status === 'rejected';
}

export function statusMeta(order: OrderProgress): LabStatusMeta {
  if (isSampleRejected(order)) return { label: 'Sample Rejected', tone: 'rose', icon: 'fa-vial-circle-check' };
  if (isBeingRevised(order)) return { label: 'Being Revised', tone: 'rose', icon: 'fa-pen' };
  if (isReadyToApprove(order)) return { label: 'Ready to Approve', tone: 'purple', icon: 'fa-file-signature' };
  return LAB_STATUS_META[order.status] ?? LAB_STATUS_META.ordered;
}

/** What the next person has to do, as shown on the worklist. */
export function nextStep(order: OrderProgress): { label: string; icon: string } {
  if (isSampleRejected(order)) return { label: 'Recollect', icon: 'fa-rotate-right' };
  if (order.status === 'ordered') return { label: 'Collect Sample', icon: 'fa-vial' };
  if (isReadyToApprove(order)) return { label: 'Review', icon: 'fa-file-signature' };
  return { label: 'Enter Results', icon: 'fa-pen-to-square' };
}

export const FLAG_LABELS: Record<HmsLabFlag, string> = {
  L: 'Low',
  H: 'High',
  LL: 'Critical low',
  HH: 'Critical high',
  A: 'Abnormal',
};

export const isCritical = (flag: HmsLabFlag | undefined) => flag === 'LL' || flag === 'HH';

export function labStatusLabel(value: HmsLabOrderStatus | string | null | undefined): string {
  if (!value) return '--';
  return LAB_STATUS_META[value as HmsLabOrderStatus]?.label ?? String(value);
}

/** What was ordered: a package by its own name, not test by test. */
export function testNames(order: Pick<HmsLabOrder, 'items'>): string {
  return [...new Set(order.items?.map((item) => item.package_name ?? item.test_name))].join(', ') || '--';
}
