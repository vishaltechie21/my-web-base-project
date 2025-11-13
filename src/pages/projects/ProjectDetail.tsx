import { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { ProjectService } from '../../services/projectService'
import type { ProjectWithPlots, Plot } from '../../types/project'
import PlotDetailsModal from '../../components/PlotDetailsModal'
import Swal from 'sweetalert2'

// Plot status colors mapping
const PLOT_STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  available: {
    bg: 'bg-success',
    text: 'text-success-dark',
    border: 'border-success'
  },
  sold: {
    bg: 'bg-error',
    text: 'text-error-dark',
    border: 'border-error'
  },
  hold: {
    bg: 'bg-warning',
    text: 'text-warning-dark',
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
  const gridContainerRef = useRef<HTMLDivElement>(null)

  // Optimization: Memoize plot positions map for faster lookups (must be before conditional returns)
  const plotsByPosition = useMemo(() => {
    if (!project) return new Map<string, Plot>()
    const map = new Map<string, Plot>()
    project.plots.forEach(plot => {
      map.set(`${plot.grid_row}-${plot.grid_col}`, plot)
    })
    return map
  }, [project?.plots])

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

    // Find plot at this grid position
    const plot = project.plots.find(
      p => p.grid_row === gridRow && p.grid_col === gridCol
    ) || null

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

  // Get plot at position (using optimized lookup)
  const getPlotAtPosition = (gridRow: number, gridCol: number): Plot | null => {
    if (!project) return null
    return getPlotAtPositionOptimized(gridRow, gridCol)
  }

  const getPlotTooltipContent = (plot: Plot | null): string => {
    if (!plot) return 'Click to add plot details'
    
    let content = `Plot: ${plot.plot_number}\nStatus: ${STATUS_LABELS[plot.status]}`
    if (plot.plot_size) content += `\nSize: ${plot.plot_size}`
    if (plot.price) content += `\nPrice: ₹${Number(plot.price).toLocaleString('en-IN')}`
    if (plot.sold_to) content += `\nSold To: ${plot.sold_to}`
    if (plot.sold_by) content += `\nSold By: ${plot.sold_by}`
    
    // Add note for sold plots that they're not editable
    if (plot.status === 'sold') {
      content += `\n\nNote: This plot is sold and cannot be edited`
    }
    
    return content
  }

  const isPlotEditable = (plot: Plot | null): boolean => {
    // Empty plots and non-sold plots are editable
    if (!plot) return true
    return plot.status !== 'sold'
  }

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

  const gridRows = project?.number_of_plots || 0
  const gridCols = 10 // Fixed 10 columns
  const totalBoxes = gridRows * gridCols

  // For large grids, enable scrolling
  const isLargeGrid = gridRows > 50

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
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
      </div>

      {/* Plot Map Grid Container - n rows × 10 columns layout */}
      <div
        ref={gridContainerRef}
        className="w-full bg-neutral-50 p-3 rounded-lg border border-neutral-300"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${gridCols}, 50px)`,
          gap: '0',
          maxHeight: 'calc(100vh - 300px)',
          maxWidth: '100%',
          margin: '0 auto',
          overflow: isLargeGrid ? 'auto' : 'hidden',
          position: 'relative',
          borderCollapse: 'separate',
          borderSpacing: 0
        }}
      >
        {Array.from({ length: totalBoxes }, (_, index) => {
          const gridRow = Math.floor(index / gridCols)
          const gridCol = index % gridCols
          const plot = getPlotAtPositionOptimized(gridRow, gridCol)
          const isEmpty = !plot
          const statusColors = plot ? PLOT_STATUS_COLORS[plot.status] : null
          const isEditable = isPlotEditable(plot)
          const isLastCol = gridCol === gridCols - 1
          const isLastRow = gridRow === gridRows - 1

          return (
            <PlotBox
              key={`${gridRow}-${gridCol}`}
              isEmpty={isEmpty}
              plot={plot}
              statusColors={statusColors}
              isEditable={isEditable}
              onClick={() => handlePlotClick(gridRow, gridCol)}
              tooltipContent={getPlotTooltipContent(plot)}
              isLastCol={isLastCol}
              isLastRow={isLastRow}
              gridRow={gridRow}
              gridCol={gridCol}
            />
          )
        })}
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
  tooltipContent,
  isLastCol,
  isLastRow,
  gridRow,
  gridCol
}: {
  isEmpty: boolean
  plot: Plot | null
  statusColors: { bg: string; text: string; border: string } | null
  isEditable: boolean
  onClick: () => void
  tooltipContent: string
  isLastCol: boolean
  isLastRow: boolean
  gridRow: number
  gridCol: number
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
          w-full
          h-full
          relative
          ${isEditable
            ? 'cursor-pointer hover:scale-105 hover:z-10 hover:ring-2 hover:ring-primary/50'
            : 'cursor-not-allowed opacity-75'
          }
          ${isEmpty
            ? 'bg-white hover:bg-neutral-50'
            : statusColors
              ? `${statusColors.bg} ${statusColors.text}`
              : 'bg-white'
          }
        `}
        style={{
          width: '100%',
          height: '100%',
          maxWidth: '50px',
          maxHeight: '50px',
          boxSizing: 'border-box',
          margin: 0,
          padding: 0,
          border: 'none',
          outline: '0.5px solid',
          outlineColor: isEmpty 
            ? 'rgb(82, 82, 82)' 
            : statusColors 
              ? 'rgb(31, 41, 55)' 
              : 'rgb(82, 82, 82)',
          outlineOffset: '-0.5px'
        }}
        title={!isEditable ? 'This plot is sold and cannot be edited' : undefined}
      >
        {isEmpty ? (
          <i className="fas fa-plus text-neutral-500" style={{ fontSize: 'clamp(8px, 1.2vw, 14px)' }}></i>
        ) : (
          <span 
            className="font-bold select-none"
            style={{ 
              fontSize: 'clamp(7px, 1vw, 11px)',
              lineHeight: '1',
              textShadow: statusColors ? '0 1px 2px rgba(0,0,0,0.4)' : '0 1px 1px rgba(255,255,255,0.8)',
              color: statusColors ? '#ffffff' : '#1f2937',
              fontWeight: '700'
            }}
          >
            {plot?.plot_number}
          </span>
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

