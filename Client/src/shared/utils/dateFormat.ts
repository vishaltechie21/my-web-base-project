import { format, isSameDay, isSameYear, isValid, parseISO } from 'date-fns';

const DEFAULT_OPTIONS: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric'
};

const FORMATTER = new Intl.DateTimeFormat('en-GB', DEFAULT_OPTIONS);

export type DateInput = string | number | Date | null | undefined;

export function formatDate(value: DateInput, options?: Intl.DateTimeFormatOptions): string {
  if (!value) {
    return '--/--/----';
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '--/--/----';
  }

  if (options) {
    return new Intl.DateTimeFormat('en-GB', options).format(date);
  }

  return FORMATTER.format(date);
}

export function formatDatePreserveInput(value: DateInput): string {
  if (typeof value === 'string') {
    // Match ISO date format (YYYY-MM-DD) at the start of the string
    // This handles both date-only strings and ISO timestamps
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const [, year, month, day] = match;
      // Return in DD/MM/YYYY format to match formatDate output
      return `${day}/${month}/${year}`;
    }
  }
  return formatDate(value);
}

function toValidLeaveDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return isValid(value) ? value : null;
  }
  const isoParsed = parseISO(value);
  if (isValid(isoParsed)) return isoParsed;
  const fallback = new Date(value);
  return isValid(fallback) ? fallback : null;
}

/**
 * Formats a single date consistently as DD MMM YYYY (e.g. "20 Jun 2026").
 */
export function formatLeaveDate(value?: string | Date | null): string {
  const date = toValidLeaveDate(value);
  if (!date) return '—';
  return format(date, 'dd MMM yyyy');
}

/**
 * Formats a date range on a single line using DD MMM YYYY:
 * - Same day / short leave: "20 Jun 2026"
 * - Same year range: "20 Jun – 22 Jun 2026"
 * - Multi-year range: "30 Dec 2026 – 02 Jan 2027"
 */
export function formatLeaveDateRange(
  startDate?: string | Date | null,
  endDate?: string | Date | null,
  options?: { isShortLeave?: boolean; slDate?: string | Date | null }
): string {
  if (options?.isShortLeave && options.slDate) {
    return formatLeaveDate(options.slDate);
  }

  const start = toValidLeaveDate(startDate);
  const end = toValidLeaveDate(endDate);

  if (!start && !end) return '—';
  if (!start) return formatLeaveDate(end);
  if (!end || isSameDay(start, end)) {
    return format(start, 'dd MMM yyyy');
  }

  if (isSameYear(start, end)) {
    return `${format(start, 'dd MMM')} – ${format(end, 'dd MMM yyyy')}`;
  }

  return `${format(start, 'dd MMM yyyy')} – ${format(end, 'dd MMM yyyy')}`;
}


