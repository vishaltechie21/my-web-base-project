import React from 'react'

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

  extraFilters?: React.ReactNode
  rightSlot?: React.ReactNode
  onReset?: () => void
  hasActiveFilters?: boolean
  className?: string
}

const DEFAULT_STATUS_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
]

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
  const showDateRange = Boolean(onStartDateChange || onEndDateChange)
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
      className={`bg-white border border-neutral-200 rounded-xl p-3 sm:p-3.5 shadow-2xs mb-4 ${className}`}
      role="region"
      aria-label="Filter controls"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {onSearchChange && (
          <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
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
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-neutral-50 focus:bg-white border border-neutral-300 rounded-lg text-neutral-800 placeholder-neutral-500 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
        )}

        {onStatusChange && (
          <select
            value={statusValue ?? 'all'}
            onChange={(e) => onStatusChange(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-1.5 text-xs sm:text-sm bg-white border border-neutral-300 rounded-lg text-neutral-700 font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {selectFilters?.map((filter) => (
          filter.options.length > 0 && (
            <select
              key={filter.id}
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
              aria-label={filter.label}
              className="px-3 py-1.5 text-xs sm:text-sm bg-white border border-neutral-300 rounded-lg text-neutral-700 font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              {filter.allLabel && <option value="all">{filter.allLabel}</option>}
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )
        ))}

        {showDateRange && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {onStartDateChange && (
              <input
                type="date"
                value={startDate ?? ''}
                onChange={(e) => onStartDateChange(e.target.value)}
                aria-label="From date"
                title="From date"
                className="px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-neutral-300 rounded-lg text-neutral-700 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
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
                className="px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-neutral-300 rounded-lg text-neutral-700 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            )}
          </div>
        )}

        {extraFilters}

        {onReset && inferredActive && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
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
