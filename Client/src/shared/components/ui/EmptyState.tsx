import React from 'react'

export interface EmptyStateProps {
  icon?: string | React.ReactNode
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  action?: React.ReactNode
  compact?: boolean
  className?: string
}

export function EmptyState({
  icon = 'fa-folder-open',
  title,
  description,
  actionLabel,
  onAction,
  action,
  compact = false,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-8 px-4' : 'py-12 px-6'
      } ${className}`}
      role="status"
    >
      <div
        className={`${
          compact ? 'w-12 h-12 mb-3' : 'w-16 h-16 mb-4'
        } rounded-full bg-primary-50 border border-primary-100 flex items-center justify-center text-primary`}
        aria-hidden="true"
      >
        {typeof icon === 'string' ? (
          <i className={`fas ${icon} ${compact ? 'text-lg' : 'text-2xl'}`} />
        ) : (
          icon
        )}
      </div>

      <h3
        className={`${
          compact ? 'text-sm' : 'text-base'
        } font-semibold text-neutral-800`}
      >
        {title}
      </h3>

      {description && (
        <p className="text-xs sm:text-sm text-neutral-600 mt-1 max-w-md">
          {description}
        </p>
      )}

      {(action || (actionLabel && onAction)) && (
        <div className="mt-4">
          {action ?? (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default EmptyState
