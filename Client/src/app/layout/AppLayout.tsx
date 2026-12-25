import { Outlet, useLocation } from 'react-router-dom'
import { useEffect, useState, useCallback, useMemo, Suspense } from 'react'
import Loader from '@shared/components/Loader'
import SidebarNav from './SidebarNav'
import HRMSSidebarNav from './HRMSSidebarNav'
import AccountsSidebarNav from './AccountsSidebarNav'
import HospitalSidebarNav from './HospitalSidebarNav'
import NotificationCentre from '@shared/components/NotificationCentre'
import ProfileDropdown from './ProfileDropdown'
import Avatar from '@shared/components/Avatar'
import { useProfile } from '@shared/hooks/useProfile'
import type { Database } from '@shared/types/db'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { useModule } from '@app/providers/module-context'
import { useFeatures } from '@shared/hooks/useFeatures'
import { useFormContext } from '@shared/hooks/useFormContext'
import { SessionContextApi } from '@core/auth/sessionContextService'
import type { CrmUserProfile } from '@shared/types/user'
import CallOverlay from '@crm/calls/components/CallOverlay'
import Swal from 'sweetalert2'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { resolveHospitalHome } from '@shared/utils/hospitalNav'
import { canAccessCrmModule, canAccessHospitalModule, canAccessHrmsModule, resolveCrmEntryRoute } from '@shared/utils/resolveHomeRoute'
import GlobalBirthdayBanner from './GlobalBirthdayBanner'
import { ActivityTracker } from './ActivityTracker'
import VLogoLoader from '@shared/components/VLogoLoader'
import { TabsProvider } from '@app/providers/TabsContext'
import WorkspaceTabBar from './tabs/WorkspaceTabBar'
import TableCompactEnhancer from './TableCompactEnhancer'
import GlobalCommandPalette from './GlobalCommandPalette'
import { clearStoredSession } from '@core/auth/sessionPersistence'
import { readStoredSessionRaw } from '@core/http/api'

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false)
  const [addNewOpen, setAddNewOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  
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
  const showAccountsModule = true
  const showHospitalModule = canAccessHospitalModule(profile ?? null, hasPermission, hasFeature)
  // A nurse or doctor whose login is for the hospital alone has nothing to switch to.
  const showModuleToggle =
    !showHospitalModule ||
    showCrmModule ||
    showHrmsModule ||
    profile?.role === 'organization' ||
    profile?.role === 'administrator'

  const location = useLocation()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const pageHint = useMemo(() => {
    const path = location.pathname
    if (path.startsWith('/organizations/') && path.endsWith('/team')) return 'My Organization'
    if (path === '/dashboard') return 'Dashboard'
    if (path.includes('/inventory/dashboard')) return 'Inventory Dashboard'
    if (path === '/hrms' || path === '/hrms/') return 'HRMS Dashboard'
    if (path.startsWith('/hrms/portal')) return 'Portal Setup'
    if (path.startsWith('/hrms/me')) return 'Self Service'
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
    const savedSession = readStoredSessionRaw()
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
        clearStoredSession()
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
    <TabsProvider>
      <div className="h-dvh overflow-hidden bg-neutral-50 text-neutral-900">
        <ActivityTracker />
        <div className="flex h-dvh">
        
        {activeModule === 'crm' && (
          <aside
            className={`hidden lg:flex lg:flex-col shrink-0 h-dvh sticky top-0 z-[45] overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
          >
            <SidebarNav isMobile={false} />
          </aside>
        )}

        
        {activeModule === 'hrms' && (
          <aside
            className={`hidden lg:flex lg:flex-col shrink-0 h-dvh sticky top-0 z-[45] overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
          >
            <HRMSSidebarNav isMobile={false} />
          </aside>
        )}

        {activeModule === 'accounts' && (
          <aside
            className={`hidden lg:flex lg:flex-col shrink-0 h-dvh sticky top-0 z-[45] overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
          >
            <AccountsSidebarNav isMobile={false} />
          </aside>
        )}

        {activeModule === 'hospital' && (
          <aside
            className={`hidden lg:flex lg:flex-col shrink-0 h-dvh sticky top-0 z-[45] overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
          >
            <HospitalSidebarNav isMobile={false} />
          </aside>
        )}

        
        {sidebarOpen && (
          <div className="fixed inset-0 z-[100] lg:hidden" aria-hidden="true">
            <div
              className="absolute inset-0 bg-black/30 transition-opacity duration-300"
              onClick={() => setSidebarOpen(false)}
            ></div>
            <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out translate-x-0 flex flex-col overflow-hidden">
              <div className="h-11 shrink-0 border-b border-neutral-200 px-4 font-semibold text-primary flex items-center justify-between bg-gradient-to-r from-primary/5 to-primary/10">
                <div
                  className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity duration-200"
                  onClick={async () => {
                    const targetRoute = isHRMSModule ? '/hrms' : '/dashboard'
                    const navigated = await attemptNavigation(targetRoute)
                    if (navigated) {
                      setSidebarOpen(false)
                    }
                  }}
                >
                  {displayImage ? (
                    <img
                      src={displayImage}
                      alt={displayName}
                      className="w-8 h-8 object-cover rounded-lg border border-white/80 shadow-sm"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/icons/v-logo.png'
                      }}
                    />
                  ) : displayName ? (
                    <Avatar name={displayName} size="sm" className="rounded-lg border border-white/80 shadow-sm" />
                  ) : (
                    <VLogoLoader size="xs" animate={false} />
                  )}
                  <span className="text-primary font-bold text-sm">{sidebarBrand}</span>
                </div>
                <button
                  aria-label="Close sidebar"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 shadow-sm hover:bg-neutral-50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-200 cursor-pointer"
                  onClick={() => setSidebarOpen(false)}
                >
                  <i className="fa-solid fa-xmark text-sm" aria-hidden></i>
                </button>
              </div>
              <div className="flex-1 min-h-0 h-auto overflow-hidden pt-4">
                {activeModule === 'hrms' ? (
                  <HRMSSidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                ) : activeModule === 'accounts' ? (
                  <AccountsSidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                ) : activeModule === 'hospital' ? (
                  <HospitalSidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                ) : (
                  <SidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                )}
              </div>
            </aside>
          </div>
        )}

        
        <main className="flex-1 flex flex-col h-dvh overflow-x-hidden min-w-0">
          <header className="relative z-[42] flex h-11 shrink-0 w-full items-center justify-between gap-2 sm:gap-3 bg-gradient-to-r from-primary-50/30 via-white to-primary-50/20 border-b border-primary-100/40 shadow-2xs px-3 lg:px-5">

            {/* ── Left: hamburger + logo/user info ── */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">

              {/* Mobile hamburger */}
              <button
                aria-label="Open sidebar"
                className="rounded-xl p-1.5 text-neutral-500 hover:bg-neutral-100 transition-colors lg:hidden cursor-pointer disabled:opacity-40"
                onClick={() => setSidebarOpen(true)}
                disabled={shouldDisableNavigation}
              >
                <i className="fa-solid fa-bars text-sm" aria-hidden />
              </button>

              {/* Desktop sidebar expand (manual mode) */}
              {!isSidebarExpanded && !autoSidebarMode && (
                <button
                  onClick={handleManualSidebarOpen}
                  title="Open sidebar"
                  aria-label="Open sidebar"
                  className="hidden lg:inline-flex items-center justify-center h-7 w-7 rounded-lg border border-neutral-200 text-neutral-500 hover:bg-neutral-50 hover:border-primary/30 hover:text-primary transition-all cursor-pointer disabled:opacity-40 shrink-0"
                  disabled={shouldDisableNavigation}
                >
                  <i className="fas fa-chevron-right text-[10px]" />
                </button>
              )}

              {/* Page Breadcrumb / Navigation Info */}
              <div className="hidden lg:flex flex-col justify-center min-w-0">
                <div className="flex items-center gap-1.5 text-[9px] font-bold text-neutral-400 uppercase tracking-widest leading-none">
                  <span>{activeModule === 'accounts' ? 'ACCOUNTS' : activeModule === 'hospital' ? 'HOSPITAL' : isHRMSModule ? 'HRMS' : 'CRM'}</span>
                  <i className="fa-solid fa-chevron-right text-[7px] opacity-60" />
                  <span className="text-primary font-bold">{pageHint}</span>
                </div>
                <span className="truncate text-[10px] text-neutral-400 font-medium mt-0.5 leading-none">
                  {location.pathname === '/dashboard'
                    ? `Welcome back, ${displayName}!`
                    : `Viewing ${pageHint.toLowerCase()} section`}
                </span>
              </div>
            </div>

            {/* ── Right: module toggle + actions + notifications + profile ── */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">

              {/* Module toggle */}
              {showModuleToggle && (
                <div className="flex items-center gap-0.5 bg-neutral-50 rounded-xl p-0.5 border border-neutral-200/60 mr-1 animate-fade-in">
                  {/* CRM tab */}
                  <button
                    onClick={async () => {
                      const target = resolveCrmEntryRoute(profile ?? null, hasPermission, hasFeature, can)
                      const ok = await attemptNavigation(target)
                      if (ok) setActiveModule('crm')
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                      activeModule === 'crm'
                        ? 'bg-white text-primary shadow-sm border border-primary/10'
                        : 'text-neutral-500 hover:text-neutral-700'
                    }`}
                    title="Switch to CRM"
                  >
                    <i className="fas fa-briefcase text-[10px]" />
                    <span className="hidden sm:inline">CRM</span>
                  </button>

                  {/* HRMS tab */}
                  {profile?.role === 'administrator' && selectedOrgForHRMS ? (
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={async () => {
                          const ok = await attemptNavigation('/hrms')
                          if (ok) setActiveModule('hrms')
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                          activeModule === 'hrms'
                            ? 'bg-white text-primary shadow-sm border border-primary/10'
                            : 'text-neutral-500 hover:text-neutral-700'
                        }`}
                        title={`HRMS — ${selectedOrgForHRMS.name}`}
                      >
                        <i className="fas fa-user-tie text-[10px]" />
                        <span className="hidden sm:inline">HRMS</span>
                      </button>
                      {availableOrgsCount > 1 && (
                        <button
                          onClick={async () => await handleSelectOrganizationForHRMS()}
                          className="h-6 w-6 flex items-center justify-center rounded-lg text-neutral-400 hover:bg-white hover:text-primary transition-all cursor-pointer"
                          title="Change Organisation"
                        >
                          <i className="fas fa-exchange-alt text-[10px]" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={async () => {
                        if (profile?.role === 'administrator') { await handleSelectOrganizationForHRMS(); return }
                        const ok = await attemptNavigation('/hrms')
                        if (ok) setActiveModule('hrms')
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                        activeModule === 'hrms'
                          ? 'bg-white text-primary shadow-sm border border-primary/10'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                      title="Switch to HRMS"
                    >
                      <i className="fas fa-user-tie text-[10px]" />
                      <span className="hidden sm:inline">HRMS</span>
                    </button>
                  )}

                  {/* Accounts tab */}
                  {showAccountsModule && (
                    <button
                      onClick={async () => {
                        const ok = await attemptNavigation('/accounts/dashboard')
                        if (ok) setActiveModule('accounts')
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                        activeModule === 'accounts'
                          ? 'bg-white text-primary shadow-sm border border-primary/10'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                      title="Switch to Accounts"
                    >
                      <i className="fa-solid fa-wallet text-[10px]" />
                      <span className="hidden sm:inline">ACCOUNTS</span>
                    </button>
                  )}

                  {/* Hospital tab */}
                  {showHospitalModule && (
                    <button
                      onClick={async () => {
                        const ok = await attemptNavigation(resolveHospitalHome(hasPermission) ?? '/hospital')
                        if (ok) setActiveModule('hospital')
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                        activeModule === 'hospital'
                          ? 'bg-white text-primary shadow-sm border border-primary/10'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                      title="Switch to Hospital"
                    >
                      <i className="fa-solid fa-house-medical text-[10px]" />
                      <span className="hidden sm:inline">HOSPITAL</span>
                    </button>
                  )}
                </div>
              )}

              {/* Add New (dashboard only) */}
              {location.pathname === '/dashboard' && (
                <div className="relative">
                  <button
                    onClick={() => setAddNewOpen(!addNewOpen)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary-dark transition-colors shadow-sm cursor-pointer"
                  >
                    <i className="fas fa-plus text-[10px]" />
                    <span className="hidden sm:inline">Add New</span>
                    <i className="fas fa-chevron-down text-[9px] opacity-70" />
                  </button>
                  {addNewOpen && (
                    <div className="absolute top-full mt-2 right-0 w-44 rounded-xl bg-white text-neutral-800 shadow-xl border border-neutral-100 py-1.5 z-[100]">
                      <button
                        onClick={async () => { setAddNewOpen(false); await attemptNavigation('/leads') }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-neutral-50 transition-colors flex items-center gap-2"
                      >
                        <i className="fas fa-user-plus text-neutral-400 w-4" />
                        Add New Lead
                      </button>
                      <button
                        onClick={async () => { setAddNewOpen(false); await attemptNavigation('/activities') }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-neutral-50 transition-colors flex items-center gap-2"
                      >
                        <i className="fas fa-tasks text-neutral-400 w-4" />
                        Create Task
                      </button>
                    </div>
                  )}
                </div>
              )}



              {/* Quick Search (Ctrl+K) */}
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-neutral-200/90 bg-white px-2.5 py-1 text-xs text-neutral-500 shadow-2xs transition hover:border-primary/40 hover:text-neutral-800 cursor-pointer"
                title="Search menu (Ctrl+K)"
                aria-label="Open quick search menu"
              >
                <i className="fa-solid fa-magnifying-glass text-[11px] text-neutral-400" aria-hidden />
                <span className="hidden md:inline font-medium">Search...</span>
                <kbd className="hidden sm:inline rounded border border-neutral-200 bg-neutral-50 px-1 py-0.5 font-mono text-[9px] font-bold text-neutral-400">
                  Ctrl K
                </kbd>
              </button>

              {/* Notifications */}
              <NotificationCentre />

              {/* Profile */}
              <ProfileDropdown userData={dropdownData} avatarImage={displayImage} formatRoleLabel={formatRoleLabel} />
            </div>
          </header>

          {/* Desktop Browser-Style Multi-Tab Bar */}
          <WorkspaceTabBar />

          <div className="flex-1 overflow-y-auto overflow-x-hidden pt-1 px-3 sm:px-4 lg:px-6 pb-6 bg-neutral-50 w-full">
            {profile && (
              <GlobalBirthdayBanner
                profile={profile}
                organizationId={birthdayOrganizationId}
                contentRootId="app-layout-content-root"
              />
            )}
            <div id="app-layout-content-root">
              <Suspense fallback={<Loader />}>
                <Outlet />
              </Suspense>
            </div>
          </div>
          <CallOverlay />
          <TableCompactEnhancer />
          <GlobalCommandPalette
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            allowedModules={{
              crm: showCrmModule,
              hrms: showHrmsModule,
              accounts: showAccountsModule,
              hospital: showHospitalModule,
            }}
            onSelect={async (path, mod) => {
              const ok = await attemptNavigation(path)
              if (ok) setActiveModule(mod)
            }}
          />
        </main>
      </div>
    </div>
  </TabsProvider>
  )
}
