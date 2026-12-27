import { useTableDensity } from '@shared/hooks/useTableDensity'
import { Checkbox } from './Input'

/** The user setting for table row height. */
export function CompactTablesToggle() {
  const { isCompact, setTableDensity } = useTableDensity()
  return (
    <Checkbox
      label="Compact tables"
      description="Smaller rows, so more fit on the screen."
      checked={isCompact}
      onChange={(event) => setTableDensity(event.target.checked ? 'compact' : 'comfortable')}
    />
  )
}
