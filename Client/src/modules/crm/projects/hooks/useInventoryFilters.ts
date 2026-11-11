import { useMemo } from 'react'
import type { ZohoFilterData, FieldFilter } from '@shared/components/filters/FilterSlidebar'
import type { InventoryFilterState } from '@crm/projects/constants/inventory'

/**
 * Hook for managing inventory filter state
 * Parses filter data and provides active filter counts
 */
export const useInventoryFilters = (inventoryFilters: ZohoFilterData | null) => {
  const inventoryFilterState = useMemo<InventoryFilterState>(() => {
    const includeBlocks: string[] = []
    const excludeBlocks: string[] = []
    let statusOperator: 'include' | 'exclude' = 'include'
    let plotSizeOperator: 'include' | 'exclude' = 'include'
    const statuses: string[] = []
    const plotSizes: string[] = []
    let soldByOperator: 'include' | 'exclude' = 'include'
    const soldBy: string[] = []
    let soldToOperator: 'include' | 'exclude' = 'include'
    const soldTo: string[] = []
    let holdByOperator: 'include' | 'exclude' = 'include'
    const holdBy: string[] = []
    let description = ''

    inventoryFilters?.fieldFilters.forEach(filter => {
      if (filter.field === 'block_id' && Array.isArray(filter.value)) {
        if (filter.operator === 'exclude') {
          excludeBlocks.push(...(filter.value as string[]))
        } else {
          includeBlocks.push(...(filter.value as string[]))
        }
      }

      if (filter.field === 'status' && Array.isArray(filter.value)) {
        statusOperator = filter.operator
        statuses.push(...(filter.value as string[]))
      }

      if (filter.field === 'plot_size' && Array.isArray(filter.value)) {
        plotSizeOperator = filter.operator
        plotSizes.push(...(filter.value as string[]))
      }

      if (filter.field === 'sold_by' && Array.isArray(filter.value)) {
        soldByOperator = filter.operator
        soldBy.push(...(filter.value as string[]))
      }

      if (filter.field === 'sold_to' && Array.isArray(filter.value)) {
        soldToOperator = filter.operator
        soldTo.push(...(filter.value as string[]))
      }

      if (filter.field === 'hold_by' && Array.isArray(filter.value)) {
        holdByOperator = filter.operator
        holdBy.push(...(filter.value as string[]))
      }

      if (filter.field === 'unit_description' && typeof filter.value === 'string') {
        description = filter.value.trim()
      }
    })

    return {
      includeBlocks,
      excludeBlocks,
      statuses,
      statusOperator,
      plotSizes,
      plotSizeOperator,
      soldBy,
      soldByOperator,
      soldTo,
      soldToOperator,
      holdBy,
      holdByOperator,
      description
    }
  }, [inventoryFilters])

  const { activeCount: activeInventoryFiltersCount, activeLabels: activeInventoryFilterLabels } = useMemo(() => {
    if (!inventoryFilters?.fieldFilters) {
      return { activeCount: 0, activeLabels: [] as string[] }
    }

    const activeFilters = inventoryFilters.fieldFilters.filter((filter: FieldFilter) => {
      if (filter.type === 'multiselect') {
        return Array.isArray(filter.value) && filter.value.length > 0
      }
      if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
        return Boolean(filter.value.from || filter.value.to)
      }
      if (filter.type === 'number') {
        return typeof filter.value === 'number' && filter.value > 0
      }
      return Boolean(filter.value)
    })

    return {
      activeCount: activeFilters.length,
      activeLabels: activeFilters.map(filter => filter.label ?? filter.field)
    }
  }, [inventoryFilters])

  const activeInventoryFiltersLabel = activeInventoryFilterLabels.length > 0
    ? activeInventoryFilterLabels.join(', ')
    : 'Status'

  return {
    inventoryFilterState,
    activeInventoryFiltersCount,
    activeInventoryFilterLabels,
    activeInventoryFiltersLabel
  }
}

