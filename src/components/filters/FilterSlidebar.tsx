/**
 * Simplified Filter Panel Component
 * Filter by fields with include/exclude functionality
 */

import React, { useState, useEffect } from 'react'

interface FieldFilter {
  id: string
  field: string
  label: string
  type: 'text' | 'select' | 'multiselect' | 'date' | 'number'
  operator: 'include' | 'exclude'
  value: any
  options?: string[]
  active: boolean
}

interface ZohoStyleFilterPanelProps {
  entityType: 'leads' | 'calls' | 'activities'
  userRole: string
  userId: string
  organizationId?: string
  onApplyFilters: (filters: any) => void
  onClearFilters: () => void
  activeFilterCount?: number
}

export default function ZohoStyleFilterPanel({
  entityType,
  userRole,
  userId,
  organizationId,
  onApplyFilters,
  onClearFilters,
  activeFilterCount = 0
}: ZohoStyleFilterPanelProps) {
  const [searchTerm, setSearchTerm] = useState('')

  // Load saved filters on mount
  useEffect(() => {
    const savedFilters = localStorage.getItem(`filters-${entityType}`)
    if (savedFilters) {
      try {
        const parsed = JSON.parse(savedFilters)
        if (parsed.fieldFilters) setFieldFilters(parsed.fieldFilters)
      } catch (error) {
        console.error('Failed to load saved filters:', error)
      }
    }
  }, [entityType])

  // Field-based filters - relevant to each page
  const getFieldFilters = (): FieldFilter[] => {
    if (entityType === 'leads') {
      return [
        {
          id: 'full_name',
          field: 'full_name',
          label: 'Lead Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'email',
          field: 'email',
          label: 'Email',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'phone',
          field: 'phone',
          label: 'Phone',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified'],
          active: false
        },
        {
          id: 'lead_source',
          field: 'lead_source',
          label: 'Lead Source',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Website', 'Google', 'Meta', 'Chat', 'Import Lead'],
          active: false
        },
        {
          id: 'company',
          field: 'company',
          label: 'Company',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'city',
          field: 'city',
          label: 'City',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'created_at',
          field: 'created_at',
          label: 'Created Date',
          type: 'date',
          operator: 'include',
          value: '',
          active: false
        }
      ]
    } else if (entityType === 'calls') {
      return [
        {
          id: 'call_type',
          field: 'call_type',
          label: 'Call Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['inbound', 'outbound'],
          active: false
        },
        {
          id: 'call_status',
          field: 'call_status',
          label: 'Call Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['completed', 'missed', 'failed', 'no_answer'],
          active: false
        },
        {
          id: 'caller_number',
          field: 'caller_number',
          label: 'Caller Number',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'called_number',
          field: 'called_number',
          label: 'Called Number',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'created_at',
          field: 'created_at',
          label: 'Call Date',
          type: 'date',
          operator: 'include',
          value: '',
          active: false
        }
      ]
    }
    return []
  }

  const [fieldFilters, setFieldFilters] = useState<FieldFilter[]>(getFieldFilters())

  // Filter search results
  const filteredFieldFilters = fieldFilters.filter(filter =>
    filter.label.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Update field filter
  const updateFieldFilter = (filterId: string, updates: Partial<FieldFilter>) => {
    setFieldFilters(prev =>
      prev.map(filter =>
        filter.id === filterId ? { ...filter, ...updates } : filter
      )
    )
  }

  // Handle multiselect checkbox toggle
  const handleMultiSelectToggle = (filterId: string, option: string) => {
    setFieldFilters(prev =>
      prev.map(filter => {
        if (filter.id === filterId) {
          const currentValue = Array.isArray(filter.value) ? filter.value : []
          const newValue = currentValue.includes(option)
            ? currentValue.filter((v: string) => v !== option)
            : [...currentValue, option]
          return { ...filter, value: newValue, active: newValue.length > 0 }
        }
        return filter
      })
    )
  }

  // Apply filters
  const handleApplyFilters = () => {
    const activeFieldFilters = fieldFilters.filter(f => {
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      return f.active && f.value
    })

    const filterData = {
      fieldFilters: activeFieldFilters
    }

    // Save filters to localStorage
    try {
      localStorage.setItem(`filters-${entityType}`, JSON.stringify({
        fieldFilters
      }))
    } catch (error) {
      console.error('Failed to save filters:', error)
    }

    onApplyFilters(filterData)
  }

  // Clear all filters
  const handleClearAllFilters = () => {
    setFieldFilters(prev => prev.map(f => ({ 
      ...f, 
      active: false, 
      value: f.type === 'multiselect' ? [] : '' 
    })))
    setSearchTerm('')
    
    // Clear saved filters from localStorage
    try {
      localStorage.removeItem(`filters-${entityType}`)
    } catch (error) {
      console.error('Failed to clear saved filters:', error)
    }
    
    onClearFilters()
  }

  // Count active filters
  const activeFiltersCount = fieldFilters.filter(f => {
    if (f.type === 'multiselect') {
      return f.active && Array.isArray(f.value) && f.value.length > 0
    }
    return f.active && f.value
  }).length

  return (
    <div className="h-full flex flex-col bg-white shadow-sm">
      {/* Header */}
      <div className="p-4 border-b border-neutral-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-neutral-800 flex items-center">
            <i className="fas fa-filter text-primary mr-2"></i>
            Filter {entityType.charAt(0).toUpperCase() + entityType.slice(1)}
          </h2>
          {activeFiltersCount > 0 && (
            <span className="bg-primary text-white text-xs px-3 py-1 rounded-full font-semibold">
              {activeFiltersCount}
            </span>
          )}
        </div>

        {/* Search Box */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <i className="fas fa-search text-neutral-400 text-sm"></i>
          </div>
          <input
            type="text"
            placeholder="Search filters..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
          />
        </div>
      </div>

      {/* Scrollable Filter Content */}
      <div className="flex-1 overflow-y-auto">
        {filteredFieldFilters.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <i className="fas fa-search text-neutral-300 text-3xl mb-3"></i>
            <p className="text-neutral-500 text-sm">No filters match your search</p>
          </div>
        ) : (
          <div className="space-y-1">
            {filteredFieldFilters.map(filter => (
              <div 
                key={filter.id} 
                className="p-4 hover:bg-neutral-50 transition-colors duration-150 border-b border-neutral-100 last:border-b-0"
              >
                {/* Filter Header with Checkbox */}
                <div className="flex items-center justify-between mb-3">
                  <label className="flex items-center cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={filter.active}
                      onChange={() =>
                        updateFieldFilter(filter.id, { active: !filter.active })
                      }
                      className="h-4 w-4 text-primary border-neutral-300 rounded focus:ring-primary focus:ring-2 cursor-pointer"
                    />
                    <span className="ml-3 text-sm font-semibold text-neutral-800">{filter.label}</span>
                  </label>
                  
                  {/* Include/Exclude Toggle */}
                  {filter.active && (
                    <div className="flex items-center gap-1 bg-neutral-100 rounded-lg p-1">
                      <button
                        onClick={() => updateFieldFilter(filter.id, { operator: 'include' })}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors duration-150 ${
                          filter.operator === 'include'
                            ? 'bg-success text-white'
                            : 'text-neutral-600 hover:text-neutral-800'
                        }`}
                      >
                        Include
                      </button>
                      <button
                        onClick={() => updateFieldFilter(filter.id, { operator: 'exclude' })}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors duration-150 ${
                          filter.operator === 'exclude'
                            ? 'bg-error text-white'
                            : 'text-neutral-600 hover:text-neutral-800'
                        }`}
                      >
                        Exclude
                      </button>
                    </div>
                  )}
                </div>

                {/* Filter Input Fields */}
                {filter.active && (
                  <div className="mt-3 pl-7 space-y-2">
                    {/* Text Input */}
                    {filter.type === 'text' && (
                      <input
                        type="text"
                        placeholder={`Enter ${filter.label.toLowerCase()}...`}
                        value={filter.value}
                        onChange={(e) =>
                          updateFieldFilter(filter.id, { value: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                      />
                    )}

                    {/* Multi-Select with Checkboxes */}
                    {filter.type === 'multiselect' && (
                      <div className="space-y-2 bg-neutral-50 rounded-lg p-3 border border-neutral-200">
                        <p className="text-xs text-neutral-600 font-medium mb-2">
                          Select {filter.operator === 'include' ? 'to include' : 'to exclude'}:
                        </p>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {filter.options?.map(option => {
                            const isChecked = Array.isArray(filter.value) && filter.value.includes(option)
                            return (
                              <label
                                key={option}
                                className="flex items-center p-2 hover:bg-white rounded-md cursor-pointer transition-colors duration-150"
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleMultiSelectToggle(filter.id, option)}
                                  className="h-4 w-4 text-primary border-neutral-300 rounded focus:ring-primary focus:ring-2 cursor-pointer"
                                />
                                <span className="ml-3 text-sm text-neutral-700">{option}</span>
                              </label>
                            )
                          })}
                        </div>
                        {Array.isArray(filter.value) && filter.value.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-neutral-200">
                            <p className="text-xs text-neutral-600">
                              <span className="font-medium">{filter.value.length}</span> selected
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Date Input */}
                    {filter.type === 'date' && (
                      <input
                        type="date"
                        value={filter.value}
                        onChange={(e) =>
                          updateFieldFilter(filter.id, { value: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                      />
                    )}

                    {/* Number Input */}
                    {filter.type === 'number' && (
                      <input
                        type="number"
                        placeholder={`Enter ${filter.label.toLowerCase()}...`}
                        value={filter.value}
                        onChange={(e) =>
                          updateFieldFilter(filter.id, { value: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-neutral-200 bg-white space-y-2">
        {activeFiltersCount > 0 && (
          <div className="bg-info/10 border border-info/20 rounded-lg p-2 mb-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-info font-medium">
                <i className="fas fa-info-circle mr-1"></i>
                {activeFiltersCount} filter{activeFiltersCount !== 1 ? 's' : ''} active
              </span>
              <button
                onClick={handleClearAllFilters}
                className="text-info hover:text-info-dark font-medium underline"
              >
                Clear all
              </button>
            </div>
          </div>
        )}

        <button
          onClick={handleApplyFilters}
          disabled={activeFiltersCount === 0}
          className="w-full bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
        >
          <i className="fas fa-check mr-2"></i>
          Apply Filters {activeFiltersCount > 0 && `(${activeFiltersCount})`}
        </button>

        <button
          onClick={handleClearAllFilters}
          className="w-full bg-neutral-100 text-neutral-700 py-2 rounded-lg font-medium hover:bg-neutral-200 transition-colors duration-200 flex items-center justify-center text-sm"
        >
          <i className="fas fa-redo mr-2"></i>
          Reset All Filters
        </button>
      </div>
    </div>
  )
}


