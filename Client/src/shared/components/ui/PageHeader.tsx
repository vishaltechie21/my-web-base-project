import React from 'react'

export interface PageHeaderBreadcrumb {
  label: string
  href?: string
}

export interface PageHeaderProps {
  title: string
  subtitle?: string
  icon?: string | React.ReactNode
  breadcrumbs?: PageHeaderBreadcrumb[]
  actions?: React.ReactNode
  className?: string
}

export function PageHeader({
  title,
  subtitle,
  icon,
  breadcrumbs,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 mb-4 border-b border-neutral-200/80 ${className}`}
    >
      <div className="min-w-0 flex-1">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1 flex items-center gap-1.5 text-xs text-neutral-400">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <i className="fa-solid fa-chevron-right text-[8px] opacity-60" aria-hidden />}
                {crumb.href ? (
                  <a href={crumb.href} className="hover:text-primary transition-colors truncate">
                    {crumb.label}
                  </a>
                ) : (
                  <span className="font-semibold text-neutral-600 truncate">{crumb.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-2.5">
          {icon && (
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary-50 text-primary shrink-0">
              {typeof icon === 'string' ? <i className={`${icon} text-sm`} aria-hidden /> : icon}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-neutral-900 tracking-tight leading-tight truncate">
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
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          {actions}
        </div>
      )}
    </div>
  )
}

export default PageHeader
