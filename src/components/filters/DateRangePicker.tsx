/**
 * Date Range Picker Component
 * Custom date range picker for filter values
 */

import React, { useState } from 'react'

interface DateRangePickerProps {
  value: [string, string]
  onChange: (value: [string, string]) => void
  placeholder?: string
  className?: string
}

export default function DateRangePicker({
  value,
  onChange,
  placeholder = "Select date range",
  className = ""
}: DateRangePickerProps) {
  const [startDate, setStartDate] = useState(value[0] || '')
  const [endDate, setEndDate] = useState(value[1] || '')

  const handleStartDateChange = (date: string) => {
    setStartDate(date)
    onChange([date, endDate])
  }

  const handleEndDateChange = (date: string) => {
    setEndDate(date)
    onChange([startDate, date])
  }

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      <input
        type="date"
        value={startDate}
        onChange={(e) => handleStartDateChange(e.target.value)}
        className="text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
        placeholder="Start date"
      />
      <span className="text-neutral-500 text-sm">to</span>
      <input
        type="date"
        value={endDate}
        onChange={(e) => handleEndDateChange(e.target.value)}
        className="text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
        placeholder="End date"
      />
    </div>
  )
}
