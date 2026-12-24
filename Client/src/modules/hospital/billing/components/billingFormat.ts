/**
 * Formatting, labels and money helpers shared by the hospital billing pages.
 *
 * Money rule: the server owns every total. Anything computed here is a live
 * preview for the person typing -- it is rounded to 2 decimals so it lines up
 * with what the server returns, but the server's values always win once saved.
 */
import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import type {
  HmsEncounterType,
  HmsInvoiceItemType,
  HmsPaymentMethod,
  HmsPaymentStatus,
} from '@hospital/types';

/** Placeholder clinic masthead for printed invoices. The hospital module has no
 *  organisation-profile endpoint yet, so this is the single place to change. */
export const CLINIC_DETAILS = {
  name: 'Your Hospital Name',
  addressLine: 'Address line 1, City, State - PIN',
  phone: '+91 00000 00000',
  email: 'billing@yourhospital.in',
  gstin: 'GSTIN 00AAAAA0000A0Z0',
} as const;

/** Half-up rounding to paise, so previews match server-side money arithmetic. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** `₹1,23,456.00` with Indian digit grouping. Negatives render as `-₹1,000.00`. */
export function formatMoney(value: number | null | undefined): string {
  const amount = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const sign = amount < 0 ? '-' : '';
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Plain grouped number, used for counts and chart axes. */
export function formatCount(value: number | null | undefined): string {
  const count = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return count.toLocaleString('en-IN');
}

function toDate(value: string | null | undefined): Date | null {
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

/** Value for a native `<input type="date">`. */
export function toDateInputValue(value: string | null | undefined): string {
  const parsed = toDate(value);
  return parsed ? format(parsed, 'yyyy-MM-dd') : '';
}

export function todayInputValue(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

/** Whole days since the invoice became collectable. Never negative. */
export function daysOutstanding(
  invoiceDate: string | null | undefined,
  dueDate?: string | null,
): number {
  const reference = toDate(dueDate) ?? toDate(invoiceDate);
  if (!reference) return 0;
  return Math.max(0, differenceInCalendarDays(new Date(), reference));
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
// Enum labels + option lists
// ---------------------------------------------------------------------------

export const PAYMENT_STATUSES: HmsPaymentStatus[] = [
  'unpaid',
  'partial',
  'paid',
  'refunded',
  'cancelled',
];

export const PAYMENT_STATUS_LABELS: Record<HmsPaymentStatus, string> = {
  unpaid: 'Unpaid',
  partial: 'Partially Paid',
  paid: 'Paid',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

export const ENCOUNTER_TYPES: HmsEncounterType[] = [
  'opd',
  'ipd',
  'lab',
  'pharmacy',
  'procedure',
  'other',
];

export const ENCOUNTER_TYPE_LABELS: Record<HmsEncounterType, string> = {
  opd: 'OPD',
  ipd: 'IPD',
  lab: 'Laboratory',
  pharmacy: 'Pharmacy',
  procedure: 'Procedure',
  other: 'Other',
};

export const INVOICE_ITEM_TYPES: HmsInvoiceItemType[] = [
  'consultation',
  'procedure',
  'lab_test',
  'medicine',
  'room',
  'service',
  'other',
];

export const INVOICE_ITEM_TYPE_LABELS: Record<HmsInvoiceItemType, string> = {
  consultation: 'Consultation',
  procedure: 'Procedure',
  lab_test: 'Lab Test',
  medicine: 'Medicine',
  room: 'Room / Bed',
  service: 'Service',
  other: 'Other',
};

export const PAYMENT_METHODS: HmsPaymentMethod[] = [
  'cash',
  'card',
  'upi',
  'netbanking',
  'cheque',
  'insurance',
  'wallet',
  'other',
];

export const PAYMENT_METHOD_LABELS: Record<HmsPaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
  netbanking: 'Net Banking',
  cheque: 'Cheque',
  insurance: 'Insurance',
  wallet: 'Wallet',
  other: 'Other',
};

export const PAYMENT_METHOD_ICONS: Record<HmsPaymentMethod, string> = {
  cash: 'fa-money-bill-wave',
  card: 'fa-credit-card',
  upi: 'fa-mobile-screen-button',
  netbanking: 'fa-building-columns',
  cheque: 'fa-money-check',
  insurance: 'fa-shield-heart',
  wallet: 'fa-wallet',
  other: 'fa-ellipsis',
};

export function encounterLabel(value: HmsEncounterType | string | null | undefined): string {
  if (!value) return '--';
  return ENCOUNTER_TYPE_LABELS[value as HmsEncounterType] ?? String(value);
}

export function itemTypeLabel(value: HmsInvoiceItemType | string | null | undefined): string {
  if (!value) return '--';
  return INVOICE_ITEM_TYPE_LABELS[value as HmsInvoiceItemType] ?? String(value);
}

export function paymentMethodLabel(value: HmsPaymentMethod | string | null | undefined): string {
  if (!value) return '--';
  return PAYMENT_METHOD_LABELS[value as HmsPaymentMethod] ?? String(value);
}

export function paymentStatusLabel(value: HmsPaymentStatus | string | null | undefined): string {
  if (!value) return '--';
  return PAYMENT_STATUS_LABELS[value as HmsPaymentStatus] ?? String(value);
}

// ---------------------------------------------------------------------------
// Live invoice preview maths (never sent to the server)
// ---------------------------------------------------------------------------

export interface PreviewLineInput {
  quantity: number;
  unit_price: number;
  discount_amount: number;
  gst_rate: number;
}

export interface PreviewLineTotals {
  taxable: number;
  tax: number;
  total: number;
}

/** Per line: `quantity * unit_price - discount`, then GST on the taxable value. */
export function previewLineTotals(line: PreviewLineInput): PreviewLineTotals {
  const gross = toNumber(line.quantity) * toNumber(line.unit_price);
  const taxable = round2(Math.max(0, gross - toNumber(line.discount_amount)));
  const tax = round2((taxable * toNumber(line.gst_rate)) / 100);
  return { taxable, tax, total: round2(taxable + tax) };
}

export interface PreviewInvoiceInput {
  lines: PreviewLineInput[];
  /** Invoice-level discount expressed as a percent of subtotal. */
  discountPercent: number;
  /** Invoice-level discount expressed as a flat amount. */
  discountAmount: number;
  roundOff: number;
}

export interface PreviewInvoiceTotals {
  subtotal: number;
  discount: number;
  tax: number;
  roundOff: number;
  grandTotal: number;
}

/**
 * Running total shown while the invoice is being typed. The server recomputes
 * all of this from the line items on save and its numbers are what get rendered
 * afterwards.
 */
export function previewInvoiceTotals(input: PreviewInvoiceInput): PreviewInvoiceTotals {
  let subtotal = 0;
  let tax = 0;
  input.lines.forEach((line) => {
    const totals = previewLineTotals(line);
    subtotal = round2(subtotal + totals.taxable);
    tax = round2(tax + totals.tax);
  });

  const percentDiscount = round2((subtotal * toNumber(input.discountPercent)) / 100);
  const discount = round2(
    Math.min(subtotal, percentDiscount + Math.max(0, toNumber(input.discountAmount))),
  );
  const roundOff = round2(toNumber(input.roundOff));
  const grandTotal = round2(subtotal - discount + tax + roundOff);

  return { subtotal, discount, tax, roundOff, grandTotal };
}
