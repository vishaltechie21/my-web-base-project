/**
 * Formatting, labels and bench-workflow helpers shared by the laboratory pages.
 *
 * Kept beside the lab pages rather than in a cross-module util because the
 * hospital module ships its lab and pharmacy areas as self-contained folders.
 */
import { differenceInMinutes, format, isValid, parseISO } from 'date-fns';
import type { HmsLabOrderStatus, HmsLabPriority } from '@hospital/types';

/** Placeholder lab masthead for printed reports. There is no organisation
 *  profile endpoint yet, so this is the single place to change it. */
export const LAB_DETAILS = {
  name: 'Your Hospital Name',
  department: 'Department of Laboratory Medicine',
  addressLine: 'Address line 1, City, State - PIN',
  phone: '+91 00000 00000',
  email: 'lab@yourhospital.in',
} as const;

/** `₹1,23,456.00` with Indian digit grouping. Negatives render as `-₹1,000.00`. */
export function formatMoney(value: number | null | undefined): string {
  const amount = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const sign = amount < 0 ? '-' : '';
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Plain grouped number, used for counts. */
export function formatCount(value: number | null | undefined): string {
  const count = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return count.toLocaleString('en-IN');
}

export function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = parseISO(value);
  return isValid(parsed) ? parsed : null;
}

export function formatDate(value: string | null | undefined, pattern = 'dd MMM yyyy'): string {
  const parsed = toDate(value);
  return parsed ? format(parsed, pattern) : '--';
}

export function formatDateTime(value: string | null | undefined): string {
  const parsed = toDate(value);
  return parsed ? format(parsed, 'dd MMM yyyy, hh:mm a') : '--';
}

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

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong';
}

/** Parses a controlled numeric text input. Blank / junk reads as 0. */
export function toNumber(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value === null || value === undefined) return 0;
  const parsed = Number.parseFloat(String(value).trim());
  return Number.isFinite(parsed) ? parsed : 0;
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
  completed: { label: 'Completed', tone: 'teal', icon: 'fa-circle-check' },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: 'fa-ban' },
};

export function statusMeta(value: HmsLabOrderStatus | string | null | undefined): LabStatusMeta {
  if (!value) return LAB_STATUS_META.ordered;
  return LAB_STATUS_META[value as HmsLabOrderStatus] ?? LAB_STATUS_META.ordered;
}

export function labStatusLabel(value: HmsLabOrderStatus | string | null | undefined): string {
  if (!value) return '--';
  return LAB_STATUS_META[value as HmsLabOrderStatus]?.label ?? String(value);
}

export interface LabStatusStep {
  status: HmsLabOrderStatus;
  label: string;
  icon: string;
}

/** The one forward step the bench can take from each open status. */
export const LAB_NEXT_STEP: Partial<Record<HmsLabOrderStatus, LabStatusStep>> = {
  ordered: { status: 'sample_collected', label: 'Collect Sample', icon: 'fa-vial' },
  sample_collected: { status: 'in_progress', label: 'Start Testing', icon: 'fa-flask' },
  in_progress: { status: 'completed', label: 'Mark Completed', icon: 'fa-circle-check' },
};

/** Statuses the worklist screen is responsible for. */
export const LAB_OPEN_STATUSES: HmsLabOrderStatus[] = [
  'ordered',
  'sample_collected',
  'in_progress',
];

export function isOpenLabStatus(value: HmsLabOrderStatus | string | null | undefined): boolean {
  return LAB_OPEN_STATUSES.includes(value as HmsLabOrderStatus);
}
