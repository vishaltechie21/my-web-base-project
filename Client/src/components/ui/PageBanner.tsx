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
  actions
}: PageBannerProps) {
  return (
    <div className="bg-gradient-to-r from-[#20AE9B] to-[#0D9488] rounded-2xl p-6 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm text-white relative overflow-hidden">
      {/* Decorative background shapes for premium look */}
      <div className="absolute -right-10 -top-10 w-40 h-40 bg-white/5 rounded-full blur-xl pointer-events-none" />
      <div className="absolute -left-10 -bottom-10 w-40 h-40 bg-white/5 rounded-full blur-xl pointer-events-none" />

      {/* Left-hand side Title & Description */}
      <div className="flex items-center gap-4 relative z-10">
        {icon && (
          <div className="bg-white/20 p-3.5 rounded-2xl flex items-center justify-center shadow-inner">
            <span className="text-2xl text-white">{icon}</span>
          </div>
        )}
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-white/80 text-sm mt-0.5 font-medium">{subtitle}</p>}
        </div>
      </div>

      {/* Right-hand side Action Controls */}
      <div className="flex items-center flex-wrap gap-3 relative z-10">
        {showRefreshBtn && (
          <button
            type="button"
            onClick={onRefreshClick}
            disabled={isRefreshing}
            className="flex items-center gap-2 border border-white/20 bg-white/10 hover:bg-white/20 active:bg-white/30 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:opacity-50 cursor-pointer"
          >
            <i className={`fas fa-sync-alt text-xs ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}

        {showSearch && (
          <div className="relative min-w-[200px] md:min-w-[260px]">
            <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-white/60 text-xs" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-10 pr-4 py-2.5 bg-white/10 hover:bg-white/15 focus:bg-white/20 border border-white/20 focus:border-white/40 rounded-xl text-sm text-white placeholder-white/60 focus:outline-none focus:ring-2 focus:ring-white/40 transition-all duration-200"
            />
          </div>
        )}

        {showFilterBtn && (
          <button
            type="button"
            onClick={onFilterClick}
            className={`flex items-center gap-2 border text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-white/40 cursor-pointer ${
              isFilterActive
                ? 'bg-white text-[#0D9488] border-white shadow-sm font-semibold'
                : 'border-white/20 bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <i className="fas fa-sliders-h text-xs" />
            <span>Filters</span>
            {activeFiltersCount > 0 && (
              <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ml-1 ${
                isFilterActive ? 'bg-[#0D9488] text-white' : 'bg-white text-[#0D9488]'
              }`}>
                {activeFiltersCount}
              </span>
            )}
          </button>
        )}

        {actions}
      </div>
    </div>
  )
}
