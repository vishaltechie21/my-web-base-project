import React from 'react'
import { formatLeaveDateRange } from '@shared/utils/dateFormat'

export interface DateRangeCellProps {
  startDate?: string | Date | null
  endDate?: string | Date | null
  isShortLeave?: boolean
  slDate?: string | Date | null
  slStartTime?: string | null
  slHours?: number | null
  className?: string
}

export function DateRangeCell({
  startDate,
  endDate,
  isShortLeave = false,
  slDate,
  slStartTime,
  slHours,
  className = '',
}: DateRangeCellProps) {
  const rangeText = formatLeaveDateRange(startDate, endDate, {
    isShortLeave,
    slDate,
  })

  return (
    <div className={`min-w-0 ${className}`}>
      <span className="text-xs font-medium text-neutral-800 whitespace-nowrap block">
        {rangeText}
      </span>
      {isShortLeave && (slStartTime || slHours) && (
        <span className="text-[11px] text-sky-700 font-medium whitespace-nowrap block mt-0.5">
          {slStartTime ? `${slStartTime}` : ''}
          {slStartTime && slHours ? ' · ' : ''}
          {slHours ? `${slHours}h` : ''}
        </span>
      )}
    </div>
  )
}

export default DateRangeCell
