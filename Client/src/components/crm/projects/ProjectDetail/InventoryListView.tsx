import { useMemo, memo } from 'react'
import type { Plot, HoldEntry } from '@shared/types/project'
import { PLOT_STATUS_COLORS, STATUS_LABELS, PLOT_BOX_SIZE_PX, GRID_GAP_PX, BLOCK_COLOR_FALLBACK } from '@crm/projects/constants/inventory'
import type { InventoryBlockSection } from '@crm/projects/constants/inventory'
import PlotBoxWithBlockMarker from '@crm/projects/components/ProjectDetail/PlotBoxWithBlockMarker'

type InventoryListViewProps = {
  plots: Plot[]
  onSelectPlot: (plot: Plot) => void
  onSelectEmptySlot?: (blockId: string | null, row: number, col: number) => void
  blockNameMap: Record<string, string>
  blocks?: Array<{ id: string; name: string; grid_rows: number; grid_cols: number; number_of_plots: number }>
  getPlotTooltipContent?: (plot: Plot | null) => string
  isPlotEditable?: (plot: Plot | null) => boolean
  isPlotClickable?: (plot: Plot | null) => boolean
  userRole?: string
}

/**
 * InventoryListView Component - Displays inventory in list view with block-based grids
 * Shows either a table view (for projects without blocks) or unified grid view (for projects with blocks)
 */
