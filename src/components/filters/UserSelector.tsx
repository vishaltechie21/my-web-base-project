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
        <div className="absolute z-50 w-full mt-1 bg-white border border-neutral-300 rounded-lg shadow-xl max-h-60 overflow-hidden animate-in fade-in-0 zoom-in-95 duration-200">
          {/* Search Input */}
          <div className="p-3 border-b border-neutral-200 bg-neutral-50">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 text-sm"></i>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search users..."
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
                <i className="fas fa-users mr-1"></i>
                {filteredUsers.length} user{filteredUsers.length !== 1 ? 's' : ''} found
              </div>
            )}
          </div>

          {/* Users List */}
          <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-neutral-300 scrollbar-track-neutral-100">
            {filteredUsers.length === 0 ? (
              <div className="p-4 text-center">
                <i className="fas fa-user-slash text-neutral-300 text-2xl mb-2"></i>
                <div className="text-sm text-neutral-500">
                  {searchTerm ? 'No users found' : 'No users available'}
                </div>
                {searchTerm && (
                  <div className="text-xs text-neutral-400 mt-1">
                    Try searching by name or email
                  </div>
                )}
              </div>
            ) : (
              filteredUsers.map((user, index) => {
                const isSelected = multiple 
                  ? Array.isArray(value) && value.includes(user.id)
                  : value === user.id

                return (
                  <div
                    key={user.id}
                    onClick={() => handleUserSelect(user)}
                    className={`flex items-center p-3 hover:bg-primary/5 cursor-pointer transition-all duration-150 ${
                      isSelected ? 'bg-primary/10' : ''
                    } ${index === 0 ? 'rounded-t-none' : ''}`}
                  >
                    {multiple && (
                      <div className="relative mr-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleUserSelect(user)}
                          className="sr-only"
                        />
                        <div className={`w-4 h-4 border-2 rounded flex items-center justify-center transition-all duration-200 ${
                          isSelected 
                            ? 'bg-primary border-primary' 
                            : 'border-neutral-300 hover:border-primary'
                        }`}>
                          {isSelected && (
                            <i className="fas fa-check text-white text-xs animate-in zoom-in-50 duration-200"></i>
                          )}
                        </div>
                      </div>
                    )}
                    <div className="flex-1">
                      <div className="flex items-center">
                        <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                          <i className="fas fa-user text-primary text-sm"></i>
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-neutral-800">
                            {user.name}
                          </div>
                          <div className="text-xs text-neutral-500 flex items-center">
                            <i className="fas fa-envelope mr-1"></i>
                            {user.email}
                            <span className="mx-2">•</span>
                            <span className="capitalize">{user.role}</span>
                          </div>
                        </div>
                        {isSelected && (
                          <i className="fas fa-check-circle text-primary text-sm"></i>
                        )}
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
        <div className="mt-3 flex flex-wrap gap-2">
          {getSelectedUsers().map(user => (
            <span
              key={user.id}
              className="inline-flex items-center bg-primary/10 text-primary border border-primary/20 rounded-full px-3 py-1 text-xs font-medium animate-in fade-in-0 slide-in-from-left-2 duration-200"
            >
              <div className="w-4 h-4 bg-primary/20 rounded-full flex items-center justify-center mr-2">
                <i className="fas fa-user text-primary text-xs"></i>
              </div>
              {user.name}
              <button
                onClick={() => handleRemoveUser(user.id)}
                className="ml-2 text-primary hover:text-primary-dark transition-colors duration-200 hover:bg-primary/20 rounded-full p-0.5"
                title="Remove user"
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
