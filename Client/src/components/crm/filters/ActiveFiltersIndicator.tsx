import React from 'react'
import { useFilterClearGuard } from '../../../hooks/useUnsavedChangesPrompt'

interface ActiveFiltersIndicatorProps {
  filterCount: number
  onClear: () => void
  onToggleFilters: () => void
  filtersVisible: boolean
}

export default function ActiveFiltersIndicator({
  filterCount,
  onClear,
  onToggleFilters,
  filtersVisible
}: ActiveFiltersIndicatorProps) {
  useFilterClearGuard({
    active: filterCount > 0,
    onClear,
    beforeUnload: false
  })

  if (filterCount === 0) return null

  return (
    <div className="bg-primary-100 border-l-8 border-primary shadow-lg rounded-lg p-4 mb-6 animate-in fade-in-0 slide-in-from-top-2 duration-300 ring-2 ring-primary/20 hover:ring-primary/40 transition-all duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center shadow-md animate-pulse">
            <i className="fas fa-filter text-white text-base"></i>
          </div>
          <div>
            <h3 className="text-base font-bold text-primary mb-0.5">
              {filterCount} Active Filter{filterCount !== 1 ? 's' : ''} Applied
            </h3>
            <p className="text-sm font-semibold text-primary/80">
              Results are being filtered based on your criteria
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={onToggleFilters}
            className="inline-flex items-center px-4 py-2 text-sm font-bold text-primary bg-white border-2 border-primary rounded-lg hover:bg-primary-50 transition-all duration-200 shadow-sm"
          >
            <i className={`fas fa-${filtersVisible ? 'eye-slash' : 'eye'} mr-1.5`}></i>
            {filtersVisible ? 'Hide' : 'Show'} Filters
          </button>
          <button
            onClick={onClear}
            className="inline-flex items-center px-4 py-2 text-sm font-bold text-white bg-primary border-2 border-primary rounded-lg hover:bg-primary-dark transition-all duration-200 shadow-md"
          >
            <i className="fas fa-times-circle mr-1.5"></i>
            Clear All
          </button>
        </div>
      </div>
    </div>
  )
}
