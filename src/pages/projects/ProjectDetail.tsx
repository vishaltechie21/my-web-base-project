import { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { ProjectService } from '../../services/projectService'
import type { ProjectWithPlots, Plot } from '../../types/project'
import PlotDetailsModal from '../../components/PlotDetailsModal'
import ZohoStyleFilterPanel, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import Swal from 'sweetalert2'

type InventoryFilterState = {
  includeBlocks: string[]
  excludeBlocks: string[]
  statuses: string[]
  statusOperator: 'include' | 'exclude'
  plotSizes: string[]
  plotSizeOperator: 'include' | 'exclude'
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

// Status labels for display
const STATUS_LABELS: Record<string, string> = {
  available: 'Available',
  sold: 'Sold',
  hold: 'Hold',
  strong_hold: 'Strong Hold'
}

export default function ProjectDetail() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const { data: profile, loading: profileLoading } = useProfile()
  const [project, setProject] = useState<ProjectWithPlots | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedPlot, setSelectedPlot] = useState<{ plot: Plot | null; gridRow: number; gridCol: number } | null>(null)
  const [showPlotModal, setShowPlotModal] = useState(false)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [inventoryFilters, setInventoryFilters] = useState<ZohoFilterData | null>(null)
  const [showInventoryFilters, setShowInventoryFilters] = useState(false)
  const gridContainerRef = useRef<HTMLDivElement>(null)

  // Get blocks and determine if project has blocks
  const hasBlocks = project && project.blocks && project.blocks.length > 0

  const inventoryFilterState = useMemo<InventoryFilterState>(() => {
    const includeBlocks: string[] = []
    const excludeBlocks: string[] = []
    let statusOperator: 'include' | 'exclude' = 'include'
    let plotSizeOperator: 'include' | 'exclude' = 'include'
    const statuses: string[] = []
    const plotSizes: string[] = []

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
    })

    return {
      includeBlocks,
      excludeBlocks,
      statuses,
      statusOperator,
      plotSizes,
      plotSizeOperator
    }
  }, [inventoryFilters])

  const activeInventoryFiltersCount = useMemo(() => {
    if (!inventoryFilters?.fieldFilters) {
      return 0
    }

    return inventoryFilters.fieldFilters.filter((filter: FieldFilter) => {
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
    }).length
  }, [inventoryFilters])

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

  const effectiveBlockId = useMemo(() => {
    if (inventoryFilterState.includeBlocks.length > 0) {
      return inventoryFilterState.includeBlocks[0]
    }
    return selectedBlockId
  }, [inventoryFilterState.includeBlocks, selectedBlockId])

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
    if (!hasBlocks || !project || !effectiveBlockId) {
      return null
    }
    return project.blocks.find(block => block.id === effectiveBlockId) || null
  }, [hasBlocks, project, effectiveBlockId])

  // Collect plots for current context (block vs legacy)
  const blockScopedPlots = useMemo(() => {
    if (!project) return []
    if (hasBlocks) {
      if (effectiveBlockId) {
        return project.plots.filter(plot => plot.block_id === effectiveBlockId)
      }
      return []
    }
    return project.plots
  }, [project, hasBlocks, effectiveBlockId])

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

    return plots
  }, [blockScopedPlots, hasBlocks, inventoryFilterState])

  const isBlockFilterLocked = inventoryFilterState.includeBlocks.length > 0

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

  const handlePlotClick = (gridRow: number, gridCol: number) => {
    if (!project) return

    // Find plot at this grid position within filtered context
    const plot =
      filteredPlots.find(p => p.grid_row === gridRow && p.grid_col === gridCol) || null

    // Only allow editing for Available, Hold, Strong Hold, and empty plots
    // Sold plots cannot be edited
    if (plot && plot.status === 'sold') {
      return // Do not open modal for sold plots
    }

    setSelectedPlot({ plot, gridRow, gridCol })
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
  }

  const getPlotTooltipContent = (plot: Plot | null): string => {
    if (!plot) return 'Click to add unit details'
    
    let content = `Unit: ${plot.plot_number}\nStatus: ${STATUS_LABELS[plot.status]}`
    if (plot.plot_size) content += `\nSize: ${plot.plot_size}`
    if (plot.price) content += `\nPrice: ₹${Number(plot.price).toLocaleString('en-IN')}`
    if (plot.sold_to) content += `\nSold To: ${plot.sold_to}`
    if (plot.sold_by) content += `\nSold By: ${plot.sold_by}`
    if ((plot.status === 'hold' || plot.status === 'strong_hold') && plot.hold_by) {
      content += `\nHold By: ${plot.hold_by}`
    }
    
    // Add note for sold plots that they're not editable
    if (plot.status === 'sold') {
      content += `\n\nNote: This unit is sold and cannot be edited`
    }
    
    return content
  }

  const isPlotEditable = (plot: Plot | null): boolean => {
    // Empty plots and non-sold plots are editable
    if (!plot) return true
    return plot.status !== 'sold'
  }

  const statusSummary = useMemo(() => {
    const summary: Record<string, number> = {
      available: 0,
      hold: 0,
      strong_hold: 0,
      sold: 0
    }
    filteredPlots.forEach(plot => {
      summary[plot.status] = (summary[plot.status] || 0) + 1
    })
    return summary
  }, [filteredPlots])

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

  // Calculate grid dimensions based on selected block or project defaults
  // When no blocks: calculate dimensions to have approximately number_of_plots total cells
  const calculateGridDimensions = (numPlots: number): { rows: number; cols: number } => {
    if (numPlots <= 0) return { rows: 0, cols: 0 }
    // Calculate square-ish grid: rows = sqrt(numPlots), cols = ceil(numPlots/rows)
    const rows = Math.ceil(Math.sqrt(numPlots))
    const cols = Math.ceil(numPlots / rows)
    return { rows, cols }
  }

  const gridDimensions = activeBlock
    ? { rows: activeBlock.grid_rows, cols: activeBlock.grid_cols }
    : calculateGridDimensions(project?.number_of_plots || 0)
  
  const gridRows = gridDimensions.rows
  const gridCols = gridDimensions.cols
  
  // For both projects and blocks: limit to exactly number_of_plots cells
  const maxPlots = activeBlock
    ? activeBlock.number_of_plots
    : (project?.number_of_plots || 0)
  
  // Total boxes to render: exactly maxPlots (not gridRows * gridCols)
  // This ensures we only show the exact number of plots, even if grid is larger
  const totalBoxes = maxPlots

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
              onApplyFilters={handleApplyInventoryFilters}
              onClearFilters={handleClearInventoryFilters}
              activeFilterCount={activeInventoryFiltersCount}
              onClose={() => setShowInventoryFilters(false)}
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
                  onClick={() => navigate('/projects')}
                  className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                  title="Back to Projects"
                >
                  <i className="fas fa-arrow-left text-xl"></i>
                </button>
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-warehouse text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">{project.name}</h1>
                  <p className="text-neutral-600 text-lg">{project.address}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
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

          {/* Block Tabs - Only show if project has blocks */}
          {hasBlocks && (
            <div className="mb-6 bg-background-secondary rounded-lg shadow-lg border border-neutral-200">
              <div className="px-6 pt-4">
                <div className="flex border-b border-neutral-200 overflow-x-auto">
                  {project.blocks.map((block) => (
                    <button
                      key={block.id}
                      type="button"
                      disabled={isBlockFilterLocked}
                      onClick={() => setSelectedBlockId(block.id)}
                      title={isBlockFilterLocked ? 'Block selection is controlled by filters' : undefined}
                      className={`px-6 py-3 font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                        selectedBlockId === block.id
                          ? 'border-b-2 border-primary text-primary'
                          : 'text-neutral-500 hover:text-neutral-700 border-b-2 border-transparent'
                      } ${isBlockFilterLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                    >
                      <i className="fas fa-th-large"></i>
                      {block.name}
                      <span className="text-xs ml-1">({block.number_of_plots} units)</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Block Summary & Legend */}
          <div className="mb-6 bg-background-secondary rounded-2xl shadow-lg border border-neutral-200 p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm text-neutral-500 mb-1">Current View</p>
                <h2 className="text-2xl font-semibold text-neutral-900">
                  {activeBlock ? activeBlock.name : 'All Units'}
                </h2>
                <p className="text-sm text-neutral-600 mt-1">
                  Grid {gridRows}×{gridCols} • {totalBoxes} cells
                  {activeBlock && (
                    <> • {activeBlock.number_of_plots} units configured</>
                  )}
                  {!activeBlock && project && (
                    <> • {project.number_of_plots} units</>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-4">
                {Object.entries(PLOT_STATUS_COLORS).map(([status, colors]) => (
                  <div key={status} className="flex items-center gap-2">
                    <span className={`h-3 w-3 rounded-full ${colors.bg}`}></span>
                    <div>
                      <p className="text-xs font-medium text-neutral-600">
                        {STATUS_LABELS[status]} • {statusSummary[status] || 0}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-neutral-200"></span>
                  <p className="text-xs font-medium text-neutral-600">
                    Empty Units • {totalBoxes - filteredPlots.length}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Plot Map Grid Container - Dynamic layout based on block or project */}
          <div className="p-4 flex justify-center">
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
                // Map cell index to grid position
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
          blockId={effectiveBlockId || undefined}
        />
      )}
    </div>
  )
}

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
          width: '48px',
          height: '48px'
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