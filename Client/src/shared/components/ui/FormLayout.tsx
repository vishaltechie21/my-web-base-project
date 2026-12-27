import React from 'react';
import { cn } from '@shared/utils/cn';
import { FormErrorsContext } from './form-errors';
import { FormDensityContext, GRID_GAP, type FormDensity } from './form-density';

/**
 * Form scaffolding: the shell, its sections, the field grid and the action bar.
 *
 * `Form` sets the density every control below it inherits, so an entry screen
 * says `compact` once instead of every field carrying its own padding.
 */

export interface FormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** Defaults to `compact` — these forms are mostly data entry. */
  density?: FormDensity;
  /** Called with the event already `preventDefault()`-ed. */
  onSubmit?: (event: React.FormEvent<HTMLFormElement>) => void;
  /** From `useFormValidation`: each `FormField` shows the one under its `htmlFor`. */
  errors?: Record<string, string>;
  /** Leave the layout entirely to `className`. */
  unstyled?: boolean;
  children: React.ReactNode;
}

const NO_ERRORS: Record<string, string> = {};

export function Form({
  density = 'compact',
  onSubmit,
  errors = NO_ERRORS,
  unstyled = false,
  className,
  children,
  ...rest
}: FormProps) {
  return (
    <FormDensityContext.Provider value={density}>
      <form
        noValidate
        {...rest}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.(event);
        }}
        className={cn(
          !unstyled && 'flex flex-col',
          !unstyled && (density === 'compact' ? 'gap-4' : 'gap-6'),
          className
        )}
      >
        <FormErrorsContext.Provider value={errors}>{children}</FormErrorsContext.Provider>
      </form>
    </FormDensityContext.Provider>
  );
}

export interface FormSectionProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** FontAwesome class shown beside the title. */
  icon?: string;
  /** Right-hand slot in the section header — an "Add row" button, a toggle. */
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * One titled group of fields. The rule under the heading is doing real work:
 * it is what lets someone scan a long registration form and find "Insurance"
 * without reading every label.
 */
export function FormSection({
  title,
  description,
  icon,
  actions,
  className,
  children,
}: FormSectionProps) {
  return (
    <section className={cn('flex flex-col gap-2', className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-1.5">
          <div className="min-w-0">
            {title && (
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-neutral-600">
                {icon && <i className={cn(icon, 'text-[10px] text-primary')} aria-hidden />}
                {title}
              </h3>
            )}
            {description && <p className="mt-0.5 text-[11px] text-neutral-400">{description}</p>}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export interface FormGridProps {
  /** Columns at `md` and above. Always one column on mobile. */
  columns?: 1 | 2 | 3 | 4;
  className?: string;
  children: React.ReactNode;
}

const COLUMNS: Record<1 | 2 | 3 | 4, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

export function FormGrid({ columns = 2, className, children }: FormGridProps) {
  const density = React.useContext(FormDensityContext);
  return (
    <div className={cn('grid', COLUMNS[columns], GRID_GAP[density], className)}>{children}</div>
  );
}

/** Makes one field span the full width of its grid, e.g. an address. */
export function FormFieldSpan({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn('md:col-span-full', className)}>{children}</div>;
}

export interface FormActionsProps {
  children: React.ReactNode;
  /**
   * Pin to the bottom of the scroll container. Worth it on a long entry form,
   * where Save would otherwise be a scroll away; skip it inside a modal, which
   * has its own footer.
   */
  sticky?: boolean;
  /** Secondary content on the left — unsaved-changes text, a delete action. */
  secondary?: React.ReactNode;
  className?: string;
}

export function FormActions({ children, sticky = false, secondary, className }: FormActionsProps) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 border-t border-neutral-200 pt-3 sm:flex-row sm:items-center',
        secondary ? 'sm:justify-between' : 'sm:justify-end',
        sticky &&
          'sticky bottom-0 z-10 -mx-4 mt-2 bg-white/95 px-4 pb-3 backdrop-blur supports-backdrop-filter:bg-white/80 sm:-mx-5 sm:px-5',
        className
      )}
    >
      {secondary && <div className="text-xs text-neutral-500">{secondary}</div>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">{children}</div>
    </div>
  );
}

export default Form;
