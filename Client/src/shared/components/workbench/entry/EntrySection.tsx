import { useState, type ReactNode } from 'react';
import { cn } from '@shared/utils/cn';
import { SECTION_CARD, SECTION_HEADER, SECTION_TITLE } from '../tokens';

/**
 * A titled group of fields, with the tinted header strip from the reference
 * screens (`▤ Personal`, `▤ Job`).
 *
 * Collapsible, because a record with ten sections is otherwise a long scroll
 * to reach the one you came for. Sections start open — a field hidden behind
 * a closed section is a field nobody fills in.
 */
export interface EntrySectionProps {
  title: ReactNode;
  /** FontAwesome class for the strip. */
  icon?: string;
  /** Shown as a `?` bubble beside the title. */
  help?: string;
  /** Right-hand slot in the strip — "Add contact", a toggle. */
  actions?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Count of problems inside, surfaced on the strip when collapsed. */
  errorCount?: number;
  className?: string;
  children: ReactNode;
}

export function EntrySection({
  title,
  icon = 'fa-solid fa-table-list',
  help,
  actions,
  collapsible = true,
  defaultOpen = true,
  errorCount = 0,
  className,
  children,
}: EntrySectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className={cn(SECTION_CARD, className)}>
      <div className={SECTION_HEADER}>
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
          >
            <i
              className={cn(
                'fa-solid fa-chevron-right text-[9px] text-primary-700 transition-transform',
                open && 'rotate-90'
              )}
              aria-hidden
            />
            <i className={cn(icon, 'text-[11px] text-primary-700')} aria-hidden />
            <span className={SECTION_TITLE}>{title}</span>
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <i className={cn(icon, 'text-[11px] text-primary-700')} aria-hidden />
            <span className={SECTION_TITLE}>{title}</span>
          </div>
        )}

        {help && (
          <i
            className="fa-regular fa-circle-question text-[10px] text-primary-600"
            title={help}
            aria-label={help}
          />
        )}

        {errorCount > 0 && !open && (
          <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
            {errorCount}
          </span>
        )}

        {actions && <div className="ml-auto shrink-0">{actions}</div>}
      </div>

      {open && children}
    </section>
  );
}

export default EntrySection;
