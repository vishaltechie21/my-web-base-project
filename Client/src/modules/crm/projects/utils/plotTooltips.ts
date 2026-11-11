import type { Plot } from '@shared/types/project'
import { STATUS_LABELS } from '@crm/projects/constants/inventory'
import { formatDatePreserveInput } from '@shared/utils/dateFormat'
import { UI_TERMINOLOGY } from '@shared/constants/terminology'

type QuotationHoldInfo = {
  holdTill?: string
  holdDate?: string
}

/**
 * Generate tooltip content for a plot/unit
 * Shows unit details, status, dimensions, pricing, and hold information
 */
export const getPlotTooltipContent = (
  plot: Plot | null,
  quotationHoldInfoMap?: Record<string, QuotationHoldInfo>,
  userRole?: string
): string => {
  if (!plot) return 'Click to add unit details'

  let content = `Unit: ${plot.plot_number}\nStatus: ${STATUS_LABELS[plot.status]}`
  if (plot.unit_location) content += `\nLocation: ${plot.unit_location}`
  if (plot.unit_description) content += `\nDescription: ${plot.unit_description}`
  if (plot.plot_size) content += `\nSize: ${plot.plot_size}`

  // Add dimensions if available (width × length)
  if (plot.width && plot.length && plot.dimension_unit) {
    const widthFormatted = Number(plot.width).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: plot.width % 1 === 0 ? 0 : 2
    })
    const lengthFormatted = Number(plot.length).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: plot.length % 1 === 0 ? 0 : 2
    })
    content += `\nDimensions: ${widthFormatted} ${plot.dimension_unit.toUpperCase()} × ${lengthFormatted} ${plot.dimension_unit.toUpperCase()}`
  }

  if (plot.price && userRole !== 'organization') content += `\nPrice: ₹${Number(plot.price).toLocaleString('en-IN')}`
  if (plot.status === 'sold' || plot.status === 'registry') {
    if (plot.sold_to) content += `\n${UI_TERMINOLOGY.SOLD_TO}: ${plot.sold_to}`
    if (plot.sold_by) content += `\n${UI_TERMINOLOGY.SOLD_BY}: ${plot.sold_by}`
  }

  const holdInfo = quotationHoldInfoMap?.[plot.id]
  const holdExpiry = plot.hold_valid_till || holdInfo?.holdTill
  const holdDate = holdInfo?.holdDate
  const isHoldStatus = plot.status === 'hold' || plot.status === 'strong_hold'
  if (isHoldStatus) {
    if (plot.hold_by) {
      let holdDisplay = ''
      try {
        // Try parsing as JSON array of objects
        const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by)
        if (holdByStr.trim().startsWith('[')) {
          const holds = JSON.parse(holdByStr) as Array<{ name: string; till: string | null }>
          holdDisplay = holds.map(h => {
            const expiry = h.till ? formatDatePreserveInput(h.till) : 'No Expiry'
            return `${h.name} (Till: ${expiry})`
          }).join('\n')
        } else {
          // Legacy string or simple array
          holdDisplay = Array.isArray(plot.hold_by) ? plot.hold_by.join(', ') : plot.hold_by
        }
      } catch {
        holdDisplay = Array.isArray(plot.hold_by) ? plot.hold_by.join(', ') : plot.hold_by
      }
      content += `\nHold Details:\n${holdDisplay}`
    } else {
      // Fallback if no hold_by but status is hold
      if (holdDate) {
        content += `\nHold Date: ${formatDatePreserveInput(holdDate)}`
      }
      if (holdExpiry) {
        const formattedExpiry = formatDatePreserveInput(holdExpiry)
        content += `\nHold Till: ${formattedExpiry}`
      }
    }
  }

  // Add note for sold plots that they're not editable
  if (plot.status === 'sold') {
    content += `\n\nNote: This unit is ${UI_TERMINOLOGY.SOLD.toLowerCase()} and cannot be edited`
  }

  return content
}

