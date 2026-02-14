import type { FieldFilter, ZohoFilterData } from '../components/filters/FilterSlidebar'

type GenericRow = Record<string, unknown>

const asRecord = (value: unknown): GenericRow =>
  typeof value === 'object' && value !== null ? (value as GenericRow) : {}

/**
 * Safely retrieves an item from sessionStorage with SSR protection and error handling.
 * @param key The sessionStorage key
 * @param defaultValue The default value if not found or error
 * @returns The stored string or default value
 */
export const getSafeSessionItem = (key: string, defaultValue: string = ''): string => {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
    return defaultValue
  }
  try {
    const item = sessionStorage.getItem(key)
    return item === null ? defaultValue : item
  } catch (error) {
    console.warn(`Error reading from sessionStorage for key "${key}":`, error)
    return defaultValue
  }
}

/**
 * Safely parses ZohoFilterData from sessionStorage.
 * Validates the structure to avoid runtime crashes.
 * @param key The sessionStorage key
 * @returns ZohoFilterData or null if not found/invalid
 */
export const getSafeZohoFilters = (key: string): ZohoFilterData | null => {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
    return null
  }

  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null

    const parsed = JSON.parse(raw) as unknown

    // Basic structural validation
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'fieldFilters' in parsed &&
      Array.isArray((parsed as ZohoFilterData).fieldFilters)
    ) {
      return parsed as ZohoFilterData
    }

    console.warn(`Invalid filter structure found in sessionStorage for key "${key}", resetting filters.`)
    return null
  } catch (error) {
    console.error(`Failed to parse filters from sessionStorage for key "${key}":`, error)
    return null
  }
}

/**
 * Safely saves ZohoFilterData to sessionStorage.
 * @param key The sessionStorage key
 * @param filters The filters to save
 */
export const setSafeZohoFilters = (key: string, filters: ZohoFilterData | null): void => {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
    return
  }

  try {
    if (filters) {
      sessionStorage.setItem(key, JSON.stringify(filters))
    } else {
      sessionStorage.removeItem(key)
    }
  } catch (error) {
    console.error(`Failed to save filters to sessionStorage for key "${key}":`, error)
  }
}

const matchesSingleFilter = (row: GenericRow, filter: FieldFilter): boolean => {
  const fieldValue = row[filter.field]

  // Text filters
  if (filter.type === 'text') {
    const filterValue = typeof filter.value === 'string' ? filter.value.trim().toLowerCase() : ''
    if (!filterValue) return true
    const rowValue = String(fieldValue ?? '').toLowerCase()
    return rowValue.includes(filterValue)
  }

  // Select / Multiselect
  if (filter.type === 'select') {
    const filterValue = typeof filter.value === 'string' ? filter.value.trim() : ''
    if (!filterValue) return true
    return String(fieldValue ?? '') === filterValue
  }

  if (filter.type === 'multiselect') {
    if (!Array.isArray(filter.value) || filter.value.length === 0) return true
    const rowValue = String(fieldValue ?? '')
    return filter.value.includes(rowValue)
  }

  // Date filters
  if (filter.type === 'date') {
    const filterValue = typeof filter.value === 'string' ? filter.value.trim() : ''
    if (!filterValue) return true
    if (fieldValue === null || fieldValue === undefined || fieldValue === '') return false
    try {
      const rowDate = new Date(String(fieldValue)).toISOString().split('T')[0]
      return rowDate === filterValue
    } catch {
      return false
    }
  }

  if (filter.type === 'daterange') {
    if (!filter.value || typeof filter.value !== 'object' || !('from' in filter.value) || !('to' in filter.value)) {
      return true
    }
    if (fieldValue === null || fieldValue === undefined || fieldValue === '') return false

    try {
      const rowDate = new Date(String(fieldValue))
      if (isNaN(rowDate.getTime())) return false

      let match = true
      const from = typeof filter.value.from === 'string' ? filter.value.from.trim() : ''
      const to = typeof filter.value.to === 'string' ? filter.value.to.trim() : ''

      if (from) {
        const fromDate = new Date(from)
        if (isNaN(fromDate.getTime())) return false
        match = match && rowDate >= fromDate
      }

      if (to) {
        const toDate = new Date(to)
        if (isNaN(toDate.getTime())) return false
        toDate.setHours(23, 59, 59, 999)
        match = match && rowDate <= toDate
      }

      return match
    } catch {
      return false
    }
  }

  // Number filters: treat as ">= value" (same pattern as Leads/Deals pages)
  if (filter.type === 'number') {
    if (typeof filter.value !== 'number' || Number.isNaN(filter.value)) return true
    if (fieldValue === null || fieldValue === undefined || fieldValue === '') return false
    const numValue = Number(fieldValue)
    if (Number.isNaN(numValue)) return false
    return numValue >= filter.value
  }

  return true
}

