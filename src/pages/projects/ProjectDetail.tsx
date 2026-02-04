import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { ProjectService } from '../../services/projectService'
import type { ProjectWithPlots, Plot, Block, CreatePlotData } from '../../types/project'
import PlotDetailsModal from '../../components/PlotDetailsModal'
import UnitTimelineModal from '../../components/UnitTimelineModal'
import ZohoStyleFilterPanel, { type ZohoFilterData, type ZohoStyleFilterPanelHandle } from '../../components/filters/FilterSlidebar'
import PlotDistributionIndicator from '../../components/PlotDistributionIndicator'
import Swal from 'sweetalert2'
import UnitStatusPieChart from '../../components/UnitStatusPieChart'
import * as XLSX from 'xlsx'
import { PLOT_STATUS_COLORS, STATUS_COLOR_TOKENS, STATUS_LABELS } from '../../constants/inventory'
import { useInventoryFilters } from '../../hooks/useInventoryFilters'
import { useQuotationHolds } from '../../hooks/useQuotationHolds'
import { getPlotTooltipContent } from '../../utils/plotTooltips'
import { getBackNavigationUrl } from '../../utils/navigation'
import { calculateGridDimensions } from '../../utils/gridCalculations'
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
  const [timelinePlot, setTimelinePlot] = useState<Plot | null>(null)
  const [showTimelineModal, setShowTimelineModal] = useState(false)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [inventoryFilters, setInventoryFilters] = useState<ZohoFilterData | null>(null)
  const [showInventoryFilters, setShowInventoryFilters] = useState(false)
  const [inventoryViewMode, setInventoryViewMode] = useState<'grid' | 'list'>('grid')
  const gridContainerRef = useRef<HTMLDivElement>(null)
  const filterPanelRef = useRef<ZohoStyleFilterPanelHandle>(null)



  // Unit distribution modal state (for manual distribution)
  const [showDistributionModal, setShowDistributionModal] = useState(false)

  // Get blocks and determine if project has blocks
  const blockCount = project?.blocks?.length ?? 0
  const hasBlocks = blockCount > 0
  const showInventoryViewToggle = blockCount > 1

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

  // Collect plots for current context (block vs legacy)
  const blockScopedPlots = useMemo(() => {
    if (!project) return []
    if (hasBlocks) {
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
        const holdBy = plot.hold_by || ''
        let match = false

        if (Array.isArray(holdBy)) {
          match = holdBy.some(h => inventoryFilterState.holdBy.includes(h))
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
  }, [id, profile, profileLoading, fetchProject])

  // Use quotation holds hook (after fetchProject is defined)
  const { quotationHoldInfoMap } = useQuotationHolds(project, profile, fetchProject)

  // Helper function to get back navigation URL with organization parameter preserved
  const backNavigationUrl = useMemo(() => {
    return getBackNavigationUrl(searchParams, profile, project)
  }, [searchParams, profile, project])

  const handlePlotClick = (gridRow: number, gridCol: number) => {
    if (!project) return

    // Use unfiltered block-scoped plots to determine actual occupancy
    const actualPlot =
      blockScopedPlots.find(p => p.grid_row === gridRow && p.grid_col === gridCol) || null
    const plot = actualPlot

    // Check if unit is sold or registry and user is not an administrator
    const isSoldOrRegistry = plot?.status === 'sold' || plot?.status === 'registry'
    const isAdministrator = profile?.role === 'administrator'
    if (plot && isSoldOrRegistry && !isAdministrator) {
      return
    }

    // If filters hide this unit, log and treat as edit instead of create
    if (!filteredPlots.find(p => p.grid_row === gridRow && p.grid_col === gridCol) && plot) {
      console.warn('Selected cell contains an existing unit hidden by current filters. Opening unit for editing instead of create.', { gridRow, gridCol, plot_number: plot.plot_number })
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
    // Check if unit is sold or registry and user is not an administrator
    const isSoldOrRegistry = plot.status === 'sold' || plot.status === 'registry'
    const isAdministrator = profile?.role === 'administrator'
    if (isSoldOrRegistry && !isAdministrator) {
      return
    }

    setSelectedPlot({ plot, gridRow: plot.grid_row ?? 0, gridCol: plot.grid_col ?? 0, blockId: plot.block_id ?? null })
    setShowPlotModal(true)
  }

  const handleEmptySlotSelection = (blockId: string | null, gridRow: number, gridCol: number) => {
    if (!project) return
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

  /**
   * Export filtered inventory data to Excel format
   * Only available for organization role users
   */
  const handleExportFilteredResults = useCallback(async () => {
    if (!project) return
    await exportFilteredResults(filteredPlots, project, blockNameMap, quotationHoldInfoMap)
  }, [filteredPlots, project, blockNameMap, quotationHoldInfoMap])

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
    const isSoldOrRegistry = plot.status === 'sold' || plot.status === 'registry'
    const isAdministrator = profile?.role === 'administrator'
    if (isSoldOrRegistry && !isAdministrator) {
      return ''
    }
    return getPlotTooltipContent(plot, quotationHoldInfoMap)
  }, [profile, quotationHoldInfoMap])

  const isPlotEditable = (plot: Plot | null): boolean => {
    if (profile?.role === 'administrator') return true
    if (!plot) return true
    return plot.status !== 'sold' && plot.status !== 'registry'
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
    const summary = {
      empty: 0,
      available: 0,
      hold: 0,
      strong_hold: 0,
      sold: 0,
      registry: 0,
      resell: 0
    }

    // Count actual plots by status
    filteredPlots.forEach(plot => {
      if (plot.status === 'available') summary.available++
      else if (plot.status === 'hold') summary.hold++
      else if (plot.status === 'strong_hold') summary.strong_hold++
      else if (plot.status === 'sold') summary.sold++
      else if (plot.status === 'registry') summary.registry++
      else if (plot.status === 'resell') summary.resell++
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
    const { rows, cols } = calculateGridDimensions(total)
    return { rows, cols, total }
  }, [activeBlock, project])

  const gridCols = baseGridDimensions.cols

  /** Map (row,col) to plot for slot-based grid lookup; uses block-scoped plots (unfiltered). */
  const plotByPosition = useMemo(() => {
    const map = new Map<string, Plot>()
    blockScopedPlots.forEach(plot => {
      if (plot.grid_row != null && plot.grid_col != null) {
        map.set(`${plot.grid_row},${plot.grid_col}`, plot)
      }
    })
    return map
  }, [blockScopedPlots])

  /** Set of plot ids that pass current filters; used to show/hide plot in slot. */
  const filteredPlotIdSet = useMemo(
    () => new Set(filteredPlots.map(p => p.id)),
    [filteredPlots]
  )

  const handleInitializeBlockUnits = useCallback(async () => {
    if (!project || !profile) return

    const block = activeBlock
    const emptyCount = statusSummary.empty
    const totalSlots = totalSlotsForView

    if (emptyCount === 0) {
      void Swal.fire('No empty slots', 'All slots in this section are already occupied.', 'info')
      return
    }

    const { value: formValues } = await Swal.fire({
      title: `<div class="text-2xl font-bold text-neutral-800">Initialize ${block ? block.name : 'Project'} Units</div>`,
      html: `
        <div class="flex flex-col gap-4 text-left p-2">
          <p class="text-sm text-neutral-500 mb-2">This will create <b>${emptyCount}</b> units in the currently empty slots. All units will be marked as <b>Available</b>.</p>
          
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">Prefix (Optional)</label>
              <input id="swal-prefix" class="swal2-input m-0 w-full text-sm border-neutral-300 rounded-lg" placeholder="e.g. A-" value="${block?.plot_number_series_start || ''}">
            </div>
            <div>
              <label class="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">Starting Number</label>
              <input id="swal-start-num" type="number" class="swal2-input m-0 w-full text-sm border-neutral-300 rounded-lg" placeholder="e.g. 1" value="1">
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">Price per Unit</label>
            <input id="swal-price" type="number" class="swal2-input m-0 w-full text-sm border-neutral-300 rounded-lg" placeholder="Enter amount">
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">Unit Size</label>
              <input id="swal-size" type="number" class="swal2-input m-0 w-full text-sm border-neutral-300 rounded-lg" placeholder="e.g. 1200">
            </div>
            <div>
              <label class="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">Unit Type</label>
              <select id="swal-size-unit" class="swal2-select m-0 w-full text-sm border-neutral-300 rounded-lg h-[54px]">
                <option value="sq ft">sq ft</option>
                <option value="sq yd">sq yd</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">Width (ft)</label>
              <input id="swal-width" type="number" class="swal2-input m-0 w-full text-sm border-neutral-300 rounded-lg" placeholder="Width">
            </div>
            <div>
              <label class="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">Length (ft)</label>
              <input id="swal-length" type="number" class="swal2-input m-0 w-full text-sm border-neutral-300 rounded-lg" placeholder="Length">
            </div>
          </div>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Initialize All Units',
      confirmButtonColor: 'var(--color-primary)',
      cancelButtonText: 'Cancel',
      width: '500px',
      preConfirm: () => {
        const prefix = (document.getElementById('swal-prefix') as HTMLInputElement).value
        const startNum = parseInt((document.getElementById('swal-start-num') as HTMLInputElement).value)
        const price = parseFloat((document.getElementById('swal-price') as HTMLInputElement).value)
        const size = parseFloat((document.getElementById('swal-size') as HTMLInputElement).value)
        const sizeUnit = (document.getElementById('swal-size-unit') as HTMLSelectElement).value
        const widthVal = parseFloat((document.getElementById('swal-width') as HTMLInputElement).value)
        const lengthVal = parseFloat((document.getElementById('swal-length') as HTMLInputElement).value)

        if (isNaN(startNum) || isNaN(price) || isNaN(size)) {
          Swal.showValidationMessage('Starting number, Price, and Size are required.')
          return false
        }

        return { prefix, startNum, price, size, sizeUnit, width: widthVal, length: lengthVal }
      }
    })

    if (formValues) {
      try {
        const { prefix, startNum, price, size, sizeUnit, width: w, length: l } = formValues

        const plotsToCreate: CreatePlotData[] = []
        const cols = baseGridDimensions.cols
        let currentSequence = startNum

        for (let slotIdx = 0; slotIdx < totalSlots; slotIdx++) {
          const r = Math.floor(slotIdx / cols)
          const c = slotIdx % cols

          const existing = plotByPosition.get(`${r},${c}`)
          if (!existing) {
            plotsToCreate.push({
              plot_number: `${prefix}${currentSequence}`,
              grid_row: r,
              grid_col: c,
              status: 'available',
              price,
              plot_size: `${size} ${sizeUnit}`,
              width: isNaN(w) ? undefined : w,
              length: isNaN(l) ? undefined : l,
              dimension_unit: 'ft',
              block_id: block?.id || undefined,
              unit_location: '',
              unit_description: ''
            })
            currentSequence++
          }
        }

        if (plotsToCreate.length === 0) return

        void Swal.fire({
          title: 'Creating Units...',
          text: `Initializing ${plotsToCreate.length} units in sequence.`,
          allowOutsideClick: false,
          didOpen: () => Swal.showLoading()
        })

        await ProjectService.bulkCreatePlots(project.id, plotsToCreate, profile)

        void Swal.fire({
          title: 'Success!',
          text: `${plotsToCreate.length} units have been initialized as Available.`,
          icon: 'success',
          confirmButtonText: 'OK'
        })

        void fetchProject()
      } catch (err) {
        console.error('Initialization failed:', err)
        void Swal.fire('Error', err instanceof Error ? err.message : 'Failed to initialize units', 'error')
      }
    }
  }, [project, profile, activeBlock, statusSummary.empty, totalSlotsForView, baseGridDimensions, plotByPosition, fetchProject])

  const pieChartSegments = useMemo(() => {
    const primarySegments = (['empty', 'available', 'sold', 'hold', 'strong_hold', 'registry', 'resell'] as const).map((status) => ({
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
                  onClick={() => navigate(backNavigationUrl, { state: { fromProjectDetail: true } })}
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

          {/* Block Tabs - Show only when project has blocks */}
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
          <InventoryStatistics
            statusSummary={statusSummary}
            onInitialize={handleInitializeBlockUnits}
            showInitialize={profile?.role === 'organization'}
          />

          {inventoryViewMode === 'grid' ? (
            activeInventoryFiltersCount > 0 && filteredPlots.length === 0 ? (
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
                      {Array.from({ length: totalSlotsForView }, (_, i) => {
                        const gridRow = Math.floor(i / gridCols)
                        const gridCol = i % gridCols
                        const plot = plotByPosition.get(`${gridRow},${gridCol}`) ?? null
                        const showPlot = plot !== null && filteredPlotIdSet.has(plot.id)
                        const statusColors = showPlot && plot ? PLOT_STATUS_COLORS[plot.status] : null
                        const isEditable = plot ? isPlotEditable(plot) : true
                        const tooltipContent = showPlot && plot ? getPlotTooltip(plot) : 'Empty slot \u2022 Click to add unit'

                        return (
                          <div
                            key={`${gridRow}-${gridCol}`}
                            style={{ gridRow: gridRow + 1, gridColumn: gridCol + 1 }}
                          >
                            <PlotBox
                              isEmpty={!showPlot}
                              plot={showPlot && plot ? plot : null}
                              statusColors={statusColors}
                              isEditable={isEditable}
                              onClick={() => handlePlotClick(gridRow, gridCol)}
                              tooltipContent={tooltipContent}
                            />
                          </div>
                        )
                      })}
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
        />
      )}

      {/* Remaining Units Modal - Removed in favor of redirecting to EditProject */}

      {/* Unit Distribution Modal - for manual distribution across multiple blocks */}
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
    </div>
  )
}
