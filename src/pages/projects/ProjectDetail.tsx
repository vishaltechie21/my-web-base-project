import { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { ProjectService } from '../../services/projectService'
import type { ProjectWithPlots, Plot, Block } from '../../types/project'
import PlotDetailsModal from '../../components/PlotDetailsModal'
import ZohoStyleFilterPanel, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import PlotDistributionIndicator from '../../components/PlotDistributionIndicator'
import Swal from 'sweetalert2'
import { supabase } from '../../../supabase/lib/supabase'
import { formatDatePreserveInput } from '../../utils/dateFormat'
import UnitStatusPieChart from '../../components/UnitStatusPieChart'
import * as XLSX from 'xlsx'

type InventoryFilterState = {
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
  assignmentStatus: string[]
  assignmentStatusOperator: 'include' | 'exclude'
  description: string
}

// Plot status colors mapping
const PLOT_STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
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
  }
}

const STATUS_COLOR_TOKENS: Record<string, string> = {
  available: 'var(--color-success)',
  sold: 'var(--color-error)',
  hold: 'var(--color-warning)',
  strong_hold: 'var(--color-chart-purple)',
  empty: 'var(--color-gray-200)'
}

const PLOT_BOX_SIZE_PX = 48
const GRID_GAP_PX = 12

// Status labels for display
const STATUS_LABELS: Record<string, string> = {
  empty: 'Empty',
  available: 'Available',
  sold: 'Sold',
  hold: 'Hold',
  strong_hold: 'Strong Hold'
}

const BLOCK_COLOR_FALLBACK = {
  border: 'border-neutral-300',
  bg: 'bg-neutral-50',
  dot: 'bg-neutral-400',
  name: 'Units'
}

type InventoryBlockSection = {
  blockId: string
  blockName: string
  color: { border: string; bg: string; dot: string; dotOpacity?: string; name: string }
  columns: number
  rows: number
  cells: Array<{ plot: Plot | null }>
  totalSlots: number
  actualUnits: number
}

type QuotationHoldMetadata = {
  expiry_date?: string
  selected_unit_ids?: string[]
  units_on_hold?: Array<{
    id: string
    plot_number?: string
    status?: string
    hold_by?: string
  }>
}

