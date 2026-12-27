import React from 'react'

export interface PageBannerProps {
  title: string
  subtitle?: string
  icon?: React.ReactNode
  badge?: React.ReactNode
  titleSize?: 'compact' | 'lg'
  
  // Search options
  showSearch?: boolean
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  
  // Filter options
  showFilterBtn?: boolean
  onFilterClick?: () => void
  isFilterActive?: boolean
  activeFiltersCount?: number
  
  // Refresh options
  showRefreshBtn?: boolean
  onRefreshClick?: () => void
  isRefreshing?: boolean
  
  // Custom slot for action buttons/elements on the right
  actions?: React.ReactNode

  // Optional children to render metric cards or custom widgets inside the same unified shell
  children?: React.ReactNode

  // Optional custom classes
  className?: string
}

export function PageBanner({
  title,
  subtitle,
  icon,
  badge,
  titleSize = 'compact',
  showSearch = false,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  showFilterBtn = false,
  onFilterClick,
  isFilterActive = false,
  activeFiltersCount = 0,
  showRefreshBtn = false,
  onRefreshClick,
  isRefreshing = false,
  actions,
  children,
  className = ''
}: PageBannerProps) {
  const headingClass =
    titleSize === 'lg'
      ? 'text-2xl font-semibold tracking-tight text-neutral-900 truncate leading-tight'
      : 'text-base sm:text-lg md:text-xl font-bold tracking-tight text-neutral-900 truncate leading-snug'

  return (
    <div className={`bg-primary-50 border border-primary-100 rounded-xl sm:rounded-2xl p-3 sm:p-4 mb-3 sm:mb-4 shadow-2xs relative overflow-hidden transition-all duration-200 ${className}`}>
      {/* Top Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* Left-hand side: Title & Subtitle */}
        <div className="flex min-w-[9rem] flex-1 items-center gap-2.5 sm:gap-3 relative z-10">
          {icon && (
            <div className="bg-white p-1.5 sm:p-2 rounded-lg sm:rounded-xl flex items-center justify-center border border-primary-100 shadow-2xs text-primary shrink-0" aria-hidden="true">
              <span className="text-base sm:text-lg text-primary">{icon}</span>
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className={headingClass}>
                {title}
              </h1>
              {badge}
            </div>
            {subtitle && (
              <p className="text-neutral-600 text-xs sm:text-sm mt-0.5 font-normal truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Right-hand side: Action Controls */}
        <div className="page-header-actions ml-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 relative z-10">
          {showSearch && (
            <div className="relative flex-1 sm:flex-initial min-w-[150px] sm:min-w-[180px] md:min-w-[210px]">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-cyan-700 text-xs pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full pl-8 pr-3 py-1 sm:py-1.5 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-primary rounded-lg text-xs sm:text-sm text-neutral-800 placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-2xs transition-all duration-200"
              />
            </div>
          )}

          {showFilterBtn && (
            <button
              type="button"
              onClick={onFilterClick}
              aria-pressed={isFilterActive}
              aria-label="Filters"
              title="Filters"
              className={`flex items-center justify-center gap-1.5 text-xs font-medium h-8 px-3 rounded-lg transition-all duration-200 shadow-2xs cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                isFilterActive
                  ? 'bg-primary-dark text-white hover:bg-primary-700 font-semibold shadow-xs'
                  : 'bg-primary hover:bg-primary-dark text-white'
              }`}
            >
              <i className="fas fa-sliders-h text-[11px]" aria-hidden="true" />
              <span className="hidden sm:inline">Filters</span>
              {activeFiltersCount > 0 && (
                <span className="text-[10px] px-1 py-0.2 rounded-full font-bold ml-0.5 bg-white text-primary">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          )}

          {showRefreshBtn && (
            <button
              type="button"
              onClick={onRefreshClick}
              disabled={isRefreshing}
              aria-label="Refresh"
              title="Refresh"
              className="flex items-center justify-center h-8 w-8 border border-neutral-200/90 bg-white hover:bg-neutral-50 active:bg-neutral-100 text-neutral-700 rounded-lg text-xs font-medium transition-all duration-200 shadow-2xs cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              <i className={`fas fa-sync-alt text-[11px] text-neutral-600 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          )}

          {actions}
        </div>
      </div>

      {/* Embedded Children Slot (e.g. Metric Cards Grid) */}
      {children && (
        <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-primary-100/70">
          {children}
        </div>
      )}
    </div>
  )
}

export default PageBanner
