import React, { useState } from 'react'
import { cn } from '@shared/utils/cn'

export interface FilterOption {
  value: string
  label: string
}

export interface FilterSelectConfig {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  options: FilterOption[]
  allLabel?: string
}

export interface FilterBarProps {
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string

  statusValue?: string
  onStatusChange?: (value: string) => void
  statusOptions?: FilterOption[]

  selectFilters?: FilterSelectConfig[]

  startDate?: string
  onStartDateChange?: (value: string) => void
  endDate?: string
  onEndDateChange?: (value: string) => void

  /** Page-specific controls. Each top-level element becomes one column, so it needs no width of its own. */
  extraFilters?: React.ReactNode
  rightSlot?: React.ReactNode
  onReset?: () => void
  hasActiveFilters?: boolean
  className?: string
}

const SELECT_CLASS =
  'w-full min-w-0 h-9 px-2.5 text-xs bg-white border border-neutral-300 rounded-lg text-neutral-700 font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer'

const DATE_CLASS =
  'min-w-0 flex-1 h-full px-0.5 text-xs bg-transparent text-neutral-700 focus:outline-none'

const DEFAULT_STATUS_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
]

/** The one dropdown for filter bars, for pages that need their own inside `extraFilters`. */
export function FilterSelect({ label, value, onChange, options, allLabel }: Omit<FilterSelectConfig, 'id'>) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={SELECT_CLASS}>
      {allLabel && <option value="all">{allLabel}</option>}
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  )
}

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  statusValue,
  onStatusChange,
  statusOptions = DEFAULT_STATUS_OPTIONS,
  selectFilters,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  extraFilters,
  rightSlot,
  onReset,
  hasActiveFilters,
  className = '',
}: FilterBarProps) {
  const [open, setOpen] = useState(false)
  const showDateRange = Boolean(onStartDateChange || onEndDateChange)
  const hasFilters = Boolean(onStatusChange || selectFilters?.some((f) => f.options.length > 0) || showDateRange || extraFilters)
  const activeCount = [
    statusValue && statusValue !== 'all',
    ...(selectFilters ?? []).map((f) => f.value && f.value !== 'all'),
    startDate,
    endDate,
  ].filter(Boolean).length
  const inferredActive =
    hasActiveFilters ??
    Boolean(
      searchValue ||
        (statusValue && statusValue !== 'all') ||
        selectFilters?.some((f) => f.value && f.value !== 'all') ||
        startDate ||
        endDate
    )

  return (
    <div
      className={`bg-white border border-neutral-200 rounded-xl p-2 shadow-2xs mb-3 ${className}`}
      role="region"
      aria-label="Filter controls"
    >
      <div className="flex flex-wrap items-start gap-2">
        {/* Equal columns, so controls line up under each other however many rows they need. */}
        <div className="contents sm:grid sm:min-w-[min(100%,20rem)] sm:flex-1 sm:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] sm:pointer-coarse:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:items-center sm:gap-2">
        {onSearchChange && (
          <div className="relative min-w-0 flex-1 sm:col-span-2">
            <i
              className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full h-9 pl-8 pr-3 text-xs bg-neutral-50 focus:bg-white border border-neutral-300 rounded-lg text-neutral-800 placeholder-neutral-500 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
        )}

        {hasFilters && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-700 sm:hidden',
              !onSearchChange && 'flex-1'
            )}
          >
            <i className="fas fa-sliders text-[11px]" aria-hidden="true" />
            Filters
            {activeCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-white">
                {activeCount}
              </span>
            )}
          </button>
        )}

        {/* Folded behind the button on a phone, so the list is not pushed off screen. */}
        <div className={cn(open ? 'grid' : 'hidden', 'w-full grid-cols-2 gap-2 sm:contents')}>
        {onStatusChange && (
          <FilterSelect label="Filter by status" value={statusValue ?? 'all'} onChange={onStatusChange} options={statusOptions} />
        )}

        {selectFilters?.map(({ id, ...filter }) => filter.options.length > 0 && <FilterSelect key={id} {...filter} />)}

        {showDateRange && (
          <div className="col-span-2 flex h-9 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 max-sm:h-11 pointer-coarse:h-11">
            {onStartDateChange && (
              <input
                type="date"
                value={startDate ?? ''}
                onChange={(e) => onStartDateChange(e.target.value)}
                aria-label="From date"
                title="From date"
                className={DATE_CLASS}
              />
            )}
            <span className="text-xs text-neutral-500 font-medium" aria-hidden="true">
              to
            </span>
            {onEndDateChange && (
              <input
                type="date"
                value={endDate ?? ''}
                min={startDate || undefined}
                onChange={(e) => onEndDateChange(e.target.value)}
                aria-label="To date"
                title="To date"
                className={DATE_CLASS}
              />
            )}
          </div>
        )}

        {extraFilters && <div className="col-span-2 grid min-w-0 gap-2 sm:contents [&>*]:w-full [&>*]:min-w-0">{extraFilters}</div>}
        </div>
        </div>

        {onReset && inferredActive && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <i className="fas fa-times text-[10px]" aria-hidden="true" />
            Reset
          </button>
        )}

        {rightSlot && (
          <div className="ml-auto flex items-center gap-2">
            {rightSlot}
          </div>
        )}
      </div>
    </div>
  )
}

export default FilterBar
