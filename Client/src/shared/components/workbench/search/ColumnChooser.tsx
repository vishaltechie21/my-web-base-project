import { Menu } from '@shared/components/ui';
import type { RecordColumn } from './RecordTable';

/**
 * The `View ▾` control: which columns the list shows.
 *
 * Record lists carry far more columns than fit on a screen, and which ones
 * matter depends on who is looking — reception wants the phone number,
 * billing wants the balance. Rather than argue about a default, every list
 * gets this.
 */
export interface ColumnChooserProps<T> {
  columns: RecordColumn<T>[];
  /** Keys currently shown, in display order. */
  visibleKeys: string[];
  onChange: (keys: string[]) => void;
  className?: string;
}

export function ColumnChooser<T>({
  columns,
  visibleKeys,
  onChange,
  className,
}: ColumnChooserProps<T>) {
  const toggle = (key: string) => {
    if (visibleKeys.includes(key)) {
      // Never let the last column be switched off — an empty table is a
      // dead end with no obvious way back.
      if (visibleKeys.length === 1) return;
      onChange(visibleKeys.filter((item) => item !== key));
      return;
    }
    // Keep the caller's column order rather than click order, so the table
    // does not reshuffle as boxes are ticked.
    onChange(columns.filter((c) => c.key === key || visibleKeys.includes(c.key)).map((c) => c.key));
  };

  return (
    <Menu label="View" icon="fa-solid fa-table-columns" className={className}>
      {() => (
        <div className="max-h-72 overflow-y-auto">
          <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-neutral-400">
            Columns
          </p>
          {columns.map((column) => (
            <label
              key={column.key}
              className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-xs text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              <input
                type="checkbox"
                checked={visibleKeys.includes(column.key)}
                onChange={() => toggle(column.key)}
                className="h-3.5 w-3.5 cursor-pointer rounded border-neutral-300 text-primary focus:ring-2 focus:ring-primary/30"
              />
              {column.header}
            </label>
          ))}
        </div>
      )}
    </Menu>
  );
}

export default ColumnChooser;
