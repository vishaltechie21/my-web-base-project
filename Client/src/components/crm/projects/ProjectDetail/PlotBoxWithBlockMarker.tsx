import { useState, useRef, memo } from 'react'
import type { Plot } from '../../../../types/project'
import { STATUS_LABELS } from '../../../../constants/inventory'

type PlotBoxWithBlockMarkerProps = {
  isEmpty: boolean
  plot: Plot | null
  statusColors: { bg: string; text: string; border: string } | null
  isEditable: boolean
  isClickable?: boolean
  onClick: () => void
  tooltipContent: string
  blockColor: { border: string; bg: string; dot: string; dotOpacity?: string; name: string }
  blockNameMap: Record<string, string>
}

/**
 * PlotBoxWithBlockMarker Component - Plot box with block indicator
 * Used in list view to show which block a unit belongs to
 */
const PlotBoxWithBlockMarker = memo(function PlotBoxWithBlockMarker({
  isEmpty,
  plot,
  statusColors,
  isEditable: _isEditable,
  isClickable = true,
  onClick,
  tooltipContent,
  blockColor,
  blockNameMap
}: PlotBoxWithBlockMarkerProps) {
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
          rounded-md
          border-2
          ${blockColor.border}
          shadow-sm
          ${isClickable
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
            : isClickable
              ? (blockNameMap[plot?.block_id || ''] || blockColor.name)
              : undefined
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

export default PlotBoxWithBlockMarker

