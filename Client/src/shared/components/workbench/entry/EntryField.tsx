import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';
import { LABEL_COLUMN, LABEL_TEXT } from '../tokens';

/**
 * One row of an entry form: label above the control on a phone, and on the
 * LEFT of it from the sm: breakpoint up.
 *
 * This is the shape the ERP screens use, and it is not the same component as
 * `FormField` — that one puts the label above its control, which is right for
 * a dialog or a short form but wastes a line per field on a record with forty
 * of them. Both exist on purpose; pick by context.
 *
 * The label column is a fixed width (see `tokens.ts`) so that controls line up
 * down the whole form, which is what makes a dense form scannable.
 */
export interface EntryFieldProps {
  label: ReactNode;
  /** Ties the label to the control; pass the control's id. */
  htmlFor?: string;
  required?: boolean;
  /** Shown as a `?` bubble beside the label. */
  help?: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function EntryField({
  label,
  htmlFor,
  required = false,
  help,
  error,
  hint,
  className,
  children,
}: EntryFieldProps) {
  return (
    <div
      className={cn(
        // Stacked on a phone, side by side from sm: up. A 128px label column
        // left roughly 160px for the control at 390px, which truncated
        // placeholders such as "As on the ID document" mid-word.
        'flex flex-col gap-1 py-1 sm:flex-row sm:py-0.5 sm:items-start sm:gap-1.5',
        className
      )}
    >
      <label
        htmlFor={htmlFor}
        className={cn(LABEL_COLUMN, LABEL_TEXT, 'flex items-center gap-1 leading-tight sm:pt-1')}
      >
        <span className="min-w-0">
          {label}
          {required && (
            <span className="ml-0.5 text-rose-700" aria-hidden>
              *
            </span>
          )}
        </span>
        {help && (
          <i
            className="fa-regular fa-circle-question shrink-0 text-[10px] text-neutral-400"
            title={help}
            aria-label={help}
          />
        )}
      </label>

      <div className="min-w-0 flex-1">
        {children}
        {error ? (
          <p className="mt-0.5 text-xs font-medium leading-tight text-rose-600 sm:text-[10px]">{error}</p>
        ) : (
          hint && <div className="mt-0.5 text-xs leading-tight text-neutral-500 sm:text-[10px] sm:text-neutral-400">{hint}</div>
        )}
      </div>
    </div>
  );
}

export default EntryField;
