import { useState, useRef, useEffect } from 'react'
import { useAuth } from './auth-context'
import { useNavigate, useLocation } from 'react-router-dom'
import Avatar from '../Avatar'
import Swal from 'sweetalert2'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { useModule } from './module-context'
import {
  ChevronDown,
  Settings,
  LogOut,
  User
} from 'lucide-react'
import type { Database } from '../../../../supabase/types/database.types'

interface ProfileDropdownProps {
  userData: {
    name: string
    role: Database['public']['Enums']['crm_role']
    profileImage: string | null
  } | null
  avatarImage?: string | null
  formatRoleLabel: (value: Database['public']['Enums']['crm_role'] | null) => string
}

export default function ProfileDropdown({ userData, avatarImage, formatRoleLabel }: ProfileDropdownProps) {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { attemptNavigation } = useNavigationGuard()
  const { activeModule } = useModule()
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const defaultGuardMessage = 'Please save or cancel your changes before signing out.'
  const [signOutGuard, setSignOutGuard] = useState<{ disabled: boolean; message: string }>({
    disabled: false,
    message: defaultGuardMessage
  })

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

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<{ disabled?: boolean; message?: string }>
      const disabled = Boolean(customEvent.detail?.disabled)
      const messageFromDetail = customEvent.detail?.message?.trim()

      setSignOutGuard({
        disabled,
        message: messageFromDetail && messageFromDetail.length > 0 ? messageFromDetail : defaultGuardMessage
      })
    }

    window.addEventListener('lead-profile-edit-state-change', handler as EventListener)

    return () => {
      window.removeEventListener('lead-profile-edit-state-change', handler as EventListener)
    }
  }, [defaultGuardMessage])

  async function handleLogoutClick() {
    if (signOutGuard.disabled) {
      await Swal.fire({
        title: 'Finish Editing',
        text: signOutGuard.message,
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    setIsOpen(false)

    const result = await Swal.fire({
      title: 'Sign Out',
      text: "Are you sure you want to sign out? You'll need to log in again to access your account.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-gray-500)',
      confirmButtonText: 'Sign Out',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (result.isConfirmed) {
      await signOut()
      navigate('/login', { replace: true })
    }
  }

  return (
    <>
      <div className="relative z-[70]" ref={dropdownRef}>
        {/* Profile Button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2 rounded-full border border-[#dbead9] bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 shadow-sm hover:bg-primary-50 hover:border-primary/30 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all duration-300 cursor-pointer whitespace-nowrap"
          aria-label="Profile menu"
        >
          <Avatar
            name={userData?.name || 'User'}
            imageSrc={avatarImage !== undefined ? avatarImage : userData?.profileImage ?? null}
            size="sm"
          />
          <div className="hidden sm:block text-left">
            <div className="text-xs font-bold text-neutral-800 leading-tight">{userData?.name || 'User'}</div>
            <div className="text-[10px] text-primary/70 font-semibold uppercase tracking-wider">{formatRoleLabel(userData?.role ?? null)}</div>
          </div>
          <ChevronDown className={`w-3.5 h-3.5 text-primary/40 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
        </button>

        {/* Dropdown Menu - Positioned with animation */}
        {isOpen && (
          <div className="absolute right-0 top-full mt-3 w-72 min-w-[18rem] bg-white rounded-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] border border-[#dbead9] z-[9999] overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
            {/* Profile Header */}
            <div className="px-5 py-4 border-b border-[#dbead9] bg-[linear-gradient(135deg,_#f6fff7,_#ffffff)]">
              <div className="flex items-center gap-3">
                <Avatar
                  name={userData?.name || 'User'}
                  imageSrc={avatarImage !== undefined ? avatarImage : userData?.profileImage ?? null}
                  size="lg"
                />
                <div>
                  <div className="text-sm font-semibold text-neutral-900">{userData?.name || 'User'}</div>
                  <div className="text-xs text-neutral-500">{formatRoleLabel(userData?.role ?? null)}</div>
                </div>
              </div>
            </div>

            {/* Menu Items */}
            <div className="py-2">
              <button
                onClick={async () => {
                  if (signOutGuard.disabled) {
                    await Swal.fire({
                      title: 'Finish Editing',
                      text: signOutGuard.message,
                      icon: 'info',
                      confirmButtonText: 'OK'
                    })
                    return
                  }
                  setIsOpen(false)
                  // Navigate to HRMS profile if in HRMS module, otherwise to regular profile
                  const profilePath = activeModule === 'hrms' || location.pathname.startsWith('/hrms') 
                    ? '/hrms/profile' 
                    : '/profile'
                  await attemptNavigation(profilePath)
                }}
                disabled={signOutGuard.disabled}
                aria-disabled={signOutGuard.disabled}
                className={`flex w-full items-center gap-3 px-4 py-2 text-sm transition-colors duration-200 ${signOutGuard.disabled ? 'text-neutral-400 cursor-not-allowed' : 'text-neutral-700 hover:bg-neutral-50 cursor-pointer'}`}
              >
                <Settings className={`w-4 h-4 ${signOutGuard.disabled ? 'text-neutral-400' : 'text-neutral-400'}`} aria-hidden />
                <span>Profile Settings</span>
              </button>

              <div className="border-t border-neutral-200 my-1"></div>

              <button
                onClick={handleLogoutClick}
                className={`flex w-full items-center gap-3 px-4 py-2 text-sm transition-colors duration-200 ${signOutGuard.disabled ? 'text-neutral-400 cursor-not-allowed' : 'text-error hover:bg-error-light cursor-pointer'}`}
                aria-disabled={signOutGuard.disabled}
              >
                <LogOut className={`w-4 h-4 ${signOutGuard.disabled ? 'text-neutral-400' : 'text-error'}`} aria-hidden />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}