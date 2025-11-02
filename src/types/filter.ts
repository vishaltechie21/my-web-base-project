/**
 * Advanced Filtering System Types
 * Defines all interfaces and types for the advanced filtering functionality
 */

export type FilterFieldType = 'text' | 'date' | 'number' | 'select' | 'user' | 'boolean'

export type FilterOperator = 
  | 'is' | 'isn\'t' | 'contains' | 'doesn\'t contain' | 'starts with' | 'ends with'
  | 'is before' | 'is after' | 'is between' | 'is today' | 'is yesterday'
  | 'is this week' | 'is last week' | 'is this month' | 'is last month'
  | 'is this year' | 'is last year' | 'is greater than' | 'is less than'
  | 'is greater than or equal to' | 'is less than or equal to'
  | 'is any of' | 'is none of' | 'is me' | 'is not me'
  | 'is empty' | 'is not empty'

export type FilterLogic = 'AND' | 'OR' | 'NOT' | 'AND NOT'

export interface FilterField {
  key: string
  label: string
  type: FilterFieldType
  options?: string[]
  roles?: string[]
}

export interface FilterCondition {
  id: string
  field: string
  operator: FilterOperator
  value: string | string[] | number | boolean | null
  logic: FilterLogic
}

export interface FilterGroup {
  id: string
  name: string
  conditions: FilterCondition[]
  logic: FilterLogic
}

export interface FilterState {
  activeFilters: FilterGroup
  searchTerm: string
  sortBy: string
  sortOrder: 'asc' | 'desc'
  showAdvancedFilters: boolean
}

export interface FilterPreset {
  id: string
  name: string
  description: string
  filterGroup: FilterGroup
  roles: string[]
}

export interface FilterChip {
  id: string
  label: string
  value: string
  removable: boolean
}

export interface FilterResult<T> {
  data: T[]
  total: number
  filtered: number
  appliedFilters: FilterCondition[]
}

export interface FilterExportOptions {
  format: 'csv' | 'excel' | 'json'
  includeFields: string[]
  filename?: string
}

export interface FilterValidationError {
  field: string
  message: string
  type: 'error' | 'warning'
}

export interface FilterPerformanceMetrics {
  queryTime: number
  resultCount: number
  cacheHit: boolean
  optimizationApplied: boolean
}
