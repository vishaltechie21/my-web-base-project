import { cn } from '@shared/utils/cn';

/**
 * The quick filters above a record list — `● Active 45` · `● Inactive 0`.
 *
 * The count belongs on the chip rather than in a separate row of stat tiles:
 * it tells you how many records the filter will give you *before* you click
 * it, which is the question a stat tile above the table cannot answer.
 */
export interface CountChip {
  key: string;
  label: string;
  /** Omit while the count is still loading. */
  count?: number;
  /** Tailwind background for the dot, e.g. `bg-emerald-500`. */
  dotClass?: string;
}

export interface CountChipsProps {
  chips: CountChip[];
  value: string;
  onChange: (key: string) => void;
  className?: string;
}

export function CountChips({ chips, value, onChange, className }: CountChipsProps) {
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {chips.map((chip) => {
        const active = chip.key === value;
        return (
          <button
            key={chip.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(chip.key)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              active
                ? 'border-primary bg-primary text-white'
                : 'border-neutral-200 bg-white text-neutral-600 hover:border-primary/40 hover:text-primary'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                active ? 'bg-white' : (chip.dotClass ?? 'bg-neutral-400')
              )}
              aria-hidden
            />
            {chip.label}
            {chip.count !== undefined && (
              <span className={cn('font-bold', active ? 'text-white' : 'text-neutral-900')}>
                {chip.count.toLocaleString('en-IN')}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default CountChips;
