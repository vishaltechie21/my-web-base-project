/**
 * Multi Select Dropdown Component
 * Multi-select dropdown for filter values
 */

import React, { useState, useRef, useEffect } from 'react'

interface MultiSelectDropdownProps {
  options: string[]
  value: string[]
  onChange: (value: string[]) => void
  placeholder?: string
  className?: string
}

export default function MultiSelectDropdown({
  options,
  value,
  onChange,
  placeholder = "Select options",
  className = ""
}: MultiSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const filteredOptions = options.filter(option =>
    option.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleOptionToggle = (option: string) => {
    const newValue = value.includes(option)
      ? value.filter(v => v !== option)
      : [...value, option]
    onChange(newValue)
  }

  const handleRemoveValue = (option: string) => {
    onChange(value.filter(v => v !== option))
  }

  const displayText = value.length === 0 
    ? placeholder 
    : value.length === 1 
      ? value[0] 
      : `${value.length} selected`

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full text-left text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent flex items-center justify-between"
      >
        <span className={value.length === 0 ? 'text-neutral-500' : ''}>
          {displayText}
        </span>
        <i className={`fas fa-chevron-down text-xs transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}></i>
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-neutral-300 rounded-md shadow-lg max-h-60 overflow-hidden">
          {/* Search Input */}
          <div className="p-2 border-b border-neutral-200">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search options..."
              className="w-full text-sm border border-neutral-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>

          {/* Options */}
          <div className="max-h-48 overflow-y-auto">
            {filteredOptions.length === 0 ? (
              <div className="p-3 text-sm text-neutral-500 text-center">
                No options found
              </div>
            ) : (
              filteredOptions.map(option => (
                <label
                  key={option}
                  className="flex items-center p-2 hover:bg-neutral-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={value.includes(option)}
                    onChange={() => handleOptionToggle(option)}
                    className="mr-2 text-primary focus:ring-primary"
                  />
                  <span className="text-sm text-neutral-700">{option}</span>
                </label>
              ))
            )}
          </div>
        </div>
      )}

      {/* Selected Values */}
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {value.map(option => (
            <span
              key={option}
              className="inline-flex items-center bg-primary/10 text-primary border border-primary/20 rounded px-2 py-1 text-xs"
            >
              {option}
              <button
                onClick={() => handleRemoveValue(option)}
                className="ml-1 text-primary hover:text-primary-dark transition-colors duration-200"
              >
                <i className="fas fa-times text-xs"></i>
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
