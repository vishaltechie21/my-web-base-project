/**
 * Filter Chips Component
 * Display active filters as removable chips
 */

import React from 'react'

interface FilterChip {
  id: string
  label: string
  value: string
  removable: boolean
}

interface FilterChipsProps {
  chips: FilterChip[]
  onRemoveChip: (chipId: string) => void
  onClearAll: () => void
}

export default function FilterChips({
  chips,
  onRemoveChip,
  onClearAll
}: FilterChipsProps) {
  if (chips.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-neutral-700">Active Filters</h4>
        <button
          onClick={onClearAll}
          className="text-xs text-neutral-500 hover:text-neutral-700 transition-colors duration-200"
        >
          Clear All
        </button>
      </div>
      
      <div className="flex flex-wrap gap-2">
        {chips.map(chip => (
          <div
            key={chip.id}
            className="inline-flex items-center bg-primary/10 text-primary border border-primary/20 rounded-full px-3 py-1 text-sm"
          >
            <span className="font-medium">{chip.label}:</span>
            <span className="ml-1">{chip.value}</span>
            {chip.removable && (
              <button
                onClick={() => onRemoveChip(chip.id)}
                className="ml-2 text-primary hover:text-primary-dark transition-colors duration-200"
                title="Remove filter"
              >
                <i className="fas fa-times text-xs"></i>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
