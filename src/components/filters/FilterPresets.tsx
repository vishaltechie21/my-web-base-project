/**
 * Filter Presets Component
 * Display and manage filter presets
 */

import React from 'react'

interface FilterPreset {
  id: string
  name: string
  description: string
  roles: string[]
}

interface FilterPresetsProps {
  presets: FilterPreset[]
  onLoadPreset: (preset: FilterPreset) => void
  onClose: () => void
}

export default function FilterPresets({
  presets,
  onLoadPreset,
  onClose
}: FilterPresetsProps) {
  if (presets.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-neutral-700">Filter Presets</h4>
        <button
          onClick={onClose}
          className="text-neutral-500 hover:text-neutral-700 transition-colors duration-200"
        >
          <i className="fas fa-times"></i>
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {presets.map(preset => (
          <div
            key={preset.id}
            className="p-3 bg-white border border-neutral-200 rounded-lg hover:border-primary hover:shadow-sm transition-all duration-200 cursor-pointer"
            onClick={() => onLoadPreset(preset)}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <h5 className="font-medium text-neutral-800 text-sm mb-1">
                  {preset.name}
                </h5>
                <p className="text-xs text-neutral-500 mb-2">
                  {preset.description}
                </p>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onLoadPreset(preset)
                }}
                className="text-primary hover:text-primary-dark transition-colors duration-200"
                title="Load preset"
              >
                <i className="fas fa-arrow-right text-xs"></i>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
