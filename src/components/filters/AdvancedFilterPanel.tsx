/**
 * Advanced Filter Panel Component
 * Main container for the advanced filtering system
 */

import React, { useState, useEffect } from 'react'
import type { FilterGroup, FilterCondition, FilterLogic } from '../../types/filter'
import { FilterUtils } from '../../utils/filterUtils'
import { getAvailableFields, getAvailablePresets, getFilterFieldsWithOptions } from '../../utils/filterConfig'
import { useDynamicFilterOptions } from '../../hooks/useDynamicFilterOptions'
import FilterConditionComponent from './FilterCondition'
import FilterChips from './FilterChips'
import FilterPresets from './FilterPresets'

interface AdvancedFilterPanelProps {
  userRole: string
  userId: string
  organizationId?: string
  onApplyFilters: (filterGroup: FilterGroup) => void
  onClearFilters: () => void
  onExportResults: (format: 'csv' | 'excel' | 'json') => void
  activeFilters: FilterGroup
  isLoading?: boolean
}

export default function AdvancedFilterPanel({
  userRole,
  userId,
  organizationId,
  onApplyFilters,
  onClearFilters,
  onExportResults,
  activeFilters,
  isLoading = false
}: AdvancedFilterPanelProps) {
  const [filterGroup, setFilterGroup] = useState<FilterGroup>(activeFilters)
  const [showPresets, setShowPresets] = useState(false)
  const [validationErrors, setValidationErrors] = useState<any[]>([])
  const [showLoadingIndicator, setShowLoadingIndicator] = useState(false)

  // Create user context for dynamic filter options
  const userContext = {
    userId,
    userRole,
    organizationId
  }

  // Fetch dynamic filter options with user context
  const { filterOptions, loading: optionsLoading, error: optionsError } = useDynamicFilterOptions(userContext)

  // Show loading indicator only after 300ms delay
  useEffect(() => {
    if (optionsLoading && filterOptions.lead_sources.length === 0) {
      const timer = setTimeout(() => {
        setShowLoadingIndicator(true)
      }, 300)
      return () => clearTimeout(timer)
    } else {
      setShowLoadingIndicator(false)
    }
  }, [optionsLoading, filterOptions.lead_sources.length])

  // Update local state when activeFilters prop changes
  useEffect(() => {
    setFilterGroup(activeFilters)
  }, [activeFilters])

  // Get fields with dynamic options
  const fieldsWithOptions = getFilterFieldsWithOptions(filterOptions)
  const availableFields = Object.values(fieldsWithOptions).filter(field => 
    !field.roles || field.roles.includes(userRole)
  )
  const availablePresets = getAvailablePresets(userRole)

  const addCondition = () => {
    const newCondition: FilterCondition = {
      id: `condition_${Date.now()}`,
      field: availableFields[0]?.key || '',
      operator: 'is',
      value: '',
      logic: 'AND'
    }

    setFilterGroup(prev => ({
      ...prev,
      conditions: [...prev.conditions, newCondition]
    }))
  }

  const updateCondition = (conditionId: string, updates: Partial<FilterCondition>) => {
    setFilterGroup(prev => ({
      ...prev,
      conditions: prev.conditions.map(condition =>
        condition.id === conditionId ? { ...condition, ...updates } : condition
      )
    }))
  }

  const removeCondition = (conditionId: string) => {
    setFilterGroup(prev => ({
      ...prev,
      conditions: prev.conditions.filter(condition => condition.id !== conditionId)
    }))
  }

  const updateGroupLogic = (logic: FilterLogic) => {
    setFilterGroup(prev => ({
      ...prev,
      logic
    }))
  }

  const handleApplyFilters = () => {
    const errors = FilterUtils.validateFilters(filterGroup)
    setValidationErrors(errors)

    if (errors.length === 0) {
      onApplyFilters(filterGroup)
      FilterUtils.saveFiltersToSession(filterGroup)
    }
  }

  const handleClearFilters = () => {
    const emptyFilterGroup: FilterGroup = {
      id: 'empty',
      name: 'Empty',
      conditions: [],
      logic: 'AND'
    }
    setFilterGroup(emptyFilterGroup)
    onClearFilters()
    FilterUtils.clearSavedFilters()
  }

  const handleLoadPreset = (preset: any) => {
    setFilterGroup(preset.filterGroup)
    setShowPresets(false)
  }

  const handleExportResults = (format: 'csv' | 'excel' | 'json') => {
    onExportResults(format)
  }

  const filterChips = FilterUtils.generateFilterChips(filterGroup)

  return (
    <div className="bg-background-secondary rounded-lg border border-neutral-200 shadow-sm mb-6">
      {/* Header */}
      <div className="p-4 border-b border-neutral-200 bg-gradient-to-r from-neutral-50 to-white">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-filter text-primary text-lg"></i>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-neutral-800">Advanced Filters</h3>
              <p className="text-sm text-neutral-500">Search and filter your data with precision</p>
            </div>
            {filterChips.length > 0 && (
              <div className="flex items-center space-x-2">
                <span className="bg-primary text-white text-xs px-3 py-1 rounded-full font-medium animate-in fade-in-0 zoom-in-95 duration-200">
                  <i className="fas fa-check-circle mr-1"></i>
                  {filterChips.length} active
                </span>
                <span className="text-xs text-neutral-500 bg-neutral-100 px-2 py-1 rounded-full">
                  <i className="fas fa-search mr-1"></i>
                  Searching enabled
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center space-x-2">
            {availablePresets.length > 0 && (
              <button
                onClick={() => setShowPresets(!showPresets)}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  showPresets 
                    ? 'bg-primary text-white shadow-md' 
                    : 'text-primary hover:text-primary-dark hover:bg-primary/10'
                }`}
              >
                <i className="fas fa-bookmark mr-1"></i>
                <span className="hidden sm:inline">Presets</span>
              </button>
            )}
            <button
              onClick={handleClearFilters}
              className="px-3 py-2 rounded-lg text-sm text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 font-medium transition-all duration-200"
            >
              <i className="fas fa-times mr-1"></i>
              <span className="hidden sm:inline">Clear All</span>
            </button>
          </div>
        </div>
      </div>

      {/* Presets Panel */}
      {showPresets && (
        <div className="p-4 border-b border-neutral-200 bg-neutral-50">
          <FilterPresets
            presets={availablePresets}
            onLoadPreset={handleLoadPreset}
            onClose={() => setShowPresets(false)}
          />
        </div>
      )}

      {/* Delayed loading indicator - only show if loading takes more than 300ms */}
      {showLoadingIndicator && (
        <div className="p-4 border-b border-neutral-200 bg-gradient-to-r from-primary/5 to-primary/10">
          <div className="flex items-center justify-center space-x-3 text-primary">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-primary/30 border-t-primary"></div>
            <div className="text-center">
              <span className="text-sm font-medium">Loading filter options...</span>
              <div className="text-xs text-primary/70 mt-1">
                <i className="fas fa-search mr-1"></i>
                Preparing search capabilities
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Error State */}
      {optionsError && (
        <div className="p-4 bg-error/10 border border-error/20 rounded-lg m-4">
          <div className="flex items-center">
            <i className="fas fa-exclamation-triangle text-error mr-2"></i>
            <div>
              <h4 className="text-error-dark font-semibold">Error Loading Filter Options</h4>
              <p className="text-error text-sm">{optionsError}</p>
            </div>
          </div>
        </div>
      )}

      {/* Filter Conditions */}
      <div className="p-4">
        {filterGroup.conditions.length === 0 ? (
          <div className="text-center py-8">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-search text-neutral-400 text-xl"></i>
            </div>
            <h4 className="text-lg font-medium text-neutral-700 mb-2">No filters applied</h4>
            <p className="text-neutral-500 mb-4">Add conditions to filter your leads</p>
            <button
              onClick={addCondition}
              className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200"
            >
              <i className="fas fa-plus mr-2"></i>
              Add Filter Condition
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Group Logic Selector */}
            {filterGroup.conditions.length > 1 && (
              <div className="flex items-center space-x-3">
                <span className="text-sm font-medium text-neutral-700">Match:</span>
                <select
                  value={filterGroup.logic}
                  onChange={(e) => updateGroupLogic(e.target.value as FilterLogic)}
                  className="text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="AND">All conditions (AND)</option>
                  <option value="OR">Any condition (OR)</option>
                </select>
              </div>
            )}

            {/* Filter Conditions */}
            {filterGroup.conditions.map((condition, index) => (
              <FilterConditionComponent
                key={condition.id}
                condition={condition}
                availableFields={availableFields}
                userRole={userRole}
                onUpdate={(updates) => updateCondition(condition.id, updates)}
                onRemove={() => removeCondition(condition.id)}
                showRemove={filterGroup.conditions.length > 1}
                isFirst={index === 0}
                users={filterOptions.users}
              />
            ))}

            {/* Add Condition Button */}
            <div className="flex items-center justify-center pt-2">
              <button
                onClick={addCondition}
                className="text-primary hover:text-primary-dark font-medium text-sm transition-colors duration-200"
              >
                <i className="fas fa-plus mr-2"></i>
                Add Another Condition
              </button>
            </div>
          </div>
        )}

        {/* Validation Errors */}
        {validationErrors.length > 0 && (
          <div className="mt-4 p-3 bg-error/10 border border-error/20 rounded-lg">
            <div className="flex items-center mb-2">
              <i className="fas fa-exclamation-triangle text-error mr-2"></i>
              <span className="text-error font-medium">Please fix the following errors:</span>
            </div>
            <ul className="text-sm text-error space-y-1">
              {validationErrors.map((error, index) => (
                <li key={index}>• {error.message}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Buttons */}
        {filterGroup.conditions.length > 0 && (
          <div className="flex items-center justify-between pt-4 border-t border-neutral-200">
            <div className="flex items-center space-x-3">
              <button
                onClick={() => handleApplyFilters()}
                disabled={isLoading}
                className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Applying...
                  </>
                ) : (
                  <>
                    <i className="fas fa-check mr-2"></i>
                    Apply Filters
                  </>
                )}
              </button>
              <button
                onClick={() => handleExportResults('csv')}
                className="bg-success text-white px-4 py-2 rounded-lg hover:bg-success-dark transition-colors duration-200"
              >
                <i className="fas fa-download mr-2"></i>
                Export CSV
              </button>
            </div>
            <div className="text-sm text-neutral-500">
              {filterChips.length} condition{filterChips.length !== 1 ? 's' : ''} applied
            </div>
          </div>
        )}
      </div>

      {/* Filter Chips */}
      {filterChips.length > 0 && (
        <div className="p-4 border-t border-neutral-200 bg-neutral-50">
          <FilterChips
            chips={filterChips}
            onRemoveChip={(chipId) => {
              const condition = filterGroup.conditions.find(c => c.id === chipId)
              if (condition) {
                removeCondition(condition.id)
              }
            }}
            onClearAll={handleClearFilters}
          />
        </div>
      )}
    </div>
  )
}
