import React from 'react'

interface PageBannerProps {
  title: string
  subtitle?: string
  icon?: React.ReactNode
  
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

export default function PageBanner({
  title,
  subtitle,
  icon,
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
  return (
    <div className={`bg-[#F4FBF9] border border-[#E2F2EE] rounded-xl sm:rounded-2xl p-3 sm:p-4 mb-3 sm:mb-4 shadow-2xs relative overflow-hidden transition-all duration-200 ${className}`}>
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        {/* Left-hand side: Title & Subtitle */}
        <div className="flex items-center gap-2.5 sm:gap-3 relative z-10 min-w-0">
          {icon && (
            <div className="bg-white p-1.5 sm:p-2 rounded-lg sm:rounded-xl flex items-center justify-center border border-[#E2F2EE] shadow-2xs text-primary shrink-0">
              <span className="text-base sm:text-lg text-primary">{icon}</span>
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg md:text-xl font-bold tracking-tight text-neutral-900 truncate leading-snug">
              {title}
            </h1>
            {subtitle && (
              <p className="text-neutral-500 text-xs mt-0 font-normal truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Right-hand side: Action Controls */}
        <div className="flex items-center flex-wrap gap-2 relative z-10 w-full sm:w-auto justify-start sm:justify-end">
          {showSearch && (
            <div className="relative flex-1 sm:flex-initial min-w-[150px] sm:min-w-[180px] md:min-w-[210px]">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-cyan-600 text-xs pointer-events-none" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-3 py-1 sm:py-1.5 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-primary rounded-lg text-xs sm:text-sm text-neutral-800 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-2xs transition-all duration-200"
              />
            </div>
          )}

          {showFilterBtn && (
            <button
              type="button"
              onClick={onFilterClick}
              className={`flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-1 sm:py-1.5 rounded-lg transition-all duration-200 shadow-2xs cursor-pointer ${
                isFilterActive
                  ? 'bg-primary text-white hover:bg-primary-600 font-semibold shadow-xs'
                  : 'bg-[#0D9488] hover:bg-[#0B7F74] text-white'
              }`}
            >
              <i className="fas fa-sliders-h text-[11px]" />
              <span>Filters</span>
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
              className="flex items-center justify-center gap-1.5 border border-neutral-200/90 bg-white hover:bg-neutral-50 active:bg-neutral-100 text-neutral-700 px-2.5 py-1 sm:py-1.5 rounded-lg text-xs font-medium transition-all duration-200 shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <i className={`fas fa-sync-alt text-[11px] text-neutral-500 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          {actions}
        </div>
      </div>

      {/* Embedded Children Slot (e.g. Metric Cards Grid) */}
      {children && (
        <div className="mt-2.5 sm:mt-3 pt-2.5 sm:pt-3 border-t border-[#E2F2EE]/70">
          {children}
        </div>
      )}
    </div>
  )
}