export default function ProjectDetail() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const { data: profile, loading: profileLoading } = useProfile()
  const [project, setProject] = useState<ProjectWithPlots | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedPlot, setSelectedPlot] = useState<{
    plot: Plot | null
    gridRow: number
    gridCol: number
    blockId?: string | null
  } | null>(null)
  const [showPlotModal, setShowPlotModal] = useState(false)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [inventoryFilters, setInventoryFilters] = useState<ZohoFilterData | null>(null)
  const [showInventoryFilters, setShowInventoryFilters] = useState(false)
  const [inventoryViewMode, setInventoryViewMode] = useState<'grid' | 'list'>('grid')
  const gridContainerRef = useRef<HTMLDivElement>(null)
  const [quotationHoldInfoMap, setQuotationHoldInfoMap] = useState<Record<string, { holdTill?: string; holdDate?: string }>>({})

  // Get blocks and determine if project has blocks
  const blockCount = project?.blocks?.length ?? 0
  const hasBlocks = blockCount > 0
  const showInventoryViewToggle = blockCount > 1

  // Calculate plot distribution for conditional filter display
  const plotDistribution = useMemo(() => {
    if (!project?.plots) {
      return { unassignedCount: 0, blockAssignedCount: 0 }
    }
    const unassignedCount = project.plots.filter(p => p.block_id === null || p.block_id === '').length
    const blockAssignedCount = project.plots.filter(p => p.block_id !== null && p.block_id !== '').length
    return { unassignedCount, blockAssignedCount }
  }, [project?.plots])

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
    let assignmentStatusOperator: 'include' | 'exclude' = 'include'
    const assignmentStatus: string[] = []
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

      if (filter.field === 'assignment_status' && Array.isArray(filter.value)) {
        assignmentStatusOperator = filter.operator
        assignmentStatus.push(...(filter.value as string[]))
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
      assignmentStatus,
      assignmentStatusOperator,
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

  // Set default selected block on project load
  useEffect(() => {
    if (hasBlocks && !selectedBlockId && project && project.blocks.length > 0) {
      setSelectedBlockId(project.blocks[0].id)
    } else if (!hasBlocks && project && project.plots && project.plots.some(p => p.block_id === null)) {
      // If no blocks but has "Other" units, select "Other"
      setSelectedBlockId('other')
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
    // Check this FIRST, before checking hasBlocks, so it works even when hasBlocks = false
    if (effectiveBlockId === 'other') {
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

  // Collect plots for current context (block vs legacy)
  const blockScopedPlots = useMemo(() => {
    if (!project) return []
    if (hasBlocks || project.plots.some(p => p.block_id === null)) {
      if (inventoryViewMode === 'list') {
        return project.plots
      }
      if (effectiveBlockId === 'other') {
        // Return plots with block_id = null for "Other" block
        return project.plots.filter(plot => plot.block_id === null)
      }
      if (effectiveBlockId) {
        return project.plots.filter(plot => plot.block_id === effectiveBlockId)
      }
      return []
    }
    return project.plots
  }, [project, hasBlocks, effectiveBlockId, inventoryViewMode])

  const filteredPlots = useMemo(() => {
    let plots = blockScopedPlots

    if (hasBlocks && inventoryFilterState.excludeBlocks.length > 0) {
      plots = plots.filter(plot => !inventoryFilterState.excludeBlocks.includes(plot.block_id || ''))
    }

    if (inventoryFilterState.statuses.length > 0) {
      const normalizedStatuses = inventoryFilterState.statuses.map(status =>
        status.toLowerCase().replace(/\s+/g, '_')
      )

      plots = plots.filter(plot => {
        const match = normalizedStatuses.includes(plot.status)
        return inventoryFilterState.statusOperator === 'exclude' ? !match : match
      })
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
        const value = plot.hold_by || ''
        const match = inventoryFilterState.holdBy.includes(value)
        return inventoryFilterState.holdByOperator === 'exclude' ? !match : match
      })
    }

    // Filter by assignment status (unassigned vs block-assigned)
    if (inventoryFilterState.assignmentStatus.length > 0) {
      plots = plots.filter(plot => {
        const isUnassigned = plot.block_id === null || plot.block_id === ''
        const isBlockAssigned = plot.block_id !== null && plot.block_id !== ''
        
        let match = false
        if (inventoryFilterState.assignmentStatus.includes('Other') && isUnassigned) {
          match = true
        }
        if (inventoryFilterState.assignmentStatus.includes('Block-Assigned') && isBlockAssigned) {
          match = true
        }
        
        return inventoryFilterState.assignmentStatusOperator === 'exclude' ? !match : match
      })
    }

    // Filter by description (case-insensitive partial match)
    if (inventoryFilterState.description) {
      const searchTerm = inventoryFilterState.description.toLowerCase()
      plots = plots.filter(plot => {
        const plotDescription = (plot.unit_description || '').toLowerCase()
        return plotDescription.includes(searchTerm)
      })
    }

    return plots
  }, [blockScopedPlots, hasBlocks, inventoryFilterState])

  const isBlockFilterLocked = inventoryFilterState.includeBlocks.length > 0
  const isBlockInteractionDisabled = isBlockFilterLocked || inventoryViewMode === 'list'

  // Optimization: Memoize plot positions map for faster lookups
  const plotsByPosition = useMemo(() => {
    const map = new Map<string, Plot>()
    filteredPlots.forEach(plot => {
      map.set(`${plot.grid_row}-${plot.grid_col}`, plot)
    })
    return map
  }, [filteredPlots])

  // Optimized getPlotAtPosition using memoized map
  const getPlotAtPositionOptimized = useMemo(() => {
    return (gridRow: number, gridCol: number): Plot | null => {
      return plotsByPosition.get(`${gridRow}-${gridCol}`) || null
    }
  }, [plotsByPosition])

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
      fetchProject()
    }
  }, [id, profile, profileLoading, fetchProject])

  // Helper function to get back navigation URL with organization parameter preserved
  const getBackNavigationUrl = useCallback(() => {
    // Check if organization param exists in current URL
    const organizationParam = searchParams.get('organization')
    
    // If we're an administrator and have organization param, preserve it
    if (profile?.role === 'administrator') {
      if (organizationParam) {
        return `/projects?organization=${organizationParam}`
      }
      // Fallback: use project's organization_id if available
      if (project?.organization_id) {
        return `/projects?organization=${project.organization_id}`
      }
    }
    
    // For non-administrators, just go back to projects
    return '/projects'
  }, [searchParams, profile, project])

  // Listen for quotation expiry events to refresh project data
  useEffect(() => {
    const handleQuotationExpired = () => {
      // Refresh project data when units are released due to quotation expiry
      if (id && profile) {
        void fetchProject()
      }
    }

    window.addEventListener('quotationExpired', handleQuotationExpired)
    return () => {
      window.removeEventListener('quotationExpired', handleQuotationExpired)
    }
  }, [id, profile, fetchProject])

  const releaseExpiredHoldUnits = useCallback(async () => {
    if (!project || !profile) {
      return
    }

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayStr = today.toISOString().slice(0, 10)

    const expiredPlots = project.plots.filter(plot => {
      if (!(plot.status === 'hold' || plot.status === 'strong_hold')) {
        return false
      }
      const holdInfo = quotationHoldInfoMap[plot.id]
      const holdSource = plot.hold_valid_till || holdInfo?.holdTill
      if (!holdSource) {
        return false
      }
      const holdDateStr =
        typeof holdSource === 'string'
          ? holdSource.slice(0, 10)
          : new Date(holdSource).toISOString().slice(0, 10)
      return holdDateStr < todayStr
    })

    if (!expiredPlots.length) {
      return
    }

    try {
      await Promise.all(
        expiredPlots.map(plot =>
          ProjectService.updatePlot(
            plot.id,
            {
              status: 'available',
              hold_by: null,
              hold_valid_till: null
            },
            profile
          )
        )
      )
      fetchProject()
    } catch (err) {
      console.error('Failed to auto-release expired holds:', err)
    }
  }, [project, profile, fetchProject, quotationHoldInfoMap])

  useEffect(() => {
    void releaseExpiredHoldUnits()
  }, [releaseExpiredHoldUnits])

  const handlePlotClick = (gridRow: number, gridCol: number) => {
    if (!project) return
    if (profile?.role === 'administrator') return

    // Find plot at this grid position within filtered context
    const plot =
      filteredPlots.find(p => p.grid_row === gridRow && p.grid_col === gridCol) || null

    // Allow viewing sold plots (for timeline), but they will be read-only in the modal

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
    if (profile?.role === 'administrator') return
    // Allow viewing sold plots (for timeline), but they will be read-only in the modal
    setSelectedPlot({
      plot,
      gridRow: plot.grid_row ?? 0,
      gridCol: plot.grid_col ?? 0,
      blockId: plot.block_id ?? null
    })
    setShowPlotModal(true)
  }

  const handleEmptySlotSelection = (blockId: string | null, gridRow: number, gridCol: number) => {
    if (!project) return
    if (profile?.role === 'administrator') return
    setSelectedPlot({
      plot: null,
      gridRow,
      gridCol,
      blockId
    })
    setShowPlotModal(true)
  }

  const loadQuotationHoldExpiries = useCallback(async () => {
    if (!project?.plots?.length) {
      setQuotationHoldInfoMap({})
      return
    }

    try {
      const relevantPlotIds = new Set(project.plots.map(plot => plot.id))
      const today = new Date()

      const { data, error } = await supabase
        .from('timeline_events')
        .select(`
          id,
          event_date,
          metadata,
          lead_id,
          leads!inner (
            id,
            deal_stage,
            is_deal
          )
        `)
        .eq('title', 'Deal Stage Changed to Quotation')
        .eq('leads.is_deal', true)
        .eq('leads.deal_stage', 'Quotation')

      if (error || !data) {
        console.error('Failed to load quotation hold expiries:', error)
        setQuotationHoldInfoMap({})
        return
      }

      const nextMap: Record<string, { holdTill?: string; holdDate?: string }> = {}

      data.forEach(event => {
        const metadata = (event.metadata ?? null) as QuotationHoldMetadata | null
        const expiryDate = metadata?.expiry_date
        const holdDateString = event.event_date ? event.event_date.slice(0, 10) : undefined

        let holdTillValue: string | undefined
        if (expiryDate) {
          const expiry = new Date(expiryDate)
          if (!Number.isNaN(expiry.getTime()) && expiry >= today) {
            holdTillValue = expiryDate
          }
        }

        const unitsOnHold = metadata?.units_on_hold ?? []

        if (unitsOnHold.length > 0) {
          unitsOnHold.forEach(unit => {
            if (unit.id && relevantPlotIds.has(unit.id)) {
              nextMap[unit.id] = {
                holdTill: holdTillValue,
                holdDate: holdDateString
              }
            }
          })
          return
        }

        if (Array.isArray(metadata?.selected_unit_ids)) {
          metadata.selected_unit_ids.forEach(unitId => {
            if (unitId && relevantPlotIds.has(unitId)) {
              nextMap[unitId] = {
                holdTill: holdTillValue,
                holdDate: holdDateString
              }
            }
          })
        }
      })

      setQuotationHoldInfoMap(nextMap)
    } catch (err) {
      console.error('Unexpected error loading quotation holds:', err)
      setQuotationHoldInfoMap({})
    }
  }, [project])

  useEffect(() => {
    void loadQuotationHoldExpiries()
  }, [loadQuotationHoldExpiries])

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
  }

  /**
   * Export filtered inventory data to Excel format
   * Only available for organization role users
   */
  const handleExportFilteredResults = useCallback(async () => {
    try {
      if (filteredPlots.length === 0) {
        await Swal.fire({
          title: 'No Results',
          text: 'There are no units matching the current filters to export.',
          icon: 'info',
          confirmButtonText: 'OK'
        })
        return
      }

      if (!project) {
        await Swal.fire({
          title: 'Error',
          text: 'Project information is not available.',
          icon: 'error',
          confirmButtonText: 'OK'
        })
        return
      }

      // Show loading indicator (don't await, so it doesn't block)
      const loadingModal = Swal.fire({
        title: 'Preparing Export...',
        text: 'Please wait while we prepare your data.',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // Format plots data for Excel export with human-readable labels
      const excelData = filteredPlots.map((plot) => {
        const blockName = plot.block_id ? (blockNameMap[plot.block_id] || 'Other') : 'Other'
        const statusLabel = STATUS_LABELS[plot.status] || plot.status

        // Format price with currency symbol
        const priceFormatted = plot.price 
          ? `₹${Number(plot.price).toLocaleString('en-IN')}` 
          : '—'

        // Get hold information from quotation hold map
        const holdInfo = quotationHoldInfoMap[plot.id]
        const holdTill = plot.hold_valid_till || holdInfo?.holdTill
        const holdDate = holdInfo?.holdDate

        return {
          'Unit Number': plot.plot_number || '—',
          'Block': blockName,
          'Status': statusLabel,
          'Unit Location': plot.unit_location || '—',
          'Unit Description': plot.unit_description || '—',
          'Plot Size': plot.plot_size || '—',
          'Width': plot.width ?? '—',
          'Length': plot.length ?? '—',
          'Dimension Unit': plot.dimension_unit ? plot.dimension_unit.toUpperCase() : '—',
          'Price': priceFormatted,
          'Price (Numeric)': plot.price ?? '—',
          'Sold To': plot.sold_to || '—',
          'Sold By': plot.sold_by || '—',
          'Hold By': plot.hold_by || '—',
          'Hold Till': holdTill ? formatDatePreserveInput(holdTill) : '—',
          'Hold Date': holdDate ? formatDatePreserveInput(holdDate) : '—',
          'Grid Row': plot.grid_row ?? '—',
          'Grid Column': plot.grid_col ?? '—',
          'Created At': plot.created_at ? formatDatePreserveInput(plot.created_at) : '—',
          'Updated At': plot.updated_at ? formatDatePreserveInput(plot.updated_at) : '—'
        }
      })

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new()
      const worksheet = XLSX.utils.json_to_sheet(excelData)

      // Set column widths for better readability
      const columnWidths = [
        { wch: 15 }, // Unit Number
        { wch: 20 }, // Block
        { wch: 15 }, // Status
        { wch: 25 }, // Unit Location
        { wch: 30 }, // Unit Description
        { wch: 15 }, // Plot Size
        { wch: 12 }, // Width
        { wch: 12 }, // Length
        { wch: 15 }, // Dimension Unit
        { wch: 18 }, // Price
        { wch: 15 }, // Price (Numeric)
        { wch: 25 }, // Sold To
        { wch: 20 }, // Sold By
        { wch: 20 }, // Hold By
        { wch: 20 }, // Hold Till
        { wch: 20 }, // Hold Date
        { wch: 12 }, // Grid Row
        { wch: 12 }, // Grid Column
        { wch: 20 }, // Created At
        { wch: 20 }  // Updated At
      ]
      worksheet['!cols'] = columnWidths

      // Add worksheet to workbook with project name (Excel sheet names max 31 chars)
      const sheetName = `${project.name} - Inventory`.substring(0, 31)
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)

      // Generate Excel file and trigger download
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
      const blob = new Blob([excelBuffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      })
      
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const projectName = project.name.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'project'
      const dateStr = new Date().toISOString().split('T')[0]
      link.download = `${projectName}_inventory_${dateStr}.xlsx`
      link.click()
      window.URL.revokeObjectURL(url)

      // Close loading modal and show success message
      // Use setTimeout to ensure modal is fully closed and removed from DOM before showing success
      await Swal.close()
      // Small delay to ensure loading state is fully cleared from DOM
      await new Promise(resolve => setTimeout(resolve, 200))
      await Swal.fire({
        icon: 'success',
        title: 'Export Complete!',
        text: `Successfully exported ${filteredPlots.length} unit(s) to Excel.`,
        confirmButtonText: 'OK'
      })
    } catch (error) {
      console.error('Export failed:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
      await Swal.close()
      // Small delay to ensure loading state is cleared
      await new Promise(resolve => setTimeout(resolve, 100))
      await Swal.fire({
        title: 'Export Failed',
        text: `Failed to export filtered results: ${errorMessage}. Please try again.`,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }, [filteredPlots, project, blockNameMap, quotationHoldInfoMap])

  /**
   * Download sample import template file
   * Only available for organization role users
   */
  const handleDownloadSampleTemplate = useCallback(() => {
    // Sample data rows with examples
    const sampleData = [
      {
        'Unit Number': 'A-101',
        'Block': 'Tower A',
        'Status': 'Available',
        'Unit Location': 'Ground Floor',
        'Unit Description': 'Corner unit with garden view',
        'Plot Size': '1200 sqft',
        'Width': '30',
        'Length': '40',
        'Dimension Unit': 'FT',
        'Price (Numeric)': '5000000',
        'Sold To': '',
        'Sold By': '',
        'Hold By': '',
        'Hold Till': '',
        'Hold Date': ''
      },
      {
        'Unit Number': 'A-102',
        'Block': 'Tower A',
        'Status': 'Hold',
        'Unit Location': 'First Floor',
        'Unit Description': 'Premium unit with balcony',
        'Plot Size': '1500 sqft',
        'Width': '30',
        'Length': '50',
        'Dimension Unit': 'FT',
        'Price (Numeric)': '6500000',
        'Sold To': '',
        'Sold By': '',
        'Hold By': 'John Doe',
        'Hold Till': '2024-12-31',
        'Hold Date': ''
      },
      {
        'Unit Number': 'B-201',
        'Block': 'Tower B',
        'Status': 'Sold',
        'Unit Location': 'Second Floor',
        'Unit Description': 'Spacious unit',
        'Plot Size': '1800 sqft',
        'Width': '40',
        'Length': '45',
        'Dimension Unit': 'FT',
        'Price (Numeric)': '8000000',
        'Sold To': 'Jane Smith',
        'Sold By': 'Agent Name',
        'Hold By': '',
        'Hold Till': '',
        'Hold Date': ''
      }
    ]

    // Create workbook and worksheet
    const workbook = XLSX.utils.book_new()
    const worksheet = XLSX.utils.json_to_sheet(sampleData)

    // Set column widths for better readability
    const columnWidths = [
      { wch: 15 }, // Unit Number
      { wch: 20 }, // Block
      { wch: 15 }, // Status
      { wch: 25 }, // Unit Location
      { wch: 30 }, // Unit Description
      { wch: 15 }, // Plot Size
      { wch: 12 }, // Width
      { wch: 12 }, // Length
      { wch: 15 }, // Dimension Unit
      { wch: 15 }, // Price (Numeric)
      { wch: 25 }, // Sold To
      { wch: 20 }, // Sold By
      { wch: 20 }, // Hold By
      { wch: 20 }, // Hold Till
      { wch: 20 }  // Hold Date
    ]
    worksheet['!cols'] = columnWidths

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sample Template')

    // Generate Excel file and trigger download
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
    const blob = new Blob([excelBuffer], { 
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
    })
    
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'units_import_template.xlsx'
    link.click()
    window.URL.revokeObjectURL(url)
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
          <p style="font-size: 12px; color: #666;">Unit Number, Block, Status, Price (Numeric), Unit Location, Unit Description, Plot Size, Width, Length, Dimension Unit, Sold To, Sold By, Hold By, Hold Till</p>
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
        const loadingModal = Swal.fire({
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
        const validationResult = await validateImportData(filteredData, project, profile)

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
        await executeImport(validationResult, project, profile, rawData)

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
  }, [project, profile, fetchProject, handleDownloadSampleTemplate])

  /**
   * Parse plot size from string (e.g., "1200 sqft" -> { value: 1200, unit: "sqft" })
   */
  const parsePlotSize = (plotSize: string | null): { value: number; unit: string } | null => {
    if (!plotSize || !plotSize.trim()) return null
    
    const trimmed = plotSize.trim()
    // Match patterns like "1200 sqft", "1200sqft", "1200 sq ft", etc.
    const match = trimmed.match(/^([\d.]+)\s*(sq\s*ft|sqft)/i)
    if (!match) return null
    
    const value = parseFloat(match[1])
    if (isNaN(value) || value <= 0) return null
    
    return { value, unit: 'sqft' }
  }

  /**
   * Validate import data
   */
  const validateImportData = async (
    rawData: Array<Record<string, unknown>>,
    project: ProjectWithPlots,
    userProfile: NonNullable<typeof profile>
  ): Promise<{
    isValid: boolean
    errors: string[]
    validRows: Array<{
      plot_number: string
      block_id: string | null
      status: 'available' | 'sold' | 'hold' | 'strong_hold'
      unit_location: string | null
      unit_description: string | null
      plot_size: string | null
      width: number | null
      length: number | null
      dimension_unit: string | null
      price: number
      sold_to: string | null
      sold_by: string | null
      hold_by: string | null
      hold_valid_till: string | null
      grid_row: number | null
      grid_col: number | null
    }>
    blocksToCreate: Array<{ name: string; unitCount: number }>
    blockNameToIdMap: Record<string, string>
  }> => {
    const errors: string[] = []
    const validRows: Array<{
      plot_number: string
      block_id: string | null
      blockName?: string
      status: 'available' | 'sold' | 'hold' | 'strong_hold'
      unit_location: string | null
      unit_description: string | null
      plot_size: string | null
      width: number | null
      length: number | null
      dimension_unit: string | null
      price: number
      sold_to: string | null
      sold_by: string | null
      hold_by: string | null
      hold_valid_till: string | null
      grid_row: number | null
      grid_col: number | null
    }> = []

    // Fetch organization users for validation
    const organizationScopeId =
      userProfile.role === 'organization'
        ? userProfile.id
        : userProfile.organization_id ?? userProfile.parent_id

    const organizationUserNames = new Set<string>()
    if (organizationScopeId) {
      try {
        const { data: orgUsers, error: usersError } = await supabase
          .from('users')
          .select('id, name, organization_id')
          .eq('organization_id', organizationScopeId)
          .order('name', { ascending: true })

        if (!usersError && orgUsers) {
          orgUsers.forEach(user => {
            if (user?.name) {
              organizationUserNames.add(user.name.trim().toLowerCase())
            }
          })
        }
        // Also add current user's name if available
        if (userProfile.name) {
          organizationUserNames.add(userProfile.name.trim().toLowerCase())
        }
      } catch (fetchError) {
        console.error('Error fetching organization users for validation:', fetchError)
        // Continue validation even if fetch fails - will validate against empty set
      }
    }

    // Helper function to check if a name exists in organization
    const isUserInOrganization = (name: string | null | undefined): boolean => {
      if (!name || !name.trim()) return true // Empty is valid (will be validated separately)
      if (organizationUserNames.size === 0) return true // If no users fetched, allow (shouldn't happen)
      const normalized = name.trim().toLowerCase()
      return organizationUserNames.has(normalized)
    }

    // Check required columns
    const requiredColumns = ['Unit Number', 'Status', 'Block', 'Price (Numeric)']
    const firstRow = rawData[0]
    const missingColumns = requiredColumns.filter(col => !(col in firstRow))
    if (missingColumns.length > 0) {
      errors.push(`Missing required columns: ${missingColumns.join(', ')}`)
      return { isValid: false, errors, validRows: [], blocksToCreate: [], blockNameToIdMap: {} }
    }

    // Normalize status labels to status values
    const statusLabelToValue: Record<string, 'available' | 'sold' | 'hold' | 'strong_hold'> = {
      'Available': 'available',
      'available': 'available',
      'Sold': 'sold',
      'sold': 'sold',
      'Hold': 'hold',
      'hold': 'hold',
      'Strong Hold': 'strong_hold',
      'strong_hold': 'strong_hold'
    }

    // Get existing blocks
    const existingBlocks = project.blocks || []
    const existingBlockNameMap = new Map<string, string>()
    existingBlocks.forEach(block => {
      existingBlockNameMap.set(block.name.toLowerCase(), block.id)
    })

    // Track blocks from import file
    const blocksFromImport = new Map<string, number>() // blockName -> unitCount
    const blockNameToIdMap: Record<string, string> = {}

    // Track unit numbers for duplicate detection
    const unitNumbersInFile = new Set<string>()
    const unitNumbersInDb = new Set<string>()
    project.plots.forEach(plot => {
      unitNumbersInDb.add(plot.plot_number.toLowerCase())
    })

    // Parse and validate each row
    for (let i = 0; i < rawData.length; i++) {
      const row = rawData[i]
      const rowNum = i + 2 // Excel row number (1-indexed, +1 for header)

      // Unit Number (required) - skip rows without Unit Number (empty rows)
      const unitNumber = String(row['Unit Number'] || '').trim()
      if (!unitNumber) {
        // Skip empty rows silently - they've already been filtered, but double-check here
        continue
      }
      const unitNumberLower = unitNumber.toLowerCase()
      if (unitNumbersInFile.has(unitNumberLower)) {
        errors.push(`Row ${rowNum}: Duplicate Unit Number "${unitNumber}" found in import file`)
        continue
      }
      unitNumbersInFile.add(unitNumberLower)

      // Status (required)
      const statusLabel = String(row['Status'] || '').trim()
      const status = statusLabelToValue[statusLabel]
      if (!status) {
        errors.push(`Row ${rowNum}: Invalid Status "${statusLabel}". Must be one of: Available, Sold, Hold, Strong Hold`)
        continue
      }

      // Price (mandatory)
      const priceValue = row['Price (Numeric)']
      let price: number | null = null
      if (priceValue !== undefined && priceValue !== null && priceValue !== '' && priceValue !== '—') {
        const priceStr = String(priceValue).trim().replace(/[₹,]/g, '')
        const parsedPrice = parseFloat(priceStr)
        if (isNaN(parsedPrice) || parsedPrice <= 0) {
          errors.push(`Row ${rowNum}: Invalid Price. Must be a positive number.`)
          continue
        }
        price = parsedPrice
      }
      if (price === null || price <= 0) {
        errors.push(`Row ${rowNum}: Price is mandatory. Unit "${unitNumber}" has no valid price.`)
        continue
      }

      // Sold status validation
      if (status === 'sold') {
        const soldBy = String(row['Sold By'] || '').trim()
        if (!soldBy || soldBy === '—' || soldBy === '') {
          errors.push(`Row ${rowNum}: Sold units must have "Sold By". Unit "${unitNumber}" is missing Sold By.`)
          continue
        }
        // Validate Sold By exists in organization
        if (!isUserInOrganization(soldBy)) {
          errors.push(`Row ${rowNum}: "Sold By" name "${soldBy}" for unit "${unitNumber}" does not exist in your organization. Please use a valid user name from your organization.`)
          continue
        }
      }

      // Hold/Strong Hold validation
      if (status === 'hold' || status === 'strong_hold') {
        const holdBy = String(row['Hold By'] || '').trim()
        const holdTill = String(row['Hold Till'] || '').trim()
        if (!holdBy || holdBy === '—' || holdBy === '') {
          errors.push(`Row ${rowNum}: Hold/Strong Hold units must have "Hold By". Unit "${unitNumber}" is missing Hold By.`)
          continue
        }
        // Validate Hold By exists in organization
        if (!isUserInOrganization(holdBy)) {
          errors.push(`Row ${rowNum}: "Hold By" name "${holdBy}" for unit "${unitNumber}" does not exist in your organization. Please use a valid user name from your organization.`)
          continue
        }
        if (!holdTill || holdTill === '—' || holdTill === '') {
          errors.push(`Row ${rowNum}: Hold/Strong Hold units must have "Hold Till" (expiry date). Unit "${unitNumber}" is missing Hold Till.`)
          continue
        }
        // Validate date format
        const holdTillDate = new Date(holdTill)
        if (isNaN(holdTillDate.getTime())) {
          errors.push(`Row ${rowNum}: Invalid Hold Till date format for unit "${unitNumber}". Use YYYY-MM-DD format.`)
          continue
        }
      }

      // Validate Plot Size, Width, Length, and Dimension Unit
      const plotSizeStr = String(row['Plot Size'] || '').trim()
      const widthValue = row['Width'] ? parseFloat(String(row['Width'])) : null
      const lengthValue = row['Length'] ? parseFloat(String(row['Length'])) : null
      const dimensionUnitStr = row['Dimension Unit'] ? String(row['Dimension Unit']).trim().toLowerCase() : null
      
      // If any dimension field is provided, validate all
      if (plotSizeStr || widthValue !== null || lengthValue !== null || dimensionUnitStr) {
        // Validate Plot Size format (must be in sqft)
        const parsedPlotSize = parsePlotSize(plotSizeStr || null)
        if (!parsedPlotSize) {
          errors.push(`Row ${rowNum}: Plot Size "${plotSizeStr}" for unit "${unitNumber}" is invalid. Must be in sqft format (e.g., "1200 sqft").`)
          continue
        }
        
        // Validate Dimension Unit (must be "ft")
        if (!dimensionUnitStr) {
          errors.push(`Row ${rowNum}: Dimension Unit is required when Plot Size is provided for unit "${unitNumber}".`)
          continue
        }
        if (dimensionUnitStr !== 'ft') {
          errors.push(`Row ${rowNum}: Dimension Unit "${dimensionUnitStr.toUpperCase()}" for unit "${unitNumber}" is invalid. Only "FT" (feet) is allowed.`)
          continue
        }
        
        // Validate Width and Length are provided
        if (widthValue === null || lengthValue === null) {
          errors.push(`Row ${rowNum}: Width and Length are required when Plot Size is provided for unit "${unitNumber}".`)
          continue
        }
        
        // Validate Width and Length are positive numbers
        if (isNaN(widthValue) || widthValue <= 0) {
          errors.push(`Row ${rowNum}: Invalid Width "${row['Width']}" for unit "${unitNumber}". Must be a positive number.`)
          continue
        }
        if (isNaN(lengthValue) || lengthValue <= 0) {
          errors.push(`Row ${rowNum}: Invalid Length "${row['Length']}" for unit "${unitNumber}". Must be a positive number.`)
          continue
        }
        
        // Validate Width × Length = Plot Size (in sqft)
        const calculatedArea = widthValue * lengthValue
        const plotSizeValue = parsedPlotSize.value
        const tolerance = 0.01 // Small tolerance for floating point comparison
        
        if (Math.abs(calculatedArea - plotSizeValue) > tolerance) {
          errors.push(`Row ${rowNum}: Dimension mismatch for unit "${unitNumber}". Width × Length (${widthValue} × ${lengthValue} = ${calculatedArea} sqft) does not match Plot Size (${plotSizeValue} sqft).`)
          continue
        }
      }

      // Block
      const blockName = String(row['Block'] || '').trim()
      if (!blockName || blockName === '—' || blockName === 'Other') {
        // Unit without block
        validRows.push({
          plot_number: unitNumber,
          block_id: null,
          status,
          unit_location: String(row['Unit Location'] || '').trim() || null,
          unit_description: String(row['Unit Description'] || '').trim() || null,
          plot_size: String(row['Plot Size'] || '').trim() || null,
          width: row['Width'] ? parseFloat(String(row['Width'])) : null,
          length: row['Length'] ? parseFloat(String(row['Length'])) : null,
          dimension_unit: row['Dimension Unit'] ? String(row['Dimension Unit']).trim().toLowerCase() : null,
          price,
          sold_to: status === 'sold' ? String(row['Sold To'] || '').trim() || null : null,
          sold_by: status === 'sold' ? String(row['Sold By'] || '').trim() || null : null,
          hold_by: (status === 'hold' || status === 'strong_hold') ? String(row['Hold By'] || '').trim() || null : null,
          hold_valid_till: (status === 'hold' || status === 'strong_hold') ? String(row['Hold Till'] || '').trim() || null : null,
          grid_row: row['Grid Row'] && row['Grid Row'] !== '—' ? parseInt(String(row['Grid Row']), 10) : null,
          grid_col: row['Grid Column'] && row['Grid Column'] !== '—' ? parseInt(String(row['Grid Column']), 10) : null
        })
        continue
      }

      // Check if block exists or needs to be created
      const blockNameLower = blockName.toLowerCase()
      let blockId: string | null = null

      if (existingBlockNameMap.has(blockNameLower)) {
        blockId = existingBlockNameMap.get(blockNameLower)!
        blockNameToIdMap[blockName] = blockId
      } else {
        // Track block for creation
        if (!blocksFromImport.has(blockNameLower)) {
          blocksFromImport.set(blockNameLower, 0)
        }
        blocksFromImport.set(blockNameLower, blocksFromImport.get(blockNameLower)! + 1)
      }

      validRows.push({
        plot_number: unitNumber,
        block_id: blockId,
        blockName: blockId ? undefined : blockName, // Store block name if block needs to be created
        status,
        unit_location: String(row['Unit Location'] || '').trim() || null,
        unit_description: String(row['Unit Description'] || '').trim() || null,
        plot_size: String(row['Plot Size'] || '').trim() || null,
        width: row['Width'] ? parseFloat(String(row['Width'])) : null,
        length: row['Length'] ? parseFloat(String(row['Length'])) : null,
        dimension_unit: row['Dimension Unit'] ? String(row['Dimension Unit']).trim().toLowerCase() : null,
        price,
        sold_to: status === 'sold' ? String(row['Sold To'] || '').trim() || null : null,
        sold_by: status === 'sold' ? String(row['Sold By'] || '').trim() || null : null,
        hold_by: (status === 'hold' || status === 'strong_hold') ? String(row['Hold By'] || '').trim() || null : null,
        hold_valid_till: (status === 'hold' || status === 'strong_hold') ? String(row['Hold Till'] || '').trim() || null : null,
        grid_row: row['Grid Row'] && row['Grid Row'] !== '—' ? parseInt(String(row['Grid Row']), 10) : null,
        grid_col: row['Grid Column'] && row['Grid Column'] !== '—' ? parseInt(String(row['Grid Column']), 10) : null
      })
    }

    // Prepare blocks to create (if project has no blocks) - declare before usage
    const blocksToCreate: Array<{ name: string; unitCount: number }> = []

    // Validate capacity constraints
    // Count units per existing block
    const blockUnitCounts = new Map<string, number>()
    validRows.forEach(row => {
      if (row.block_id) {
        const blockId = row.block_id
        blockUnitCounts.set(blockId, (blockUnitCounts.get(blockId) || 0) + 1)
      }
    })

    // Check existing block capacities
    existingBlocks.forEach(block => {
      const unitCount = blockUnitCounts.get(block.id) || 0
      if (unitCount > block.number_of_plots) {
        errors.push(`Block "${block.name}" has capacity of ${block.number_of_plots} units, but import file contains ${unitCount} units for this block.`)
      }
    })

    // Validate blocks to be created have correct unit counts
    if (blocksToCreate.length > 0) {
      blocksToCreate.forEach(blockData => {
        // The unitCount in blocksToCreate should match the actual count from blocksFromImport
        const actualCount = blocksFromImport.get(blockData.name.toLowerCase()) || 0
        if (actualCount !== blockData.unitCount) {
          errors.push(`Block "${blockData.name}" unit count mismatch. Expected ${blockData.unitCount}, found ${actualCount}.`)
        }
      })
    }

    // Check project capacity
    const totalUnitsInImport = validRows.length
    if (totalUnitsInImport > project.number_of_plots) {
      errors.push(`Project has capacity of ${project.number_of_plots} units, but import file contains ${totalUnitsInImport} units.`)
    }
    if (existingBlocks.length === 0 && blocksFromImport.size > 0) {
      blocksFromImport.forEach((unitCount, blockNameLower) => {
        // Find original case block name
        const originalBlockName = Array.from(new Set(
          rawData.map(r => String(r['Block'] || '').trim()).filter(b => b.toLowerCase() === blockNameLower)
        ))[0]
        if (originalBlockName) {
          blocksToCreate.push({ name: originalBlockName, unitCount })
        }
      })

      // Validate total units in blocks don't exceed project capacity
      const totalUnitsInBlocks = blocksToCreate.reduce((sum, b) => sum + b.unitCount, 0)
      if (totalUnitsInBlocks > project.number_of_plots) {
        errors.push(`Total units in blocks (${totalUnitsInBlocks}) exceeds project capacity (${project.number_of_plots} units).`)
      }
    } else if (existingBlocks.length > 0 && blocksFromImport.size > 0) {
      // Project has blocks but import file contains new block names
      errors.push(`Project already has blocks, but import file contains new block names. Please use existing block names: ${existingBlocks.map(b => b.name).join(', ')}`)
    }

    return {
      isValid: errors.length === 0,
      errors,
      validRows,
      blocksToCreate,
      blockNameToIdMap
    }
  }

  /**
   * Execute import
   */
  const executeImport = async (
    validationResult: {
      validRows: Array<{
        plot_number: string
        block_id: string | null
        status: 'available' | 'sold' | 'hold' | 'strong_hold'
        unit_location: string | null
        unit_description: string | null
        plot_size: string | null
        width: number | null
        length: number | null
        dimension_unit: string | null
        price: number
        sold_to: string | null
        sold_by: string | null
        hold_by: string | null
        hold_valid_till: string | null
        grid_row: number | null
        grid_col: number | null
        blockName?: string
      }>
      blocksToCreate: Array<{ name: string; unitCount: number }>
      blockNameToIdMap: Record<string, string>
    },
    project: ProjectWithPlots,
    userProfile: NonNullable<typeof profile>,
    _rawData: Array<Record<string, unknown>>
  ): Promise<void> => {
    if (!profile) return

    const loadingModal = Swal.fire({
      title: 'Importing Units...',
      text: 'Please wait while we import your units.',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading()
      }
    })

    try {
      // Step 1: Create blocks if needed
      const finalBlockNameToIdMap: Record<string, string> = { ...validationResult.blockNameToIdMap }
      if (validationResult.blocksToCreate.length > 0) {
        for (const blockData of validationResult.blocksToCreate) {
          // Calculate grid dimensions (using same logic as ProjectService)
          const numPlots = blockData.unitCount
          const rows = Math.ceil(Math.sqrt(numPlots))
          const cols = Math.ceil(numPlots / rows)
          const block = await ProjectService.createBlock(
            project.id,
            {
              name: blockData.name,
              number_of_plots: blockData.unitCount,
              grid_rows: rows,
              grid_cols: cols
            },
            userProfile
          )
          finalBlockNameToIdMap[blockData.name] = block.id
        }
      }

      // Step 2: Import units sequentially to avoid race conditions when auto-assigning grid positions
      let successCount = 0
      let errorCount = 0
      const errors: string[] = []

      // Process imports sequentially to prevent race conditions in position assignment
      for (const row of validationResult.validRows) {
        try {
          // Resolve block ID
          let blockId: string | undefined = undefined
          if (row.block_id) {
            blockId = row.block_id
          } else if (row.blockName && finalBlockNameToIdMap[row.blockName]) {
            // Block name was provided and block was just created
            blockId = finalBlockNameToIdMap[row.blockName]
          }

          // Auto-assign grid position if not provided
          let gridRow = row.grid_row
          let gridCol = row.grid_col
          if (gridRow === null || gridCol === null) {
            // Find next available position (queries database for latest state)
            const position = await findNextAvailableGridPosition(project.id, blockId, project)
            gridRow = position.row
            gridCol = position.col
          }

          await ProjectService.createPlot(
            project.id,
            {
              plot_number: row.plot_number,
              grid_row: gridRow!,
              grid_col: gridCol!,
              status: row.status,
              unit_location: row.unit_location || '',
              unit_description: row.unit_description ?? undefined,
              block_id: blockId,
              sold_to: row.sold_to ?? undefined,
              sold_by: row.sold_by ?? undefined,
              hold_by: row.hold_by ?? undefined,
              hold_valid_till: row.hold_valid_till ?? undefined,
              plot_size: row.plot_size ?? undefined,
              width: row.width ?? undefined,
              length: row.length ?? undefined,
              dimension_unit: row.dimension_unit ?? undefined,
              price: row.price
            },
            userProfile
          )
          successCount++
        } catch (error) {
          errorCount++
          const errorMsg = error instanceof Error ? error.message : 'Unknown error'
          errors.push(`Unit "${row.plot_number}": ${errorMsg}`)
        }
      }

      await Swal.close()

      if (errorCount > 0) {
        await Swal.fire({
          title: 'Import Completed with Errors',
          html: `
            <div style="text-align: left;">
              <p><strong>Import Summary:</strong></p>
              <ul style="margin-left: 20px;">
                <li>Successfully imported: ${successCount} units</li>
                <li>Failed: ${errorCount} units</li>
              </ul>
              ${errors.length > 0 ? `<p style="margin-top: 10px;"><strong>Errors:</strong></p><pre style="white-space: pre-wrap; font-size: 11px; max-height: 200px; overflow-y: auto; background: #f5f5f5; padding: 10px;">${errors.slice(0, 10).join('\n')}${errors.length > 10 ? `\n... and ${errors.length - 10} more errors` : ''}</pre>` : ''}
            </div>
          `,
          icon: errorCount === validationResult.validRows.length ? 'error' : 'warning',
          confirmButtonText: 'OK',
          width: '600px'
        })
      } else {
        await Swal.fire({
          title: 'Import Successful!',
          text: `Successfully imported ${successCount} unit(s).`,
          icon: 'success',
          confirmButtonText: 'OK'
        })
      }

      // Refresh project data
      await fetchProject()
    } catch (error) {
      await Swal.close()
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
      await Swal.fire({
        title: 'Import Failed',
        text: `Failed to import units: ${errorMessage}`,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  /**
   * Find next available grid position
   * Queries database for latest plots to avoid race conditions during parallel imports
   */
  const findNextAvailableGridPosition = async (
    projectId: string,
    blockId: string | undefined,
    project: ProjectWithPlots
  ): Promise<{ row: number; col: number }> => {
    // Query database for latest plots to avoid race conditions during parallel imports
    let existingPlots: Array<{ grid_row: number; grid_col: number }> = []
    
    if (blockId) {
      const { data: plotsData, error } = await supabase
        .from('plots')
        .select('grid_row, grid_col')
        .eq('project_id', projectId)
        .eq('block_id', blockId)
      
      if (error) {
        console.error('Error fetching plots for grid position:', error)
        throw new Error('Failed to fetch existing plots')
      }
      
      if (plotsData) {
        existingPlots = plotsData
      }
    } else {
      const { data: plotsData, error } = await supabase
        .from('plots')
        .select('grid_row, grid_col')
        .eq('project_id', projectId)
        .is('block_id', null)
      
      if (error) {
        console.error('Error fetching plots for grid position:', error)
        throw new Error('Failed to fetch existing plots')
      }
      
      if (plotsData) {
        existingPlots = plotsData
      }
    }

    // Get grid dimensions
    let maxRows = 0
    let maxCols = 0
    if (blockId) {
      const block = project.blocks?.find(b => b.id === blockId)
      if (block) {
        maxRows = block.grid_rows
        maxCols = block.grid_cols
      }
    } else {
      // Calculate grid dimensions for project without blocks
      const numPlots = project.number_of_plots
      maxRows = Math.ceil(Math.sqrt(numPlots))
      maxCols = Math.ceil(numPlots / maxRows)
    }

    // Create set of occupied positions
    const occupiedPositions = new Set<string>()
    existingPlots.forEach(plot => {
      if (plot.grid_row !== null && plot.grid_col !== null) {
        occupiedPositions.add(`${plot.grid_row}-${plot.grid_col}`)
      }
    })

    // Find first available position
    for (let row = 0; row < maxRows; row++) {
      for (let col = 0; col < maxCols; col++) {
        const positionKey = `${row}-${col}`
        if (!occupiedPositions.has(positionKey)) {
          return { row, col }
        }
      }
    }

    // If no position found, throw error
    throw new Error('No available grid positions found')
  }

  const getPlotTooltipContent = (plot: Plot | null): string => {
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
    
    if (plot.price) content += `\nPrice: ₹${Number(plot.price).toLocaleString('en-IN')}`
    if (plot.sold_to) content += `\nSold To: ${plot.sold_to}`
    if (plot.sold_by) content += `\nSold By: ${plot.sold_by}`
    const holdInfo = quotationHoldInfoMap[plot.id]
    const holdExpiry = plot.hold_valid_till || holdInfo?.holdTill
    const holdDate = holdInfo?.holdDate
    const isHoldStatus = plot.status === 'hold' || plot.status === 'strong_hold'
    if (isHoldStatus) {
      if (plot.hold_by) {
        content += `\nHold By: ${plot.hold_by}`
      }
      if (holdDate) {
        content += `\nHold Date: ${formatDatePreserveInput(holdDate)}`
      }
      if (holdExpiry) {
        const formattedExpiry = formatDatePreserveInput(holdExpiry)
        content += `\nHold Till: ${formattedExpiry}`
      }
    }
    
    // Add note for sold plots that they're not editable
    if (plot.status === 'sold') {
      content += `\n\nNote: This unit is sold and cannot be edited`
    }
    
    return content
  }

  const isPlotEditable = (plot: Plot | null): boolean => {
    if (profile?.role === 'administrator') return false
    if (!plot) return true
    return plot.status !== 'sold'
  }

  // Calculate total slots for current view context
  const totalSlotsForView = useMemo(() => {
    if (hasBlocks) {
      if (inventoryViewMode === 'grid' && activeBlock) {
        // For single block view, use block's number_of_plots
        return activeBlock.number_of_plots || 0
      } else if (inventoryViewMode === 'list' && project?.blocks) {
        // For list view (all blocks), sum all block slots
        return project.blocks.reduce((sum, block) => sum + (block.number_of_plots || 0), 0)
      }
    } else if (project) {
      // For projects without blocks, use project's number_of_plots
      return project.number_of_plots || 0
    }
    return 0
  }, [hasBlocks, inventoryViewMode, activeBlock, project])

  const statusSummary = useMemo(() => {
    const summary: Record<string, number> = {
      empty: 0,
      available: 0,
      hold: 0,
      strong_hold: 0,
      sold: 0
    }
    
    // Count actual plots by status
    filteredPlots.forEach(plot => {
      summary[plot.status] = (summary[plot.status] || 0) + 1
    })
    
    // Calculate empty units = total slots - actual plots
    const actualPlotsCount = filteredPlots.length
    summary.empty = Math.max(0, totalSlotsForView - actualPlotsCount)
    
    return summary
  }, [filteredPlots, totalSlotsForView])

  const baseGridDimensions = useMemo(() => {
    if (activeBlock) {
      return {
        rows: activeBlock.grid_rows || 0,
        cols: activeBlock.grid_cols || 0,
        total: activeBlock.number_of_plots || 0
      }
    }
    const total = project?.number_of_plots ?? 0
    if (total <= 0) {
      return { rows: 0, cols: 0, total: 0 }
    }
    const rows = Math.ceil(Math.sqrt(total))
    const cols = Math.ceil(total / rows)
    return { rows, cols, total }
  }, [activeBlock, project])

  const gridRows = baseGridDimensions.rows
  const gridCols = baseGridDimensions.cols
  const totalBoxes = baseGridDimensions.total

  const pieChartSegments = useMemo(() => {
    const primarySegments = (['empty', 'available', 'sold', 'hold', 'strong_hold'] as const).map((status) => ({
      key: status,
      label: STATUS_LABELS[status],
      value: statusSummary[status] || 0,
      color: STATUS_COLOR_TOKENS[status]
    }))

    return primarySegments.filter(segment => segment.value > 0)
  }, [statusSummary])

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
              entityType="inventory"
              userRole={profile?.role || 'agent'}
              userId={profile?.id || ''}
              organizationId={profile?.organization_id || undefined}
              projectId={project.id}
              plotDistribution={plotDistribution}
              onApplyFilters={handleApplyInventoryFilters}
              onClearFilters={handleClearInventoryFilters}
              activeFilterCount={activeInventoryFiltersCount}
              onClose={() => setShowInventoryFilters(false)}
              inventoryScope={inventoryViewMode}
              onInventoryScopeChange={setInventoryViewMode}
            />
          </div>
        )}

        <div className="flex-1">
          {/* Header Section */}
          <div className="mb-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => navigate(getBackNavigationUrl())}
                  className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                  title="Back to Projects"
                >
                  <i className="fas fa-arrow-left text-xl"></i>
                </button>
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-warehouse text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2 break-words line-clamp-1">{project.name}</h1>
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
                      className={`px-4 py-2 text-sm font-semibold transition-colors duration-200 ${
                        inventoryViewMode === 'grid'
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
                      className={`px-4 py-2 text-sm font-semibold transition-colors duration-200 ${
                        inventoryViewMode === 'list'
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
                {profile?.role === 'organization' && activeInventoryFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={handleExportFilteredResults}
                    className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-success text-white hover:bg-success-dark shadow-sm cursor-pointer"
                    title="Export filtered data to Excel"
                  >
                    <i className="fas fa-file-excel mr-2"></i>
                    Export ({filteredPlots.length})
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
                {profile?.role === 'organization' && (
                  <>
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
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${id}/edit`)}
                      className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer flex items-center gap-2 shadow-lg"
                      title="Edit Project"
                    >
                      <i className="fas fa-edit"></i>
                      <span>Edit Project</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Plot Distribution Indicator */}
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

          {/* Block Tabs - Show if project has blocks OR has units in "Other" */}
          {(hasBlocks || (project?.plots && project.plots.some(p => p.block_id === null))) && inventoryViewMode === 'grid' && (
            <div className="mb-6 bg-background-secondary rounded-lg shadow-lg border border-neutral-200">
              <div className="px-6 pt-4">
                <div className="flex border-b border-neutral-200 overflow-x-auto">
                  {/* Regular blocks */}
                  {project.blocks.map((block) => (
                    <button
                      key={block.id}
                      type="button"
                      disabled={isBlockInteractionDisabled}
                      onClick={() => setSelectedBlockId(block.id)}
                      title={isBlockInteractionDisabled ? 'Block selection is controlled by filters or view mode' : undefined}
                      className={`px-6 py-3 font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                        selectedBlockId === block.id
                          ? 'border-b-2 border-primary text-primary'
                          : 'text-neutral-500 hover:text-neutral-700 border-b-2 border-transparent'
                      } ${isBlockInteractionDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                    >
                      <i className="fas fa-th-large"></i>
                      {block.name}
                      <span className="text-xs ml-1">({block.number_of_plots} units)</span>
                    </button>
                  ))}
                  
                  {/* "Other" block tab - show if there are units with block_id = null */}
                  {project?.plots && project.plots.some(p => p.block_id === null) && (
                    <button
                      key="other"
                      type="button"
                      disabled={isBlockInteractionDisabled}
                      onClick={() => setSelectedBlockId('other')}
                      title={isBlockInteractionDisabled ? 'Block selection is controlled by filters or view mode' : undefined}
                      className={`px-6 py-3 font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                        selectedBlockId === 'other'
                          ? 'border-b-2 border-primary text-primary'
                          : 'text-neutral-500 hover:text-neutral-700 border-b-2 border-transparent'
                      } ${isBlockInteractionDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                    >
                      <i className="fas fa-folder"></i>
                      Other
                      <span className="text-xs ml-1">
                        ({project.plots.filter(p => p.block_id === null).length} units)
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Active Filters Chip */}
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
                      Showing {filteredPlots.length} of {totalSlotsForView} units
                    </span>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  {profile?.role === 'organization' && (
                    <button
                      type="button"
                      onClick={handleExportFilteredResults}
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

          {/* Statistics Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
            <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
                  <i className="fas fa-cube text-xl text-primary"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-600">Total Units</p>
                  <p className="text-2xl font-bold text-neutral-900">
                    {(statusSummary.empty || 0) + (statusSummary.available || 0) + (statusSummary.hold || 0) + (statusSummary.strong_hold || 0) + (statusSummary.sold || 0)}
                  </p>
                </div>
              </div>
            </div>
            <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-neutral-300/10 rounded-xl flex items-center justify-center mr-4">
                  <i className="fas fa-square text-xl text-neutral-400"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-600">Empty</p>
                  <p className="text-2xl font-bold text-neutral-900">{statusSummary.empty || 0}</p>
                </div>
              </div>
            </div>
            <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-success/10 rounded-xl flex items-center justify-center mr-4">
                  <i className="fas fa-circle-check text-xl text-success"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-600">Available</p>
                  <p className="text-2xl font-bold text-neutral-900">{statusSummary.available || 0}</p>
                </div>
              </div>
            </div>
            <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-warning/10 rounded-xl flex items-center justify-center mr-4">
                  <i className="fas fa-clock text-xl text-warning"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-600">On Hold</p>
                  <p className="text-2xl font-bold text-neutral-900">{(statusSummary.hold || 0) + (statusSummary.strong_hold || 0)}</p>
                </div>
              </div>
            </div>
            <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-lg p-5 cursor-default">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-error/10 rounded-xl flex items-center justify-center mr-4">
                  <i className="fas fa-check-circle text-xl text-error"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-600">Units Sold</p>
                  <p className="text-2xl font-bold text-neutral-900">{statusSummary.sold || 0}</p>
                </div>
              </div>
            </div>
          </div>

          {inventoryViewMode === 'grid' ? (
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
                  {Array.from({ length: totalBoxes }, (_, index) => {
                    const gridRow = Math.floor(index / gridCols)
                    const gridCol = index % gridCols
                    const plot = getPlotAtPositionOptimized(gridRow, gridCol)
                    const isEmpty = !plot
                    const statusColors = plot ? PLOT_STATUS_COLORS[plot.status] : null
                    const isEditable = isPlotEditable(plot)

                    return (
                      <PlotBox
                        key={`${gridRow}-${gridCol}`}
                        isEmpty={isEmpty}
                        plot={plot}
                        statusColors={statusColors}
                        isEditable={isEditable}
                        onClick={() => handlePlotClick(gridRow, gridCol)}
                        tooltipContent={getPlotTooltipContent(plot)}
                      />
                    )
                  })}
                  </div>
                </div>
              </div>
            </div>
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
                getPlotTooltipContent={getPlotTooltipContent}
                isPlotEditable={isPlotEditable}
              />
            </>
          )}
        </div>
      </div>

      {/* Plot Details Modal */}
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
    </div>
  )
}

const InventoryListView = memo(function InventoryListView({
  plots,
  onSelectPlot,
  onSelectEmptySlot,
  blockNameMap,
  blocks,
  getPlotTooltipContent,
  isPlotEditable
}: {
  plots: Plot[]
  onSelectPlot: (plot: Plot) => void
  onSelectEmptySlot?: (blockId: string | null, row: number, col: number) => void
  blockNameMap: Record<string, string>
  blocks?: Array<{ id: string; name: string; grid_rows: number; grid_cols: number; number_of_plots: number }>
  getPlotTooltipContent?: (plot: Plot | null) => string
  isPlotEditable?: (plot: Plot | null) => boolean
}) {
  const hasPlots = plots.length > 0
  const normalizedBlocks = blocks ?? []
  const canRenderUnifiedGrid = normalizedBlocks.length > 0

  const formatCurrency = (value?: number | string | null) => {
    if (value === null || value === undefined || value === '') return '—'
    const numericValue = typeof value === 'string' ? Number(value) : value
    if (Number.isNaN(numericValue)) return '—'
    return `₹${numericValue.toLocaleString('en-IN')}`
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

  const unassignedPlots = plotsByBlock.get('no-block') ?? []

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
      const sortedPlots = sectionPlots.slice().sort((a, b) =>
        (a.plot_number || '').localeCompare(b.plot_number || '')
      )

      const baseCols = Math.max(0, config.grid_cols || 0)
      const plannedUnits = config.number_of_plots ?? sortedPlots.length
      const targetSlotCount = Math.max(plannedUnits, sortedPlots.length)

      const derivedColumns = baseCols > 0 ? baseCols : Math.max(1, Math.ceil(Math.sqrt(Math.max(targetSlotCount, 1))))
      const derivedRows =
        targetSlotCount > 0 ? Math.max(1, Math.ceil(targetSlotCount / derivedColumns)) : 0

      const totalSlots = targetSlotCount
      const slotMap = new Map<number, Plot>()
      const overflow: Plot[] = []

      sortedPlots.forEach(plot => {
        const normalizedRow = derivedRows > 0 ? Math.min(derivedRows - 1, Math.max(0, plot.grid_row ?? 0)) : 0
        const normalizedCol = Math.min(derivedColumns - 1, Math.max(0, plot.grid_col ?? 0))
        const index = normalizedRow * derivedColumns + normalizedCol
        if (!slotMap.has(index)) {
          slotMap.set(index, plot)
        } else {
          overflow.push(plot)
        }
      })

      const cells = Array.from({ length: totalSlots }, (_, index) => {
        if (slotMap.has(index)) {
          return { plot: slotMap.get(index) ?? null }
        }
        if (overflow.length > 0) {
          return { plot: overflow.shift() ?? null }
        }
        return { plot: null }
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

    if (unassignedPlots.length > 0) {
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
  }, [canRenderUnifiedGrid, normalizedBlocks, blockColors, plotsByBlock, unassignedPlots.length, blockNameMap])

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
  }, [normalizedBlocks, blockColors, blockCounts, unassignedPlots.length, blockNameMap])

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
                {plots.map(plot => {
                  const statusColors = PLOT_STATUS_COLORS[plot.status]
                  const isEditable = plot.status !== 'sold'
                  return (
                    <tr
                      key={plot.id ?? `${plot.block_id || 'project'}-${plot.grid_row ?? 0}-${plot.grid_col ?? 0}`}
                      className="border-t border-neutral-200"
                    >
                      <td className="py-3 pr-4 font-semibold text-neutral-900">{plot.plot_number || '—'}</td>
                      <td className="py-3 pr-4 text-neutral-700">{blockNameMap[plot.block_id || ''] || '—'}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${
                            statusColors ? `${statusColors.bg} ${statusColors.text}` : 'bg-neutral-100 text-neutral-700'
                          }`}
                        >
                          {STATUS_LABELS[plot.status] || plot.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-neutral-700">{plot.plot_size || '—'}</td>
                      <td className="py-3 pr-4 text-neutral-700">{formatCurrency(plot.price)}</td>
                      <td className="py-3 pr-4 text-neutral-700">
                        {plot.sold_to || plot.hold_by || '—'}
                      </td>
                      <td className="py-3 pr-0 text-right">
                        <button
                          type="button"
                          disabled={!isEditable}
                          onClick={() => onSelectPlot(plot)}
                          className={`inline-flex items-center px-3 py-1.5 rounded-md text-sm font-medium transition-colors duration-200 ${
                            isEditable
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
                {section.cells.map((cell, index) => {
                  const plot = cell.plot
                  const statusColors = plot ? PLOT_STATUS_COLORS[plot.status] : null
                  const editable = isPlotEditable?.(plot ?? null) ?? !plot
                  const row = Math.floor(index / section.columns)
                  const col = index % section.columns
                  const normalizedBlockId = section.blockId === 'other' || section.blockId === 'no-block' ? null : section.blockId

                  const handleCellSelect = () => {
                    if (!editable) return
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
                      onClick={handleCellSelect}
                      tooltipContent={
                        plot ? getPlotTooltipContent?.(plot) ?? '' : `Empty slot • ${section.blockName}`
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
    </div>
  )
})

// Plot box used in the unified grid with block marker indicator
const PlotBoxWithBlockMarker = memo(function PlotBoxWithBlockMarker({
  isEmpty,
  plot,
  statusColors,
  isEditable,
  onClick,
  tooltipContent,
  blockColor,
  blockNameMap
}: {
  isEmpty: boolean
  plot: Plot | null
  statusColors: { bg: string; text: string; border: string } | null
  isEditable: boolean
  onClick: () => void
  tooltipContent: string
  blockColor: { border: string; bg: string; dot: string; dotOpacity?: string; name: string }
  blockNameMap: Record<string, string>
}) {
  const [showTooltip, setShowTooltip] = useState(false)
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 })
  const boxRef = useRef<HTMLDivElement>(null)

  const updateTooltipPosition = () => {
    if (boxRef.current) {
      const rect = boxRef.current.getBoundingClientRect()
      setTooltipPosition({
        top: rect.top + window.scrollY,
        left: rect.left + rect.width / 2
      })
    }
  }

  const handleMouseEnter = () => {
    updateTooltipPosition()
    setShowTooltip(true)
  }

  const handleMouseLeave = () => {
    setShowTooltip(false)
  }

  return (
    <>
      <div
        ref={boxRef}
        onClick={isEditable ? onClick : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`
          aspect-square
          transition-all
          duration-200
          flex
          items-center
          justify-center
          relative
          rounded-md
          border-2
          ${blockColor.border}
          shadow-sm
          ${isEditable
            ? 'cursor-pointer hover:scale-[1.05] hover:z-10 hover:ring-2 hover:ring-primary/50 hover:shadow-md'
            : 'cursor-not-allowed opacity-75'
          }
          ${isEmpty
            ? `bg-neutral-50 ${blockColor.bg} hover:bg-neutral-100 border-dashed`
            : statusColors
              ? `${statusColors.bg} ${statusColors.text} border-solid`
              : 'bg-white border-solid'
          }
        `}
        title={
          isEmpty
            ? `${blockColor.name} • Empty slot`
            : !isEditable
              ? 'This unit is sold and cannot be edited'
              : (blockNameMap[plot?.block_id || ''] || blockColor.name)
        }
        style={{
          width: '60px',
          height: '60px'
        }}
      >
        {isEmpty ? (
          <i className="fas fa-plus text-neutral-500 text-xs"></i>
        ) : (
          <>
            <div className="flex flex-col items-center justify-center text-center leading-tight px-0.5">
              <span className="text-xs font-bold tracking-wide">{plot?.plot_number}</span>
              {plot?.status && (
                <span className="text-[8px] font-semibold uppercase mt-0.5 opacity-90">
                  {STATUS_LABELS[plot.status]?.substring(0, 3)}
                </span>
              )}
            </div>
            <div
              className={`absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full ${blockColor.dot} ${blockColor.dotOpacity || ''} border-2 border-white shadow`}
              title={blockColor.name}
            ></div>
          </>
        )}
      </div>
      {showTooltip && tooltipContent && typeof window !== 'undefined' && (
        <div
          className="fixed px-3 py-2 bg-neutral-800 text-white text-sm rounded-lg shadow-lg z-[10000] max-w-xs break-words whitespace-pre-line pointer-events-none"
          style={{
            top: `${tooltipPosition.top}px`,
            left: `${tooltipPosition.left}px`,
            transform: 'translate(-50%, -100%)',
            marginTop: '-8px'
          }}
        >
          <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-neutral-800"></div>
          {tooltipContent}
          {plot && blockColor.name !== 'No Block' && (
            <div className="mt-1 pt-1 border-t border-neutral-600 text-xs">
              Block: {blockColor.name}
            </div>
          )}
        </div>
      )}
    </>
  )
})
// Plot Box Component - Memoized for performance
const PlotBox = memo(function PlotBox({
  isEmpty,
  plot,
  statusColors,
  isEditable,
  onClick,
  tooltipContent
}: {
  isEmpty: boolean
  plot: Plot | null
  statusColors: { bg: string; text: string; border: string } | null
  isEditable: boolean
  onClick: () => void
  tooltipContent: string
}) {
  const [showTooltip, setShowTooltip] = useState(false)
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 })
  const boxRef = useRef<HTMLDivElement>(null)

  const updateTooltipPosition = () => {
    if (boxRef.current) {
      const rect = boxRef.current.getBoundingClientRect()
      setTooltipPosition({
        top: rect.top + window.scrollY,
        left: rect.left + rect.width / 2
      })
    }
  }

  const handleMouseEnter = () => {
    // Show tooltip for all plots (including sold) and empty plots
    updateTooltipPosition()
    setShowTooltip(true)
  }

  const handleMouseLeave = () => {
    setShowTooltip(false)
  }

  return (
    <>
      <div
        ref={boxRef}
        onClick={isEditable ? onClick : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`
          aspect-square
          transition-all
          duration-200
          flex
          items-center
          justify-center
          relative
          rounded
          border
          ${isEditable
            ? 'cursor-pointer hover:scale-[1.02] hover:z-10 hover:ring-2 hover:ring-primary/40'
            : 'cursor-not-allowed opacity-75'
          }
          ${isEmpty
            ? 'bg-neutral-50 border-neutral-200 hover:bg-neutral-100'
            : statusColors
              ? `${statusColors.bg} ${statusColors.text} ${statusColors.border}`
              : 'bg-white border-neutral-200'
          }
        `}
        title={!isEditable ? 'This unit is sold and cannot be edited' : undefined}
        style={{
          width: PLOT_BOX_SIZE_PX,
          height: PLOT_BOX_SIZE_PX
        }}
      >
        {isEmpty ? (
          <i className="fas fa-plus text-neutral-500 text-xs"></i>
        ) : (
          <div className="flex flex-col items-center justify-center text-center leading-tight px-1">
            <span className="text-xs font-bold tracking-wide">{plot?.plot_number}</span>
            {plot?.status && (
              <span className="text-[8px] font-semibold uppercase mt-0.5 opacity-90">
                {STATUS_LABELS[plot.status]}
              </span>
            )}
          </div>
        )}
      </div>
      {showTooltip && tooltipContent && typeof window !== 'undefined' && (
        <div
          className="fixed px-3 py-2 bg-neutral-800 text-white text-sm rounded-lg shadow-lg z-[10000] max-w-xs break-words whitespace-pre-line pointer-events-none"
          style={{
            top: `${tooltipPosition.top}px`,
            left: `${tooltipPosition.left}px`,
            transform: 'translate(-50%, -100%)',
            marginTop: '-8px'
          }}
        >
          <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-neutral-800"></div>
          {tooltipContent}
        </div>
      )}
    </>
  )
})
