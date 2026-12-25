import React, { forwardRef } from 'react';
import { cn } from '@shared/utils/cn';
import {
  CONTROL_BASE,
  CONTROL_DENSITY,
  CONTROL_ERROR,
  TEXTAREA_DENSITY,
  useFormDensity,
} from './form-density';

/**
 * The field controls.
 *
 * Before these, the same input was written three different ways across the
 * app (`px-4 py-2`, `px-3 py-2`, and a third with its own focus ring). These
 * take their size from the nearest `<Form>`'s density, so an entry screen is
 * compact without every field saying so.
 *
 * `invalid` only paints the control red. The message belongs to `FormField`,
 * which owns the label, hint and error text.
 */

interface ControlExtras {
  invalid?: boolean;
  /** FontAwesome class rendered inside the control, on the left. */
  icon?: string;
  /** Rendered inside the control on the right — a unit, a clear button. */
  trailing?: React.ReactNode;
}

export type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> &
  ControlExtras & {
    /** Fixed text joined to the left edge, such as a country code. */
    prefix?: string;
  };

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { invalid = false, icon, trailing, prefix, className, onWheel, ...rest },
  ref
) {
  const density = useFormDensity();

  const control = (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      {...rest}
      onWheel={(event) => {
        // Scrolling the page must not change a focused number.
        if (rest.type === 'number') event.currentTarget.blur();
        onWheel?.(event);
      }}
      className={cn(
        CONTROL_BASE,
        CONTROL_DENSITY[density],
        invalid && CONTROL_ERROR,
        icon && 'pl-8',
        trailing ? 'pr-9' : null,
        prefix && 'rounded-l-none',
        className
      )}
    />
  );

  if (prefix) {
    return (
      <div className="flex">
        <span className="inline-flex shrink-0 items-center rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 px-2.5 text-xs font-medium text-neutral-600">
          {prefix}
        </span>
        {control}
      </div>
    );
  }

  if (!icon && !trailing) return control;

  return (
    <div className="relative">
      {icon && (
        <i
          className={cn(
            icon,
            'pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400'
          )}
          aria-hidden
        />
      )}
      {control}
      {trailing && (
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-neutral-500">
          {trailing}
        </span>
      )}
    </div>
  );
});

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean;
};

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid = false, rows, className, ...rest },
  ref
) {
  const density = useFormDensity();
  return (
    <textarea
      ref={ref}
      rows={rows ?? (density === 'compact' ? 2 : 3)}
      aria-invalid={invalid || undefined}
      {...rest}
      className={cn(
        CONTROL_BASE,
        TEXTAREA_DENSITY[density],
        'resize-y leading-relaxed',
        invalid && CONTROL_ERROR,
        className
      )}
    />
  );
});

export type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
  invalid?: boolean;
  /** Convenience: renders options for you. Ignored when children are given. */
  options?: Array<{ value: string; label: string; disabled?: boolean }>;
  placeholder?: string;
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { invalid = false, options, placeholder, className, children, ...rest },
  ref
) {
  const density = useFormDensity();
  return (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        {...rest}
        className={cn(
          CONTROL_BASE,
          CONTROL_DENSITY[density],
          'cursor-pointer appearance-none pr-8',
          invalid && CONTROL_ERROR,
          className
        )}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {children ??
          options?.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
      </select>
      <i
        className="fa-solid fa-chevron-down pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400"
        aria-hidden
      />
    </div>
  );
});

/** A checkbox with its label, aligned so the box lines up with the first line. */
export function Checkbox({
  label,
  description,
  className,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2', className)}>
      <input
        type="checkbox"
        {...rest}
        className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-neutral-300 text-primary focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed"
      />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-neutral-700">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[11px] text-neutral-400">{description}</span>
        )}
      </span>
    </label>
  );
}

export default Input;
