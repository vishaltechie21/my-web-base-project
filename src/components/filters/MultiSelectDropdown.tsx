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
        <div className="absolute z-50 w-full mt-1 bg-white border border-neutral-300 rounded-lg shadow-xl max-h-60 overflow-hidden animate-in fade-in-0 zoom-in-95 duration-200">
          {/* Search Input */}
          <div className="p-3 border-b border-neutral-200 bg-neutral-50">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm"></i>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search options..."
                className="w-full text-sm border border-neutral-300 rounded-md pl-9 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 bg-white"
                autoFocus
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors duration-200"
                >
                  <i className="fas fa-times text-sm"></i>
                </button>
              )}
            </div>
            {searchTerm && (
              <div className="mt-2 text-xs text-neutral-500">
                <i className="fas fa-info-circle mr-1"></i>
                {filteredOptions.length} option{filteredOptions.length !== 1 ? 's' : ''} found
              </div>
            )}
          </div>

          {/* Options */}
          <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-neutral-300 scrollbar-track-neutral-100">
            {filteredOptions.length === 0 ? (
              <div className="p-4 text-center">
                <i className="fas fa-search text-neutral-300 text-2xl mb-2"></i>
                <div className="text-sm text-neutral-500">
                  {searchTerm ? 'No options found' : 'No options available'}
                </div>
                {searchTerm && (
                  <div className="text-xs text-neutral-400 mt-1">
                    Try a different search term
                  </div>
                )}
              </div>
            ) : (
              filteredOptions.map((option, index) => (
                <label
                  key={option}
                  className={`flex items-center p-3 hover:bg-primary/5 cursor-pointer transition-all duration-150 ${
                    value.includes(option) ? 'bg-primary/10' : ''
                  } ${index === 0 ? 'rounded-t-none' : ''}`}
                >
                  <div className="relative">
                    <input
                      type="checkbox"
                      checked={value.includes(option)}
                      onChange={() => handleOptionToggle(option)}
                      className="sr-only"
                    />
                    <div className={`w-4 h-4 border-2 rounded flex items-center justify-center transition-all duration-200 ${
                      value.includes(option) 
                        ? 'bg-primary border-primary' 
                        : 'border-neutral-300 hover:border-primary'
                    }`}>
                      {value.includes(option) && (
                        <i className="fas fa-check text-white text-xs animate-in zoom-in-50 duration-200"></i>
                      )}
                    </div>
                  </div>
                  <span className="ml-3 text-sm text-neutral-700 font-medium">{option}</span>
                  {value.includes(option) && (
                    <i className="fas fa-check-circle text-primary ml-auto text-sm"></i>
                  )}
                </label>
              ))
            )}
          </div>
        </div>
      )}

      {/* Selected Values */}
      {value.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {value.map(option => (
            <span
              key={option}
              className="inline-flex items-center bg-primary/10 text-primary border border-primary/20 rounded-full px-3 py-1 text-xs font-medium animate-in fade-in-0 slide-in-from-left-2 duration-200"
            >
              <i className="fas fa-check-circle mr-1 text-xs"></i>
              {option}
              <button
                onClick={() => handleRemoveValue(option)}
                className="ml-2 text-primary hover:text-primary-dark transition-colors duration-200 hover:bg-primary/20 rounded-full p-0.5"
                title="Remove option"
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
