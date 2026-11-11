import React from 'react'

export interface TableSkeletonProps {
  rows?: number
  columns?: number
  compact?: boolean
  showHeader?: boolean
  className?: string
}

export function TableSkeleton({
  rows = 6,
  columns = 6,
  compact = true,
  showHeader = false,
  className = '',
}: TableSkeletonProps) {
  return (
    <div
      className={`w-full overflow-hidden animate-pulse ${className}`}
      aria-busy="true"
      aria-label="Loading table rows"
    >
      {showHeader && (
        <div className="grid gap-4 px-4 py-3 border-b border-neutral-100 bg-neutral-50/70" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, idx) => (
            <div key={idx} className="h-3 bg-neutral-200 rounded w-20" />
          ))}
        </div>
      )}

      <div className="divide-y divide-neutral-100">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className={`grid items-center gap-4 px-4 ${compact ? 'py-2.5' : 'py-4'}`}
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((__, colIdx) => {
              if (colIdx === 0) {
                return (
                  <div key={colIdx} className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-neutral-200 shrink-0" />
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="h-3 bg-neutral-200 rounded w-3/4" />
                      <div className="h-2.5 bg-neutral-100 rounded w-1/2" />
                    </div>
                  </div>
                )
              }

              return (
                <div
                  key={colIdx}
                  className={`h-3 bg-neutral-200 rounded ${
                    colIdx % 2 === 0 ? 'w-3/4' : 'w-2/3'
                  }`}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

export default TableSkeleton
