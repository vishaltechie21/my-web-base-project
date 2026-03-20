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


