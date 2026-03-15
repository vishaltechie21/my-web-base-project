import React from 'react'
import type { ReactNode } from 'react'

export interface SectionCardProps {
  title?: string
  subtitle?: string
  icon?: string
  action?: ReactNode
  children?: ReactNode
  className?: string
  contentClassName?: string
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  subtitle,
  icon,
  action,
  children,
  className = '',
  contentClassName = ''
}) => {
  return (
    <section className={`rounded-[18px] border border-[#d8ead9] bg-[linear-gradient(180deg,_#f7fcf8,_#ffffff)] shadow-sm ${className}`}>
      {(title || subtitle || icon || action) && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#dbe7dc] px-6 py-4">
          <div className="min-w-0">
            {title && (
              <h2 className="flex items-center gap-2 text-base font-semibold text-neutral-900">
                {icon ? <i className={`${icon} text-success`}></i> : null}
                <span>{title}</span>
              </h2>
            )}
            {subtitle ? <p className="mt-1 text-sm text-neutral-500">{subtitle}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      )}
      <div className={`p-6 ${contentClassName}`}>{children}</div>
    </section>
  )
}

export default SectionCard
