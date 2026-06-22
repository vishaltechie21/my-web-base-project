import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import type { OrganizationPermission } from '../../types/user'
import { ProjectService } from '../../services/projectService'
import type { ProjectWithPlots, Plot, Block, Project } from '../../types/project'
import PlotDetailsModal from '../../components/PlotDetailsModal'
import UnitTimelineModal from '../../components/UnitTimelineModal'
import ZohoStyleFilterPanel, { type ZohoFilterData, type ZohoStyleFilterPanelHandle } from '../../components/filters/FilterSlidebar'
import PlotDistributionIndicator from '../../components/PlotDistributionIndicator'
import Swal from 'sweetalert2'
import { useFilterClearGuard } from '../../hooks/useUnsavedChangesPrompt'
import UnitStatusPieChart from '../../components/UnitStatusPieChart'
import * as XLSX from 'xlsx'
import { PLOT_STATUS_COLORS, STATUS_COLOR_TOKENS, STATUS_LABELS } from '../../constants/inventory'
import { useInventoryFilters } from '../../hooks/useInventoryFilters'
import { useQuotationHolds } from '../../hooks/useQuotationHolds'
import { getPlotTooltipContent } from '../../utils/plotTooltips'
import { getBackNavigationUrl } from '../../utils/navigation'
import { calculateGridDimensions } from '../../utils/gridCalculations'
import { isPlotHoldOwnedByUser, isPlotSoldOwnedByUser } from '../../utils/unitsAccess'
import {
  exportFilteredResults,
  downloadSampleTemplate,
  validateImportData,
  executeImport
} from '../../utils/inventoryImportExport'

import UnitDistributionModal from '../../components/UnitDistributionModal'
import PlotBox from '../../components/projects/ProjectDetail/PlotBox'
import BlockTabs from '../../components/projects/ProjectDetail/BlockTabs'
import InventoryStatistics from '../../components/projects/ProjectDetail/InventoryStatistics'
import InventoryListView from '../../components/projects/ProjectDetail/InventoryListView'
import InventoryExportModal from '../../components/InventoryExportModal'

const INVENTORY_STATUS_KEYS = ['empty', 'available', 'hold', 'strong_hold', 'sold', 'registry', 'resell'] as const
type InventoryStatusKey = typeof INVENTORY_STATUS_KEYS[number]

