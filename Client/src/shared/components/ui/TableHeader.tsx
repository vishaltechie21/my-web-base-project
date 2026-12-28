import type { ReactNode } from 'react'

export interface TableHeaderProps {
  title?: ReactNode
  /** One line under the title, usually the row count. */
  subtitle?: ReactNode
  badge?: ReactNode
  /** Search, filters and buttons on the right. */
  children?: ReactNode
}

/** The bar above every table: what it lists, how many, and its controls. */
export function TableHeader({ title, subtitle, badge, children }: TableHeaderProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-4 py-2.5">
      {(title || subtitle || badge) && (
        <div className="min-w-0">
          {title && (
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-neutral-900">
                <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-primary-500" aria-hidden />
                <span>{title}</span>
              </h2>
              {badge}
            </div>
          )}
          {subtitle && <p className="mt-0.5 text-xs font-medium text-neutral-600">{subtitle}</p>}
        </div>
      )}
      {children && <div className="flex flex-wrap items-center gap-2 max-sm:has-[>div>input[type=search]]:w-full sm:gap-2.5">{children}</div>}
    </div>
  )
}
