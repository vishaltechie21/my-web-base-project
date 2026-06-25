import { Outlet, useLocation } from 'react-router-dom'
import { useEffect, useState, useCallback, useMemo } from 'react'
import SidebarNav from './SidebarNav'
import HRMSSidebarNav from './HRMSSidebarNav'
import NotificationCentre from '../NotificationCentre'
import ProfileDropdown from './ProfileDropdown'
import Avatar from '../Avatar'
import { useProfile } from '../../hooks/useProfile'
import type { Database } from '../../types/db'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { useModule } from './module-context'
import { useFeatures } from '../../hooks/useFeatures'
import { useFormContext } from '../../hooks/useFormContext'
import { SessionContextApi } from '../../services/sessionContextService'
import type { CrmUserProfile } from '../../types/user'
import CallOverlay from '../CallOverlay'
import Swal from 'sweetalert2'
import { usePermissions } from './permissions-context'
import { useAuthorizationAccess } from './authorization-context'
import { canAccessCrmModule, canAccessHrmsModule, resolveCrmEntryRoute } from '../../utils/resolveHomeRoute'
import GlobalBirthdayBanner from './GlobalBirthdayBanner'
import { ActivityTracker } from './ActivityTracker'

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false)
  
  const [autoSidebarMode, setAutoSidebarMode] = useState(true)
  const [userData, setUserData] = useState<{
    name: string
    role: Database['public']['Enums']['crm_role']
    profileImage: string | null
    designation?: string | null
  } | null>(null)
  const [profileImageOverride, setProfileImageOverride] = useState<string | null | undefined>(undefined)
  const [organization, setOrganization] = useState<CrmUserProfile | null>(null)
  const [organizationImageError, setOrganizationImageError] = useState(false)
  const [selectedOrgForHRMS, setSelectedOrgForHRMS] = useState<CrmUserProfile | null>(null)
  const [availableOrgsCount, setAvailableOrgsCount] = useState<number>(0)
  const { data: profile } = useProfile()
  const { attemptNavigation } = useNavigationGuard()
  const { activeModule, setActiveModule } = useModule()
  const { hasFeature } = useFeatures()
  const { isFormActive, formType, hasUserInteracted } = useFormContext()
  const { hasPermission } = usePermissions()
  const { can } = useAuthorizationAccess()
  const showCrmModule = canAccessCrmModule(profile ?? null, hasPermission, hasFeature, can)
  const showHrmsModule = canAccessHrmsModule(profile ?? null, hasPermission, hasFeature)
  const showModuleToggle =
    showCrmModule && showHrmsModule && (hasFeature('hrms') || hasFeature('personal_hrms'))

  const location = useLocation()

  const pageHint = useMemo(() => {
    const path = location.pathname
    if (path === '/dashboard') return 'Dashboard'
    if (path === '/hrms' || path === '/hrms/') return 'HRMS Dashboard'
    if (path.startsWith('/leads/profile/')) return 'Lead profile'
    if (path.startsWith('/hrms/')) {
      const seg = path.replace(/\/hrms\/?/, '').split('/').filter(Boolean)[0]
      if (!seg) return 'HRMS overview'
      return seg.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    }
    const parts = path.split('/').filter(Boolean)
    const last = parts[parts.length - 1]
    if (last && /^[0-9a-f-]{8,}$/i.test(last) && parts.length > 1) {
      const prev = parts[parts.length - 2]
      return prev ? prev.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Details'
    }
    return (last ?? 'Home').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  }, [location.pathname])

  const normalizeRole = useCallback((role: string | null | undefined): Database['public']['Enums']['crm_role'] => {
    if (role === 'subadmin') return 'sub_admin'
    if (role === 'employee' || role === 'hr_manager') return 'user'
    return (role as Database['public']['Enums']['crm_role']) || 'user'
  }, [])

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
          role: normalizeRole(parsed.role),
          profileImage: parsed.profile_image ?? null,
          designation: parsed.designation ?? null
        })
      } catch (e) {
        console.error('Error parsing session:', e)
        localStorage.removeItem('user_session')
      }
    }
  }, [normalizeRole])

  // Handle sidebar mouse enter/leave for hover functionality
  // Only expand/collapse on hover if autoSidebarMode is enabled
  const handleSidebarMouseEnter = () => {
    if (autoSidebarMode) setIsSidebarExpanded(true)
  }
  const handleSidebarMouseLeave = () => {
    if (autoSidebarMode) setIsSidebarExpanded(false)
  }
  // Manual open/close for sidebar in manual mode
  const handleManualSidebarOpen = () => setIsSidebarExpanded(true)
  const handleManualSidebarClose = () => setIsSidebarExpanded(false)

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
      ; (async () => {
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
          return { name: profile.name, role: normalizeRole(profile.role), profileImage: image, designation: profile.designation ?? null }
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
  }, [updateUserFromSession, profile, normalizeRole])

  useEffect(() => {
    if (profile) {
      setUserData({
        name: profile.name,
        role: normalizeRole(profile.role),
        profileImage: profile.profile_image ?? null,
        designation: profile.designation ?? null
      })
    }
  }, [profile, normalizeRole])

  // Load selected organization from localStorage for administrators
  useEffect(() => {
    if (profile?.role === 'administrator') {
      const savedOrgId = localStorage.getItem('hrms_selected_organization_id')

      const fetchOrg = async (orgId: string) => {
        try {
          const orgData = await SessionContextApi.getOrganizationProfile(orgId)
          if (orgData) {
            setSelectedOrgForHRMS(orgData)
            setOrganization(orgData)
          } else {
            localStorage.removeItem('hrms_selected_organization_id')
          }
        } catch {
          localStorage.removeItem('hrms_selected_organization_id')
        }
      }

      if (savedOrgId) {
        void fetchOrg(savedOrgId)
      } else {
        // Auto-select first organization if none saved in localStorage
        const autoSelect = async () => {
          try {
            const organizations = await SessionContextApi.listOrganizationsSummary()
            if (organizations && organizations.length > 0) {
              const firstOrgId = organizations[0].id
              localStorage.setItem('hrms_selected_organization_id', firstOrgId)
              void fetchOrg(firstOrgId)
              // Notify components about the auto-selection
              window.dispatchEvent(new Event('hrmsOrgChanged'))
            }
          } catch (e) {
            console.error('Error auto-selecting organization in AppLayout:', e)
          }
        }
        void autoSelect()
      }

      // Fetch organizations count for conditional UI
      const fetchOrgsCount = async () => {
        try {
          const count = await SessionContextApi.getOrganizationsCount()
          setAvailableOrgsCount(count)
        } catch {
          setAvailableOrgsCount(0)
        }
      }
      void fetchOrgsCount()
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
          try {
            const orgData = await SessionContextApi.getOrganizationProfile(profile.organization_id)
            if (orgData) {
              setOrganization(orgData)
            } else {
              setOrganization(null)
            }
          } catch (error) {
            console.error('Error fetching organization:', error)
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
        return 'Hr Head'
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
      designation?: string | null
    }
    | null = profile
      ? { name: profile.name, role: normalizeRole(profile.role), profileImage: profile.profile_image ?? null, designation: profile.designation ?? null }
      : userData

  const isHRMSModule = activeModule === 'hrms'
  const sidebarBrand = isHRMSModule ? 'HRMSHUB' : 'CRMHUB'
  const birthdayOrganizationId =
    profile?.role === 'organization'
      ? profile.id
      : profile?.organization_id || (profile?.role === 'administrator' ? selectedOrgForHRMS?.id || null : null)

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
      const organizations = await SessionContextApi.listOrganizationsSummary()

      if (!organizations || organizations.length === 0) {
        await Swal.fire({
          title: 'No Organizations',
          text: 'No organizations found. Please create an organization first.',
          icon: 'info',
          confirmButtonText: 'OK'
        })
        return
      }

      const inputOptions: Record<string, string> = {}
      organizations.forEach((org) => {
        inputOptions[org.id] = `${org.name ?? ''}${org.email ? ` (${org.email})` : ''}`
      })

      let selectedOrgId = ''

      // If only one organization, auto-select it without showing modal
      if (organizations.length === 1) {
        selectedOrgId = organizations[0].id
      } else {
        const { value, isDismissed } = await Swal.fire({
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

        if (isDismissed || !value) {
          return
        }
        selectedOrgId = value
      }

      if (!selectedOrgId) {
        return
      }

      const orgData = await SessionContextApi.getOrganizationProfile(selectedOrgId)

      if (!orgData) {
        throw new Error('Failed to load organization data')
      }

      const selectedOrg = orgData
      setSelectedOrgForHRMS(selectedOrg)
      setOrganization(selectedOrg)
      localStorage.setItem('hrms_selected_organization_id', selectedOrg.id)
      
      // Dispatch custom event to notify useHRMSOrganization hook
      window.dispatchEvent(new Event('hrmsOrgChanged'))

      // Navigate to HRMS
      const ok = await attemptNavigation('/hrms')
      if (ok) setActiveModule('hrms')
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
      <ActivityTracker />
      <div className="flex h-full">
        
        {activeModule === 'crm' && (
          <aside
            className={`hidden ${isSidebarExpanded ? 'w-72' : 'w-20'} shrink-0 my-4 ml-4 bg-white/95 backdrop-blur-lg shadow-xl lg:block z-40 transition-all duration-300 relative overflow-visible rounded-3xl border border-neutral-200/50 ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
            onMouseEnter={handleSidebarMouseEnter}
            onMouseLeave={handleSidebarMouseLeave}
          >
            <div className="h-16 border-b border-neutral-100/80 px-3 lg:px-6 font-semibold text-primary flex items-center justify-between relative bg-gradient-to-br from-emerald-50/50 to-white rounded-t-3xl group">
              <div
                className={`flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity duration-200 ${isSidebarExpanded ? '' : 'justify-center w-full'}`}
                onClick={() => { void handleSidebarLogoClick() }}
                title="Go to Dashboard"
              >
                <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-100 transform group-hover:scale-110 transition-transform duration-300">
                   <i className="fas fa-rocket text-white text-lg"></i>
                </div>
                {isSidebarExpanded && (
                  <div className="flex flex-col">
                    <span className="text-neutral-900 font-bold text-xl leading-none tracking-tight">CRMHUB</span>
                    <span className="text-emerald-600 text-[10px] uppercase font-bold tracking-widest mt-0.5">Real Estate AI</span>
                  </div>
                )}
              </div>
              
              <div className={`absolute top-1/2 -translate-y-1/2 ${isSidebarExpanded ? 'right-3' : '-right-4'} z-[60] transition-opacity duration-200 ${isSidebarExpanded ? 'opacity-100' : (!autoSidebarMode ? 'opacity-100' : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto')}`}>
                {isSidebarExpanded ? (
                  <div className="flex items-center gap-2 bg-white/95 border border-neutral-200 rounded-md p-1">
                    
                    <button
                      onClick={() => setAutoSidebarMode((m) => !m)}
                      title={autoSidebarMode ? 'Auto sidebar: on' : 'Auto sidebar: off'}
                      className="p-1 rounded-full hover:bg-white/10 transition text-white cursor-pointer"
                    >
                      {autoSidebarMode ? (
                        <i className="fas fa-toggle-on text-white text-base" />
                      ) : (
                        <i className="fas fa-toggle-off text-white/50 text-base" />
                      )}
                    </button>
                    {!autoSidebarMode && (
                      <button
                        onClick={handleManualSidebarClose}
                        title="Collapse sidebar"
                        className="p-1 rounded-full hover:bg-white/10 transition text-white cursor-pointer"
                      >
                        <i className="fas fa-chevron-left text-xs" />
                      </button>
                    )}
                  </div>
              ) : (
                <div
                  onClick={() => { void handleSidebarLogoClick() }}
                  className="flex items-center justify-center h-full w-full cursor-pointer hover:opacity-95 transition-opacity"
                  title="Go to Dashboard"
                >
                  <img src="/logo.png" alt="Maxpine CRM" className="w-10 h-10 object-contain brightness-0 invert" />
                </div>
              )}
              </div>
            </div>

            {/* The white card body wrapper */}
            <div className="bg-white border-r border-neutral-200 pt-4 h-[calc(100%-5rem)]">
              <SidebarNav collapsed={!isSidebarExpanded} />
            </div>
          </aside>
        )}

        
        {activeModule === 'hrms' && (
          <aside
            className={`hidden ${isSidebarExpanded ? 'w-72' : 'w-20'} shrink-0 bg-white shadow-xl lg:block transition-all duration-300 relative overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
            onMouseEnter={handleSidebarMouseEnter}
            onMouseLeave={handleSidebarMouseLeave}
          >
            <div className={`relative flex items-center justify-between overflow-hidden bg-gradient-to-br from-[#20AE9B] to-[#15786b] transition-all duration-300 rounded-bl-[24px] h-20 ${isSidebarExpanded ? 'p-4' : 'p-2'}`}>
              {isSidebarExpanded ? (
                <div className="flex items-center justify-between w-full">
                  <div
                    onClick={() => { void handleSidebarLogoClick() }}
                    className="flex items-center gap-3 cursor-pointer hover:opacity-95 transition-opacity"
                    title="Go to Dashboard"
                  >
                    <img src="/logo.png" alt="Maxpine CRM" className="w-11 h-11 object-contain brightness-0 invert" />
                    <span className="text-white font-bold text-base tracking-wide whitespace-nowrap">
                      {sidebarBrand}
                    </span>
                  </div>
                  
                  {/* Collapse Mode / Manual Controls */}
                  <div className="flex items-center gap-1.5 bg-white/10 border border-white/20 rounded-full p-1 shrink-0">
                    <button
                      onClick={() => setAutoSidebarMode((m) => !m)}
                      title={autoSidebarMode ? 'Auto sidebar: on' : 'Auto sidebar: off'}
                      className="p-1 rounded-full hover:bg-white/10 transition text-white cursor-pointer"
                    >
                      {autoSidebarMode ? (
                        <i className="fas fa-toggle-on text-white text-base" />
                      ) : (
                        <i className="fas fa-toggle-off text-white/50 text-base" />
                      )}
                    </button>
                    {!autoSidebarMode && (
                      <button
                        onClick={handleManualSidebarClose}
                        title="Collapse sidebar"
                        className="p-1 rounded-full hover:bg-white/10 transition text-white cursor-pointer"
                      >
                        <i className="fas fa-chevron-left text-xs" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => { void handleSidebarLogoClick() }}
                  className="flex items-center justify-center h-full w-full cursor-pointer hover:opacity-95 transition-opacity"
                  title="Go to Dashboard"
                >
                  <img src="/logo.png" alt="Maxpine CRM" className="w-10 h-10 object-contain brightness-0 invert" />
                </div>
              )}
            </div>

            <div className="bg-white border-r border-neutral-200 pt-4 h-[calc(100%-5rem)]">
              <HRMSSidebarNav collapsed={!isSidebarExpanded} />
            </div>
          </aside>
        )}

        
        {sidebarOpen && (
          <div className="fixed inset-0 z-[100] lg:hidden" aria-hidden="true">
            <div
              className="absolute inset-0 bg-black/30 transition-opacity duration-300"
              onClick={() => setSidebarOpen(false)}
            ></div>
            <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out translate-x-0 flex flex-col overflow-hidden">
              <div className="h-16 shrink-0 border-b border-neutral-200 px-6 font-semibold text-primary flex items-center justify-between bg-gradient-to-r from-primary/5 to-primary/10">
                <div
                  className="flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity duration-200"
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
                <button
                  aria-label="Close sidebar"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 shadow-sm hover:bg-neutral-50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-200 cursor-pointer"
                  onClick={() => setSidebarOpen(false)}
                >
                  <i className="fa-solid fa-xmark text-lg" aria-hidden></i>
                </button>
              </div>
              <div className="flex-1 min-h-0 h-auto overflow-hidden pt-4">
                {isHRMSModule ? (
                  <HRMSSidebarNav onNavigate={() => setSidebarOpen(false)} />
                ) : (
                  <SidebarNav onNavigate={() => setSidebarOpen(false)} />
                )}
              </div>
            </aside>
          </div>
        )}

        
        <main className="flex-1 flex flex-col min-h-0 overflow-hidden min-w-0">
          <header className="relative z-50 flex h-20 shrink-0 w-full items-center justify-between gap-3 bg-[#20AE9B] px-3 shadow-[0_2px_4px_rgba(0,0,0,0.08)] lg:px-6 text-white rounded-br-[24px]">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              {/* Mobile menu button */}
              <button
                aria-label="Open sidebar"
                className="rounded-xl border border-transparent p-2.5 text-white transition-all duration-200 hover:bg-white/10 hover:shadow-sm lg:hidden cursor-pointer disabled:opacity-40"
                onClick={() => setSidebarOpen(true)}
                disabled={shouldDisableNavigation}
              >
                <i className="fa-solid fa-bars text-lg" aria-hidden></i>
              </button>
              {/* Desktop expand button — shown in navbar when sidebar is collapsed in manual mode */}
              {!isSidebarExpanded && !autoSidebarMode && (
                <button
                  onClick={handleManualSidebarOpen}
                  title="Open sidebar"
                  aria-label="Open sidebar"
                  className="hidden lg:inline-flex items-center justify-center h-8 w-8 rounded-lg border border-white/30 bg-white/10 text-white hover:bg-white/20 hover:border-white/50 transition-all duration-200 cursor-pointer disabled:opacity-40 shrink-0 lg:-ml-3"
                  disabled={shouldDisableNavigation}
                >
                  <i className="fas fa-chevron-right text-xs" />
                </button>
              )}
              <div className="hidden min-w-0 lg:flex items-center gap-3">
                <div className="relative">
                  <span className="absolute -inset-0.5 rounded-2xl bg-white/10 opacity-80 blur-sm" aria-hidden />
                  <span className="relative flex rounded-2xl bg-white p-0.5 shadow-sm ring-1 ring-white/10">
                    <Avatar name={displayName} imageSrc={displayImage} size="sm" />
                  </span>
                </div>
                <div className="min-w-0 flex flex-col justify-center">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold tracking-tight text-white">
                      Welcome back, {displayName}
                    </span>
                    {profile && (
                      <span className="hidden xl:inline-flex items-center rounded-full border border-white/20 bg-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                        {profile.designation || formatRoleLabel(normalizeRole(profile.role))}
                      </span>
                    )}
                  </div>
                  <span className="truncate text-xs text-teal-50/80">{pageHint}</span>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              
              
              {showModuleToggle && (
                  <div className="flex items-center gap-2 border-r border-white/20 pr-3 mr-2">
                    <button
                      onClick={async () => {
                        const target = resolveCrmEntryRoute(
                          profile ?? null,
                          hasPermission,
                          hasFeature,
                          can
                        )
                        const ok = await attemptNavigation(target)
                        if (ok) setActiveModule('crm')
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer sm:text-sm ${activeModule === 'crm'
                        ? 'bg-white text-[#20AE9B] shadow-sm border border-transparent'
                        : 'text-white border border-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      title="Switch to CRM"
                    >
                      <i className="fas fa-briefcase text-xs opacity-90 sm:text-sm"></i>
                      <span className="hidden sm:inline">CRM</span>
                    </button>
                    {profile?.role === 'administrator' && selectedOrgForHRMS ? (
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={async () => {
                            const ok = await attemptNavigation('/hrms')
                            if (ok) setActiveModule('hrms')
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer sm:text-sm ${activeModule === 'hrms'
                            ? 'bg-white text-[#20AE9B] shadow-sm border border-transparent'
                            : 'text-white border border-white/60 hover:text-white hover:bg-white/10'
                            }`}
                          title={`HRMS - ${selectedOrgForHRMS.name}`}
                        >
                          <i className="fas fa-user-tie text-xs opacity-90 sm:text-sm"></i>
                          <span className="hidden sm:inline">HRMS</span>
                        </button>
                        {availableOrgsCount > 1 && (
                          <button
                            onClick={async () => await handleSelectOrganizationForHRMS()}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition-all duration-200 cursor-pointer ${activeModule === 'hrms'
                              ? 'bg-white/20 text-white hover:bg-white/30'
                              : 'text-white/80 hover:bg-white/10'
                              }`}
                            title="Change Organization"
                          >
                            <i className="fas fa-exchange-alt text-sm"></i>
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        onClick={async () => {
                          if (profile?.role === 'administrator') {
                            await handleSelectOrganizationForHRMS()
                            return
                          }
                          const ok = await attemptNavigation('/hrms')
                          if (ok) setActiveModule('hrms')
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer sm:text-sm ${activeModule === 'hrms'
                          ? 'bg-white text-[#20AE9B] shadow-sm border border-transparent'
                          : 'text-white border border-white/60 hover:text-white hover:bg-white/10'
                          }`}
                        title="Switch to HRMS"
                      >
                        <i className="fas fa-user-tie text-xs opacity-90 sm:text-sm"></i>
                        <span className="hidden sm:inline">HRMS</span>
                      </button>
                    )}
                  </div>
              )}
              <NotificationCentre />
              <ProfileDropdown userData={dropdownData} avatarImage={displayImage} formatRoleLabel={formatRoleLabel} />
            </div>
          </header>
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 lg:p-6 bg-neutral-50 w-full">
            {profile && (
              <GlobalBirthdayBanner
                profile={profile}
                organizationId={birthdayOrganizationId}
                contentRootId="app-layout-content-root"
              />
            )}
            <div id="app-layout-content-root">
              <Outlet />
            </div>
          </div>
          <CallOverlay />
        </main>
      </div>
    </div>
  )
}
