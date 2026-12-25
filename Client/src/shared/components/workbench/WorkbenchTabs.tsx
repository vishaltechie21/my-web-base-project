import { cn } from '@shared/utils/cn';
import { MODE_META, type WorkbenchMode } from './workbench-modes';

export interface WorkbenchTabsProps {
  mode: WorkbenchMode;
  onModeChange: (mode: WorkbenchMode) => void;
  /** Which tabs this record offers, in order. */
  modes?: WorkbenchMode[];
  className?: string;
}

/**
 * Entry | Search | Settings.
 *
 * Deliberately a tab list rather than routes: switching from a list to the
 * record you just clicked should not cost a navigation, and coming back
 * should not lose the search you had typed.
 */
export function WorkbenchTabs({
  mode,
  onModeChange,
  modes = ['entry', 'search', 'settings'],
  className,
}: WorkbenchTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Record mode"
      className={cn('flex items-center gap-0.5', className)}
    >
      {modes.map((item) => {
        const meta = MODE_META[item];
        const active = item === mode;
        return (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onModeChange(item)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-t-md border-b-2 px-3 py-1.5 text-xs font-semibold transition-colors',
              active
                ? 'border-primary bg-white text-primary'
                : 'border-transparent text-neutral-500 hover:bg-neutral-50 hover:text-neutral-700'
            )}
          >
            <i className={cn(meta.icon, 'text-[10px]')} aria-hidden />
            {meta.label}
          </button>
        );
      })}
    </div>
  );
}

export default WorkbenchTabs;
