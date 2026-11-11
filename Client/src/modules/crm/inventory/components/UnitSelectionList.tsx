import Tooltip from '@shared/components/Tooltip'
import type { Plot, HoldEntry } from '@shared/types/project'
import { formatDatePreserveInput } from '@shared/utils/dateFormat'
import { UI_TERMINOLOGY } from '@shared/constants/terminology'

interface UnitSelectionListProps {
  units: Plot[]
  selectedUnitId?: string | null
  selectedUnitIds?: Set<string>
  selectionMode?: 'single' | 'multiple'
  onSelect: (unitId: string) => void
  className?: string
  holdFallbackDate?: string
  allowedUnitIds?: Set<string> // Units that can be selected even if on hold (e.g., held by same person or linked to current deal)
  currentHoldByName?: string // Current hold_by name to allow reselection of units held by same person
  hidePriceInTooltip?: boolean // Hide price in tooltip (for agents)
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
  },
  registry: {
    badge: 'bg-info text-white',
    text: 'text-info',
    border: 'border-info',
    dot: 'bg-info'
  },
  resell: {
    badge: 'bg-resell text-white',
    text: 'text-resell',
    border: 'border-resell',
    dot: 'bg-resell'
  },
  empty: {
    badge: 'bg-neutral-200 text-neutral-600',
    text: 'text-neutral-500',
    border: 'border-neutral-200',
    dot: 'bg-neutral-300'
  }
}

const STATUS_LABELS: Record<Plot['status'], string> = {
  available: 'Available',
  hold: 'Hold',
  strong_hold: 'Strong Hold',
  sold: UI_TERMINOLOGY.SOLD,
  registry: 'Registry',
  resell: 'Resell',
  empty: 'Empty'
}

