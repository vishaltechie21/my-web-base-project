import { useMemo } from 'react'
import type { Block, Plot } from '../../../../types/project'

type BlockTabsProps = {
  blocks: Block[]
  selectedBlockId: string | null
  onSelectBlock: (blockId: string) => void
  isDisabled: boolean
  plots: Plot[]
  hasBlocks: boolean
}

/**
 * BlockTabs Component - Block selection tabs for grid view
 * Shows all blocks and "Other" tab for unassigned units (only when blocks exist)
 */
export default function BlockTabs({
  blocks,
  selectedBlockId,
  onSelectBlock,
  isDisabled,
  plots,
  hasBlocks
}: BlockTabsProps) {
  const hasUnassignedPlots = plots.some(p => p.block_id === null)

  const actualCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    blocks.forEach(b => counts[b.id] = 0)
    plots.forEach(p => {
      if (p.block_id && counts[p.block_id] !== undefined) {
        counts[p.block_id]++
      }
    })
    return counts
  }, [blocks, plots])

  return (
    <div className="mb-6 bg-background-secondary rounded-lg shadow-lg border border-neutral-200">
      <div className="px-6 pt-4">
        <div className="flex border-b border-neutral-200 overflow-x-auto">
          
          {blocks.map((block) => {
            const displayCount = Math.max(actualCounts[block.id] || 0, block.number_of_plots || 0)
            return (
              <button
                key={block.id}
                type="button"
                disabled={isDisabled}
                onClick={() => onSelectBlock(block.id)}
                title={isDisabled ? 'Block selection is controlled by filters or view mode' : undefined}
                className={`px-6 py-3 font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                  selectedBlockId === block.id
                    ? 'border-b-2 border-primary text-primary'
                    : 'text-neutral-500 hover:text-neutral-700 border-b-2 border-transparent'
                } ${isDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
              >
                <i className="fas fa-th-large"></i>
                {block.name}
                <span className="text-xs ml-1">({displayCount} units)</span>
              </button>
            )
          })}
          
          
          {hasBlocks && hasUnassignedPlots && (
            <button
              key="other"
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectBlock('other')}
              title={isDisabled ? 'Block selection is controlled by filters or view mode' : undefined}
              className={`px-6 py-3 font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                selectedBlockId === 'other'
                  ? 'border-b-2 border-primary text-primary'
                  : 'text-neutral-500 hover:text-neutral-700 border-b-2 border-transparent'
              } ${isDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
            >
              <i className="fas fa-folder"></i>
              Other
              <span className="text-xs ml-1">
                ({plots.filter(p => p.block_id === null).length} units)
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

