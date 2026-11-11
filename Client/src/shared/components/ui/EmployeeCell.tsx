import React from 'react'
import Avatar from '@shared/components/Avatar'

export interface EmployeeCellProps {
  name?: string | null
  email?: string | null
  subtitle?: string | null
  imageSrc?: string | null
  size?: 'sm' | 'md'
  className?: string
}

export function EmployeeCell({
  name,
  email,
  subtitle,
  imageSrc,
  size = 'sm',
  className = '',
}: EmployeeCellProps) {
  const displayName = name?.trim() || 'Unknown'
  const secondaryText = subtitle?.trim() || email?.trim() || ''

  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      <Avatar
        name={displayName}
        imageSrc={imageSrc ?? null}
        size={size === 'md' ? 'md' : 'sm'}
        className="shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs sm:text-sm font-semibold text-neutral-900 truncate leading-tight">
          {displayName}
        </p>
        {secondaryText && (
          <p
            className="text-[11px] text-neutral-600 truncate leading-tight mt-0.5"
            title={secondaryText}
          >
            {secondaryText}
          </p>
        )}
      </div>
    </div>
  )
}

export default EmployeeCell