export function UnitSelectionList({
  units,
  selectedUnitId,
  selectedUnitIds,
  selectionMode = 'single',
  onSelect,
  className = '',
  allowedUnitIds,
  currentHoldByName,
  hidePriceInTooltip = false
}: UnitSelectionListProps) {
  const isMultiple = selectionMode === 'multiple'

  const formatDimension = (value: number) =>
    Number(value).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: value % 1 === 0 ? 0 : 2
    })

  const getHoldByDisplay = (holdBy: string | Array<string | HoldEntry> | null | undefined): string => {
    if (!holdBy) return ''
    try {
      const holdByStr = typeof holdBy === 'string' ? holdBy : JSON.stringify(holdBy)
      if (holdByStr.trim().startsWith('[')) {
        const holds = JSON.parse(holdByStr) as Array<string | HoldEntry>
        if (Array.isArray(holds)) {
          return holds.map((h) => typeof h === 'string' ? h.trim() : ((h as HoldEntry).name || '').trim()).join(', ')
        }
      }
      return holdByStr.trim()
    } catch (error) {
      console.error('Error parsing hold_by:', error)
      return String(holdBy).trim()
    }
  }

  const formatTooltipLines = (unit: Plot): string[] => {
    const lines: string[] = [
      `Unit: ${unit.plot_number}`,
      `Status: ${STATUS_LABELS[unit.status]}`
    ]

    if (unit.unit_location) {
      lines.push(`Location: ${unit.unit_location}`)
    }

    if (unit.unit_description) {
      lines.push(`Description: ${unit.unit_description}`)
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

    // Only show price in tooltip if hidePriceInTooltip is false
    if (unit.price && !hidePriceInTooltip) {
      lines.push(`Price: ₹${Number(unit.price).toLocaleString('en-IN')}`)
    }

    if (unit.hold_by) {
      let holdCount = 0

      try {
        const holdByStr = typeof unit.hold_by === 'string' ? unit.hold_by : JSON.stringify(unit.hold_by)
        if (holdByStr.trim().startsWith('[')) {
          const holds = JSON.parse(holdByStr) as Array<{ name: string; till: string | null }>
          holdCount = holds.length
        } else if (typeof unit.hold_by === 'string') {
          holdCount = unit.hold_by.split(',').filter(Boolean).length
        } else if (Array.isArray(unit.hold_by)) {
          holdCount = (unit.hold_by as string[]).length
        }
      } catch (error) {
        console.error('Error parsing hold count:', error)
        holdCount = 1 // Fallback
      }

      if (holdCount > 0) {
        lines.push(`Number of Agents Holding: ${holdCount}`)
      }
    }

    // Hide explicit hold dates and names from tooltip if agent view (hidePriceInTooltip) to reduce clutter as per request?
    // User said "in tool tip i want to hold no and number of the agents". 
    // "hold no" -> Unit Number (already at top). "number of agents" -> Added above.
    // So we can skip the specific "Hold Date", "Hold Till" if we want to be strict, or leave them.
    // User said "show only dimension and size" "in agent" (Card).
    // Let's keep other details in tooltip as standard unless explicitly asked to remove.
    // But "Hold By" raw string should specifically NOT be shown if we show count.

    // We removed the raw "Hold By" line above and replaced it with Count.

    if (unit.hold_valid_till && !hidePriceInTooltip) {
      // lines.push(`Hold Till: ${formatDatePreserveInput(unit.hold_valid_till)}`) 
      // Keep till date? User request didn't explicitly forbid it, but asked for "number of agents".
      // I'll keep it for context but maybe rename? "Global Hold Till"?
      // The raw tooltip is messy. Let's keep it simple.
      lines.push(`Hold Till: ${formatDatePreserveInput(unit.hold_valid_till)}`)
    }

    if (unit.status === 'sold' || unit.status === 'registry') {
      if (unit.sold_to) {
        lines.push(`${UI_TERMINOLOGY.SOLD_TO}: ${unit.sold_to}`)
      }

      if (unit.sold_by) {
        lines.push(`${UI_TERMINOLOGY.SOLD_BY}: ${unit.sold_by}`)
      }
    }

    return lines
  }

  const renderUnitCard = (unit: Plot) => {
    const styles = STATUS_STYLES[unit.status]
    const isSelected = isMultiple
      ? Boolean(selectedUnitIds?.has(unit.id))
      : unit.id === selectedUnitId

    // Allow selection if:
    // 1. Unit is available, OR
    // 2. Unit is already selected (for deselection), OR
    // 3. Unit is in allowedUnitIds (linked to current deal), OR
    // 4. Unit is held by the same person (currentHoldByName matches unit.hold_by)
    const isAllowedToSelect =
      unit.status === 'available' ||
      unit.status === 'hold' ||
      unit.status === 'strong_hold' ||
      unit.status === 'resell' ||
      (isMultiple && isSelected) ||
      (allowedUnitIds && allowedUnitIds.has(unit.id)) ||
      (currentHoldByName && (() => {
        if (!unit.hold_by) return false
        if (Array.isArray(unit.hold_by)) {
          return unit.hold_by.map(s => typeof s === 'string' ? s.toLowerCase() : ((s as HoldEntry).name || '').toLowerCase()).includes(currentHoldByName.trim().toLowerCase())
        }
        return unit.hold_by.split(',').map(s => s.trim().toLowerCase()).includes(currentHoldByName.trim().toLowerCase())
      })())

    const isDisabled = unit.status === 'sold' || (!isAllowedToSelect && unit.status !== 'available')
    const tooltipLines = formatTooltipLines(unit)

    const handleClick = () => {
      if (!isDisabled) {
        onSelect(unit.id)
      }
    }

    const cardButton = (
      <button
        type="button"
        onClick={handleClick}
        className={`w-full text-left rounded-lg border p-4 transition ${isSelected ? 'border-primary bg-primary/5' : styles.border
          } ${isDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-primary'}`}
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
          {unit.hold_by && !hidePriceInTooltip && (
            <p>
              Hold By: <span className="font-semibold">{getHoldByDisplay(unit.hold_by)}</span>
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
              Price: <span className="font-semibold">₹{Number(unit.price).toLocaleString('en-IN')}</span>
            </p>
          )}
          {unit.status === 'hold' && <p className="text-xs text-warning mt-1">This unit is currently on Hold.</p>}
          {unit.status === 'strong_hold' && <p className="text-xs text-warning mt-1">This unit is on Strong Hold.</p>}
          {unit.status === 'sold' && <p className="text-xs text-error mt-1">This unit is {UI_TERMINOLOGY.SOLD.toLowerCase()} and cannot be selected.</p>}
        </div>
      </button>
    )

    const buttonWithTooltip =
      tooltipLines.length > 0 ? (
        <Tooltip content={tooltipLines.join('\n')} maxLength={0} className="block w-full">
          {cardButton}
        </Tooltip>
      ) : (
        cardButton
      )

    return (
      <div key={unit.id} className="relative">
        {buttonWithTooltip}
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
