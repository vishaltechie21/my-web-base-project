import { useState, useRef, useEffect } from 'react'
import { useAuth } from '@core/auth/auth-context'
import { useNavigate, useLocation } from 'react-router-dom'
import Avatar from '@shared/components/Avatar'
import { CompactTablesToggle, InstallAppButton } from '@shared/components/ui'
import AccentPicker from '@shared/theme/AccentPicker'
import Swal from 'sweetalert2'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { useModule } from '@app/providers/module-context'
import type { Database } from '@shared/types/db'

interface ProfileDropdownProps {
  userData: {
    name: string
    role: Database['public']['Enums']['crm_role']
    profileImage: string | null
    designation?: string | null
  } | null
  avatarImage?: string | null
  formatRoleLabel: (value: Database['public']['Enums']['crm_role'] | null) => string
}

export default function ProfileDropdown({ userData, avatarImage, formatRoleLabel }: ProfileDropdownProps) {
  const { user, signOut } = useAuth()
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

  async function openPage(path: string) {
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
    await attemptNavigation(path)
  }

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
      <div className="relative" ref={dropdownRef}>
        
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex h-8 items-center gap-2 rounded-lg pl-0.5 pr-0.5 md:pr-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-colors cursor-pointer"
          aria-label="Profile menu"
          aria-expanded={isOpen}
        >
          <Avatar
            name={userData?.name || 'User'}
            imageSrc={avatarImage !== undefined ? avatarImage : userData?.profileImage ?? null}
            size="sm"
            className="!h-7 !w-7 !text-[11px] shadow-none"
          />
          <span className="hidden md:block max-w-[120px] truncate text-xs font-semibold text-neutral-700">
            {userData?.name || 'User'}
          </span>
          <i className={`hidden md:inline-block fa-solid fa-chevron-down text-neutral-400 text-[9px] transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} aria-hidden></i>
        </button>

        
        {isOpen && (
          <>
            <div
              className="fixed inset-0 z-[9998]"
              onClick={() => setIsOpen(false)}
            />
            <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-24px)] bg-white rounded-xl shadow-xl border border-neutral-200 z-[9999] overflow-hidden">
              <div className="px-4 py-3.5 border-b border-neutral-200 bg-gradient-to-r from-primary-50/60 via-white to-primary-50/20">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={userData?.name || 'User'}
                    imageSrc={avatarImage !== undefined ? avatarImage : userData?.profileImage ?? null}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-neutral-900 truncate">{userData?.name || 'User'}</div>
                    {user?.email && <div className="text-xs text-neutral-500 truncate">{user.email}</div>}
                    <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-50 text-primary border border-primary/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                      {userData?.designation || formatRoleLabel(userData?.role ?? null)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-1.5 space-y-0.5">
                <button
                  onClick={async () => {
                    const profilePath = activeModule === 'hrms' || location.pathname.startsWith('/hrms') 
                      ? '/hrms/profile' 
                      : '/profile'
                    await openPage(profilePath)
                  }}
                  disabled={signOutGuard.disabled}
                  aria-disabled={signOutGuard.disabled}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors duration-150 ${
                    signOutGuard.disabled 
                      ? 'text-neutral-400 cursor-not-allowed' 
                      : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer'
                  }`}
                >
                  <i className="fa-solid fa-user-gear w-4 text-neutral-400" aria-hidden />
                  <span>Profile Settings</span>
                </button>

                {(activeModule === 'hospital' || activeModule === 'factory' || activeModule === 'hrms') && (
                  <button
                    type="button"
                    onClick={() => void openPage(`/${activeModule}/tutorials`)}
                    disabled={signOutGuard.disabled}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors duration-150 ${
                      signOutGuard.disabled 
                        ? 'text-neutral-400 cursor-not-allowed' 
                        : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer'
                    }`}
                  >
                    <i className="fa-solid fa-circle-play w-4 text-neutral-400" aria-hidden />
                    <span>Tutorials</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false)
                    window.open('/login?new=1', '_blank', 'noopener,noreferrer')
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors duration-150 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                >
                  <i className="fa-solid fa-user-plus w-4 text-neutral-400" aria-hidden />
                  <span>Log in as another user (new tab)</span>
                </button>


                {/*
                  Returns null unless the app can actually be installed, so on
                  a browser that cannot this leaves no dead menu item behind.
                */}
                <div className="px-1 py-0.5">
                  <InstallAppButton size="sm" variant="ghost" fullWidth />
                </div>
                <div className="border-t border-neutral-100 my-1" />

                <div className="px-3 py-1.5">
                  <p className="mb-1.5 text-xs font-semibold text-neutral-700">Accent color</p>
                  <AccentPicker />
                </div>
                <div className="px-3 py-1.5">
                  <CompactTablesToggle />
                </div>
                <div className="border-t border-neutral-100 my-1" />

                <button
                  onClick={handleLogoutClick}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors duration-150 ${
                    signOutGuard.disabled 
                      ? 'text-neutral-400 cursor-not-allowed' 
                      : 'text-error hover:bg-error-light cursor-pointer'
                  }`}
                  aria-disabled={signOutGuard.disabled}
                >
                  <i className="fa-solid fa-right-from-bracket w-4 text-error" aria-hidden />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  )
}
