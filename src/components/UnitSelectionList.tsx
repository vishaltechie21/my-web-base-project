import type { Plot } from '../types/project'
import { formatDatePreserveInput } from '../utils/dateFormat'

interface UnitSelectionListProps {
  units: Plot[]
  selectedUnitId?: string | null
  selectedUnitIds?: Set<string>
  selectionMode?: 'single' | 'multiple'
  onSelect: (unitId: string) => void
  className?: string
  holdFallbackDate?: string
}

const STATUS_STYLES: Record<
  Plot['status'],
  { badge: string; text: string; border: string; dot: string }
> = {
  available: {
    badge: 'bg-success text-white',
    text: 'text-success',
    border: 'border-success',
    dot: 'bg-success'
  },
  hold: {
    badge: 'bg-warning text-white',
    text: 'text-warning',
    border: 'border-warning',
    dot: 'bg-warning'
  },
  strong_hold: {
    badge: 'bg-chart-purple text-white',
    text: 'text-chart-purple',
    border: 'border-chart-purple',
    dot: 'bg-chart-purple'
  },
  sold: {
    badge: 'bg-error text-white',
    text: 'text-error',
    border: 'border-error',
    dot: 'bg-error'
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
  className = '',
  holdFallbackDate
}: UnitSelectionListProps) {
  const isMultiple = selectionMode === 'multiple'

  const formatDimension = (value: number) =>
    Number(value).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: value % 1 === 0 ? 0 : 2
    })

  const formatTooltipLines = (unit: Plot): string[] => {
    const lines: string[] = [
      `Unit: ${unit.plot_number}`,
      `Status: ${STATUS_LABELS[unit.status]}`
    ]

    if (unit.unit_location) {
      lines.push(`Location: ${unit.unit_location}`)
    }

    if (unit.plot_size) {
      lines.push(`Size: ${unit.plot_size}`)
    }

    if (unit.width && unit.length && unit.dimension_unit) {
      lines.push(
        `Dimensions: ${formatDimension(unit.width)} ${unit.dimension_unit.toUpperCase()} × ${formatDimension(
          unit.length
        )} ${unit.dimension_unit.toUpperCase()}`
      )
    }

    if (unit.price) {
      lines.push(`Price: ₹${Number(unit.price).toLocaleString('en-IN')}`)
    }

    if (unit.hold_by) {
      lines.push(`Hold By: ${unit.hold_by}`)
    }

    if (holdFallbackDate) {
      lines.push(`Hold Date: ${formatDatePreserveInput(holdFallbackDate)}`)
    }

    if (unit.hold_valid_till) {
      lines.push(`Hold Till: ${formatDatePreserveInput(unit.hold_valid_till)}`)
    }

    if (unit.sold_to) {
      lines.push(`Sold To: ${unit.sold_to}`)
    }

    if (unit.sold_by) {
      lines.push(`Sold By: ${unit.sold_by}`)
    }

    return lines
  }

  const renderUnitCard = (unit: Plot) => {
    const styles = STATUS_STYLES[unit.status]
    const isSelected = isMultiple
      ? Boolean(selectedUnitIds?.has(unit.id))
      : unit.id === selectedUnitId
    const isDisabled = unit.status !== 'available' && !(isMultiple && isSelected)
    const tooltipLines = formatTooltipLines(unit)

    const handleClick = () => {
      if (!isDisabled) {
        onSelect(unit.id)
      }
    }

    return (
      <div key={unit.id} className="relative group">
        <button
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
              <span className={`h-2.5 w-2.5 rounded-full ${styles.dot}`} aria-hidden="true"></span>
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
                  {formatDimension(unit.width)} {unit.dimension_unit.toUpperCase()} × {formatDimension(unit.length)}{' '}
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
        {tooltipLines.length > 0 && (
          <div className="pointer-events-none absolute left-1/2 bottom-full z-40 hidden w-64 -translate-x-1/2 transform -translate-y-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs text-white shadow-lg group-hover:flex group-hover:flex-col">
            <div className="absolute left-1/2 top-full -translate-x-1/2 border-x-8 border-t-8 border-x-transparent border-t-neutral-900"></div>
            <ul className="space-y-1 whitespace-pre-line">
              {tooltipLines.map((line, index) => (
                <li key={`${unit.id}-tooltip-${index}`}>{line}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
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