export const countActiveZohoFilters = (filters: ZohoFilterData): number =>
  Array.isArray(filters.fieldFilters) ? filters.fieldFilters.filter((f) => f.active).length : 0

export const matchesZohoFilters = <T extends object>(row: T, filters: ZohoFilterData): boolean => {
  if (!filters.fieldFilters || filters.fieldFilters.length === 0) return true
  const record = asRecord(row)

  const activeFilters = filters.fieldFilters.filter((f) => f.active)
  if (activeFilters.length === 0) return true

  const includeFilters = activeFilters.filter((f) => f.operator === 'include')
  const excludeFilters = activeFilters.filter((f) => f.operator === 'exclude')

  // Exclude filters: AND logic - if any exclude filter matches, row is excluded
  const excludeMatch = excludeFilters.every((filter) => !matchesSingleFilter(record, filter))
  if (!excludeMatch) return false

  // Include filters:
  // - OR logic within same field (multiple filters for same field)
  // - AND logic between different fields
  if (includeFilters.length === 0) return true

  const filtersByField = new Map<string, FieldFilter[]>()
  for (const filter of includeFilters) {
    if (!filtersByField.has(filter.field)) filtersByField.set(filter.field, [])
    filtersByField.get(filter.field)!.push(filter)
  }

  return Array.from(filtersByField.values()).every((fieldFilters) => fieldFilters.some((f) => matchesSingleFilter(record, f)))
}

export const removeSingleZohoFilterValue = (
  prev: ZohoFilterData | null,
  args: {
    zohoFilterId: string
    zohoFilterType: FieldFilter['type']
    operator?: 'include' | 'exclude'
    rawValue?: string
  }
): ZohoFilterData | null => {
  if (!prev) return prev

  const nextFieldFilters = prev.fieldFilters.map((f) => {
    if (f.id !== args.zohoFilterId) return f
    if (args.operator && f.operator !== args.operator) return f
    if (f.type !== args.zohoFilterType) return f

    if (f.type === 'multiselect') {
      const current = Array.isArray(f.value) ? (f.value as string[]).map((v) => String(v)) : []
      const nextValues = args.rawValue ? current.filter((v) => v !== args.rawValue) : []
      return { ...f, value: nextValues, active: nextValues.length > 0 }
    }

    if (f.type === 'daterange') {
      const current =
        f.value && typeof f.value === 'object'
          ? (f.value as { from?: string; to?: string })
          : { from: '', to: '' }

      if (args.rawValue === 'from') {
        const nextValue = { ...current, from: '' }
        return { ...f, value: nextValue, active: Boolean(nextValue.from || nextValue.to) }
      }

      if (args.rawValue === 'to') {
        const nextValue = { ...current, to: '' }
        return { ...f, value: nextValue, active: Boolean(nextValue.from || nextValue.to) }
      }

      return { ...f, value: { from: '', to: '' }, active: false }
    }

    if (f.type === 'number') {
      return { ...f, value: null, active: false }
    }

    return { ...f, value: '', active: false }
  })

  return { ...prev, fieldFilters: nextFieldFilters }
}

