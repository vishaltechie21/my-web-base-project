import React from 'react'
import type { ReactNode } from 'react'

export interface SectionCardProps {
  title?: string
  subtitle?: string
  icon?: ReactNode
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
    <section className={`rounded-[1.125rem] border border-[#d8ead9] bg-[linear-gradient(180deg,_#f7fcf8,_#ffffff)] shadow-sm ${className}`}>
      {(title || subtitle || icon || action) && (
        <div className="flex flex-col gap-3 border-b border-[#dbe7dc] px-4 py-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            {title && (
              <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-neutral-900">
                {icon && typeof icon === 'string' ? (
                  <i className={`${icon} shrink-0 text-success`}></i>
                ) : icon}
                <span className="min-w-0 break-words">{title}</span>
              </h2>
            )}
            {subtitle ? (
              <p className="mt-1 max-w-full text-sm leading-relaxed text-neutral-500 break-words text-pretty">{subtitle}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      )}
      <div className={`p-4 sm:p-6 ${contentClassName}`}>{children}</div>
    </section>
  )
}

export default SectionCard
