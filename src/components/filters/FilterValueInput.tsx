/**
 * Filter Value Input Component
 * Dynamic input component based on field type and operator
 */

import React, { useState, useEffect } from 'react'
import type { FilterField } from '../../types/filter'
import DateRangePicker from './DateRangePicker'
import MultiSelectDropdown from './MultiSelectDropdown'
import UserSelector from './UserSelector'

interface FilterValueInputProps {
  field: FilterField
  operator: string
  value: any
  onChange: (value: any) => void
  userRole: string
  users?: Array<{ id: string; name: string; email: string; role: string }>
}

export default function FilterValueInput({
  field,
  operator,
  value,
  onChange,
  userRole,
  users = []
}: FilterValueInputProps) {
  const [inputValue, setInputValue] = useState(value || '')

  useEffect(() => {
    setInputValue(value || '')
  }, [value])

  const handleInputChange = (newValue: any) => {
    setInputValue(newValue)
    onChange(newValue)
  }

  // Don't show input for empty operators
  if (['is empty', 'is not empty'].includes(operator)) {
    return null
  }

  // Date inputs
  if (field.type === 'date') {
    if (operator === 'is between') {
      return (
        <DateRangePicker
          value={Array.isArray(inputValue) && inputValue.length === 2 ? inputValue as [string, string] : ['', '']}
          onChange={handleInputChange}
          placeholder="Select date range"
        />
      )
    } else if (['is before', 'is after'].includes(operator)) {
      return (
        <div className="relative">
          <i className="fas fa-calendar-alt absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm"></i>
          <input
            type="date"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            className="text-sm border border-neutral-300 rounded-md pl-9 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 min-w-[160px]"
          />
        </div>
      )
    } else if (['is today', 'is yesterday', 'is this week', 'is last week', 'is this month', 'is last month', 'is this year', 'is last year'].includes(operator)) {
      return null // No input needed for these operators
    } else {
      return (
        <div className="relative">
          <i className="fas fa-calendar-alt absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm"></i>
          <input
            type="date"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            className="text-sm border border-neutral-300 rounded-md pl-9 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 min-w-[160px]"
          />
        </div>
      )
    }
  }

  // Number inputs
  if (field.type === 'number') {
    if (operator === 'is between') {
      return (
        <div className="flex items-center space-x-2">
          <input
            type="number"
            placeholder="Min"
            value={Array.isArray(inputValue) ? inputValue[0] || '' : ''}
            onChange={(e) => {
              const newValue = Array.isArray(inputValue) ? inputValue : ['', '']
              newValue[0] = e.target.value
              handleInputChange(newValue)
            }}
            className="text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent w-20"
          />
          <span className="text-neutral-500">to</span>
          <input
            type="number"
            placeholder="Max"
            value={Array.isArray(inputValue) ? inputValue[1] || '' : ''}
            onChange={(e) => {
              const newValue = Array.isArray(inputValue) ? inputValue : ['', '']
              newValue[1] = e.target.value
              handleInputChange(newValue)
            }}
            className="text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent w-20"
          />
        </div>
      )
    } else {
      return (
        <div className="relative">
          <i className="fas fa-hashtag absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm"></i>
          <input
            type="number"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="Enter number"
            className="text-sm border border-neutral-300 rounded-md pl-9 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 min-w-[140px]"
          />
        </div>
      )
    }
  }

  // Select inputs
  if (field.type === 'select') {
    if (['is any of', 'is none of'].includes(operator)) {
      return (
        <MultiSelectDropdown
          options={field.options || []}
          value={Array.isArray(inputValue) ? inputValue : []}
          onChange={handleInputChange}
          placeholder="Select options"
          className="min-w-[160px]"
        />
      )
    } else {
      return (
        <div className="relative">
          <i className="fas fa-list absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm"></i>
          <select
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            className="text-sm border border-neutral-300 rounded-md pl-9 pr-8 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 min-w-[160px] appearance-none bg-white"
          >
            <option value="">Select {field.label.toLowerCase()}...</option>
            {field.options?.map(option => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <i className="fas fa-chevron-down absolute right-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm pointer-events-none"></i>
        </div>
      )
    }
  }

  // User inputs
  if (field.type === 'user') {
    if (['is any of', 'is none of'].includes(operator)) {
      return (
        <UserSelector
          value={Array.isArray(inputValue) ? inputValue : []}
          onChange={handleInputChange}
          multiple={true}
          placeholder="Select users"
          className="min-w-[160px]"
          users={users}
        />
      )
    } else if (['is me', 'is not me'].includes(operator)) {
      return null // No input needed for these operators
    } else {
      return (
        <UserSelector
          value={inputValue}
          onChange={handleInputChange}
          multiple={false}
          placeholder="Select user"
          className="min-w-[140px]"
          users={users}
        />
      )
    }
  }

  // Text inputs (default)
  return (
    <div className="relative">
      <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm"></i>
      <input
        type="text"
        value={inputValue}
        onChange={(e) => handleInputChange(e.target.value)}
        placeholder={`Search ${field.label.toLowerCase()}...`}
        className="text-sm border border-neutral-300 rounded-md pl-9 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 min-w-[160px]"
      />
      {inputValue && (
        <button
          onClick={() => handleInputChange('')}
          className="absolute right-3 top-1/2 transform -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors duration-200"
          title="Clear search"
        >
          <i className="fas fa-times text-sm"></i>
        </button>
      )}
    </div>
  )
}
