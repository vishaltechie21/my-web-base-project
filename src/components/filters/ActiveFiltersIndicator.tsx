import React from 'react'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'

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
  useUnsavedChangesPrompt({
    active: filterCount > 0,
    message: 'Please clear the filters before leaving this tab.',
    confirmText: 'Clear Filters',
    cancelText: 'Stay',
    icon: 'warning',
    onConfirm: () => {
      onClear()
    },
    beforeUnload: false
  })

  if (filterCount === 0) return null

  return (
    <div className="bg-primary/10 border-l-4 border-primary rounded-lg p-4 mb-6 animate-in fade-in-0 slide-in-from-top-2 duration-300">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
            <i className="fas fa-filter text-white"></i>
          </div>
          <div>
            <h3 className="text-sm font-bold text-primary">
              {filterCount} Active Filter{filterCount !== 1 ? 's' : ''} Applied
            </h3>
            <p className="text-xs text-primary/80">
              Results are being filtered based on your criteria
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={onToggleFilters}
            className="inline-flex items-center px-3 py-2 text-xs font-semibold text-primary bg-white border border-primary rounded-lg hover:bg-primary-50 transition-colors duration-200"
          >
            <i className={`fas fa-${filtersVisible ? 'eye-slash' : 'eye'} mr-1.5`}></i>
            {filtersVisible ? 'Hide' : 'Show'} Filters
          </button>
          <button
            onClick={onClear}
            className="inline-flex items-center px-3 py-2 text-xs font-semibold text-white bg-primary rounded-lg hover:bg-primary-dark transition-colors duration-200"
          >
            <i className="fas fa-times-circle mr-1.5"></i>
            Clear All
          </button>
        </div>
      </div>
    </div>
  )
}
