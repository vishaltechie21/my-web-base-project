/**
 * User Selector Component
 * User selection dropdown for filter values
 */

import React, { useState, useRef, useEffect } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../../types/user'

interface UserSelectorProps {
  value: string | string[]
  onChange: (value: string | string[]) => void
  multiple?: boolean
  placeholder?: string
  className?: string
  users?: Array<{ id: string; name: string; email: string; role: string }>
}

export default function UserSelector({
  value,
  onChange,
  multiple = false,
  placeholder = "Select user",
  className = "",
  users = []
}: UserSelectorProps) {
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

  // Filter users based on search term
  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleUserSelect = (user: { id: string; name: string; email: string; role: string }) => {
    if (multiple) {
      const currentValue = Array.isArray(value) ? value : []
      const newValue = currentValue.includes(user.id)
        ? currentValue.filter(id => id !== user.id)
        : [...currentValue, user.id]
      onChange(newValue)
    } else {
      onChange(user.id)
      setIsOpen(false)
    }
  }

  const handleRemoveUser = (userId: string) => {
    if (multiple && Array.isArray(value)) {
      onChange(value.filter(id => id !== userId))
    }
  }

  const getSelectedUsers = () => {
    if (multiple && Array.isArray(value)) {
      return users.filter(user => value.includes(user.id))
    } else if (!multiple && typeof value === 'string') {
      return users.filter(user => user.id === value)
    }
    return []
  }

  const displayText = () => {
    const selectedUsers = getSelectedUsers()
    if (selectedUsers.length === 0) return placeholder
    if (selectedUsers.length === 1) return selectedUsers[0].name
    return `${selectedUsers.length} selected`
  }

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full text-left text-sm border border-neutral-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent flex items-center justify-between"
      >
        <span className={getSelectedUsers().length === 0 ? 'text-neutral-500' : ''}>
          {displayText()}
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
              placeholder="Search users..."
              className="w-full text-sm border border-neutral-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>

          {/* Users List */}
          <div className="max-h-48 overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <div className="p-3 text-sm text-neutral-500 text-center">
                No users found
              </div>
            ) : (
              filteredUsers.map(user => {
                const isSelected = multiple 
                  ? Array.isArray(value) && value.includes(user.id)
                  : value === user.id

                return (
                  <div
                    key={user.id}
                    onClick={() => handleUserSelect(user)}
                    className={`flex items-center p-2 hover:bg-neutral-50 cursor-pointer ${
                      isSelected ? 'bg-primary/10' : ''
                    }`}
                  >
                    {multiple && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleUserSelect(user)}
                        className="mr-2 text-primary focus:ring-primary"
                      />
                    )}
                    <div className="flex-1">
                      <div className="text-sm font-medium text-neutral-800">
                        {user.name}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {user.email} • {user.role}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* Selected Users */}
      {multiple && Array.isArray(value) && value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {getSelectedUsers().map(user => (
            <span
              key={user.id}
              className="inline-flex items-center bg-primary/10 text-primary border border-primary/20 rounded px-2 py-1 text-xs"
            >
              {user.name}
              <button
                onClick={() => handleRemoveUser(user.id)}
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
