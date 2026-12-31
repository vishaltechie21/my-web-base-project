import { useLocation } from 'react-router-dom'
import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import ScreenOutlet from './ScreenOutlet'
import SidebarNav from './SidebarNav'
import HRMSSidebarNav from './HRMSSidebarNav'
import AccountsSidebarNav from './AccountsSidebarNav'
import HospitalSidebarNav from './HospitalSidebarNav'
import FactorySidebarNav from './FactorySidebarNav'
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
import { findFactoryPage, resolveFactoryHome } from '@shared/utils/factoryNav'
import { findReportPage } from '@shared/utils/reportMenus'
import { HOSPITAL_NAV, resolveHospitalHome } from '@shared/utils/hospitalNav'
import { canAccessCrmModule, canAccessFactoryModule, canAccessHospitalModule, canAccessHrmsModule, isLimitedToHospital, resolveCrmEntryRoute } from '@shared/utils/resolveHomeRoute'
import GlobalBirthdayBanner from './GlobalBirthdayBanner'
import { ActivityTracker } from './ActivityTracker'
import VLogoLoader from '@shared/components/VLogoLoader'
import { TabsProvider } from '@app/providers/TabsContext'
import WorkspaceTabBar from './tabs/WorkspaceTabBar'
import TableEnhancer from './TableEnhancer'
import PhoneTableCards from './PhoneTableCards'
import { adminPageInfo } from './adminPageInfo'
import GlobalCommandPalette from './GlobalCommandPalette'
import { clearActiveTabSession, getStoredSession } from '@core/auth/sessionPersistence'
import { readStoredSessionRaw } from '@core/http/api'

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false)
  const [addNewOpen, setAddNewOpen] = useState(false)
  const [moduleMenuOpen, setModuleMenuOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const addNewRef = useRef<HTMLDivElement>(null)
  const moduleMenuRef = useRef<HTMLDivElement>(null)
  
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
  const showHospitalModule = canAccessHospitalModule(profile ?? null, hasPermission, hasFeature)
  const showFactoryModule = canAccessFactoryModule(profile ?? null, hasPermission, hasFeature)
  // A login for the hospital alone has no other module to switch to.
  const hospitalOnly = isLimitedToHospital(profile ?? null, hasPermission, hasFeature, can)
  const showAccountsModule = !hospitalOnly
  const visibleModuleCount =
    Number(showCrmModule) +
    Number(showHrmsModule) +
    Number(showAccountsModule) +
    Number(showHospitalModule) +
    Number(showFactoryModule)
  const showModuleToggle =
    !hospitalOnly &&
    (visibleModuleCount > 1 || (profile?.role === 'administrator' && availableOrgsCount > 1))

  const location = useLocation()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
      if (e.key === 'Escape') {
        setAddNewOpen(false)
        setModuleMenuOpen(false)
      }
    }
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (addNewRef.current && !addNewRef.current.contains(target)) {
        setAddNewOpen(false)
      }
      if (moduleMenuRef.current && !moduleMenuRef.current.contains(target)) {
        setModuleMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [])

  const pageHint = useMemo(() => {
    const path = location.pathname
    const adminPage = adminPageInfo(path)
    if (adminPage) return adminPage.title
    if (path === '/whatsapp') return 'WhatsApp'
    const reportPage = findReportPage(path)
    if (reportPage) return reportPage.label
    const hospitalPage = HOSPITAL_NAV.flatMap(({ items }) => items).find(({ to }) => to === path)
    if (hospitalPage) return hospitalPage.label
    const factoryPage = findFactoryPage(path)
    if (factoryPage) return factoryPage.label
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
        clearActiveTabSession(getStoredSession()?.storageType ?? null)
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
    await attemptNavigation(targetPath)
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

        {activeModule === 'factory' && (
          <aside
            className={`hidden lg:flex lg:flex-col shrink-0 h-dvh sticky top-0 z-[45] overflow-visible ${shouldDisableNavigation ? 'pointer-events-none opacity-50' : ''}`}
          >
            <FactorySidebarNav isMobile={false} />
          </aside>
        )}

        
        {sidebarOpen && (
          <div className="fixed inset-0 z-[100] lg:hidden">
            <div
              className="absolute inset-0 bg-black/30 transition-opacity duration-300"
              aria-hidden="true"
              onClick={() => setSidebarOpen(false)}
            ></div>
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              className="absolute inset-y-0 left-0 w-72 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out translate-x-0 flex flex-col overflow-hidden"
            >
              <div className="h-11 shrink-0 border-b border-neutral-200 px-4 font-semibold text-primary-700 flex items-center justify-between bg-gradient-to-r from-primary/5 to-primary/10">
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
              <div className="flex-1 min-h-0 h-auto overflow-hidden pt-2">
                {activeModule === 'hrms' ? (
                  <HRMSSidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                ) : activeModule === 'accounts' ? (
                  <AccountsSidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                ) : activeModule === 'hospital' ? (
                  <HospitalSidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                ) : activeModule === 'factory' ? (
                  <FactorySidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                ) : (
                  <SidebarNav onNavigate={() => setSidebarOpen(false)} isMobile={true} />
                )}
              </div>
            </aside>
          </div>
        )}

        
        <main className="flex-1 flex flex-col h-dvh overflow-x-hidden min-w-0">
          <header className="relative z-[42] flex h-12 shrink-0 w-full items-center justify-between gap-2 bg-white border-b border-neutral-200/80 px-3 sm:px-4 lg:px-5">

            {/* Left: menu trigger, module switcher, page title */}
            <div className="flex min-w-0 flex-1 items-center gap-2">

              {/* Mobile hamburger */}
              <button
                type="button"
                aria-label="Open sidebar"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors lg:hidden cursor-pointer disabled:opacity-40"
                onClick={() => setSidebarOpen(true)}
                disabled={shouldDisableNavigation}
              >
                <i className="fa-solid fa-bars text-sm" aria-hidden />
              </button>

              {/* Desktop sidebar expand (manual mode) */}
              {!isSidebarExpanded && !autoSidebarMode && (
                <button
                  type="button"
                  onClick={handleManualSidebarOpen}
                  title="Open sidebar"
                  aria-label="Open sidebar"
                  className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800 transition-colors cursor-pointer disabled:opacity-40"
                  disabled={shouldDisableNavigation}
                >
                  <i className="fas fa-chevron-right text-[10px]" aria-hidden />
                </button>
              )}

              {/* Compact Module Switcher dropdown */}
              {showModuleToggle && (
                <div className="relative shrink-0" ref={moduleMenuRef}>
                  <button
                    type="button"
                    onClick={() => setModuleMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={moduleMenuOpen}
                    aria-label="Switch module"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200/90 bg-neutral-50/80 px-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:border-neutral-300 transition-colors cursor-pointer"
                  >
                    <i
                      className={`${
                        activeModule === 'accounts'
                          ? 'fa-solid fa-wallet'
                          : activeModule === 'hospital'
                            ? 'fa-solid fa-house-medical'
                            : activeModule === 'factory'
                              ? 'fa-solid fa-industry'
                              : isHRMSModule
                                ? 'fas fa-user-tie'
                                : 'fas fa-briefcase'
                      } text-[11px] text-primary`}
                      aria-hidden
                    />
                    <span>
                      {activeModule === 'accounts'
                        ? 'Accounts'
                        : activeModule === 'hospital'
                          ? 'Hospital'
                          : activeModule === 'factory'
                            ? 'Factory'
                            : isHRMSModule
                              ? 'HRMS'
                              : 'CRM'}
                    </span>
                    <i
                      className={`fa-solid fa-chevron-down text-[9px] text-neutral-400 transition-transform duration-150 ${
                        moduleMenuOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden
                    />
                  </button>

                  {moduleMenuOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full mt-1.5 w-52 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg z-[100]"
                    >
                      {showCrmModule && (
                        <button
                          type="button"
                          role="menuitem"
                          title="Switch to CRM"
                          onClick={async () => {
                            setModuleMenuOpen(false)
                            const target = resolveCrmEntryRoute(profile ?? null, hasPermission, hasFeature, can)
                            const ok = await attemptNavigation(target)
                            if (ok) setActiveModule('crm')
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            activeModule === 'crm'
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <i className="fas fa-briefcase w-4 text-center text-[11px]" aria-hidden />
                            <span>CRM</span>
                          </span>
                          {activeModule === 'crm' && <i className="fa-solid fa-check text-[10px]" aria-hidden />}
                        </button>
                      )}

                      {showHrmsModule && (
                        <button
                          type="button"
                          role="menuitem"
                          title={
                            profile?.role === 'administrator' && selectedOrgForHRMS
                              ? `HRMS — ${selectedOrgForHRMS.name}`
                              : 'Switch to HRMS'
                          }
                          onClick={async () => {
                            setModuleMenuOpen(false)
                            if (profile?.role === 'administrator' && !selectedOrgForHRMS) {
                              await handleSelectOrganizationForHRMS()
                              return
                            }
                            const ok = await attemptNavigation('/hrms')
                            if (ok) setActiveModule('hrms')
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            activeModule === 'hrms'
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <i className="fas fa-user-tie w-4 text-center text-[11px]" aria-hidden />
                            <span className="truncate">HRMS</span>
                          </span>
                          {activeModule === 'hrms' && <i className="fa-solid fa-check text-[10px] shrink-0" aria-hidden />}
                        </button>
                      )}

                      {showAccountsModule && (
                        <button
                          type="button"
                          role="menuitem"
                          title="Switch to Accounts"
                          onClick={async () => {
                            setModuleMenuOpen(false)
                            const ok = await attemptNavigation('/accounts/dashboard')
                            if (ok) setActiveModule('accounts')
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            activeModule === 'accounts'
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <i className="fa-solid fa-wallet w-4 text-center text-[11px]" aria-hidden />
                            <span>Accounts</span>
                          </span>
                          {activeModule === 'accounts' && <i className="fa-solid fa-check text-[10px]" aria-hidden />}
                        </button>
                      )}

                      {showHospitalModule && (
                        <button
                          type="button"
                          role="menuitem"
                          title="Switch to Hospital"
                          onClick={async () => {
                            setModuleMenuOpen(false)
                            const ok = await attemptNavigation(resolveHospitalHome(hasPermission) ?? '/hospital')
                            if (ok) setActiveModule('hospital')
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            activeModule === 'hospital'
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <i className="fa-solid fa-house-medical w-4 text-center text-[11px]" aria-hidden />
                            <span>Hospital</span>
                          </span>
                          {activeModule === 'hospital' && <i className="fa-solid fa-check text-[10px]" aria-hidden />}
                        </button>
                      )}

                      {showFactoryModule && (
                        <button
                          type="button"
                          role="menuitem"
                          title="Switch to Factory"
                          onClick={async () => {
                            setModuleMenuOpen(false)
                            const ok = await attemptNavigation(resolveFactoryHome(hasPermission) ?? '/factory')
                            if (ok) setActiveModule('factory')
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            activeModule === 'factory'
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <i className="fa-solid fa-industry w-4 text-center text-[11px]" aria-hidden />
                            <span>Factory</span>
                          </span>
                          {activeModule === 'factory' && <i className="fa-solid fa-check text-[10px]" aria-hidden />}
                        </button>
                      )}

                      {profile?.role === 'administrator' && selectedOrgForHRMS && availableOrgsCount > 1 && (
                        <>
                          <div className="my-1 border-t border-neutral-100" />
                          <button
                            type="button"
                            role="menuitem"
                            title="Change Organisation"
                            onClick={async () => {
                              setModuleMenuOpen(false)
                              await handleSelectOrganizationForHRMS()
                            }}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors cursor-pointer"
                          >
                            <i className="fas fa-exchange-alt w-4 text-center text-[11px] text-neutral-400" aria-hidden />
                            <span className="truncate">Change Org</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {showModuleToggle && (
                <span className="hidden sm:block h-4 w-px bg-neutral-200 shrink-0" aria-hidden />
              )}

              {/* Simple single-line page title */}
              <span className="hidden sm:block truncate text-sm font-semibold text-neutral-800">
                {pageHint}
              </span>
            </div>

            {/* Right: quick add, search, notifications, profile */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">

              {/* Add New (dashboard only) */}
              {location.pathname === '/dashboard' && (
                <div className="relative" ref={addNewRef}>
                  <button
                    type="button"
                    onClick={() => setAddNewOpen((prev) => !prev)}
                    aria-label="Add new"
                    aria-haspopup="menu"
                    aria-expanded={addNewOpen}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 text-xs font-semibold text-white hover:bg-primary-dark transition-colors cursor-pointer"
                  >
                    <i className="fas fa-plus text-[10px]" aria-hidden />
                    <span className="hidden sm:inline">New</span>
                  </button>
                  {addNewOpen && (
                    <div
                      role="menu"
                      className="absolute top-full mt-1.5 right-0 w-44 rounded-xl bg-white text-neutral-800 shadow-lg border border-neutral-200 p-1 z-[100]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={async () => { setAddNewOpen(false); await attemptNavigation('/leads') }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-neutral-100 transition-colors flex items-center gap-2.5 cursor-pointer"
                      >
                        <i className="fas fa-user-plus text-neutral-400 w-4 text-center" aria-hidden />
                        Add New Lead
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={async () => { setAddNewOpen(false); await attemptNavigation('/activities') }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-neutral-100 transition-colors flex items-center gap-2.5 cursor-pointer"
                      >
                        <i className="fas fa-tasks text-neutral-400 w-4 text-center" aria-hidden />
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
                className="inline-flex h-8 w-8 lg:w-auto items-center justify-center gap-2 rounded-lg lg:border lg:border-neutral-200/90 lg:bg-neutral-50/80 lg:px-2.5 text-xs text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 lg:hover:border-neutral-300 cursor-pointer"
                title="Search menu (Ctrl+K)"
                aria-label="Open quick search menu"
              >
                <i className="fa-solid fa-magnifying-glass text-xs text-neutral-500 lg:text-[11px] lg:text-neutral-400" aria-hidden />
                <span className="hidden lg:inline font-medium">Search</span>
                <kbd className="hidden lg:inline rounded border border-neutral-200 bg-white px-1 py-0.5 font-mono text-[9px] font-semibold text-neutral-400 leading-none">
                  Ctrl K
                </kbd>
              </button>

              {/* Quick WhatsApp (available across all modules) */}
              <button
                type="button"
                onClick={() => void attemptNavigation('/whatsapp')}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                  location.pathname === '/whatsapp'
                    ? 'border-emerald-400 bg-emerald-100 text-emerald-800'
                    : 'border-emerald-200/90 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300'
                }`}
                title="Open WhatsApp"
                aria-label="Open WhatsApp"
              >
                <i className="fab fa-whatsapp text-sm" aria-hidden />
                <span className="hidden xl:inline">WhatsApp</span>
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
              <ScreenOutlet />
            </div>
          </div>
          <CallOverlay />
          <TableEnhancer />
          <PhoneTableCards />
          <GlobalCommandPalette
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            allowedModules={{
              crm: showCrmModule,
              hrms: showHrmsModule,
              accounts: showAccountsModule,
              hospital: showHospitalModule,
              factory: showFactoryModule,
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