export default function ProjectDetail() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const { data: profile, loading: profileLoading } = useProfile()

  const hasPermission = useCallback((permission: OrganizationPermission): boolean => {
    if (profile?.role === 'organization') {
      if (permission === 'view_only_added_units') return false
      return true
    }
    if (profile?.role === 'administrator') return true
    return profile?.permissions?.includes(permission) ?? false
  }, [profile])

  const hasTableView = hasPermission('access_units_table_view') ||
    hasPermission('access_units_grid_view') ||
    hasPermission('view_own_held_units') ||
    hasPermission('view_own_strong_held_units') ||
    hasPermission('view_own_booked_units')
  const hasGridView = hasPermission('access_units_grid_view') ||
    hasPermission('view_own_held_units') ||
    hasPermission('view_own_strong_held_units') ||
    hasPermission('view_own_booked_units')
  const [project, setProject] = useState<ProjectWithPlots | null>(null)
  const [availableProjects, setAvailableProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchAvailableProjects() {
      if (!profile || profileLoading) return
      try {
        const list = await ProjectService.getProjects(profile)
        setAvailableProjects(list)
      } catch (err) {
        console.error('Failed to fetch available projects:', err)
      }
    }
    fetchAvailableProjects()
  }, [profile, profileLoading])
  const [selectedPlot, setSelectedPlot] = useState<{
    plot: Plot | null
    gridRow: number
    gridCol: number
    blockId?: string | null
  } | null>(null)
  const [showPlotModal, setShowPlotModal] = useState(false)
  const [timelinePlot, setTimelinePlot] = useState<Plot | null>(null)
  const [showTimelineModal, setShowTimelineModal] = useState(false)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [inventoryFilters, setInventoryFilters] = useState<ZohoFilterData | null>(null)
  const [showInventoryFilters, setShowInventoryFilters] = useState(false)
  const [inventoryViewMode, setInventoryViewMode] = useState<'grid' | 'list'>('grid')
  const gridContainerRef = useRef<HTMLDivElement>(null)
  const filterPanelRef = useRef<ZohoStyleFilterPanelHandle>(null)

  const handleInventoryViewModeChange = useCallback((mode: 'grid' | 'list') => {
    if (hasTableView && hasGridView) {
      setInventoryViewMode(mode)
    }
  }, [hasTableView, hasGridView])

  useEffect(() => {
    if (profileLoading || !profile) return

    if (hasGridView && !hasTableView) {
      setInventoryViewMode('grid')
    } else if (hasTableView && !hasGridView) {
      setInventoryViewMode('list')
    }
  }, [profile, profileLoading, hasTableView, hasGridView])

  // Unit distribution modal state (for manual distribution)
  const [showDistributionModal, setShowDistributionModal] = useState(false)
  const [showExportModal, setShowExportModal] = useState(false)

  // Get blocks and determine if project has blocks
  const blockCount = project?.blocks?.length ?? 0
  const hasBlocks = blockCount > 0
  const showInventoryViewToggle = blockCount > 1 && hasTableView && hasGridView

  // Use extracted hooks
  const {
    inventoryFilterState,
    activeInventoryFiltersCount,
    activeInventoryFiltersLabel
  } = useInventoryFilters(inventoryFilters)

  // Set default selected block on project load
  useEffect(() => {
    if (hasBlocks && !selectedBlockId && project && project.blocks.length > 0) {
      setSelectedBlockId(project.blocks[0].id)
    } else if (!hasBlocks) {
      setSelectedBlockId(null)
    }
  }, [hasBlocks, selectedBlockId, project])

  useEffect(() => {
    setInventoryFilters(null)
    setShowInventoryFilters(false)
  }, [id])

  const blockNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    if (project?.blocks) {
      project.blocks.forEach(block => {
        map[block.id] = block.name
      })
    }
    // Add "Other" block mapping
    map['other'] = 'Other'
    map['no-block'] = 'Other' // For list view compatibility
    map[''] = 'Other' // Fallback
    return map
  }, [project?.blocks])

  const effectiveBlockId = useMemo(() => {
    if (inventoryViewMode === 'list') {
      return null
    }
    if (inventoryFilterState.includeBlocks.length > 0) {
      return inventoryFilterState.includeBlocks[0]
    }
    return selectedBlockId
  }, [inventoryFilterState.includeBlocks, selectedBlockId, inventoryViewMode])

  useEffect(() => {
    if (!hasBlocks) {
      return
    }

    if (inventoryFilterState.includeBlocks.length > 0) {
      const nextBlockId = inventoryFilterState.includeBlocks[0]
      if (nextBlockId && nextBlockId !== selectedBlockId) {
        setSelectedBlockId(nextBlockId)
      }
    }
  }, [inventoryFilterState.includeBlocks, hasBlocks, selectedBlockId])

  const activeBlock = useMemo(() => {
    if (!project || !effectiveBlockId) {
      return null
    }

    // Handle "Other" block (virtual block for units with block_id = null)
    // Only create "Other" block when blocks exist
    if (effectiveBlockId === 'other' && hasBlocks) {
      // Calculate total slots for "Other" = project total - sum of all block slots
      const totalBlockSlots = project.blocks?.reduce((sum, block) => sum + (block.number_of_plots || 0), 0) || 0
      const otherTotalSlots = project.number_of_plots - totalBlockSlots

      if (otherTotalSlots > 0) {
        // Create a virtual block for "Other" with total slots (empty + actual plots)
        // Calculate grid dimensions (same logic as ProjectService)
        const rows = Math.ceil(Math.sqrt(otherTotalSlots))
        const cols = Math.ceil(otherTotalSlots / rows)
        return {
          id: 'other',
          project_id: project.id,
          name: 'Other',
          number_of_plots: otherTotalSlots, // Total slots, not just actual plots
          grid_rows: rows,
          grid_cols: cols,
          plot_number_series_start: null,
          created_at: '',
          updated_at: ''
        } as Block
      }
      return null
    }

    // For regular blocks, check hasBlocks
    if (!hasBlocks) {
      return null
    }

    return project.blocks.find(block => block.id === effectiveBlockId) || null
  }, [hasBlocks, project, effectiveBlockId])

  const isStatusAllowed = useCallback((status: string | null | undefined): boolean => {
    if (!status) return true
    const s = status.toLowerCase()
    if (s === 'empty') return true
    
    let key = s
    if (s === 'booked') key = 'sold'
    if (s === 'registered') key = 'registry'
    
    const validKeys = ['available', 'hold', 'strong_hold', 'sold', 'registry', 'resell']
    if (!validKeys.includes(key)) return true
    
    const viewPerm = `view_tooltip_${key}` as OrganizationPermission
    const editUnitPerm = `edit_unit_${key}` as OrganizationPermission
    const editTimelinePerm = `edit_timeline_${key}` as OrganizationPermission
    
    return hasPermission(viewPerm) || hasPermission(editUnitPerm) || hasPermission(editTimelinePerm)
  }, [hasPermission])

  // Collect plots for current context (block vs legacy)
  const blockScopedPlots = useMemo(() => {
    if (!project) return []
    
    // Debug: Log all plots with their block assignments
    if (project.plots && project.plots.length > 0) {
      console.log('=== ALL PLOTS IN PROJECT ===')
      const plotsByBlock = new Map<string, Array<{
        plot_number: string;
        grid_row: number;
        grid_col: number;
        status: string;
      }>>()
      
      project.plots.forEach(plot => {
        const blockId = plot.block_id || 'no-block'
        if (!plotsByBlock.has(blockId)) {
          plotsByBlock.set(blockId, [])
        }
        plotsByBlock.get(blockId)!.push({
          plot_number: plot.plot_number,
          grid_row: plot.grid_row,
          grid_col: plot.grid_col,
          status: plot.status
        })
      })
      
      plotsByBlock.forEach((plots, blockId) => {
        const sortedPlots = plots.sort((a, b) => {
          const numA = parseInt(a.plot_number) || 0
          const numB = parseInt(b.plot_number) || 0
          return numA - numB
        })
        console.log(`Block ${blockId}: ${plots.length} plots`)
        console.log(`  Plot numbers: ${sortedPlots.map(p => p.plot_number).join(', ')}`)
        
        // Check for plot 8 specifically
        const plot8 = sortedPlots.find(p => String(p.plot_number).trim() === '8')
        if (plot8) {
          console.log(`  >>> Plot 8 found in this block:`, plot8)
        }
      })
      console.log('=== END ALL PLOTS ===')
    }
    
    if (hasBlocks) {
      if (inventoryViewMode === 'list') {
        return project.plots.filter(plot => isStatusAllowed(plot.status))
      }
      if (effectiveBlockId === 'other') {
        // Return plots with block_id = null for "Other" block
        return project.plots.filter(plot => plot.block_id === null && isStatusAllowed(plot.status))
      }
      if (effectiveBlockId) {
        const filtered = project.plots.filter(plot => plot.block_id === effectiveBlockId && isStatusAllowed(plot.status))
        // Debug: Log plot numbers to help identify missing plots
        if (filtered.length > 0) {
          const plotNumbers = filtered.map(p => p.plot_number).sort((a, b) => {
            const numA = parseInt(a) || 0
            const numB = parseInt(b) || 0
            return numA - numB
          })
          console.log(`Block ${effectiveBlockId}: ${filtered.length} plots`)
          console.log(`Plot numbers: ${plotNumbers.join(', ')}`)
          
          // Check for plot 8 specifically
          const plot8 = filtered.find(p => String(p.plot_number).trim() === '8')
          if (plot8) {
            console.log(`Plot 8 found in filtered data:`, {
              id: plot8.id,
              plot_number: plot8.plot_number,
              block_id: plot8.block_id,
              grid_row: plot8.grid_row,
              grid_col: plot8.grid_col,
              status: plot8.status
            })
          } else {
            console.log(`Plot 8 NOT found in filtered data for block ${effectiveBlockId}`)
            // Check if plot 8 exists in all plots
            const plot8InAll = project.plots.find(p => String(p.plot_number).trim() === '8')
            if (plot8InAll) {
              console.log(`Plot 8 exists in project but has different block_id:`, plot8InAll.block_id)
            }
          }
        }
        return filtered.filter(plot => {
          const isSuperUser = profile?.role === 'administrator' || profile?.role === 'organization'
          if (plot.status === 'hold' && !isSuperUser && hasPermission('view_own_held_units')) {
            return isPlotHoldOwnedByUser(plot, profile)
          }
          if (plot.status === 'strong_hold' && !isSuperUser && hasPermission('view_own_strong_held_units')) {
            return isPlotHoldOwnedByUser(plot, profile)
          }
          if (plot.status === 'sold' && !isSuperUser && hasPermission('view_own_booked_units')) {
            return isPlotSoldOwnedByUser(plot, profile)
          }
          return true
        })
      }
      return []
    }
    const basePlots = project.plots.filter(plot => isStatusAllowed(plot.status))
    return basePlots.filter(plot => {
      const isSuperUser = profile?.role === 'administrator' || profile?.role === 'organization'
      if (plot.status === 'hold' && !isSuperUser && hasPermission('view_own_held_units')) {
        return isPlotHoldOwnedByUser(plot, profile)
      }
      if (plot.status === 'strong_hold' && !isSuperUser && hasPermission('view_own_strong_held_units')) {
        return isPlotHoldOwnedByUser(plot, profile)
      }
      if (plot.status === 'sold' && !isSuperUser && hasPermission('view_own_booked_units')) {
        return isPlotSoldOwnedByUser(plot, profile)
      }
      return true
    })
  }, [project, hasBlocks, effectiveBlockId, inventoryViewMode, isStatusAllowed, hasPermission, profile])

  const statusLabelKeyMap = useMemo(() => {
    const map = new Map<string, InventoryStatusKey>()
    INVENTORY_STATUS_KEYS.forEach(key => {
      map.set(STATUS_LABELS[key].toLowerCase().replace(/\s+/g, '_'), key)
    })
    return map
  }, [])

  const applyInventoryFilters = useCallback((sourcePlots: Plot[], includeStatus: boolean) => {
    let plots = sourcePlots

    if (hasBlocks && inventoryFilterState.excludeBlocks.length > 0) {
      plots = plots.filter(plot => !inventoryFilterState.excludeBlocks.includes(plot.block_id || ''))
    }

    if (includeStatus && inventoryFilterState.statuses.length > 0) {
      const normalizedStatuses = inventoryFilterState.statuses.map(status => {
        const normalized = status.toLowerCase().replace(/\s+/g, '_')
        if (INVENTORY_STATUS_KEYS.includes(normalized as InventoryStatusKey)) {
          return normalized as InventoryStatusKey
        }
        return statusLabelKeyMap.get(normalized) ?? normalized
      })
      const includesEmpty = normalizedStatuses.includes('empty')
      const actualStatuses = normalizedStatuses.filter(
        (status): status is InventoryStatusKey =>
          status !== 'empty' && INVENTORY_STATUS_KEYS.includes(status as InventoryStatusKey)
      )

      if (actualStatuses.length > 0) {
        plots = plots.filter(plot => {
          const match = actualStatuses.includes(plot.status as InventoryStatusKey)
          return inventoryFilterState.statusOperator === 'exclude' ? !match : match
        })
      } else if (includesEmpty) {
        plots = []
      }
    }

    if (inventoryFilterState.plotSizes.length > 0) {
      plots = plots.filter(plot => {
        const sizeValue = plot.plot_size || ''
        const match = inventoryFilterState.plotSizes.includes(sizeValue)
        return inventoryFilterState.plotSizeOperator === 'exclude' ? !match : match
      })
    }

    if (inventoryFilterState.soldBy.length > 0) {
      plots = plots.filter(plot => {
        const value = plot.sold_by || ''
        const match = inventoryFilterState.soldBy.includes(value)
        return inventoryFilterState.soldByOperator === 'exclude' ? !match : match
      })
    }

    if (inventoryFilterState.soldTo.length > 0) {
      plots = plots.filter(plot => {
        const value = plot.sold_to || ''
        const match = inventoryFilterState.soldTo.includes(value)
        return inventoryFilterState.soldToOperator === 'exclude' ? !match : match
      })
    }

    if (inventoryFilterState.holdBy.length > 0) {
      plots = plots.filter(plot => {
        const holdBy = plot.hold_by || ''
        let match = false

        if (Array.isArray(holdBy)) {
          match = holdBy.some(h => {
            const name = typeof h === 'string' ? h : (typeof h === 'object' && h !== null && 'name' in h ? (h as { name: string }).name : '')
            return inventoryFilterState.holdBy.includes(name)
          })
        } else if (typeof holdBy === 'string' && holdBy.trim().startsWith('[')) {
          try {
            const parsed = JSON.parse(holdBy)
            if (Array.isArray(parsed)) {
              match = parsed.some(h => {
                const name = typeof h === 'string' ? h : (typeof h === 'object' && h !== null && 'name' in h ? (h as { name: string }).name : '')
                return inventoryFilterState.holdBy.includes(name)
              })
            } else {
              match = inventoryFilterState.holdBy.includes(holdBy)
            }
          } catch {
            match = inventoryFilterState.holdBy.includes(holdBy)
          }
        } else {
          match = inventoryFilterState.holdBy.includes(String(holdBy))
        }

        return inventoryFilterState.holdByOperator === 'exclude' ? !match : match
      })
    }

    if (inventoryFilterState.description) {
      const searchTerm = inventoryFilterState.description.toLowerCase()
      plots = plots.filter(plot => {
        const plotDescription = (plot.unit_description || '').toLowerCase()
        return plotDescription.includes(searchTerm)
      })
    }

    return plots
  }, [hasBlocks, inventoryFilterState, statusLabelKeyMap])

  const matchedAddedPlots = useMemo(() => {
    return applyInventoryFilters(blockScopedPlots, true)
  }, [applyInventoryFilters, blockScopedPlots])

  // Calculate total slots for current view context
  const totalSlotsForView = useMemo(() => {
    if (hasPermission('view_only_added_units')) {
      return matchedAddedPlots.length
    }
    if (hasBlocks) {
      if (inventoryViewMode === 'grid' && activeBlock) {
        // For single block view, use the ACTUAL number of plots in this block
        // This ensures all plots are shown even if block.number_of_plots is outdated
        const actualPlotCount = blockScopedPlots.length
        const configuredCount = activeBlock.number_of_plots || 0
        // Use the maximum to ensure all plots are visible
        return Math.max(actualPlotCount, configuredCount)
      } else if (inventoryViewMode === 'list' && project?.blocks) {
        // For list view (all blocks), use actual total plot count
        return project.plots?.length || 0
      }
    } else if (project) {
      // For projects without blocks, use actual plot count
      const actualPlotCount = project.plots?.length || 0
      const configuredCount = project.number_of_plots || 0
      return Math.max(actualPlotCount, configuredCount)
    }
    return 0
  }, [hasBlocks, inventoryViewMode, activeBlock, project, blockScopedPlots, matchedAddedPlots, hasPermission])

  const baseGridDimensions = useMemo(() => {
    if (activeBlock) {
      // Calculate grid dimensions based on ACTUAL plot count, not configured count
      const actualPlotCount = blockScopedPlots.length
      const configuredCount = activeBlock.number_of_plots || 0
      const totalSlots = Math.max(actualPlotCount, configuredCount)
      
      // If the configured grid can accommodate all plots, use it
      const configuredCapacity = (activeBlock.grid_rows || 0) * (activeBlock.grid_cols || 0)
      if (configuredCapacity >= totalSlots && activeBlock.grid_rows && activeBlock.grid_cols) {
        return {
          rows: activeBlock.grid_rows,
          cols: activeBlock.grid_cols,
          total: totalSlots
        }
      }
      
      // Otherwise, recalculate grid dimensions to fit all plots
      const { rows, cols } = calculateGridDimensions(totalSlots)
      return { rows, cols, total: totalSlots }
    }
    
    const actualPlotCount = project?.plots?.length || 0
    const configuredCount = project?.number_of_plots ?? 0
    const total = Math.max(actualPlotCount, configuredCount)
    
    if (total <= 0) {
      return { rows: 0, cols: 0, total: 0 }
    }
    const { rows, cols } = calculateGridDimensions(total)
    return { rows, cols, total }
  }, [activeBlock, project, blockScopedPlots])

  const gridCols = useMemo(() => {
    if (hasPermission('view_only_added_units')) {
      const count = matchedAddedPlots.length
      return Math.max(1, Math.min(10, count))
    }
    return baseGridDimensions.cols
  }, [baseGridDimensions.cols, matchedAddedPlots, hasPermission])

  /** Map (row,col) to plot for slot-based grid lookup; uses block-scoped plots (unfiltered). */
  const plotByPosition = useMemo(() => {
    const map = new Map<string, Plot>()
    const plotsWithoutPosition: Plot[] = []
    const duplicatePositionPlots: Plot[] = []
    
    console.log(`Building plotByPosition map for ${blockScopedPlots.length} plots`)
    
    // First pass: add plots with valid grid positions
    blockScopedPlots.forEach(plot => {
      if (plot.grid_row != null && plot.grid_col != null) {
        const posKey = `${plot.grid_row},${plot.grid_col}`
        
        // Check if this position is already occupied
        if (map.has(posKey)) {
          const existingPlot = map.get(posKey)
          // This plot has a duplicate position - add it to the list for reassignment
          duplicatePositionPlots.push(plot)
          console.warn(`Plot ${plot.plot_number} has duplicate grid position (${plot.grid_row},${plot.grid_col}) - already occupied by plot ${existingPlot?.plot_number}`)
        } else {
          map.set(posKey, plot)
          if (String(plot.plot_number).trim() === '8') {
            console.log(`Plot 8 added to map at position (${plot.grid_row},${plot.grid_col})`)
          }
        }
      } else {
        plotsWithoutPosition.push(plot)
        if (String(plot.plot_number).trim() === '8') {
          console.log(`Plot 8 has no grid position (grid_row: ${plot.grid_row}, grid_col: ${plot.grid_col})`)
        }
      }
    })
    
    console.log(`Plots in map: ${map.size}, without position: ${plotsWithoutPosition.length}, duplicates: ${duplicatePositionPlots.length}`)
    
    // Combine plots without positions and plots with duplicate positions
    const plotsNeedingPosition = [...plotsWithoutPosition, ...duplicatePositionPlots]
    
    // Second pass: auto-assign positions to plots without grid coordinates or with duplicate positions
    // This ensures all plots are visible even if they don't have grid positions set
    if (plotsNeedingPosition.length > 0) {
      const cols = baseGridDimensions.cols || 10
      const totalSlots = baseGridDimensions.total || 0
      
      console.log(`Auto-assigning ${plotsNeedingPosition.length} plots to empty slots (grid: ${baseGridDimensions.rows}x${cols}, total slots: ${totalSlots})`)
      
      // Find empty slots and assign them to plots without positions
      let assignedCount = 0
      for (let i = 0; i < totalSlots && assignedCount < plotsNeedingPosition.length; i++) {
        const row = Math.floor(i / cols)
        const col = i % cols
        const posKey = `${row},${col}`
        
        if (!map.has(posKey)) {
          // This slot is empty, assign it to a plot without position
          const plotToAssign = plotsNeedingPosition[assignedCount]
          map.set(posKey, plotToAssign)
          if (String(plotToAssign.plot_number).trim() === '8') {
            console.log(`Plot 8 auto-assigned to position (${row},${col})`)
          }
          assignedCount++
        }
      }
      
      // If we still have unassigned plots, extend the grid
      if (assignedCount < plotsNeedingPosition.length) {
        console.log(`Extending grid to accommodate ${plotsNeedingPosition.length - assignedCount} more plots`)
        const startSlot = totalSlots
        for (let i = assignedCount; i < plotsNeedingPosition.length; i++) {
          const slotIndex = startSlot + (i - assignedCount)
          const row = Math.floor(slotIndex / cols)
          const col = slotIndex % cols
          const plotToAssign = plotsNeedingPosition[i]
          map.set(`${row},${col}`, plotToAssign)
          if (String(plotToAssign.plot_number).trim() === '8') {
            console.log(`Plot 8 assigned to extended grid position (${row},${col})`)
          }
        }
      }
    }
    
    console.log(`Final map size: ${map.size}`)
    
    return map
  }, [blockScopedPlots, baseGridDimensions])

  const filteredPlots = useMemo(() => {
    const plots = matchedAddedPlots

    if (hasPermission('view_only_added_units')) {
      return plots
    }

    // Check if Empty status is selected (handle include/exclude)
    const normalizedStatuses = inventoryFilterState.statuses.map(status => {
      const normalized = status.toLowerCase().replace(/\s+/g, '_')
      if (INVENTORY_STATUS_KEYS.includes(normalized as InventoryStatusKey)) {
        return normalized as InventoryStatusKey
      }
      return statusLabelKeyMap.get(normalized) ?? normalized
    })

    const includesEmpty = inventoryFilterState.statusOperator === 'include'
      ? normalizedStatuses.includes('empty')
      : (normalizedStatuses.length > 0 && !normalizedStatuses.includes('empty'))

    if (!includesEmpty) return plots

    // Check if other record-specific filters are active.
    // Empty slots don't have these properties, so they won't match if these are set.
    const hasRecordSpecificFilters =
      inventoryFilterState.plotSizes.length > 0 ||
      inventoryFilterState.soldBy.length > 0 ||
      inventoryFilterState.soldTo.length > 0 ||
      inventoryFilterState.holdBy.length > 0 ||
      inventoryFilterState.description

    if (hasRecordSpecificFilters) return plots

    // Generate virtual plots for empty slots
    const emptyPlots: Plot[] = []
    const cols = baseGridDimensions.cols
    const total = totalSlotsForView

    for (let i = 0; i < total; i++) {
       const row = Math.floor(i / cols)
       const col = i % cols
       if (!plotByPosition.has(`${row},${col}`)) {
          emptyPlots.push({
             id: `empty-${effectiveBlockId}-${row}-${col}`,
             project_id: id || '',
             block_id: effectiveBlockId === 'other' || effectiveBlockId === 'no-block' ? null : effectiveBlockId,
             grid_row: row,
             grid_col: col,
             status: 'empty',
             plot_number: '',
             unit_location: null,
             unit_description: null,
             sold_to: null,
             sold_by: null,
             hold_by: null,
             hold_valid_till: null,
             plot_size: null,
             width: null,
             length: null,
             dimension_unit: null,
             price: null,
             registry_date: null,
             sold_date: null,
             registry_name: null,
             expected_registry_date: null,
             created_at: '',
             updated_at: ''
          } as Plot)
       }
    }

    return [...plots, ...emptyPlots]
  }, [matchedAddedPlots, hasPermission, inventoryFilterState, statusLabelKeyMap, baseGridDimensions.cols, totalSlotsForView, plotByPosition, effectiveBlockId, id])

  const statusSummaryPlots = useMemo(() => (
    applyInventoryFilters(blockScopedPlots, false)
  ), [applyInventoryFilters, blockScopedPlots])

  const isBlockFilterLocked = inventoryFilterState.includeBlocks.length > 0
  const isBlockInteractionDisabled = isBlockFilterLocked || inventoryViewMode === 'list'

  const fetchProject = useCallback(async () => {
    if (!id || !profile) return

    try {
      setLoading(true)
      setError(null)
      const projectData = await ProjectService.getProject(id, profile)
      setProject(projectData)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch project'
      setError(errorMessage)
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setLoading(false)
    }
  }, [id, profile])

  useEffect(() => {
    if (id && profile && !profileLoading) {
      void fetchProject()
    }

    // Listen for socket-triggered inventory updates
    const handleInventoryUpdate = (event: Event) => {
      // Only refresh if it's for same project
      const customEvent = event as CustomEvent<{ projectId: string }>
      if (customEvent.detail?.projectId === id) {
        void fetchProject();
      }
    };

    window.addEventListener('inventoryUpdated', handleInventoryUpdate);
    return () => window.removeEventListener('inventoryUpdated', handleInventoryUpdate);
  }, [id, profile, profileLoading, fetchProject])

  // Use quotation holds hook (after fetchProject is defined)
  const { quotationHoldInfoMap } = useQuotationHolds(project, profile, fetchProject)

  // Helper function to get back navigation URL with organization parameter preserved
  const backNavigationUrl = useMemo(() => {
    return getBackNavigationUrl(searchParams, profile, project)
  }, [searchParams, profile, project])

  const handlePlotClick = (gridRow: number, gridCol: number, plotParam?: Plot | null) => {
    if (!project) return

    // If plotParam is provided, use it directly (useful for view_only_added_units compacted layout)
    // Otherwise, look it up by row/col in blockScopedPlots
    const plot = plotParam !== undefined ? plotParam : (blockScopedPlots.find(p => p.grid_row === gridRow && p.grid_col === gridCol) || null)

    // Check status-specific tooltip/view or edit permission
    const statusSuffix = plot?.status === 'empty' || !plot ? 'available' : plot.status
    const viewPermKey = `view_tooltip_${statusSuffix}` as OrganizationPermission
    const editPermKey = `edit_unit_${statusSuffix}` as OrganizationPermission
    if (!hasPermission(viewPermKey) && !hasPermission(editPermKey)) {
      return
    }

    // If filters hide this unit, log and treat as edit instead of create
    if (!filteredPlots.find(p => p.grid_row === gridRow && p.grid_col === gridCol) && plot) {
      // Unit exists but is filtered out - treat existing plot as edit
    }

    // Determine blockId:
    // - If project has no blocks, always use null (same as projects without blocks)
    // - If plot exists, use its block_id (could be null for unassigned)
    // - If no plot and hasBlocks, use effectiveBlockId (but normalize 'other' to null)
    // - If no plot and no blocks, use null
    let blockId: string | null = null
    if (!hasBlocks) {
      // Project has no blocks - treat all units as unassigned (no blockId)
      blockId = null
    } else if (plot?.block_id) {
      // Existing plot - use its block_id (could be null for unassigned units)
      blockId = plot.block_id
    } else if (effectiveBlockId && effectiveBlockId !== 'other') {
      // Empty slot in a real block
      blockId = effectiveBlockId
    }
    // else: blockId remains null (for empty slots in "Other" or projects without blocks)

    setSelectedPlot({
      plot,
      gridRow,
      gridCol,
      blockId
    })
    setShowPlotModal(true)
  }

  const handlePlotRowClick = (plot: Plot) => {
    // Check status-specific tooltip/view or edit permission
    const statusSuffix = plot.status === 'empty' ? 'available' : plot.status
    const viewPermKey = `view_tooltip_${statusSuffix}` as OrganizationPermission
    const editPermKey = `edit_unit_${statusSuffix}` as OrganizationPermission
    if (!hasPermission(viewPermKey) && !hasPermission(editPermKey)) {
      return
    }

    setSelectedPlot({ plot, gridRow: plot.grid_row ?? 0, gridCol: plot.grid_col ?? 0, blockId: plot.block_id ?? null })
    setShowPlotModal(true)
  }

  const handleEmptySlotSelection = (blockId: string | null, gridRow: number, gridCol: number) => {
    if (!project) return
    if (!hasPermission('view_tooltip_available') && !hasPermission('edit_unit_available')) {
      return
    }
    setSelectedPlot({
      plot: null,
      gridRow,
      gridCol,
      blockId
    })
    setShowPlotModal(true)
  }

  const handlePlotSaved = () => {
    setShowPlotModal(false)
    setSelectedPlot(null)
    fetchProject()
  }

  const handleApplyInventoryFilters = (filters: ZohoFilterData) => {
    setInventoryFilters(filters)
    setShowInventoryFilters(false)
  }

  const handleClearInventoryFilters = () => {
    setInventoryFilters(null)
    setSelectedBlockId(project?.blocks?.[0]?.id ?? null)
    filterPanelRef.current?.clearFilters()

    // Clear localStorage to ensure sidebar state is reset even if unmounted
    if (project?.id) {
      try {
        const filterStorageKey = `filters-inventory-${project.id}`
        localStorage.removeItem(filterStorageKey)
        localStorage.removeItem(`${filterStorageKey}-inventory-blocks`)
        localStorage.removeItem(`${filterStorageKey}-inventory-scope`)
      } catch (error) {
        console.error('Failed to clear filter storage:', error)
      }
    }
  }
  const hasActiveFilters = activeInventoryFiltersCount > 0

  useFilterClearGuard({
    active: hasActiveFilters,
    onClear: handleClearInventoryFilters,
    beforeUnload: false
  })

  /**
   * Open the export field selection modal
   */
  const handleOpenExportModal = useCallback(() => {
    if (!project || filteredPlots.length === 0) {
      void Swal.fire({
        title: 'No Results',
        text: 'There are no units to export.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }
    setShowExportModal(true)
  }, [project, filteredPlots.length])

  /**
   * Export filtered inventory data to Excel format with selected fields and blocks
   */
  const handleExportFilteredResults = useCallback(async (selectedFields: string[], selectedBlockIds: string[]) => {
    if (!project) return
    
    // Use ALL project plots (not blockScopedPlots/filteredPlots which are scoped to the active tab)
    // Then apply inventory filters and filter by selected block IDs
    const allPlots = project.plots || []
    
    // Apply inventory filters (status, plot size, sold by, etc.) across all plots
    const filteredAllPlots = applyInventoryFilters(allPlots, true)
    
    // Filter by the user's selected block IDs from the export modal
    // If the project has no blocks, ignore block selection and export all filtered plots
    const hasProjectBlocks = project.blocks && project.blocks.length > 0;
    const plotsToExport = filteredAllPlots.filter(plot => {
      if (!hasProjectBlocks) return true;
      
      const blockId = plot.block_id || 'other'
      return selectedBlockIds.includes(blockId)
    })

    if (plotsToExport.length === 0) {
      void Swal.fire({
        title: 'No Data',
        text: 'No units found in the selected blocks.',
        icon: 'warning',
        confirmButtonText: 'OK'
      })
      return
    }

    // Sort plots by block order (matching the order of blocks in the project),
    // then by plot_number within each block
    const blockOrderMap = new Map<string, number>()
    if (project.blocks) {
      project.blocks.forEach((block, index) => {
        blockOrderMap.set(block.id, index)
      })
    }
    // "Other" (no block) goes last
    const otherOrder = (project.blocks?.length ?? 0)

    const sortedPlotsToExport = [...plotsToExport].sort((a, b) => {
      const orderA = a.block_id ? (blockOrderMap.get(a.block_id) ?? otherOrder) : otherOrder
      const orderB = b.block_id ? (blockOrderMap.get(b.block_id) ?? otherOrder) : otherOrder
      if (orderA !== orderB) return orderA - orderB
      // Within same block, sort by plot_number numerically (fallback to string)
      const numA = parseInt(a.plot_number) || 0
      const numB = parseInt(b.plot_number) || 0
      if (numA !== numB) return numA - numB
      return a.plot_number.localeCompare(b.plot_number)
    })

    await exportFilteredResults(sortedPlotsToExport, project, blockNameMap, quotationHoldInfoMap, selectedFields)
  }, [project, blockNameMap, quotationHoldInfoMap, applyInventoryFilters])

  /**
   * Download sample import template file
   * Only available for organization role users
   */
  const handleDownloadSampleTemplate = useCallback(() => {
    downloadSampleTemplate()
  }, [])

  /**
   * Import units from Excel file
   * Only available for organization role users
   */
  const handleImportUnits = useCallback(async () => {
    if (!project || !profile) {
      await Swal.fire({
        title: 'Error',
        text: 'Project information or user profile is not available.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    // Show info about template download
    const templateInfo = await Swal.fire({
      title: 'Import Units',
      html: `
        <div style="text-align: left;">
          <p style="margin-bottom: 10px;"><strong>Before importing:</strong></p>
          <ul style="margin-left: 20px; margin-bottom: 15px;">
            <li>Download the sample template to see the required format</li>
            <li>Fill in your unit data following the template structure</li>
            <li>Ensure all required fields are filled (Unit Number, Status, Block, Price)</li>
            <li>For Hold/Strong Hold status, include Hold By and Hold Till</li>
          </ul>
          <p style="margin-top: 15px;"><strong>Required columns:</strong></p>
          <p style="font-size: 12px; color: #666;">Unit Number, Block, Status, Price (Numeric), Unit Location, Unit Description, Plot Size (sqft only), Width, Length, Dimension Unit (FT Only), Sold To, Sold By, Hold By, Hold Till</p>
          <p style="font-size: 11px; color: #999; margin-top: 8px; font-style: italic;"><strong>Note:</strong> Grid Row and Grid Column are optional - they will be automatically assigned if left blank or omitted.</p>
          <p style="font-size: 11px; color: #e74c3c; margin-top: 8px; font-weight: bold;"><strong>Important:</strong> Plot Size must be in sqft format (e.g., "1200 sqft"). Dimension Unit must be "FT" (feet) only. Width × Length (in feet) must equal Plot Size (in sqft).</p>
        </div>
      `,
      icon: 'info',
      showCancelButton: true,
      confirmButtonText: 'Continue Import',
      cancelButtonText: 'Download Template First',
      confirmButtonColor: 'var(--color-primary)',
      cancelButtonColor: 'var(--color-neutral-400)'
    })

    if (templateInfo.isDismissed && templateInfo.dismiss === Swal.DismissReason.cancel) {
      // User clicked "Download Template First"
      handleDownloadSampleTemplate()
      return
    }

    if (!templateInfo.isConfirmed) {
      return
    }

    // Create file input element
    const fileInput = document.createElement('input')
    fileInput.type = 'file'
    fileInput.accept = '.xlsx,.xls,.csv'
    fileInput.style.display = 'none'

    fileInput.onchange = async (e: Event) => {
      const target = e.target as HTMLInputElement
      const file = target.files?.[0]
      if (!file) return

      try {
        // Show loading indicator
        Swal.fire({
          title: 'Processing File...',
          text: 'Please wait while we parse and validate your file.',
          allowOutsideClick: false,
          allowEscapeKey: false,
          showConfirmButton: false,
          didOpen: () => {
            Swal.showLoading()
          }
        })

        // Read file
        const arrayBuffer = await file.arrayBuffer()
        const workbook = XLSX.read(arrayBuffer, { type: 'array' })
        const firstSheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[firstSheetName]
        const rawData = XLSX.utils.sheet_to_json(worksheet, { raw: false }) as Array<Record<string, unknown>>

        // Filter out completely empty rows (rows with no data in any column)
        const filteredData = rawData.filter(row => {
          // Check if row has any non-empty values
          return Object.values(row).some(value => {
            const strValue = String(value || '').trim()
            return strValue !== '' && strValue !== '—' && strValue !== 'undefined' && strValue !== 'null'
          })
        })

        if (filteredData.length === 0) {
          await Swal.close()
          await Swal.fire({
            title: 'Empty File',
            text: 'The Excel file contains no data rows.',
            icon: 'error',
            confirmButtonText: 'OK'
          })
          return
        }

        // Close loading modal
        await Swal.close()

        // Validate and parse data
        const validationResult = await validateImportData(filteredData, project, profile!)

        if (!validationResult.isValid) {
          // Show detailed error modal
          const errorMessages = validationResult.errors.map((err, idx) => `${idx + 1}. ${err}`).join('\n')
          await Swal.fire({
            title: 'Validation Failed',
            html: `
              <div style="text-align: left; max-height: 400px; overflow-y: auto;">
                <p style="margin-bottom: 10px; font-weight: bold;">The import file contains errors. Please fix them and try again:</p>
                <pre style="white-space: pre-wrap; font-size: 12px; background: #f5f5f5; padding: 10px; border-radius: 4px;">${errorMessages}</pre>
              </div>
            `,
            icon: 'error',
            confirmButtonText: 'OK',
            width: '600px'
          })
          return
        }

        // Show confirmation modal
        const confirmResult = await Swal.fire({
          title: 'Confirm Import',
          html: `
            <div style="text-align: left;">
              <p><strong>Ready to import:</strong></p>
              <ul style="margin-left: 20px; margin-top: 10px;">
                <li>Total units: <strong>${validationResult.validRows.length}</strong></li>
                ${validationResult.blocksToCreate.length > 0 ? `<li>Blocks to create: <strong>${validationResult.blocksToCreate.length}</strong></li>` : ''}
              </ul>
              <p style="margin-top: 15px;">Do you want to proceed?</p>
            </div>
          `,
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'Yes, Import',
          cancelButtonText: 'Cancel',
          confirmButtonColor: 'var(--color-primary)',
          cancelButtonColor: 'var(--color-neutral-400)'
        })

        if (!confirmResult.isConfirmed) {
          return
        }

        // Execute import
        const importResult = await executeImport(validationResult, project, profile, fetchProject)

        // Check for remaining units after successful import
        if (importResult.success || importResult.successCount > 0) {
          // Fetch fresh project data to get accurate plot count
          const freshProject = await ProjectService.getProject(project.id, profile)
          const totalPlotsAfterImport = freshProject.plots?.length || 0
          const remaining = project.number_of_plots - totalPlotsAfterImport

          if (remaining > 0) {
            // Update project state with fresh data
            setProject(freshProject)

            // Redirect to Edit Project page for distribution
            await Swal.fire({
              title: 'Action Required',
              text: `Import successful, but there are ${remaining} unassigned units. Please assign these units to sections on the Edit Project page.`,
              icon: 'warning',
              confirmButtonText: 'Go to Edit Page',
              allowOutsideClick: false
            })
            navigate(`/projects/${project.id}/edit`)
          } else if (importResult.success) {
            // No remaining units and import was successful - show success message
            await Swal.fire({
              title: 'Import Successful!',
              text: `Successfully imported ${importResult.successCount} unit(s).`,
              icon: 'success',
              confirmButtonText: 'OK'
            })
          }
        }

      } catch (error) {
        console.error('Import failed:', error)
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
        await Swal.close()
        await Swal.fire({
          title: 'Import Failed',
          text: `Failed to import units: ${errorMessage}. Please try again.`,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      } finally {
        // Clean up file input
        document.body.removeChild(fileInput)
      }
    }

    document.body.appendChild(fileInput)
    fileInput.click()
  }, [project, profile, fetchProject, handleDownloadSampleTemplate, navigate])

  /**
   * Handle confirmation from UnitDistributionModal
   */
  const handleDistributionConfirm = useCallback(async (
    blockUpdates: Record<string, number>,
    newBlocks: Array<{ name: string; number_of_plots: number; grid_rows: number; grid_cols: number }>
  ) => {
    if (!project || !profile) return

    try {
      // Validate that no blocks have 0 units
      const invalidUpdates = Object.values(blockUpdates).some(count => count < 1)
      const invalidNewBlocks = newBlocks.some(b => b.number_of_plots < 1)

      if (invalidUpdates || invalidNewBlocks) {
        await Swal.fire({
          title: 'Invalid Configuration',
          text: 'All sections must have at least 1 unit.',
          icon: 'warning',
          confirmButtonText: 'OK'
        })
        return
      }

      // Show loading
      await Swal.fire({
        title: 'Applying Changes...',
        text: 'Please wait while we update your blocks.',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // Update existing blocks
      const updatePromises = Object.entries(blockUpdates).map(async ([blockId, newCount]) => {
        const block = project.blocks?.find(b => b.id === blockId)
        if (!block || block.number_of_plots === newCount) return

        const newGrid = calculateGridDimensions(newCount)
        await ProjectService.updateBlock(blockId, {
          number_of_plots: newCount,
          grid_rows: newGrid.rows,
          grid_cols: newGrid.cols
        }, profile)
      })

      // Create new blocks
      const createPromises = newBlocks.map(async (blockData) => {
        await ProjectService.createBlock(project.id, blockData, profile)
      })

      await Promise.all([...updatePromises, ...createPromises])

      await fetchProject()

      setShowDistributionModal(false)

      await Swal.fire({
        title: 'Success!',
        text: 'Units have been distributed successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })
    } catch (error) {
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to distribute units',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }, [project, profile, fetchProject])


  const getPlotTooltip = useCallback((plot: Plot | null): string => {
    if (!plot) return ''
    const statusSuffix = plot.status === 'empty' ? 'available' : plot.status
    const permKey = `view_tooltip_${statusSuffix}` as OrganizationPermission
    if (!hasPermission(permKey)) return ''
    return getPlotTooltipContent(plot, quotationHoldInfoMap)
  }, [hasPermission, quotationHoldInfoMap])

  const isPlotEditable = useCallback((plot: Plot | null): boolean => {
    if (!plot) return true
    const statusSuffix = plot.status === 'empty' ? 'available' : plot.status
    const permKey = `edit_unit_${statusSuffix}` as OrganizationPermission
    return hasPermission(permKey)
  }, [hasPermission])


  const statusSummary = useMemo(() => {
    const summary = {
      empty: 0,
      available: 0,
      hold: 0,
      strong_hold: 0,
      sold: 0,
      registry: 0,
      resell: 0
    }

    statusSummaryPlots.forEach(plot => {
      if (plot.status === 'available') summary.available++
      else if (plot.status === 'hold') summary.hold++
      else if (plot.status === 'strong_hold') summary.strong_hold++
      else if (plot.status === 'sold') summary.sold++
      else if (plot.status === 'registry') summary.registry++
      else if (plot.status === 'resell') summary.resell++
    })

    const actualPlotsCount = statusSummaryPlots.length
    summary.empty = Math.max(0, totalSlotsForView - actualPlotsCount)

    return summary
  }, [statusSummaryPlots, totalSlotsForView])

  const inventoryStatusOptions = INVENTORY_STATUS_KEYS.map(status => STATUS_LABELS[status])

  const activeInventoryStatusFilter = useMemo<InventoryStatusKey | null>(() => {
    if (inventoryFilterState.statusOperator !== 'include') {
      return null
    }
    if (inventoryFilterState.statuses.length !== 1) {
      return null
    }
    const normalized = inventoryFilterState.statuses[0].toLowerCase().replace(/\s+/g, '_')
    if (INVENTORY_STATUS_KEYS.includes(normalized as InventoryStatusKey)) {
      return normalized as InventoryStatusKey
    }
    return statusLabelKeyMap.get(normalized) ?? null
  }, [inventoryFilterState.statusOperator, inventoryFilterState.statuses, statusLabelKeyMap])

  const handleInventoryStatusCardClick = (status: InventoryStatusKey) => {
    const nextStatus = activeInventoryStatusFilter === status ? null : status
    const nextLabel = nextStatus ? STATUS_LABELS[nextStatus] : 'all'

    setInventoryFilters(prev => {
      const existingFilters = prev?.fieldFilters ?? []
      const updatedFilters = existingFilters.map(filter => {
        if (filter.field === 'status') {
          const value = nextStatus ? [STATUS_LABELS[nextStatus]] : []
          return {
            ...filter,
            value,
            active: value.length > 0
          }
        }
        return filter
      })

      const hasStatusFilter = updatedFilters.some(filter => filter.field === 'status')
      if (!hasStatusFilter && nextStatus) {
        updatedFilters.push({
          id: 'plot_status',
          field: 'status',
          label: 'Unit Status',
          type: 'multiselect',
          operator: 'include',
          value: [STATUS_LABELS[nextStatus]],
          options: inventoryStatusOptions,
          active: true
        })
      }

      if (existingFilters.length === 0 && !nextStatus) {
        return null
      }

      return { fieldFilters: updatedFilters }
    })

    filterPanelRef.current?.syncInventoryStatusFilter(nextLabel)
  }


  /** Set of plot ids that pass current filters; used to show/hide plot in slot. */
  const filteredPlotIdSet = useMemo(
    () => new Set(filteredPlots.map(p => p.id)),
    [filteredPlots]
  )

  const doesEmptySlotMatchFilters = useMemo(() => {
    if (activeInventoryFiltersCount === 0) return true;

    const hasStatusFilter = inventoryFilterState.statuses.length > 0;
    const isStatusInclude = inventoryFilterState.statusOperator === 'include';
    const includesEmptyStatus = inventoryFilterState.statuses.some(s => s.toLowerCase() === 'empty');
    
    let statusMatch = true;
    if (hasStatusFilter) {
      if (isStatusInclude) {
        statusMatch = includesEmptyStatus;
      } else {
        statusMatch = !includesEmptyStatus;
      }
    }
    
    const hasOtherFilters = 
      inventoryFilterState.plotSizes.length > 0 ||
      inventoryFilterState.soldBy.length > 0 ||
      inventoryFilterState.soldTo.length > 0 ||
      inventoryFilterState.holdBy.length > 0 ||
      !!inventoryFilterState.description;

    return statusMatch && !hasOtherFilters;
  }, [activeInventoryFiltersCount, inventoryFilterState]);

  const gridCells = useMemo(() => {
    if (hasPermission('view_only_added_units')) {
      const sortedAddedPlots = [...matchedAddedPlots].sort((a, b) => {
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
        return a.plot_number.localeCompare(b.plot_number)
      })

      return sortedAddedPlots.map((plot, i) => {
        const gridRow = Math.floor(i / gridCols)
        const gridCol = i % gridCols
        return {
          key: `${gridRow}-${gridCol}`,
          gridRow,
          gridCol,
          plot,
          isEmpty: false,
          statusColors: PLOT_STATUS_COLORS[plot.status] || null,
          isEditable: isPlotEditable(plot),
          tooltipContent: getPlotTooltip(plot),
          matchesFilter: true
        }
      })
    }

    const allCells = Array.from({ length: totalSlotsForView }, (_, i) => {
      const gridRow = Math.floor(i / gridCols)
      const gridCol = i % gridCols
      const plot = plotByPosition.get(`${gridRow},${gridCol}`) ?? null
      const showPlot = plot !== null && filteredPlotIdSet.has(plot.id)
      
      let matchesFilter = false;
      if (activeInventoryFiltersCount === 0) {
        matchesFilter = true;
      } else if (plot) {
        matchesFilter = showPlot;
      } else {
        matchesFilter = doesEmptySlotMatchFilters;
      }

      return {
        key: `${gridRow}-${gridCol}`,
        gridRow,
        gridCol,
        plot: showPlot && plot ? plot : null,
        isEmpty: !showPlot,
        statusColors: showPlot && plot ? PLOT_STATUS_COLORS[plot.status] : null,
        isEditable: plot ? isPlotEditable(plot) : true,
        tooltipContent: showPlot && plot ? getPlotTooltip(plot) : 'Empty slot • Click to add unit',
        matchesFilter
      }
    });

    if (activeInventoryFiltersCount > 0) {
      return allCells.filter(cell => cell.matchesFilter);
    }
    return allCells;
  }, [
    hasPermission,
    matchedAddedPlots,
    activeInventoryFiltersCount,
    totalSlotsForView,
    gridCols,
    plotByPosition,
    filteredPlotIdSet,
    doesEmptySlotMatchFilters,
    isPlotEditable,
    getPlotTooltip
  ])

  const pieChartSegments = useMemo(() => {
    const primarySegments = (['empty', 'available', 'sold', 'hold', 'strong_hold', 'registry', 'resell'] as const).map((status) => ({
      key: status,
      label: STATUS_LABELS[status],
      value: statusSummary[status] || 0,
      color: STATUS_COLOR_TOKENS[status]
    }))

    return primarySegments.filter(segment => segment.value > 0 && isStatusAllowed(segment.key))
  }, [statusSummary, isStatusAllowed])

  const pieChartFooter = inventoryViewMode === 'grid'
    ? 'Current block snapshot'
    : 'All blocks combined'

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="mb-8">
            <div className="h-24 bg-neutral-200 rounded-lg"></div>
          </div>
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-96"></div>
        </div>
      </div>
    )
  }

  if (!profileLoading && !loading && !hasTableView && !hasGridView) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to view this project details page.</p>
        </div>
      </div>
    )
  }

  if (error && !project) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-error-light border border-error-light rounded-lg p-4">
          <div className="flex items-center">
            <i className="fas fa-exclamation-triangle text-error mr-3"></i>
            <div>
              <h3 className="text-error-dark font-semibold">Error Loading Project</h3>
              <p className="text-error">{error}</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-error-light border border-error-light rounded-lg p-4">
          <div className="flex items-center">
            <i className="fas fa-exclamation-triangle text-error mr-3"></i>
            <div>
              <h3 className="text-error-dark font-semibold">Project Not Found</h3>
              <p className="text-error">The project you're looking for doesn't exist.</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className={`flex gap-6 ${project && showInventoryFilters ? 'flex-col lg:flex-row' : 'flex-col'}`}>
        {project && showInventoryFilters && (
          <div className="w-full lg:w-80 flex-shrink-0">
            <ZohoStyleFilterPanel
              ref={filterPanelRef}
              entityType="inventory"
              userRole={profile?.role || 'agent'}
              userId={profile?.id || ''}
              organizationId={profile?.organization_id || undefined}
              projectId={project.id}
              onApplyFilters={handleApplyInventoryFilters}
              onClearFilters={handleClearInventoryFilters}
              activeFilterCount={activeInventoryFiltersCount}
              onClose={() => setShowInventoryFilters(false)}
              inventoryScope={inventoryViewMode}
              onInventoryScopeChange={handleInventoryViewModeChange}
            />
          </div>
        )}

        <div className="flex-1">

          <div className="mb-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => navigate(backNavigationUrl, { state: { fromProjectDetail: true } })}
                  className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                  title="Back to Projects"
                >
                  <i className="fas fa-arrow-left text-xl"></i>
                </button>
                <div className={`w-12 h-12 ${project.logo_url ? 'bg-white shadow-sm' : 'bg-primary'} rounded-xl flex items-center justify-center mr-4 shadow-lg overflow-hidden border border-neutral-100`}>
                  {project.logo_url ? (
                    <img src={project.logo_url} alt={project.name} className="w-full h-full object-contain" />
                  ) : (
                    <i className="fas fa-warehouse text-white text-xl"></i>
                  )}
                </div>
                <div>
                  {availableProjects.length > 1 ? (
                    <div className="relative inline-block text-left mb-2">
                      <select
                        value={id}
                        onChange={(e) => {
                          const newId = e.target.value
                          const organizationId = searchParams.get('organization')
                          if (profile?.role === 'administrator' && organizationId) {
                            navigate(`/projects/${newId}?organization=${organizationId}`)
                          } else {
                            navigate(`/projects/${newId}`)
                          }
                        }}
                        className="text-4xl font-bold text-neutral-800 bg-transparent border-b-2 border-neutral-300 focus:border-primary focus:outline-none pr-8 py-1 cursor-pointer font-sans appearance-none select-none"
                        style={{
                          backgroundImage: `url("data:image/svg+xml;utf8,<svg fill='%23666666' height='24' viewBox='0 0 24 24' width='24' xmlns='http://www.w3.org/2000/svg'><path d='M7 10l5 5 5-5z'/><path d='M0 0h24v24H0z' fill='none'/></svg>")`,
                          backgroundRepeat: 'no-repeat',
                          backgroundPosition: 'right center',
                          backgroundSize: '24px',
                        }}
                      >
                        {availableProjects.map((p) => (
                          <option key={p.id} value={p.id} className="text-base text-neutral-800 bg-background-secondary font-sans font-semibold">
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <h1 className="text-4xl font-bold text-neutral-800 mb-2 break-words line-clamp-1">{project.name}</h1>
                  )}
                  <p
                    className="text-neutral-600 text-lg break-words line-clamp-2 max-w-3xl"
                    title={project.address}
                  >
                    {project.address}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {showInventoryViewToggle && (
                  <div className="inline-flex rounded-lg border border-neutral-200 bg-white shadow-sm overflow-hidden">
                    <button
                      type="button"
                      className={`px-4 py-2 text-sm font-semibold transition-colors duration-200 ${inventoryViewMode === 'grid'
                        ? 'bg-primary text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                        }`}
                      onClick={() => setInventoryViewMode('grid')}
                    >
                      <i className="fas fa-border-all mr-2"></i>
                      Grid View
                    </button>
                    <button
                      type="button"
                      className={`px-4 py-2 text-sm font-semibold transition-colors duration-200 ${inventoryViewMode === 'list'
                        ? 'bg-primary text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                        }`}
                      onClick={() => setInventoryViewMode('list')}
                    >
                      <i className="fas fa-table-list mr-2"></i>
                      All Units
                    </button>
                  </div>
                )}
                {hasPermission('can_export_units') && project?.plots && project.plots.length > 0 && (
                  <button
                    type="button"
                    onClick={handleOpenExportModal}
                    className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-success text-white hover:bg-success-dark shadow-sm cursor-pointer"
                    title={activeInventoryFiltersCount > 0 ? "Export filtered data to Excel" : "Export all data to Excel"}
                  >
                    <i className="fas fa-file-excel mr-2"></i>
                    Export Units
                  </button>
                )}
                <button
                  type="button"
                  data-filter-toggle="true"
                  disabled={!project}
                  onClick={() => {
                    if (!project) return
                    setShowInventoryFilters(prev => !prev)
                  }}
                  className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary/5 shadow-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  {activeInventoryFiltersCount > 0 ? 'Filters Applied' : showInventoryFilters ? 'Hide Filters' : 'Show Filters'}
                  {activeInventoryFiltersCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-0.5 rounded-full font-bold">
                      {activeInventoryFiltersCount}
                    </span>
                  )}
                </button>
                {hasPermission('can_add_projects') && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadSampleTemplate}
                      className="px-3 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors duration-200 cursor-pointer flex items-center gap-2 border border-neutral-300"
                      title="Download Sample Template"
                    >
                      <i className="fas fa-download"></i>
                      <span className="hidden sm:inline">Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleImportUnits}
                      className="px-4 py-2 bg-info text-white rounded-lg hover:bg-info-dark transition-colors duration-200 cursor-pointer flex items-center gap-2 shadow-lg"
                      title="Import Units from Excel"
                    >
                      <i className="fas fa-file-import"></i>
                      <span>Import Units</span>
                    </button>
                  </div>
                )}
                {hasPermission('can_edit_projects') && (
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${id}/edit`)}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer flex items-center gap-2 shadow-lg"
                    title="Edit Project"
                  >
                    <i className="fas fa-edit"></i>
                    <span>Edit Project</span>
                  </button>
                )}
              </div>
            </div>
          </div>


          {project && project.plots && project.plots.length > 0 && (
            <div className="mb-6">
              <PlotDistributionIndicator
                plots={project.plots}
                blocks={project.blocks || []}
                totalUnits={project.number_of_plots}
                showWarning={true}
              />
            </div>
          )}


          {hasBlocks && inventoryViewMode === 'grid' && (
            <BlockTabs
              blocks={project.blocks || []}
              selectedBlockId={selectedBlockId}
              onSelectBlock={setSelectedBlockId}
              isDisabled={isBlockInteractionDisabled}
              plots={project.plots || []}
              hasBlocks={hasBlocks}
            />
          )}


          {activeInventoryFiltersCount > 0 && (
            <div className="bg-primary-100 border-l-8 border-primary shadow-lg rounded-lg p-4 mb-6 ring-2 ring-primary/20 hover:ring-primary/40 transition-all duration-300">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3 shadow-md animate-pulse">
                    <i className="fas fa-filter text-white text-base"></i>
                  </div>
                  <div>
                    <span className="text-primary font-bold text-base block mb-1">
                      Filters Active: {activeInventoryFiltersLabel}
                    </span>
                    <span className="text-primary font-semibold text-sm">
                      Showing {filteredPlots.length} of {totalSlotsForView} units (30 Days)
                    </span>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  {hasPermission('can_export_units') && (
                    <button
                      type="button"
                      onClick={handleOpenExportModal}
                      className="text-sm text-info hover:text-info-dark font-medium transition-colors duration-200 cursor-pointer bg-info-light px-3 py-1.5 rounded-md hover:bg-info/10"
                    >
                      <i className="fas fa-file-excel mr-1"></i>
                      Export to Excel
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-sm text-info hover:text-info-dark font-medium transition-colors duration-200 cursor-pointer"
                    onClick={() => setShowInventoryFilters(true)}
                  >
                    <i className="fas fa-sliders-h mr-1"></i>
                    Adjust Filters
                  </button>
                  <button
                    type="button"
                    className="text-sm text-error hover:text-error-dark font-semibold transition-colors duration-200 cursor-pointer bg-error-light px-3 py-1.5 rounded-md hover:bg-error/10"
                    onClick={handleClearInventoryFilters}
                  >
                    <i className="fas fa-times mr-1"></i>
                    Clear Filters
                  </button>
                </div>
              </div>
            </div>
          )}


          <InventoryStatistics
            statusSummary={statusSummary}
            onCardClick={handleInventoryStatusCardClick}
            activeStatus={activeInventoryStatusFilter}
            isStatusAllowed={isStatusAllowed}
          />

          {inventoryViewMode === 'grid' ? (
            activeInventoryFiltersCount > 0 && gridCells.length === 0 ? (
              <div className="bg-background-secondary border border-neutral-200 rounded-2xl shadow-lg p-12 flex flex-col items-center justify-center text-center h-96">
                <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                  <i className="fas fa-filter text-neutral-400 text-2xl"></i>
                </div>
                <h3 className="text-lg font-semibold text-neutral-900 mb-2">No units found</h3>
                <p className="text-neutral-600 max-w-sm">
                  No units match the currently active filters. Try adjusting or clearing your filters to see results.
                </p>
                <button
                  onClick={handleClearInventoryFilters}
                  className="mt-6 px-4 py-2 bg-white border border-neutral-300 shadow-sm text-neutral-700 font-medium rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="bg-background-secondary border border-neutral-200 rounded-2xl shadow-lg p-6 flex flex-col items-center justify-center">
                  <UnitStatusPieChart
                    segments={pieChartSegments}
                    footerNote={pieChartFooter}
                    showLegend={false}
                  />
                  <div className="mt-4 w-full space-y-2">
                    {pieChartSegments.map(segment => (
                      <div key={segment.key} className="flex items-center justify-between text-sm text-neutral-700">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full inline-block border border-neutral-200"
                            style={{ backgroundColor: segment.color }}
                          ></span>
                          <span className="font-medium">{segment.label}</span>
                        </div>
                        <span className="font-semibold text-neutral-900">{segment.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="lg:col-span-2 p-4 flex justify-center">
                  <div
                    ref={gridContainerRef}
                    className="overflow-auto"
                    style={{
                      maxHeight: 'calc(100vh - 400px)'
                    }}
                  >
                    <div
                      className="grid"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${gridCols}, 48px)`,
                        gap: '2px',
                        width: 'fit-content'
                      }}
                    >
                      {gridCells.map(cell => (
                        <div
                          key={cell.key}
                          style={{ gridRow: cell.gridRow + 1, gridColumn: cell.gridCol + 1 }}
                        >
                          <PlotBox
                            isEmpty={cell.isEmpty}
                            plot={cell.plot}
                            statusColors={cell.statusColors}
                            isEditable={cell.isEditable}
                            onClick={() => handlePlotClick(cell.gridRow, cell.gridCol, cell.plot)}
                            tooltipContent={cell.tooltipContent}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )
          ) : (
            <>
              <div className="mb-6 bg-background-secondary border border-neutral-200 rounded-2xl shadow-lg p-6">
                <UnitStatusPieChart
                  segments={pieChartSegments}
                  footerNote={pieChartFooter}
                  showLegend
                />
              </div>
              <InventoryListView
                plots={filteredPlots}
                onSelectPlot={handlePlotRowClick}
                onSelectEmptySlot={handleEmptySlotSelection}
                blockNameMap={blockNameMap}
                blocks={project.blocks}
                getPlotTooltipContent={getPlotTooltip}
                isPlotEditable={isPlotEditable}
                userRole={profile?.role}
              />
            </>
          )}
        </div>
      </div>


      {showPlotModal && selectedPlot && project && (
        <PlotDetailsModal
          isOpen={showPlotModal}
          onClose={() => {
            setShowPlotModal(false)
            setSelectedPlot(null)
          }}
          onSave={handlePlotSaved}
          projectId={project.id}
          plot={selectedPlot.plot}
          gridRow={selectedPlot.gridRow}
          gridCol={selectedPlot.gridCol}
          blockId={
            // If project has no blocks, never use effectiveBlockId
            !hasBlocks
              ? (selectedPlot.blockId ?? selectedPlot.plot?.block_id ?? undefined)
              : (selectedPlot.blockId ?? selectedPlot.plot?.block_id ?? effectiveBlockId ?? undefined)
          }
        />
      )}
      {showTimelineModal && timelinePlot && (
        <UnitTimelineModal
          isOpen={showTimelineModal}
          onClose={() => {
            setShowTimelineModal(false)
            setTimelinePlot(null)
          }}
          plotId={timelinePlot.id}
          plotNumber={timelinePlot.plot_number || undefined}
          unitTitle={timelinePlot.plot_number || undefined}
          plotStatus={timelinePlot.status}
        />
      )}




      {showDistributionModal && project && (
        <UnitDistributionModal
          isOpen={showDistributionModal}
          onClose={() => setShowDistributionModal(false)}
          onConfirm={handleDistributionConfirm}
          projectTotal={project.number_of_plots}
          existingBlocks={project.blocks || []}
          initialBlockCounts={{}}
          initialNewBlocks={[]}
        />
      )}
      {/* Field selection modal for export */}
      <InventoryExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handleExportFilteredResults}
        blocks={project?.blocks || []}
      />
    </div>
  )
}
