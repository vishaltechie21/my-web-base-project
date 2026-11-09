import { useState, useRef, memo } from 'react'
import type { Plot } from '../../../../types/project'
import { PLOT_BOX_SIZE_PX } from '../../../../constants/inventory'
import { STATUS_LABELS } from '../../../../constants/inventory'

type PlotBoxProps = {
  isEmpty: boolean
  plot: Plot | null
  statusColors: { bg: string; text: string; border: string } | null
  isEditable: boolean
  isClickable?: boolean
  onClick: () => void
  tooltipContent: string
}

/**
 * PlotBox Component - Individual plot/unit box in grid view
 * Shows unit number, status, and handles click interactions
 */
const PlotBox = memo(function PlotBox({
  isEmpty,
  plot,
  statusColors,
  isEditable: _isEditable,
  isClickable = true,
  onClick,
  tooltipContent
}: PlotBoxProps) {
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
        onClick={isClickable ? onClick : undefined}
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
          ${isClickable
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
        title={undefined}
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
      {showTooltip && isClickable && tooltipContent && typeof window !== 'undefined' && (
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

export default PlotBox

