import React from 'react'

export interface PageHeaderProps {
  title: React.ReactNode
  subtitle?: React.ReactNode
  icon?: string | React.ReactNode
  actions?: React.ReactNode
  /** Shows a back arrow before the title. */
  onBack?: () => void
  className?: string
}

export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
  onBack,
  className = '',
}: PageHeaderProps) {
  return (
    <div
      className={`print-hide flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-2.5 mb-3 sm:pb-3 sm:mb-4 border-b border-neutral-200/80 ${className}`}
    >
      <div className="min-w-[9rem] flex-1">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              title="Go back"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800"
            >
              <i className="fa-solid fa-arrow-left text-sm" aria-hidden />
            </button>
          )}
          {icon && (
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary-50 text-primary shrink-0">
              {typeof icon === 'string' ? <i className={`${icon} text-sm`} aria-hidden /> : icon}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight leading-snug truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs text-neutral-500 mt-0.5 leading-normal truncate sm:whitespace-normal">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      </div>

      {actions && (
        <div className="page-header-actions ml-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {actions}
        </div>
      )}
    </div>
  )
}

export default PageHeader
