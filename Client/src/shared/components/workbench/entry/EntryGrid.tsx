import type { ReactNode } from 'react';
import { cn } from '@shared/utils/cn';

/**
 * The column layout inside an entry section.
 *
 * Two columns on a desktop, one on a phone. Rows flow down the first column
 * and then the second, matching the reference screens — fields that belong
 * together (First name / Middle name) are placed as siblings by the caller,
 * not inferred here.
 */
export interface EntryGridProps {
  columns?: 1 | 2 | 3;
  className?: string;
  children: ReactNode;
}

const COLUMNS: Record<1 | 2 | 3, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 lg:grid-cols-2',
  3: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
};

export function EntryGrid({ columns = 2, className, children }: EntryGridProps) {
  return (
    <div className={cn('grid gap-x-4 gap-y-0.5 px-2.5 py-2', COLUMNS[columns], className)}>
      {children}
    </div>
  );
}

/** Makes a field take the whole width of the grid — an address, a note. */
export function EntryFieldSpan({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('lg:col-span-full', className)}>{children}</div>;
}

export default EntryGrid;
