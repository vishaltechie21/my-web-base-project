import { format, isValid, parseISO } from 'date-fns';

/** Rupees with exactly two decimals and Indian digit grouping. */
export function formatMoney(value: number | null | undefined): string {
  const amount = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** ISO date or timestamp -> display string. Returns an em dash for empty/bad input. */
export function formatDate(value: string | null | undefined, pattern = 'dd MMM yyyy'): string {
  if (!value) return '—';
  const parsed = parseISO(value);
  return isValid(parsed) ? format(parsed, pattern) : '—';
}