const InventoryListView = memo(function InventoryListView({
  plots,
  onSelectPlot,
  onSelectEmptySlot,
  blockNameMap,
  blocks,
  getPlotTooltipContent,
  isPlotEditable,
  isPlotClickable,
  userRole
}: InventoryListViewProps) {
  const hasPlots = plots.length > 0
  const normalizedBlocks = useMemo(() => blocks ?? [], [blocks])
  const canRenderUnifiedGrid = normalizedBlocks.length > 0

  const formatCurrency = (value?: number | string | null) => {
    if (value === null || value === undefined || value === '') return '—'
    const numericValue = typeof value === 'string' ? Number(value) : value
    if (Number.isNaN(numericValue)) return '—'
    return `₹${numericValue.toLocaleString('en-IN')}`
  }

  const getHoldByDisplay = (holdBy: string | Array<string | HoldEntry> | null | undefined): string => {
    if (!holdBy) return ''
    if (Array.isArray(holdBy)) {
      return holdBy.map(h => typeof h === 'string' ? h : (h as HoldEntry).name || '').join(', ')
    }
    if (typeof holdBy === 'string' && holdBy.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(holdBy) as Array<string | HoldEntry>
        if (Array.isArray(parsed)) {
          return parsed.map((h: string | HoldEntry) => typeof h === 'string' ? h : (h as HoldEntry).name || '').join(', ')
        }
      } catch {
        // ignore
      }
    }
    return String(holdBy)
  }

  const blockColors = useMemo(() => {
    const configs = [
      { border: 'border-primary', bg: 'bg-primary-50', dot: 'bg-primary' },
      { border: 'border-success', bg: 'bg-success-light', dot: 'bg-success' },
      { border: 'border-info', bg: 'bg-info-light', dot: 'bg-info' },
      { border: 'border-primary', bg: 'bg-primary-50', dot: 'bg-chart-purple', dotOpacity: 'opacity-80' },
      { border: 'border-warning', bg: 'bg-warning-light', dot: 'bg-warning' },
      { border: 'border-primary', bg: 'bg-primary-100', dot: 'bg-primary-500' },
      { border: 'border-info', bg: 'bg-primary-50', dot: 'bg-info-dark' },
      { border: 'border-success', bg: 'bg-primary-50', dot: 'bg-success-dark' }
    ]

    return normalizedBlocks.reduce<Record<string, { border: string; bg: string; dot: string; dotOpacity?: string; name: string }>>((acc, block, index) => {
      const config = configs[index % configs.length]
      acc[block.id] = { ...config, name: block.name }
      return acc
    }, {})
  }, [normalizedBlocks])

  const blockCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    plots.forEach(plot => {
      const key = plot.block_id || 'no-block'
      counts[key] = (counts[key] ?? 0) + 1
    })
    return counts
  }, [plots])

  const plotsByBlock = useMemo(() => {
    const map = new Map<string, Plot[]>()
    plots.forEach(plot => {
      const key = plot.block_id || 'no-block'
      const list = map.get(key) ?? []
      list.push(plot)
      map.set(key, list)
    })
    return map
  }, [plots])

  const unassignedPlots = useMemo(() => plotsByBlock.get('no-block') ?? [], [plotsByBlock])

  const blockSections = useMemo<InventoryBlockSection[]>(() => {
    if (!canRenderUnifiedGrid) {
      return []
    }

    const buildCells = (
      blockId: string,
      blockName: string,
      config: { grid_rows?: number; grid_cols?: number; number_of_plots?: number },
      color: { border: string; bg: string; dot: string; dotOpacity?: string; name: string },
      sectionPlots: Plot[]
    ): InventoryBlockSection => {
      const sortedPlots = sectionPlots.slice().sort((a, b) => {
        const numA = parseInt(a.plot_number)
        const numB = parseInt(b.plot_number)
        const isNumA = !isNaN(numA)
        const isNumB = !isNaN(numB)
        if (isNumA && isNumB) {
          if (numA !== numB) return numA - numB
          return a.plot_number.localeCompare(b.plot_number)
        }
        if (isNumA) return -1
        if (isNumB) return 1
        return (a.plot_number || '').localeCompare(b.plot_number || '')
      })

      const baseCols = Math.max(0, config.grid_cols || 0)
      // For list view, we only want to show actual units, effectively collapsing empty slots.
      // So we ignore config.number_of_plots for slot count calculation.
      const targetSlotCount = sortedPlots.length

      const derivedColumns = baseCols > 0 ? baseCols : Math.max(1, Math.ceil(Math.sqrt(Math.max(targetSlotCount, 1))))
      const derivedRows =
        targetSlotCount > 0 ? Math.max(1, Math.ceil(targetSlotCount / derivedColumns)) : 0

      const totalSlots = targetSlotCount

      // In this view, we simply pack the plots sequentially, ignoring their fixed grid positions
      // to avoid showing empty slots.
      const cells = sortedPlots.map((plot, index) => {
        const cellRow = Math.floor(index / derivedColumns)
        const cellCol = index % derivedColumns
        return { plot, gridRow: cellRow, gridCol: cellCol }
      })

      return {
        blockId,
        blockName,
        color,
        columns: derivedColumns,
        rows: derivedRows,
        cells,
        totalSlots,
        actualUnits: sortedPlots.length
      }
    }

    const sections = normalizedBlocks.map(block => {
      const color = blockColors[block.id] || { ...BLOCK_COLOR_FALLBACK, name: block.name }
      const blockPlots = plotsByBlock.get(block.id) ?? []
      return buildCells(block.id, block.name, block, color, blockPlots)
    })

    // Only show "Other" section when blocks exist
    if (unassignedPlots.length > 0 && normalizedBlocks.length > 0) {
      const otherColor = { ...BLOCK_COLOR_FALLBACK, name: blockNameMap['other'] || 'Other' }
      sections.push(
        buildCells(
          'other',
          'Other',
          { number_of_plots: unassignedPlots.length },
          otherColor,
          unassignedPlots
        )
      )
    }

    return sections
  }, [canRenderUnifiedGrid, normalizedBlocks, blockColors, plotsByBlock, unassignedPlots, blockNameMap])

  const minGridHeightPx = useMemo(() => {
    if (!blockSections.length) {
      return null
    }
    const smallestRows = Math.min(...blockSections.map(section => section.rows))
    if (smallestRows <= 0) {
      return null
    }
    const rowsHeight = smallestRows * PLOT_BOX_SIZE_PX
    const gapsHeight = Math.max(0, smallestRows - 1) * GRID_GAP_PX
    return rowsHeight + gapsHeight
  }, [blockSections])

  const legendEntries = useMemo(() => {
    const entries = normalizedBlocks.map(block => ({
      id: block.id,
      name: block.name,
      color: blockColors[block.id],
      count: blockCounts[block.id] ?? 0
    }))
    if (unassignedPlots.length > 0) {
      entries.push({
        id: 'other',
        name: blockNameMap['other'] || 'Other',
        color: BLOCK_COLOR_FALLBACK,
        count: unassignedPlots.length
      })
    }
    return entries
  }, [normalizedBlocks, blockColors, blockCounts, unassignedPlots, blockNameMap])

  const sortedPlotsForTable = useMemo(() => {
    return [...plots].sort((a, b) => {
      const numA = parseInt(a.plot_number)
      const numB = parseInt(b.plot_number)
      const isNumA = !isNaN(numA)
      const isNumB = !isNaN(numB)
      if (isNumA && isNumB) {
        if (numA !== numB) return numA - numB
        return a.plot_number.localeCompare(b.plot_number)
      }
      if (isNumA) return -1
      if (isNumB) return 1
      return (a.plot_number || '').localeCompare(b.plot_number || '')
    })
  }, [plots])

  if (!canRenderUnifiedGrid) {
    return (
      <div className="bg-background-secondary rounded-2xl shadow-lg border border-neutral-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
            <i className="fas fa-layer-group text-neutral-600"></i>
            Project Inventory
          </h3>
          <p className="text-sm text-neutral-600">{plots.length} units</p>
        </div>
        {hasPlots ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="text-neutral-500">
                  <th className="py-3 pr-4 font-medium">Unit</th>
                  <th className="py-3 pr-4 font-medium">Block</th>
                  <th className="py-3 pr-4 font-medium">Status</th>
                  <th className="py-3 pr-4 font-medium">Size</th>
                  <th className="py-3 pr-4 font-medium">Price</th>
                  <th className="py-3 pr-4 font-medium">Assigned</th>
                  <th className="py-3 pr-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {sortedPlotsForTable.map(plot => {
                  const statusColors = PLOT_STATUS_COLORS[plot.status]
                  const isClickable = isPlotClickable?.(plot) ?? true
                  return (
                    <tr
                      key={plot.id ?? `${plot.block_id || 'project'}-${plot.grid_row ?? 0}-${plot.grid_col ?? 0}`}
                      className="border-t border-neutral-200"
                    >
                      <td className="py-3 pr-4 font-semibold text-neutral-900">{plot.plot_number || '—'}</td>
                      <td className="py-3 pr-4 text-neutral-700">{blockNameMap[plot.block_id || ''] || '—'}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${statusColors ? `${statusColors.bg} ${statusColors.text}` : 'bg-neutral-100 text-neutral-700'
                            }`}
                        >
                          {STATUS_LABELS[plot.status] || plot.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-neutral-700">{plot.plot_size || '—'}</td>
                      <td className="py-3 pr-4 text-neutral-700">
                        {userRole === 'organization' ? '—' : formatCurrency(plot.price)}
                      </td>
                      <td className="py-3 pr-4 text-neutral-700">
                        {plot.sold_to || getHoldByDisplay(plot.hold_by) || '—'}
                      </td>
                      <td className="py-3 pr-0 text-right">
                        <button
                          type="button"
                          disabled={!isClickable}
                          onClick={() => onSelectPlot(plot)}
                          className={`inline-flex items-center px-3 py-1.5 rounded-md text-sm font-medium transition-colors duration-200 ${isClickable
                            ? 'bg-primary text-white hover:bg-primary-dark cursor-pointer'
                            : 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                            }`}
                        >
                          <i className="fas fa-pen-to-square mr-2"></i>
                          Manage
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex items-center text-neutral-600">
            <i className="fas fa-info-circle mr-2 text-neutral-500"></i>
            No units match the applied filters.
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-background-secondary rounded-2xl shadow-lg border border-neutral-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
          <i className="fas fa-layer-group text-neutral-600"></i>
          Project Inventory
        </h3>
        <p className="text-sm text-neutral-600">{plots.length} units</p>
      </div>

      {!hasPlots ? (
        <div className="flex flex-col items-center justify-center py-12 text-neutral-600">
          <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
            <i className="fas fa-filter text-neutral-400 text-2xl"></i>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">No units found</h3>
          <p>No units match the applied filters.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 mb-6">
            {legendEntries.map(entry => (
              <div key={entry.id} className="inline-flex items-center gap-2 px-3 py-1.5 bg-white rounded-md border border-neutral-200 shadow-sm">
                <div className={`w-3 h-3 rounded-full ${entry.color.dot} border-2 ${entry.color.border}`}></div>
                <span className="text-sm font-medium text-neutral-800">{entry.name}</span>
                <span className="text-xs text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full">
                  {entry.count} {entry.count === 1 ? 'unit' : 'units'}
                </span>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {blockSections.map(section => (
              <div key={section.blockId} className="border border-neutral-200 rounded-xl bg-white shadow-sm p-4 flex flex-col gap-4">
                <div className="flex items-center justify-between text-sm font-semibold text-neutral-700">
                  <span className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${section.color.dot} border ${section.color.border}`}></span>
                    {section.blockName}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {section.rows} rows × {section.columns} cols • {section.totalSlots} slots • {section.actualUnits} units
                  </span>
                </div>
                <div
                  className="overflow-y-auto"
                  style={minGridHeightPx ? { height: `${minGridHeightPx}px` } : undefined}
                >
                  <div
                    className="grid gap-3 justify-center min-w-max"
                    style={{
                      gridTemplateColumns: `repeat(${section.columns}, minmax(64px, 1fr))`
                    }}
                  >
                    {section.cells.map((cell: { plot: Plot | null; gridRow: number; gridCol: number }) => {
                      const plot = cell.plot
                      const statusColors = plot ? PLOT_STATUS_COLORS[plot.status] : null
                      const editable = isPlotEditable?.(plot ?? null) ?? !plot
                      const clickable = isPlotClickable?.(plot ?? null) ?? !plot
                      // Use the actual grid position stored in cell, not calculated from visual index
                      const row = cell.gridRow
                      const col = cell.gridCol
                      const normalizedBlockId = section.blockId === 'other' || section.blockId === 'no-block' ? null : section.blockId

                      const handleCellSelect = () => {
                        if (!clickable) return
                        if (plot) {
                          onSelectPlot(plot)
                          return
                        }
                        onSelectEmptySlot?.(normalizedBlockId, row, col)
                      }

                      return (
                        <PlotBoxWithBlockMarker
                          key={`${section.blockId}-${row}-${col}`}
                          isEmpty={!plot}
                          plot={plot}
                          statusColors={statusColors}
                          isEditable={editable}
                          isClickable={clickable}
                          onClick={handleCellSelect}
                          tooltipContent={
                            plot ? (getPlotTooltipContent?.(plot) ?? '') : `Empty slot • ${section.blockName}`
                          }
                          blockColor={section.color}
                          blockNameMap={blockNameMap}
                        />
                      )
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
})

export default InventoryListView

