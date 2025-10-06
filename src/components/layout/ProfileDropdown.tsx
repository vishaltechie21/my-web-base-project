import { useState, useRef, useEffect } from 'react'
import { useAuth } from './auth-context'
import { useNavigate } from 'react-router-dom'
import Avatar from '../Avatar'
import ConfirmationDialog from '../ConfirmationDialog'
import type { Database } from '../../../supabase/types/database.types'

interface ProfileDropdownProps {
  userData: { name: string; role: string } | null
  formatRoleLabel: (value: Database["public"]["Enums"]["crm_role"] | null) => string
}

export default function ProfileDropdown({ userData, formatRoleLabel }: ProfileDropdownProps) {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  function handleLogoutClick() {
    setIsOpen(false)
    setShowLogoutConfirm(true)
  }

  async function handleConfirmLogout() {
    setShowLogoutConfirm(false)
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <div className="relative" ref={dropdownRef}>
      {/* Profile Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary transition-all duration-200"
        aria-label="Profile menu"
      >
        <Avatar name={userData?.name || 'User'} size="sm" />
        <div className="hidden sm:block text-left">
          <div className="text-sm font-semibold text-gray-800">{userData?.name || 'User'}</div>
          <div className="text-xs text-gray-500">{formatRoleLabel(userData?.role as Database["public"]["Enums"]["crm_role"])}</div>
        </div>
        <i className={`fa-solid fa-chevron-down text-gray-400 text-xs transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} aria-hidden></i>
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 top-12 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-[9999] overflow-hidden">
          {/* Profile Header */}
          <div className="px-4 py-3 border-b border-gray-200 bg-gradient-to-r from-primary/5 to-primary/10">
            <div className="flex items-center gap-3">
              <Avatar name={userData?.name || 'User'} size="lg" />
              <div>
                <div className="text-sm font-semibold text-gray-900">{userData?.name || 'User'}</div>
                <div className="text-xs text-gray-500">{formatRoleLabel(userData?.role as Database["public"]["Enums"]["crm_role"])}</div>
              </div>
            </div>
          </div>

          {/* Menu Items */}
          <div className="py-2">
            <button
              onClick={() => {
                setIsOpen(false)
                // Add profile settings navigation here if needed
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors duration-200"
            >
              <i className="fa-solid fa-user-cog text-gray-400 w-4" aria-hidden></i>
              <span>Profile Settings</span>
            </button>
            
            <button
              onClick={() => {
                setIsOpen(false)
                // Add preferences navigation here if needed
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors duration-200"
            >
              <i className="fa-solid fa-cog text-gray-400 w-4" aria-hidden></i>
              <span>Preferences</span>
            </button>
            
            <div className="border-t border-gray-200 my-1"></div>
            
            <button
              onClick={handleLogoutClick}
              className="flex w-full items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors duration-200"
            >
              <i className="fa-solid fa-right-from-bracket text-red-500 w-4" aria-hidden></i>
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>

    {/* Logout Confirmation Dialog - Rendered outside relative container */}
    <ConfirmationDialog
      isOpen={showLogoutConfirm}
      onClose={() => setShowLogoutConfirm(false)}
      onConfirm={handleConfirmLogout}
      title="Sign Out"
      message="Are you sure you want to sign out? You'll need to log in again to access your account."
      confirmText="Sign Out"
      cancelText="Cancel"
      confirmButtonColor="red"
    />
    </>
  )
}
