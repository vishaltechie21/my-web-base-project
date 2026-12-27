import { ActiveFilterStrip } from './ActiveFilterStrip'
import { useFilterClearGuard } from '@shared/hooks/useUnsavedChangesPrompt'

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
    <ActiveFilterStrip
      summary={`${filterCount} filter${filterCount === 1 ? '' : 's'} applied`}
      editLabel={filtersVisible ? 'Hide filters' : 'Show filters'}
      onEdit={onToggleFilters}
      onClear={onClear}
    />
  )
}
