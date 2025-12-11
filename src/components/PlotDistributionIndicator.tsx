import { useMemo } from 'react'
import type { Plot, Block } from '../types/project'

interface PlotDistributionIndicatorProps {
  plots: Plot[]
  blocks: Block[]
  totalUnits?: number // Total project capacity including empty slots
  className?: string
  showWarning?: boolean
}

type DistributionStatus = 'all_unassigned' | 'all_block_assigned' | 'mixed'

export default function PlotDistributionIndicator({
  plots,
  blocks: _blocks,
  totalUnits,
  className = '',
  showWarning = true
}: PlotDistributionIndicatorProps) {
  const distribution = useMemo(() => {
    const actualPlots = plots.length
    const unassignedPlots = plots.filter(p => p.block_id === null || p.block_id === '')
    const blockAssignedPlots = plots.filter(p => p.block_id !== null && p.block_id !== '')
    
    const unassignedCount = unassignedPlots.length
    const blockAssignedCount = blockAssignedPlots.length
    // Use totalUnits (project capacity) if provided, otherwise fall back to actual plots count
    const totalPlots = totalUnits ?? actualPlots

    let status: DistributionStatus
    if (actualPlots === 0) {
      status = 'all_unassigned'
    } else if (unassignedCount === 0) {
      status = 'all_block_assigned'
    } else if (blockAssignedCount === 0) {
      status = 'all_unassigned'
    } else {
      status = 'mixed'
    }

    return {
      totalPlots,
      actualPlots,
      unassignedCount,
      blockAssignedCount,
      status
    }
  }, [plots, totalUnits])

  if (distribution.totalPlots === 0) {
    return null
  }

  const { status, unassignedCount, blockAssignedCount } = distribution

  const getStatusConfig = () => {
    switch (status) {
      case 'all_unassigned':
        return {
          badge: {
            bg: 'bg-info',
            text: 'text-white',
            icon: 'fas fa-file-alt',
            label: 'All Unassigned'
          },
          showWarning: false
        }
      case 'all_block_assigned':
        return {
          badge: {
            bg: 'bg-success',
            text: 'text-white',
            icon: 'fas fa-th-large',
            label: 'All in Blocks'
          },
          showWarning: false
        }
      case 'mixed':
        return {
          badge: {
            bg: 'bg-warning',
            text: 'text-white',
            icon: 'fas fa-exclamation-triangle',
            label: 'Mixed Distribution'
          },
          showWarning: true
        }
    }
  }

  const config = getStatusConfig()

  return (
    <div className={`bg-white border border-neutral-200 rounded-lg p-4 ${className}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-3">
            <div className={`w-10 h-10 ${config.badge.bg} rounded-lg flex items-center justify-center ${config.badge.text}`}>
              <i className={`${config.badge.icon} text-lg`}></i>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-neutral-900">Unit Distribution</h4>
              <p className="text-xs text-neutral-600">Current organization units status</p>
            </div>
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            {/* Unassigned Badge */}
            {unassignedCount > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-info/10 border border-info/20 rounded-lg">
                <i className="fas fa-file-alt text-info text-sm"></i>
                <span className="text-sm font-medium text-neutral-900">
                  <span className="text-info font-semibold">{unassignedCount}</span>
                  {' '}unassigned
                </span>
              </div>
            )}

            {/* Total */}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-neutral-100 border border-neutral-200 rounded-lg">
              <i className="fas fa-calculator text-neutral-600 text-sm"></i>
              <span className="text-sm font-medium text-neutral-700">
                <span className="font-semibold">{distribution.totalPlots}</span>
                {' '}Total Units
              </span>
            </div>
          </div>

          {/* Warning for Mixed Distribution */}
          {status === 'mixed' && showWarning && (
            <div className="mt-3 p-2.5 bg-warning-light border border-warning/30 rounded-lg">
              <div className="flex items-start gap-2">
                <i className="fas fa-info-circle text-warning text-sm mt-0.5"></i>
                <p className="text-xs text-neutral-700">
                  <span className="font-medium">Mixed distribution detected:</span> Some units are assigned to blocks while others remain unassigned. 
                  Consider organizing all units into blocks for better management.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

