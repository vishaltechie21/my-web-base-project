import type { Plot } from '../types/project'

interface UnitSelectionListProps {
  units: Plot[]
  selectedUnitId?: string | null
  selectedUnitIds?: Set<string>
  selectionMode?: 'single' | 'multiple'
  onSelect: (unitId: string) => void
  className?: string
}

const STATUS_STYLES: Record<
  Plot['status'],
  { badge: string; text: string; border: string }
> = {
  available: {
    badge: 'bg-success text-white',
    text: 'text-success',
    border: 'border-success'
  },
  hold: {
    badge: 'bg-warning text-white',
    text: 'text-warning',
    border: 'border-warning'
  },
  strong_hold: {
    badge: 'bg-chart-purple text-white',
    text: 'text-chart-purple',
    border: 'border-chart-purple'
  },
  sold: {
    badge: 'bg-error text-white',
    text: 'text-error',
    border: 'border-error'
  }
}

const STATUS_LABELS: Record<Plot['status'], string> = {
  available: 'Available',
  hold: 'Hold',
  strong_hold: 'Strong Hold',
  sold: 'Sold'
}

export function UnitSelectionList({
  units,
  selectedUnitId,
  selectedUnitIds,
  selectionMode = 'single',
  onSelect,
  className = ''
}: UnitSelectionListProps) {
  const isMultiple = selectionMode === 'multiple'

  const renderUnitCard = (unit: Plot) => {
    const styles = STATUS_STYLES[unit.status]
    const isSelected = isMultiple
      ? Boolean(selectedUnitIds?.has(unit.id))
      : unit.id === selectedUnitId
    const isDisabled = unit.status !== 'available' && !(isMultiple && isSelected)

    const handleClick = () => {
      if (!isDisabled) {
        onSelect(unit.id)
      }
    }

    return (
      <button
        key={unit.id}
        type="button"
        onClick={handleClick}
        className={`w-full text-left rounded-lg border p-4 transition ${
          isSelected ? 'border-primary bg-primary/5' : styles.border
        } ${
          isDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-primary'
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold text-neutral-900">{unit.plot_number}</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${styles.badge}`}>
              {STATUS_LABELS[unit.status]}
            </span>
          </div>
          {isSelected && (
            <span className="text-primary text-sm font-semibold">
              <i className="fas fa-check mr-1" />
              {isMultiple ? 'Added' : 'Selected'}
            </span>
          )}
        </div>
        <div className="text-sm text-neutral-600 space-y-1">
          {unit.hold_by && (
            <p>
              Hold By: <span className="font-semibold">{unit.hold_by}</span>
            </p>
          )}
          {unit.plot_size && (
            <p>
              Size: <span className="font-semibold">{unit.plot_size}</span>
            </p>
          )}
          {unit.width && unit.length && unit.dimension_unit && (
            <p>
              Dimensions:{' '}
              <span className="font-semibold">
                {Number(unit.width).toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                  minimumFractionDigits: unit.width % 1 === 0 ? 0 : 2
                })}{' '}
                {unit.dimension_unit.toUpperCase()} ×{' '}
                {Number(unit.length).toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                  minimumFractionDigits: unit.length % 1 === 0 ? 0 : 2
                })}{' '}
                {unit.dimension_unit.toUpperCase()}
              </span>
            </p>
          )}
          {unit.price && (
            <p>
              Price:{' '}
              <span className="font-semibold">₹{Number(unit.price).toLocaleString('en-IN')}</span>
            </p>
          )}
          {unit.status === 'hold' && (
            <p className="text-xs text-warning mt-1">This unit is currently on Hold.</p>
          )}
          {unit.status === 'strong_hold' && (
            <p className="text-xs text-warning mt-1">This unit is on Strong Hold.</p>
          )}
          {unit.status === 'sold' && (
            <p className="text-xs text-error mt-1">This unit is sold and cannot be selected.</p>
          )}
        </div>
      </button>
    )
  }

  if (units.length === 0) {
    return (
      <div className={`text-center py-10 text-neutral-500 ${className}`}>
        No units match the selected filters.
      </div>
    )
  }

  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${className}`}>
      {units.map(unit => renderUnitCard(unit))}
    </div>
  )
}