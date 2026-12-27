/** What every hospital record dropdown accepts. */
export interface RecordSelectProps {
  id?: string;
  'aria-label'?: string;
  value: string;
  disabled?: boolean;
  placeholder?: string;
  /** Adds a first row that clears the field, e.g. "Not assigned". */
  emptyLabel?: string;
  /** `sm` for filter bars. Forms use the default. */
  size?: 'sm' | 'md';
}
