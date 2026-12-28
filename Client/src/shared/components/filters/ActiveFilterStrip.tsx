import type { ReactNode } from 'react'
import { Button } from '@shared/components/ui/Button'

interface ActiveFilter {
  key: string
  name: string
  operator?: 'include' | 'exclude'
  subFilters?: string[]
  rawSubFilters?: string[]
}

interface ActiveFilterStripProps<T extends ActiveFilter> {
  summary: ReactNode
  /** Each applied value becomes a chip with its own remove button. */
  filters?: T[]
  onRemove?: (filter: T, rawValue: string) => void
  editLabel?: string
  onEdit: () => void
  onClear: () => void
}

/** One slim row above a list saying which filters are on. */
export function ActiveFilterStrip<T extends ActiveFilter>({
  summary,
  filters = [],
  onRemove,
  editLabel = 'Edit filters',
  onEdit,
  onClear,
}: ActiveFilterStripProps<T>) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-primary-50 px-3 py-2 text-xs">
      <span className="font-semibold text-primary-700">
        <i className="fa-solid fa-filter mr-1.5 text-[11px]" aria-hidden />
        {summary}
      </span>

      {filters.flatMap((filter) =>
        (filter.subFilters ?? []).map((value, index) => (
          <span
            key={`${filter.key}-${value}-${index}`}
            className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-primary/20 bg-white px-2 py-0.5 text-neutral-700"
          >
            <span className="truncate">
              {filter.name}
              {filter.operator === 'exclude' ? ' not' : ''}: <strong>{value}</strong>
            </span>
            {onRemove && (
              <button
                type="button"
                aria-label={`Remove ${filter.name} ${value}`}
                onClick={() => onRemove(filter, filter.rawSubFilters?.[index] ?? value)}
                className="cursor-pointer text-neutral-500 hover:text-error"
              >
                <i className="fa-solid fa-xmark text-[10px]" aria-hidden />
              </button>
            )}
          </span>
        ))
      )}

      <span className="ml-auto flex items-center gap-1.5">
        <Button variant="outline" size="xs" onClick={onEdit}>
          {editLabel}
        </Button>
        <Button variant="danger-soft" size="xs" icon="fa-solid fa-xmark" onClick={onClear}>
          Clear
        </Button>
      </span>
    </div>
  )
}

export default ActiveFilterStrip
