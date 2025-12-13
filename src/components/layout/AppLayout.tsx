import { Outlet } from 'react-router-dom'
import { useEffect, useState, useCallback } from 'react'
import SidebarNav from './SidebarNav'
import HRMSSidebarNav from './HRMSSidebarNav'
import NotificationCentre from '../NotificationCentre'
import ProfileDropdown from './ProfileDropdown'
import Avatar from '../Avatar'
import { useProfile } from '../../hooks/useProfile'
import type { Database } from '../../../supabase/types/database.types'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { useModule } from './module-context'
import { useFeatures } from './FeatureProvider'
import { useFormContext } from './FormContext'
import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../../types/user'
import Swal from 'sweetalert2'

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false)
  const [userData, setUserData] = useState<{
    name: string
    role: Database['public']['Enums']['crm_role']
    profileImage: string | null
  } | null>(null)
  const [profileImageOverride, setProfileImageOverride] = useState<string | null | undefined>(undefined)
  const [organization, setOrganization] = useState<CrmUserProfile | null>(null)
  const [organizationImageError, setOrganizationImageError] = useState(false)
  const [selectedOrgForHRMS, setSelectedOrgForHRMS] = useState<CrmUserProfile | null>(null)
  const { data: profile } = useProfile()
  const { guardState, attemptNavigation } = useNavigationGuard()
  const { activeModule, switchToModule } = useModule()
  const { hasFeature } = useFeatures()
  const { isFormActive, formType, hasUserInteracted } = useFormContext()
  const hasHRMSFeature = hasFeature('hrms')
  
  // Determine if sidebar/navbar should be disabled
  const shouldDisableNavigation = isFormActive && (
    formType === 'edit' || (formType === 'create' && hasUserInteracted)
  )

  const updateUserFromSession = useCallback(() => {
    const savedSession = localStorage.getItem('user_session')
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession)
        setUserData({
          name: parsed.name,
          role: parsed.role as Database['public']['Enums']['crm_role'],
          profileImage: parsed.profile_image ?? null
        })
      } catch (e) {
        console.error('Error parsing session:', e)
        localStorage.removeItem('user_session')
      }
    }
  }, [])

  // Handle sidebar mouse enter/leave for hover functionality
  const handleSidebarMouseEnter = () => {
    setIsSidebarExpanded(true)
  }

  const handleSidebarMouseLeave = () => {
    setIsSidebarExpanded(false)
  }

  // Handle escape key to close mobile sidebar
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sidebarOpen) {
        setSidebarOpen(false)
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [sidebarOpen])

  // Prevent body scroll when mobile sidebar is open
  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }

    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [sidebarOpen])

  // Load user data
  useEffect(() => {
    let isMounted = true
    ;(async () => {
      if (isMounted) {
        updateUserFromSession()
      }
    })()
    return () => {
      isMounted = false
    }
  }, [updateUserFromSession, profile])

  useEffect(() => {
    const handleSessionUpdate = () => {
      updateUserFromSession()
      setProfileImageOverride(undefined)
    }

    const handleProfilePreview = (event: Event) => {
      const detail = (event as CustomEvent<{
        image: string | null
        name?: string
        role?: Database['public']['Enums']['crm_role']
      }>).detail
      setProfileImageOverride(detail?.image ?? null)
      setUserData((prev) => {
        const image = detail?.image ?? null
        if (prev) {
          return { ...prev, profileImage: image }
        }
        if (profile) {
          return { name: profile.name, role: profile.role, profileImage: image }
        }
        return null
      })
    }

    window.addEventListener('sessionUpdated', handleSessionUpdate as EventListener)
    window.addEventListener('profile-image-preview', handleProfilePreview as EventListener)

    return () => {
      window.removeEventListener('sessionUpdated', handleSessionUpdate as EventListener)
      window.removeEventListener('profile-image-preview', handleProfilePreview as EventListener)
    }
  }, [updateUserFromSession, profile])

  useEffect(() => {
    if (profile) {
      setUserData({
        name: profile.name,
        role: profile.role,
        profileImage: profile.profile_image ?? null
      })
    }
  }, [profile])

  // Load selected organization from localStorage for administrators
  useEffect(() => {
    if (profile?.role === 'administrator') {
      const savedOrgId = localStorage.getItem('hrms_selected_organization_id')
      if (savedOrgId) {
        const fetchOrg = async () => {
          const { data: orgData, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', savedOrgId)
            .eq('role', 'organization')
            .single()
          
          if (!error && orgData) {
            setSelectedOrgForHRMS(orgData as unknown as CrmUserProfile)
            setOrganization(orgData as unknown as CrmUserProfile)
          } else {
            localStorage.removeItem('hrms_selected_organization_id')
          }
        }
        fetchOrg()
      }
    }
  }, [profile])

  // Fetch organization for HRMS sidebar logo
  useEffect(() => {
    const fetchOrganization = async () => {
      if (!profile) {
        setOrganization(null)
        return
      }

      try {
        // For administrator, use selected organization if available
        if (profile.role === 'administrator') {
          if (selectedOrgForHRMS) {
            setOrganization(selectedOrgForHRMS)
            return
          }
          setOrganization(null)
          return
        }

        // If user is an organization, use their own profile
        if (profile.role === 'organization') {
          setOrganization(profile)
          return
        }

        // If user has organization_id, fetch the organization
        if (profile.organization_id) {
          const { data: orgData, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', profile.organization_id)
            .eq('role', 'organization')
            .single()

          if (!error && orgData) {
            setOrganization(orgData as unknown as CrmUserProfile)
          } else {
            setOrganization(null)
          }
        } else {
          setOrganization(null)
        }
      } catch (error) {
        console.error('Error fetching organization:', error)
        setOrganization(null)
      }
    }

    fetchOrganization()
  }, [profile, selectedOrgForHRMS])

  // Reset image error when organization changes
  useEffect(() => {
    setOrganizationImageError(false)
  }, [organization?.id, organization?.profile_image])

  function formatRoleLabel(value: Database['public']['Enums']['crm_role'] | null): string {
    if (!value) return 'User'
    switch (value) {
      case 'administrator':
        return 'Administrator'
      case 'organization':
        return 'Organization'
      case 'hr':
        return 'HR Executive'
      case 'manager':
        return 'Manager'
      case 'agent':
        return 'Agent'
      default:
        return 'User'
    }
  }

  useEffect(() => {
    if (profileImageOverride !== undefined && profile?.profile_image === profileImageOverride) {
      setProfileImageOverride(undefined)
    }
  }, [profile?.profile_image, profileImageOverride])

  const displayName = profile?.name ?? userData?.name ?? 'User'
  const displayImage =
    profileImageOverride !== undefined ? profileImageOverride : profile?.profile_image ?? userData?.profileImage ?? null

  const dropdownData:
    | {
        name: string
        role: Database['public']['Enums']['crm_role']
        profileImage: string | null
      }
    | null = profile
    ? { name: profile.name, role: profile.role, profileImage: profile.profile_image ?? null }
    : userData

  const isHRMSModule = activeModule === 'hrms'
  const sidebarBrand = isHRMSModule ? 'Maxpine HRMS' : 'Maxpine CRM'

  const handleSidebarLogoClick = async () => {
    const targetPath = isHRMSModule ? '/hrms' : '/dashboard'
    const ok = await attemptNavigation(targetPath)
    if (ok) {
      // Force a full hard refresh so the entire application state is reset
      window.location.href = targetPath
    }
  }

  const handleSelectOrganizationForHRMS = async () => {
    if (!profile || profile.role !== 'administrator') return

    try {
      // Fetch all organizations
      const { data: organizations, error } = await supabase
        .from('users')
        .select('id, name, email')
        .eq('role', 'organization')
        .eq('parent_id', profile.id)
        .order('name')

      if (error) throw error

      if (!organizations || organizations.length === 0) {
        await Swal.fire({
          title: 'No Organizations',
          text: 'No organizations found. Please create an organization first.',
          icon: 'info',
          confirmButtonText: 'OK'
        })
        return
      }

      // Create options object for Swal select
      const inputOptions: Record<string, string> = {}
      organizations.forEach(org => {
        inputOptions[org.id] = `${org.name}${org.email ? ` (${org.email})` : ''}`
      })

      const { value: selectedOrgId, isDismissed } = await Swal.fire({
        title: selectedOrgForHRMS ? 'Change Organization' : 'Select Organization',
        text: selectedOrgForHRMS 
          ? `Currently viewing: ${selectedOrgForHRMS.name}. Choose a different organization to view HRMS.`
          : 'Choose an organization to view HRMS',
        input: 'select',
        inputOptions,
        inputValue: selectedOrgForHRMS?.id || '',
        inputPlaceholder: 'Select an organization',
        showCancelButton: true,
        confirmButtonText: selectedOrgForHRMS ? 'Change' : 'Select',
        cancelButtonText: 'Cancel',
        inputValidator: (value) => {
          if (!value) {
            return 'You need to select an organization'
          }
          return null
        }
      })

      if (isDismissed || !selectedOrgId) {
        return
      }

      // Fetch full organization data
      const { data: orgData, error: orgError } = await supabase
        .from('users')
        .select('*')
        .eq('id', selectedOrgId)
        .eq('role', 'organization')
        .single()

      if (orgError || !orgData) {
        throw new Error('Failed to load organization data')
      }

      // Save selected organization
      const selectedOrg = orgData as unknown as CrmUserProfile
      setSelectedOrgForHRMS(selectedOrg)
      setOrganization(selectedOrg)
      localStorage.setItem('hrms_selected_organization_id', selectedOrg.id)

      // Navigate to HRMS
      await attemptNavigation('/hrms')
    } catch (error) {
      console.error('Error selecting organization:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to load organizations',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  return (
    <div className="h-screen overflow-hidden bg-neutral-50 text-neutral-900">
      <div className="flex h-full">
        {/* Desktop Sidebar */}
        {activeModule === 'crm' && (
          <aside
            className={`hidden ${isSidebarExpanded ? 'w-72' : 'w-20'} shrink-0 border-r bg-white/95 backdrop-blur-lg shadow-lg lg:block transition-all duration-300 relative overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
            onMouseEnter={handleSidebarMouseEnter}
            onMouseLeave={handleSidebarMouseLeave}
          >
            <div className="h-16 border-b border-neutral-200 px-3 lg:px-6 font-semibold text-primary flex items-center justify-center relative bg-gradient-to-r from-primary/5 to-primary/10">
              <div
                className="flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity duration-200"
                onClick={() => { void handleSidebarLogoClick() }}
                title="Go to Dashboard"
              >
                <img src="/logo.png" alt="Maxpine CRM" className="w-12 h-12 object-contain" />
                {isSidebarExpanded && <span className="text-primary font-bold">{sidebarBrand}</span>}
              </div>
            </div>
            <SidebarNav collapsed={!isSidebarExpanded} />
          </aside>
        )}

        {/* HRMS Desktop Sidebar */}
        {activeModule === 'hrms' && (
          <aside
            className={`hidden ${isSidebarExpanded ? 'w-72' : 'w-20'} shrink-0 border-r bg-white/95 backdrop-blur-lg shadow-lg lg:block transition-all duration-300 relative overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
            onMouseEnter={handleSidebarMouseEnter}
            onMouseLeave={handleSidebarMouseLeave}
          >
            <div className="h-16 border-b border-neutral-200 px-3 lg:px-6 font-semibold text-primary flex items-center justify-center relative bg-gradient-to-r from-primary/5 to-primary/10">
              <div className="flex items-center gap-2 w-full">
                <div
                  className="flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity duration-200 flex-1"
                  onClick={() => { void handleSidebarLogoClick() }}
                  title="Go to HRMS Dashboard"
                >
                  {organization && organization.profile_image && !organizationImageError ? (
                    <img
                      src={organization.profile_image}
                      alt={organization.name}
                      className="w-12 h-12 object-contain rounded-xl"
                      onError={() => setOrganizationImageError(true)}
                    />
                  ) : organization ? (
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center">
                      <Avatar name={organization.name} imageSrc={organization.profile_image} size="md" className="rounded-xl" />
                    </div>
                  ) : (
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
                      <i className="fas fa-user-tie text-white text-xl"></i>
                    </div>
                  )}
                  {isSidebarExpanded && <span className="text-primary font-bold">{sidebarBrand}</span>}
                </div>
                {profile?.role === 'administrator' && selectedOrgForHRMS && isSidebarExpanded && (
                  <button
                    onClick={async () => await handleSelectOrganizationForHRMS()}
                    className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                    title="Change Organization"
                  >
                    <i className="fas fa-exchange-alt text-sm"></i>
                  </button>
                )}
              </div>
            </div>
            <HRMSSidebarNav collapsed={!isSidebarExpanded} />
          </aside>
        )}

        {/* Mobile Sidebar Overlay */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" aria-hidden="true">
            <div
              className="absolute inset-0 bg-black/30 transition-opacity duration-300"
              onClick={() => setSidebarOpen(false)}
            ></div>
            <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out translate-x-0">
              <div className="h-16 border-b border-neutral-200 px-6 font-semibold text-primary flex items-center justify-between bg-gradient-to-r from-primary/5 to-primary/10">
                <div className="flex items-center gap-2 flex-1">
                  <div
                    className="flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity duration-200 flex-1"
                    onClick={async () => {
                      const targetRoute = isHRMSModule ? '/hrms' : '/dashboard'
                      const navigated = await attemptNavigation(targetRoute)
                      if (navigated) {
                        setSidebarOpen(false)
                      }
                    }}
                  >
                    {isHRMSModule ? (
                      organization && organization.profile_image && !organizationImageError ? (
                        <img
                          src={organization.profile_image}
                          alt={organization.name}
                          className="w-12 h-12 object-contain rounded-xl"
                          onError={() => setOrganizationImageError(true)}
                        />
                      ) : organization ? (
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center">
                          <Avatar name={organization.name} imageSrc={organization.profile_image} size="md" className="rounded-xl" />
                        </div>
                      ) : (
                        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
                          <i className="fas fa-user-tie text-white text-xl"></i>
                        </div>
                      )
                    ) : (
                      <img src="/logo.png" alt="Maxpine CRM" className="w-12 h-12 object-contain" />
                    )}
                    <span className="text-primary font-bold">{sidebarBrand}</span>
                  </div>
                  {profile?.role === 'administrator' && selectedOrgForHRMS && isHRMSModule && (
                    <button
                      onClick={async () => {
                        await handleSelectOrganizationForHRMS()
                        setSidebarOpen(false)
                      }}
                      className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                      title="Change Organization"
                      aria-label="Change Organization"
                    >
                      <i className="fas fa-exchange-alt text-sm"></i>
                    </button>
                  )}
                </div>
                <button
                  aria-label="Close sidebar"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 shadow-sm hover:bg-neutral-50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-200 cursor-pointer"
                  onClick={() => setSidebarOpen(false)}
                >
                  <i className="fa-solid fa-xmark text-lg" aria-hidden></i>
                </button>
              </div>
              {isHRMSModule ? (
                <HRMSSidebarNav onNavigate={() => setSidebarOpen(false)} />
              ) : (
                <SidebarNav onNavigate={() => setSidebarOpen(false)} />
              )}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div 
            className="flex h-16 shrink-0 items-center justify-between border-b border-neutral-200 bg-white/95 px-3 lg:px-6 shadow-sm relative z-50 w-full"
            style={{ opacity: 1, filter: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none' }}
          >
            <div className="flex items-center gap-3">
              <button
                aria-label="Open sidebar"
                className="rounded-lg p-3 hover:bg-neutral-100 lg:hidden transition-colors duration-200 cursor-pointer"
                onClick={() => setSidebarOpen(true)}
                disabled={shouldDisableNavigation}
              >
                <i className="fa-solid fa-bars text-neutral-600 text-lg" aria-hidden></i>
              </button>
              <div className="hidden lg:flex items-center text-sm font-semibold text-neutral-800 gap-2">
                <Avatar name={displayName} imageSrc={displayImage} size="sm" />
                <span>Welcome, {displayName}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Module Switcher */}
              {/* Hide CRM toggle for "other" role unless they have CRM features explicitly granted */}
              {hasHRMSFeature && profile?.role !== 'hr' && (
                (profile?.role !== 'other' || (profile.features && profile.features.some(f => f !== 'hrms'))) && (
                  <div className="flex items-center gap-2 border-r border-neutral-200 pr-3 mr-2">
                    <button
                      onClick={() => { void attemptNavigation('/dashboard') }}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors duration-200 cursor-pointer ${
                        activeModule === 'crm'
                          ? 'bg-primary text-white'
                          : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                      }`}
                      title="Switch to CRM"
                    >
                      <i className="fas fa-briefcase mr-1.5"></i>
                      <span className="hidden sm:inline">CRM</span>
                    </button>
                    {profile?.role === 'administrator' && selectedOrgForHRMS ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => { void attemptNavigation('/hrms') }}
                          disabled={guardState.disabled}
                          aria-disabled={guardState.disabled}
                          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors duration-200 ${guardState.disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${
                            activeModule === 'hrms'
                              ? 'bg-primary text-white'
                              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                          }`}
                          title={`HRMS - ${selectedOrgForHRMS.name}`}
                        >
                          <i className="fas fa-user-tie mr-1.5"></i>
                          <span className="hidden sm:inline">HRMS</span>
                          <span className="ml-1 text-xs opacity-75 hidden md:inline truncate max-w-[100px]">({selectedOrgForHRMS.name})</span>
                        </button>
                        <button
                          onClick={async () => await handleSelectOrganizationForHRMS()}
                          disabled={guardState.disabled}
                          aria-disabled={guardState.disabled}
                          className={`px-2 py-1.5 rounded-lg text-sm font-medium transition-colors duration-200 ${guardState.disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${
                            activeModule === 'hrms'
                              ? 'bg-primary/20 text-primary hover:bg-primary/30'
                              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                          }`}
                          title="Change Organization"
                        >
                          <i className="fas fa-exchange-alt"></i>
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={async () => {
                          if (profile?.role === 'administrator') {
                            // Show organization selection modal if no organization is selected
                            await handleSelectOrganizationForHRMS()
                          } else {
                            void attemptNavigation('/hrms')
                          }
                        }}
                        disabled={guardState.disabled}
                        aria-disabled={guardState.disabled}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors duration-200 ${guardState.disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${
                          activeModule === 'hrms'
                            ? 'bg-primary text-white'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                        title="Switch to HRMS"
                      >
                        <i className="fas fa-user-tie mr-1.5"></i>
                        <span className="hidden sm:inline">HRMS</span>
                      </button>
                    )}
                  </div>
                )
              )}
              <NotificationCentre />
              <ProfileDropdown userData={dropdownData} avatarImage={displayImage} formatRoleLabel={formatRoleLabel} />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 lg:p-6 bg-neutral-50 w-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}