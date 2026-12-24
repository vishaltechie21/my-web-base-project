/**
 * Formatting, labels and stock heuristics shared by the pharmacy pages.
 *
 * Kept beside the pharmacy pages rather than in a cross-module util because the
 * hospital module ships its lab and pharmacy areas as self-contained folders.
 */
import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import type {
  HmsInventoryBatch,
  HmsInventoryCategory,
  HmsInventoryItem,
  HmsMovementType,
  HmsStockStatus,
} from '@hospital/types';

/** `₹1,23,456.00` with Indian digit grouping. Negatives render as `-₹1,000.00`. */
export function formatMoney(value: number | null | undefined): string {
  const amount = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const sign = amount < 0 ? '-' : '';
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Plain grouped number, used for quantities and counts. */
export function formatCount(value: number | null | undefined): string {
  const count = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return count.toLocaleString('en-IN');
}

/** Quantity with an explicit sign, for the stock ledger. */
export function formatSignedQuantity(value: number | null | undefined): string {
  const quantity = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const sign = quantity > 0 ? '+' : '';
  return `${sign}${quantity.toLocaleString('en-IN')}`;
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

/** Value for a native `<input type="date">`, defaulted to today. */
export function todayInputValue(): string {
  return format(new Date(), 'yyyy-MM-dd');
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
// Categories
// ---------------------------------------------------------------------------

export const INVENTORY_CATEGORIES: HmsInventoryCategory[] = [
  'medicine',
  'equipment',
  'supplies',
  'consumables',
  'other',
];

export const INVENTORY_CATEGORY_LABELS: Record<HmsInventoryCategory, string> = {
  medicine: 'Medicine',
  equipment: 'Equipment',
  supplies: 'Supplies',
  consumables: 'Consumables',
  other: 'Other',
};

export function categoryLabel(value: HmsInventoryCategory | string | null | undefined): string {
  if (!value) return '--';
  return INVENTORY_CATEGORY_LABELS[value as HmsInventoryCategory] ?? String(value);
}

// ---------------------------------------------------------------------------
// Stock status
// ---------------------------------------------------------------------------

export const STOCK_STATUSES: HmsStockStatus[] = [
  'in_stock',
  'low_stock',
  'out_of_stock',
  'expired',
];

export interface StockStatusMeta {
  label: string;
  /** Maps onto the shared StatusBadge tone palette. */
  tone: 'neutral' | 'blue' | 'purple' | 'teal' | 'amber' | 'rose';
  icon: string;
}

export const STOCK_STATUS_META: Record<HmsStockStatus, StockStatusMeta> = {
  in_stock: { label: 'In Stock', tone: 'teal', icon: 'fa-circle-check' },
  low_stock: { label: 'Low Stock', tone: 'amber', icon: 'fa-triangle-exclamation' },
  out_of_stock: { label: 'Out of Stock', tone: 'rose', icon: 'fa-circle-xmark' },
  expired: { label: 'Expired', tone: 'neutral', icon: 'fa-ban' },
};

export function stockStatusMeta(
  value: HmsStockStatus | string | null | undefined,
): StockStatusMeta {
  if (!value) return STOCK_STATUS_META.in_stock;
  return STOCK_STATUS_META[value as HmsStockStatus] ?? STOCK_STATUS_META.in_stock;
}

export function stockStatusLabel(value: HmsStockStatus | string | null | undefined): string {
  if (!value) return '--';
  return STOCK_STATUS_META[value as HmsStockStatus]?.label ?? String(value);
}

/** The list endpoints send `stock_status`; this is the fallback when they do not. */
export function resolveStockStatus(item: HmsInventoryItem): HmsStockStatus {
  if (item.stock_status) return item.stock_status;
  const quantity = Number(item.total_quantity) || 0;
  const reorder = Number(item.reorder_level) || 0;
  if (quantity <= 0) return 'out_of_stock';
  if (quantity <= reorder) return 'low_stock';
  return 'in_stock';
}

/** How far below the reorder level an item has fallen. Never negative. */
export function shortfallOf(item: HmsInventoryItem): number {
  const quantity = Number(item.total_quantity) || 0;
  const reorder = Number(item.reorder_level) || 0;
  return Math.max(0, reorder - quantity);
}

// ---------------------------------------------------------------------------
// Expiry
// ---------------------------------------------------------------------------

/** Whole days until a batch expires. Negative once it has expired. */
export function daysToExpiry(value: string | null | undefined): number | null {
  const parsed = toDate(value);
  if (!parsed) return null;
  return differenceInCalendarDays(parsed, new Date());
}

export type ExpiryLevel = 'unknown' | 'expired' | 'critical' | 'warning' | 'watch' | 'ok';

export interface ExpiryMeta {
  level: ExpiryLevel;
  days: number | null;
  label: string;
  chipClass: string;
  rowClass: string;
  textClass: string;
}

const EXPIRY_META: Record<ExpiryLevel, Omit<ExpiryMeta, 'days' | 'label'>> = {
  unknown: {
    level: 'unknown',
    chipClass: 'bg-neutral-100 text-neutral-600 border-neutral-300',
    rowClass: '',
    textClass: 'text-neutral-500',
  },
  expired: {
    level: 'expired',
    chipClass: 'bg-rose-100 text-rose-800 border-rose-300',
    rowClass: 'bg-rose-50/60',
    textClass: 'text-rose-700',
  },
  critical: {
    level: 'critical',
    chipClass: 'bg-rose-50 text-rose-700 border-rose-200',
    rowClass: 'bg-rose-50/40',
    textClass: 'text-rose-600',
  },
  warning: {
    level: 'warning',
    chipClass: 'bg-amber-50 text-amber-800 border-amber-200',
    rowClass: 'bg-amber-50/40',
    textClass: 'text-amber-700',
  },
  watch: {
    level: 'watch',
    chipClass: 'bg-sky-50 text-sky-800 border-sky-200',
    rowClass: '',
    textClass: 'text-sky-700',
  },
  ok: {
    level: 'ok',
    chipClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    rowClass: '',
    textClass: 'text-neutral-700',
  },
};

/** Colour coding for an expiry date: expired, then 30 / 60 / 90 day bands. */
export function expiryMeta(value: string | null | undefined): ExpiryMeta {
  const days = daysToExpiry(value);
  if (days === null) {
    return { ...EXPIRY_META.unknown, days: null, label: 'No expiry' };
  }
  if (days < 0) {
    const overdue = Math.abs(days);
    return {
      ...EXPIRY_META.expired,
      days,
      label: `Expired ${overdue}d ago`,
    };
  }
  if (days <= 30) return { ...EXPIRY_META.critical, days, label: `${days}d left` };
  if (days <= 60) return { ...EXPIRY_META.warning, days, label: `${days}d left` };
  if (days <= 90) return { ...EXPIRY_META.watch, days, label: `${days}d left` };
  return { ...EXPIRY_META.ok, days, label: `${days}d left` };
}

/** Stock sitting in a batch, valued at what it cost. */
export function batchValue(batch: HmsInventoryBatch): number {
  return (Number(batch.quantity_on_hand) || 0) * (Number(batch.cost_price) || 0);
}

export const EXPIRY_WINDOWS = [30, 60, 90, 180] as const;
export type ExpiryWindow = (typeof EXPIRY_WINDOWS)[number];

// ---------------------------------------------------------------------------
// Stock movements
// ---------------------------------------------------------------------------

export const MOVEMENT_TYPES: HmsMovementType[] = [
  'purchase',
  'dispense',
  'return',
  'adjustment',
  'expiry_writeoff',
  'transfer',
];

export interface MovementTypeMeta {
  label: string;
  icon: string;
  chipClass: string;
}

export const MOVEMENT_TYPE_META: Record<HmsMovementType, MovementTypeMeta> = {
  purchase: {
    label: 'Purchase',
    icon: 'fa-truck-ramp-box',
    chipClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  dispense: {
    label: 'Dispense',
    icon: 'fa-prescription-bottle-medical',
    chipClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  return: {
    label: 'Return',
    icon: 'fa-rotate-left',
    chipClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  adjustment: {
    label: 'Adjustment',
    icon: 'fa-sliders',
    chipClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  expiry_writeoff: {
    label: 'Expiry Write-off',
    icon: 'fa-trash-can',
    chipClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  transfer: {
    label: 'Transfer',
    icon: 'fa-right-left',
    chipClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
  },
};

export function movementTypeMeta(
  value: HmsMovementType | string | null | undefined,
): MovementTypeMeta {
  if (!value) return MOVEMENT_TYPE_META.adjustment;
  return MOVEMENT_TYPE_META[value as HmsMovementType] ?? MOVEMENT_TYPE_META.adjustment;
}

export function movementTypeLabel(value: HmsMovementType | string | null | undefined): string {
  if (!value) return '--';
  return MOVEMENT_TYPE_META[value as HmsMovementType]?.label ?? String(value);
}

/** Ids are UUIDs; the ledger only has room for a recognisable tail. */
export function shortId(value: string | null | undefined): string {
  if (!value) return '--';
  return value.length <= 8 ? value : `...${value.slice(-8)}`;
}
