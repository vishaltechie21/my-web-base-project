// Plot status colors mapping
export const PLOT_STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  available: {
    bg: 'bg-success',
    text: 'text-white',
    border: 'border-success'
  },
  sold: {
    bg: 'bg-error',
    text: 'text-white',
    border: 'border-error'
  },
  hold: {
    bg: 'bg-warning',
    text: 'text-white',
    border: 'border-warning'
  },
  strong_hold: {
    bg: 'bg-chart-purple',
    text: 'text-white',
    border: 'border-chart-purple'
  },
  registry: {
    bg: 'bg-info',
    text: 'text-white',
    border: 'border-info'
  },
  resell: {
    bg: 'bg-gradient-resell',
    text: 'text-white',
    border: 'border-resell'
  }
}

export const STATUS_COLOR_TOKENS: Record<string, string> = {
  available: 'var(--color-success)',
  sold: 'var(--color-error)',
  hold: 'var(--color-warning)',
  strong_hold: 'var(--color-chart-purple)',
  registry: 'var(--color-info)',
  resell: 'var(--color-resell)',
  empty: 'var(--color-gray-200)'
}

export const PLOT_BOX_SIZE_PX = 48
export const GRID_GAP_PX = 12

import { UI_TERMINOLOGY } from '@shared/constants/terminology'

// Status labels for display
export const STATUS_LABELS: Record<string, string> = {
  empty: 'Empty',
  available: 'Available',
  sold: UI_TERMINOLOGY.SOLD,
  hold: 'Hold',
  strong_hold: 'Strong Hold',
  registry: 'Registry',
  resell: 'Resell'
}

export const BLOCK_COLOR_FALLBACK = {
  border: 'border-neutral-300',
  bg: 'bg-neutral-50',
  dot: 'bg-neutral-400',
  name: 'Units'
}

export type InventoryFilterState = {
  includeBlocks: string[]
  excludeBlocks: string[]
  statuses: string[]
  statusOperator: 'include' | 'exclude'
  plotSizes: string[]
  plotSizeOperator: 'include' | 'exclude'
  soldBy: string[]
  soldByOperator: 'include' | 'exclude'
  soldTo: string[]
  soldToOperator: 'include' | 'exclude'
  holdBy: string[]
  holdByOperator: 'include' | 'exclude'
  description: string
}

export type QuotationHoldMetadata = {
  expiry_date?: string
  selected_unit_ids?: string[]
  units_on_hold?: Array<{
    id: string
    plot_number?: string
    status?: string
    hold_by?: string
  }>
}

export type QuotationHoldInfo = {
  holdTill?: string
  holdDate?: string
}

import type { Plot } from '@shared/types/project'

export type InventoryBlockSection = {
  blockId: string
  blockName: string
  color: { border: string; bg: string; dot: string; dotOpacity?: string; name: string }
  columns: number
  rows: number
  cells: Array<{ plot: Plot | null; gridRow: number; gridCol: number }>
  totalSlots: number
  actualUnits: number
}
