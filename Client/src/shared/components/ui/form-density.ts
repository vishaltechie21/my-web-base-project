import { createContext, useContext } from 'react';

/**
 * How tightly a form packs its fields.
 *
 * `compact` is the default for data entry: registration, billing and stock
 * screens are worked through at speed, often with the keyboard, and a
 * comfortable form pushes half the fields below the fold. `comfortable` is
 * there for short, occasional forms such as settings or a single-question
 * dialog.
 *
 * Kept in its own module, not in a component file, so fast refresh keeps
 * working — the same reason `module-context.ts` is separate from
 * `ModuleProvider.tsx`.
 */
export type FormDensity = 'compact' | 'comfortable';

/**
 * The default is `comfortable`, NOT `compact`, and deliberately so: a
 * `FormField` used on its own — as screens across CRM and HRMS already do —
 * must keep the spacing it has today. `Form` is what opts a screen into
 * compact, and it defaults its own prop that way, so new entry forms are
 * compact without restyling every existing one.
 */
export const FormDensityContext = createContext<FormDensity>('comfortable');

export function useFormDensity(): FormDensity {
  return useContext(FormDensityContext);
}

/** Field control padding and text size. */
export const CONTROL_DENSITY: Record<FormDensity, string> = {
  compact: 'h-8 px-2.5 text-xs',
  comfortable: 'h-10 px-3 text-sm',
};

/** Textareas size by rows, so they only take the horizontal padding. */
export const TEXTAREA_DENSITY: Record<FormDensity, string> = {
  compact: 'px-2.5 py-1.5 text-xs',
  comfortable: 'px-3 py-2 text-sm',
};

/** Gap between label, control and message inside one field. */
export const FIELD_GAP: Record<FormDensity, string> = {
  compact: 'gap-1',
  comfortable: 'gap-1.5',
};

/** Gap between fields in a form grid. */
export const GRID_GAP: Record<FormDensity, string> = {
  compact: 'gap-x-3 gap-y-2.5',
  comfortable: 'gap-x-4 gap-y-4',
};

/**
 * The shared look of every field control: border, radius, focus ring and
 * disabled state. Density supplies the size; this supplies the identity.
 */
export const CONTROL_BASE =
  'w-full rounded-lg border border-neutral-300 bg-white text-neutral-900 ' +
  'placeholder:text-neutral-400 transition-colors ' +
  'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 ' +
  'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-500 ' +
  'read-only:bg-neutral-50';

/** Applied on top of CONTROL_BASE when the field has an error. */
export const CONTROL_ERROR =
  'border-error focus:border-error focus:ring-error/20';
