/**
 * The measurements and tints of the record workbench, in one place.
 *
 * The layout follows the ERP screens we are matching — sectioned entry form,
 * labels to the left of their controls, a dense list with a dark header. The
 * COLOURS, though, are this app's own teal, not the navy of the reference.
 * Copying the reference palette would have left the hospital module looking
 * like a different product bolted onto the side of CRM and HRMS.
 *
 * Change a value here and every workbench screen moves with it. That is the
 * point: no screen should be hand-tuning its own row height.
 */

/** Tinted strip at the top of an entry section. */
export const SECTION_HEADER =
  'flex items-center gap-2 border-b border-primary-100 bg-primary-50/70 px-2.5 py-1';

export const SECTION_TITLE =
  'text-[11px] font-bold uppercase tracking-wide text-primary-800';

/** The card an entry section sits in. */
export const SECTION_CARD =
  'overflow-hidden rounded-lg border border-neutral-200 bg-white';

/**
 * Width of the label column in an entry row.
 *
 * Fixed rather than auto so that every section lines its controls up on the
 * same vertical edge — the thing that makes a dense ERP form scannable.
 */
// Full width on a phone, where the label sits ABOVE its control (see
// EntryField); a fixed column from sm: up, so controls line up on desktop.
export const LABEL_COLUMN = 'w-full shrink-0 sm:w-28';

export const LABEL_TEXT = 'text-[13px] font-medium text-neutral-600 sm:text-[11px]';

/** Header row of a record table. */
export const TABLE_HEADER = 'bg-primary-800 text-white';

export const TABLE_HEADER_CELL =
  'px-2.5 py-1.5 text-left text-[11px] font-bold uppercase tracking-wide whitespace-nowrap';

export const TABLE_CELL = 'px-2.5 py-1 text-xs text-neutral-700 whitespace-nowrap';

/** A body row, by state. */
export const TABLE_ROW = 'border-b border-neutral-100 transition-colors hover:bg-primary-50/40';

export const TABLE_ROW_SELECTED =
  'bg-primary-50 shadow-[inset_3px_0_0_0_var(--color-primary)]';

/** Keeps a form's buttons in reach on a phone; the rules are in index.css. */
export const PHONE_SAVE_BAR = 'phone-save-bar';

/** Toolbar that carries New / Modify / Delete / Print / Save. */
export const TOOLBAR = 'flex flex-wrap items-center gap-1.5';
