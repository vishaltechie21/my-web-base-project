import { NavLink, useLocation } from 'react-router-dom'
import { useEffect, useState, useRef, type MouseEvent, useMemo } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { useFeatures } from '@shared/hooks/useFeatures'
import { SessionContextApi } from '@core/auth/sessionContextService'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { getSidebarAccess } from '@shared/utils/navAccess'
import { canViewTeamSessions, canViewPerformanceReports } from '@shared/utils/teamSessionAccess'
import { getInventoryProjectsPath } from '@shared/utils/unitsAccess'
import { UserService } from '@shared/api/userService'
import { readStoredSessionRaw } from '@core/http/api'
import Avatar from '@shared/components/Avatar'
import { useVisibleReports } from '@shared/reports/useVisibleReports'
import { REPORT_HOMES } from '@shared/utils/reportMenus'

type DisabledAttemptHandler = (to?: string) => void

/** Administrator pages listed under Organizations. */
const ORGANIZATION_LINKS = [
  { to: '/superadmin/organizations/access', icon: 'fa-shield-halved', label: 'Organization Access' },
  { to: '/superadmin/organizations/create', icon: 'fa-building-circle-check', label: 'Add Organization' },
  { to: '/superadmin/organizations/tokens', icon: 'fa-key', label: 'Organization Tokens' },
  { to: '/superadmin/users', icon: 'fa-users', label: 'Users' },
]

/** Partners and agents outside an organization. The mobile menu lists them on their own. */
const INDEPENDENT_LINKS = [
  { to: '/superadmin/channel-partners', icon: 'fa-handshake', label: 'Channel Partners' },
  { to: '/superadmin/independent-team', icon: 'fa-user-friends', label: 'Independent Agents' },
]

const isOrganizationPage = (path: string) =>
  path.includes('/organizations') || [...ORGANIZATION_LINKS, ...INDEPENDENT_LINKS].some((link) => link.to === path)

function NavItem({
  to,
  icon,
  label,
  onClick,
  collapsed,
  end,
  excludeActivePaths,
  disabled = false,
  guardActive = false,
  onDisabledAttempt,
  iconColorClass = 'text-neutral-500',
  activeVariant = 'primary'
}: {
  to: string
  icon: React.ReactNode
  label: string
  onClick?: () => void
  collapsed?: boolean
  end?: boolean
  excludeActivePaths?: string[]
  disabled?: boolean
  guardActive?: boolean
  onDisabledAttempt?: DisabledAttemptHandler
  iconColorClass?: string
  activeVariant?: 'primary' | 'neutral'
}) {
  const location = useLocation()
  const pathname = location.pathname
  const pathToMatch = to.split('?')[0] ?? to
  const prefixMatch = end ? pathname === pathToMatch : pathname.startsWith(pathToMatch)
  const isExcluded = excludeActivePaths?.some((path) => pathname.startsWith(path)) ?? false
  const isActive = prefixMatch && !isExcluded
  const activeItemClass =
    activeVariant === 'neutral'
      ? 'bg-neutral-50 text-neutral-900 font-medium border-transparent'
      : 'bg-primary/10 text-primary-700 font-semibold border-primary'
  const activeIconClass = activeVariant === 'neutral' ? iconColorClass : 'text-primary'

  const resolvedIconColor = iconColorClass === 'text-neutral-400' ? 'text-neutral-500' : iconColorClass

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (disabled || guardActive) {
      event.preventDefault()
      event.stopPropagation()
      onDisabledAttempt?.(to)
      return
    }
    onClick?.()
  }

  return (
    <NavLink
      to={to}
      end={end}
      onClick={handleClick}
      tabIndex={disabled ? -1 : undefined}
      className={() =>
        `flex items-center ${collapsed ? 'h-14 w-14 justify-center px-0' : 'px-4'} ${collapsed ? 'gap-0' : 'gap-3'} ${collapsed ? 'rounded-full' : 'rounded-xl'} ${collapsed ? 'py-0' : 'py-3'} text-sm transition-all duration-200 cursor-pointer border focus:outline-none ${isActive
          ? activeItemClass
          : 'bg-transparent text-neutral-700 hover:bg-neutral-50 hover:text-primary border-transparent'
        } group`
      }
      title={label}
      aria-disabled={disabled}
      aria-current={isActive ? 'page' : undefined}
    >
      <span className={`transition-colors duration-200 ${collapsed ? 'text-lg w-10 h-10 p-6 flex items-center shadow-sm justify-center border border-neutral-100 group-hover:border-primary group-hover:ring-1 group-hover:ring-primary group-hover:shadow-[0_4px_12px_color-mix(in_srgb,var(--color-primary)_15%,transparent)] rounded-full bg-white' : 'p-0 text-lg'} ${isActive ? activeIconClass : resolvedIconColor}`} aria-hidden>{icon}</span>
      {!collapsed && <span className="font-medium">{label}</span>}
    </NavLink>
  )
}

function SectionHeader({
  title,
  icon,
  isOpen,
  onClick,
  collapsed,
  disabled = false,
  guardActive = false,
  onDisabledAttempt,
  iconColorClass = 'text-neutral-500'
}: {
  title: string
  icon: React.ReactNode
  isOpen: boolean
  onClick: () => void
  collapsed: boolean
  disabled?: boolean
  guardActive?: boolean
  onDisabledAttempt?: () => void
  iconColorClass?: string
}) {
  const handleClick = () => {
    if (disabled || guardActive) {
      onDisabledAttempt?.()
      return
    }
    onClick()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      handleClick()
    }
  }

  return (
    <button
      type="button"
      className={`flex ${collapsed ? 'w-14' : 'w-full'} items-center ${collapsed ? 'justify-center h-14' : 'justify-between'} ${collapsed ? 'rounded-full px-0 py-0' : 'rounded-xl px-4 py-3'} bg-transparent text-left text-sm text-neutral-700 transition-all duration-200 cursor-pointer hover:bg-neutral-50 hover:text-primary hover:border-primary/20 hover:shadow-[0_0_15px_color-mix(in_srgb,var(--color-primary)_5%,transparent)] border border-transparent focus:outline-none group`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-expanded={isOpen}
      title={title}
    >
      <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
        <span className={`transition-colors duration-200 ${collapsed ? 'text-lg p-6 w-10 h-10 flex items-center justify-center border shadow-sm border-neutral-100 group-hover:border-primary group-hover:ring-1 group-hover:ring-primary group-hover:shadow-[0_4px_12px_color-mix(in_srgb,var(--color-primary)_15%,transparent)] rounded-full bg-white' : 'p-0 text-lg'} ${isOpen ? 'text-primary' : iconColorClass}`} aria-hidden>{icon}</span>
        {!collapsed && <span className="font-medium">{title}</span>}
      </span>
      {!collapsed && (
        <span className={`text-neutral-400 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} aria-hidden>
          <i className="fas fa-chevron-right text-xs"></i>
        </span>
      )}
    </button>
  )
}

const CollapsedDropdown = ({ children, className = 'w-64' }: { children: React.ReactNode; className?: string }) => {
  return (
    <div className={`absolute left-full top-0 ml-3 ${className} bg-white border border-neutral-100 hover:border-primary hover:ring-1 hover:ring-primary hover:shadow-[0_10px_30px_color-mix(in_srgb,var(--color-primary)_15%,transparent)] transition-all duration-200 rounded-2xl shadow-xl z-[90]`}>
      <div className="p-4 space-y-3">
        {children}
      </div>
    </div>
  );
};

/** These have a menu item of their own, so View Deals is not marked on them. */
const OTHER_DEAL_PAGES = ['won', 'lost', 'reopen', 'stages', 'unit-release-requests'].map((page) => `/deals/${page}`)

export default function SidebarNav({ onNavigate, collapsed = false, isMobile = false }: { onNavigate?: () => void; collapsed?: boolean; isMobile?: boolean }) {
  const location = useLocation()
  const containerRef = useRef<HTMLDivElement | null>(null)
  // Section states for expanded navigation (used for mobile accordion / fallback)
  const [leadsOpen, setLeadsOpen] = useState(true)
  const [dealsOpen, setDealsOpen] = useState(false)
  const [callsOpen, setCallsOpen] = useState(false)
  const [tasksOpen, setTasksOpen] = useState(false)
  const [integrationsOpen, setIntegrationsOpen] = useState(false)
  const [whatsappOpen, setWhatsappOpen] = useState(false)
  const [googleAdsOpen, setGoogleAdsOpen] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const [inventoryOpen, setInventoryOpen] = useState(false)
  const [orgOpen, setOrgOpen] = useState(false)
  const [independentOpen, setIndependentOpen] = useState(false)
  const [subscriptionsOpen, setSubscriptionsOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [sessionsOpen, setSessionsOpen] = useState(false)
  const [reportsOpen, setReportsOpen] = useState(false)
  const reports = useVisibleReports('crm')
  
  // Auto-expand sections based on current route (for mobile drawer)
  useEffect(() => {
    const pathname = location.pathname
    if (pathname.includes('/integrations/')) {
      setIntegrationsOpen(true)
    }
    if (pathname.includes('/whatsapp')) {
      setIntegrationsOpen(true)
      setWhatsappOpen(true)
    }
    if (pathname.includes('/google-ads')) {
      setIntegrationsOpen(true)
      setGoogleAdsOpen(true)
    }
    if (pathname === '/active-sessions' || pathname === '/performance-reports') {
      setSessionsOpen(true)
    }
    if (pathname.startsWith('/subscriptions') || pathname === '/my-subscription') {
      setSubscriptionsOpen(true)
    }
  }, [location.pathname])

  // Close any open collapsed flyout when user clicks outside the sidebar
  useEffect(() => {
    const handleOutside = (e: Event) => {
      const target = e.target as Node
      if (!containerRef.current) return
      if (!containerRef.current.contains(target)) {
        setLeadsOpen(false)
        setDealsOpen(false)
        setCallsOpen(false)
        setTasksOpen(false)
        setIntegrationsOpen(false)
        setWhatsappOpen(false)
        setGoogleAdsOpen(false)
        setRulesOpen(false)
        setTeamOpen(false)
        setInventoryOpen(false)
        setOrgOpen(false)
        setIndependentOpen(false)
        setSubscriptionsOpen(false)
        setToolsOpen(false)
        setSessionsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const { guardState: navigationGuard, attemptNavigation: attemptGuardNavigation } = useNavigationGuard()

  const guardProps = useMemo(() => ({
    disabled: navigationGuard.visualDisabled,
    guardActive: navigationGuard.disabled,
    onDisabledAttempt: (to?: string) => void attemptGuardNavigation(to || '#')
  }), [navigationGuard.visualDisabled, navigationGuard.disabled, attemptGuardNavigation])

  const { data: profile } = useProfile()
  const showDealStages = profile?.role === 'organization'

  /** What an administrator manages besides the list itself. */
  const organizationLinks = (afterPick?: () => void, links = ORGANIZATION_LINKS) =>
    profile?.role === 'administrator' &&
    links.map((link) => (
      <NavItem
        key={link.to}
        to={link.to}
        icon={<i className={`fas ${link.icon} text-xs`} aria-hidden />}
        label={link.label}
        onClick={() => {
          afterPick?.()
          onNavigate?.()
        }}
        collapsed={false}
        iconColorClass="text-neutral-400"
        {...guardProps}
      />
    ))

  const { hasFeature } = useFeatures()
  const { hasPermission } = usePermissions()
  const { can } = useAuthorizationAccess()

  const [profileImageOverride, setProfileImageOverride] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    const handleProfilePreview = (event: Event) => {
      const detail = (event as CustomEvent<{ image: string | null }>).detail
      if (detail && detail.image !== undefined) {
        setProfileImageOverride(detail.image)
      }
    }
    const handleSessionUpdate = () => {
      try {
        const savedSession = readStoredSessionRaw()
        if (savedSession) {
          const parsed = JSON.parse(savedSession)
          if (parsed.profile_image) {
            setProfileImageOverride(parsed.profile_image)
          }
        }
      } catch {}
    }
    window.addEventListener('profile-image-preview', handleProfilePreview as EventListener)
    window.addEventListener('sessionUpdated', handleSessionUpdate as EventListener)
    return () => {
      window.removeEventListener('profile-image-preview', handleProfilePreview as EventListener)
      window.removeEventListener('sessionUpdated', handleSessionUpdate as EventListener)
    }
  }, [])

  const effectiveProfileImage = profileImageOverride !== undefined ? profileImageOverride : profile?.profile_image

  const [organizationName, setOrganizationName] = useState<string>("CRMHUB")

  useEffect(() => {
    const fetchOrg = async () => {
      if (!profile) return
      if (profile.role === 'organization') {
        setOrganizationName(profile.name || "CRMHUB")
        return
      }
      let targetOrgId = profile.organization_id
      if (profile.role === 'administrator') {
        targetOrgId = localStorage.getItem('hrms_selected_organization_id')
      }
      if (targetOrgId) {
        try {
          const orgData = await SessionContextApi.getOrganizationProfile(targetOrgId)
          if (orgData && orgData.name) {
            setOrganizationName(orgData.name)
          }
        } catch (error) {
          console.error("Error fetching organization name for sidebar brand:", error)
        }
      }
    }
    void fetchOrg()
    
    window.addEventListener('hrmsOrgChanged', fetchOrg)
    return () => {
      window.removeEventListener('hrmsOrgChanged', fetchOrg)
    }
  }, [profile])

  const [hasTeamMembers, setHasTeamMembers] = useState<boolean>(false)

  useEffect(() => {
    if (!profile?.id) return
    let isMounted = true
    UserService.listMyTeam()
      .then((team) => {
        if (isMounted) {
          setHasTeamMembers(team && team.length > 0)
        }
      })
      .catch((err) => {
        console.error('Error loading team for sidebar:', err)
      })
    return () => {
      isMounted = false
    }
  }, [profile?.id])

  const navAccess = useMemo(
    () => getSidebarAccess(profile ?? null, hasPermission, hasFeature, can, hasTeamMembers),
    [profile, hasPermission, hasFeature, can, hasTeamMembers]
  )

  const {
    canAccessLeads,
    showOpenTasks,
    showClosedTasks,
    showTaskPerformance,
    canAccessTasks,
    showCallHistory,
    showLiveCalls,
    canAccessCalling,
    showDeals,
    showWonDeals,
    showLostDeals,
    showReopenRequests,
    showUnitReleaseRequests,
    showManagerUnitReleaseRequests,
    canAccessDealsMenu,
    canAccessTeamManagement,
    showOrgTeamPage,
    showMyTeamLink,
    canCreateLeads,
    canImportLeads,
    canAccessWhatsapp,
    canAccessGoogleAds,
    showOrgSection,
    hasAssignmentRulesFeature,
    hasIntegrationsFeature,
    hasInventoryManagementFeature,
    hasLiveMessagesFeature,
    showInventoryDashboard,
    showInventoryProjects,
    showOverdueUnits,
    showOverduePriceUnits,
    canAccessSupportTickets,
  } = navAccess

  const hasTeamManagementFeature = hasFeature('team_management')
  const canAccessSubscriptions = profile?.role === 'administrator' || profile?.role === 'organization'

  // Ensure Activities opened from sidebar show all tasks
  const handleOpenActivities = () => {
    try {
      sessionStorage.removeItem('activitiesLeadId')
    } catch {
      // Session storage not available
    }
    onNavigate?.()
  }
  const handleOpenClosedActivities = () => {
    try {
      sessionStorage.removeItem('activitiesLeadId')
    } catch {
      // Session storage not available
    }
    onNavigate?.()
  }

  // Define SectionKey type
  type SectionKey = 'leads' | 'deals' | 'calls' | 'tasks' | 'integrations' | 'whatsapp' | 'googleAds' | 'rules' | 'team' | 'inventory' | 'org' | 'independent' | 'subscriptions' | 'tools' | 'sessions' | 'reports';

  // Function to toggle dropdowns for collapsed sidebar (moved inside component)
  const handleDropdownToggle = (section: SectionKey) => {
    if (section === 'whatsapp') {
      setWhatsappOpen(!whatsappOpen);
      setGoogleAdsOpen(false);
      setIntegrationsOpen(true);
      return;
    }
    if (section === 'googleAds') {
      setGoogleAdsOpen(!googleAdsOpen);
      setWhatsappOpen(false);
      setIntegrationsOpen(true);
      return;
    }

    setLeadsOpen(section === 'leads' ? !leadsOpen : false);
    setDealsOpen(section === 'deals' ? !dealsOpen : false);
    setCallsOpen(section === 'calls' ? !callsOpen : false);
    setTasksOpen(section === 'tasks' ? !tasksOpen : false);
    setIntegrationsOpen(section === 'integrations' ? !integrationsOpen : false);
    setRulesOpen(section === 'rules' ? !rulesOpen : false);
    setTeamOpen(section === 'team' ? !teamOpen : false);
    setInventoryOpen(section === 'inventory' ? !inventoryOpen : false);
    setOrgOpen(section === 'org' ? !orgOpen : false);
    setIndependentOpen(section === 'independent' ? !independentOpen : false);
    setSubscriptionsOpen(section === 'subscriptions' ? !subscriptionsOpen : false);
    setToolsOpen(section === 'tools' ? !toolsOpen : false);
    setSessionsOpen(section === 'sessions' ? !sessionsOpen : false);
    setReportsOpen(section === 'reports' ? !reportsOpen : false);

    if (section !== 'integrations') {
      setWhatsappOpen(false);
      setGoogleAdsOpen(false);
    }
  };

  const toggleSection = (section: SectionKey) => {
    if (section === 'whatsapp') {
      setWhatsappOpen(!whatsappOpen);
      setGoogleAdsOpen(false);
      setIntegrationsOpen(true);
      return;
    }
    if (section === 'googleAds') {
      setGoogleAdsOpen(!googleAdsOpen);
      setWhatsappOpen(false);
      setIntegrationsOpen(true);
      return;
    }

    setLeadsOpen(section === 'leads' ? !leadsOpen : false)
    setDealsOpen(section === 'deals' ? !dealsOpen : false)
    setCallsOpen(section === 'calls' ? !callsOpen : false)
    setTasksOpen(section === 'tasks' ? !tasksOpen : false)
    setIntegrationsOpen(section === 'integrations' ? !integrationsOpen : false)
    setRulesOpen(section === 'rules' ? !rulesOpen : false)
    setTeamOpen(section === 'team' ? !teamOpen : false)
    setInventoryOpen(section === 'inventory' ? !inventoryOpen : false)
    setOrgOpen(section === 'org' ? !orgOpen : false)
    setIndependentOpen(section === 'independent' ? !independentOpen : false)
    setSubscriptionsOpen(section === 'subscriptions' ? !subscriptionsOpen : false)
    setToolsOpen(section === 'tools' ? !toolsOpen : false)
    setSessionsOpen(section === 'sessions' ? !sessionsOpen : false)
    setReportsOpen(section === 'reports' ? !reportsOpen : false)

    if (section !== 'integrations') {
      setWhatsappOpen(false);
      setGoogleAdsOpen(false);
    }
  }

  const handleLeadsClick = () => {
    onNavigate?.();
  };

  const getIntegrationRoute = (type: 'ad-platforms' | 'calling' | 'website' | 'webhook') => {
    if (profile?.role === 'organization') {
      return `/organization/integrations/${type}`;
    }
    return `/integrations/setup/${type}`;
  };

  // Hover handlers for dropdowns
  const handleMouseEnter = (section: SectionKey) => {
    if (collapsed) {
      toggleSection(section);
    }
  };

  const handleMouseLeave = () => {
    if (collapsed) {
      setLeadsOpen(false);
      setDealsOpen(false);
      setCallsOpen(false);
      setTasksOpen(false);
      setIntegrationsOpen(false);
      setWhatsappOpen(false);
      setGoogleAdsOpen(false);
      setRulesOpen(false);
      setTeamOpen(false);
      setInventoryOpen(false);
      setOrgOpen(false);
      setIndependentOpen(false);
      setSubscriptionsOpen(false);
      setToolsOpen(false);
      setSessionsOpen(false);
    }
  };

  // --- TWO-LEVEL SIDEBAR STATES FOR DESKTOP ---
  const [activeCategory, setActiveCategory] = useState<string>(() => {
    const path = location.pathname;
    if (path.includes('/dashboard')) return 'dashboard';
    if (path.startsWith(REPORT_HOMES.crm)) return 'reports';
    if (isOrganizationPage(path)) return 'org';
    if (path.includes('/subscriptions')) return 'subscriptions';
    if (path.includes('/leads')) return 'leads';
    if (path.includes('/deals')) return 'deals';
    if (path.includes('/calls') || path.includes('/live-messages')) return 'calls';
    if (path.includes('/activities') || path.includes('/performance')) return 'tasks';
    if (path.includes('/integrations') || path.includes('/google-ads')) return 'integrations';
    if (path.includes('/inventory')) return 'inventory';
    if (path.includes('/team') || path.includes('/rules') || path.includes('/organization') || path.includes('/channel-partners') || path.includes('/independent-team') || path.includes('/lead-management')) return 'team';
    if (path.includes('/tools') || path.includes('/activity-logs') || path.includes('/active-sessions') || path.includes('/performance-reports') || path.includes('/support-tickets')) return 'tools';
    return 'dashboard';
  });

  const [secondarySidebarOpen, setSecondarySidebarOpen] = useState(true);
  const [sidebarPinned, setSidebarPinned] = useState(() => {
    if (typeof window === 'undefined') return true;
    const stored = window.localStorage.getItem('sidebar_pinned');
    return stored !== 'false'; // Default to pinned (true)
  });

  const [secondarySidebarWidth, setSecondarySidebarWidth] = useState(() => {
    if (typeof window === 'undefined') return 220;
    const stored = window.localStorage.getItem('secondary_sidebar_width');
    const parsed = stored ? parseInt(stored, 10) : NaN;
    if (!Number.isNaN(parsed)) {
      return Math.min(420, Math.max(200, parsed));
    }
    return 220;
  });

  const [isResizingSecondary, setIsResizingSecondary] = useState(false);

  // Sync activeCategory with pathname on route changes
  useEffect(() => {
    const path = location.pathname;
    if (path.includes('/dashboard')) setActiveCategory('dashboard');
    else if (path.startsWith(REPORT_HOMES.crm)) setActiveCategory('reports');
    // Before Tasks, which claims every address with /performance in it.
    else if (path.includes('/tools') || path.startsWith('/settings/') || path.includes('/activity-logs') || path.includes('/active-sessions') || path.includes('/performance-reports') || path.includes('/support-tickets')) setActiveCategory('tools');
    else if (isOrganizationPage(path)) setActiveCategory('org');
    else if (path.includes('/subscriptions')) setActiveCategory('subscriptions');
    else if (path.includes('/leads')) setActiveCategory('leads');
    else if (path.includes('/deals')) setActiveCategory('deals');
    else if (path.includes('/calls') || path.includes('/live-messages')) setActiveCategory('calls');
    else if (path.includes('/activities') || path.includes('/performance')) setActiveCategory('tasks');
    else if (path.includes('/integrations') || path.includes('/google-ads')) setActiveCategory('integrations');
    else if (path.includes('/inventory')) setActiveCategory('inventory');
    else if (path.includes('/team') || path.includes('/rules') || path.includes('/organization') || path.includes('/channel-partners') || path.includes('/independent-team') || path.includes('/lead-management')) setActiveCategory('team');
  }, [location.pathname]);

  // Width persistence
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('secondary_sidebar_width', String(secondarySidebarWidth));
  }, [secondarySidebarWidth]);

  // Pinned state persistence
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('sidebar_pinned', String(sidebarPinned));
  }, [sidebarPinned]);

  // Resizing mouse listeners
  useEffect(() => {
    if (!isResizingSecondary || typeof window === 'undefined') return;
    const handleMouseMove = (event: globalThis.MouseEvent) => {
      const primaryLeft = 80; // primary sidebar width is 80px
      const nextWidth = Math.min(420, Math.max(200, event.clientX - primaryLeft));
      setSecondarySidebarWidth(nextWidth);
    };
    const stopResizing = () => setIsResizingSecondary(false);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', stopResizing);
    document.body.classList.add('select-none', 'cursor-col-resize');
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', stopResizing);
      document.body.classList.remove('select-none', 'cursor-col-resize');
    };
  }, [isResizingSecondary]);

  const handleResizeStart = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsResizingSecondary(true);
  };

  const CATEGORY_DEFINITIONS = profile?.role === 'administrator' ? [
    { id: 'dashboard', label: 'Dashboard', icon: 'fas fa-chart-pie' },
    { id: 'org', label: 'Organizations', icon: 'fas fa-building' },
    { id: 'subscriptions', label: 'Subscriptions', icon: 'fas fa-credit-card' },
    { id: 'tools', label: 'Tools & Support', icon: 'fas fa-tools' },
  ] : [
    { id: 'dashboard', label: 'Dashboard', icon: 'fas fa-chart-pie' },
    { id: 'leads', label: 'Leads', icon: 'fas fa-users' },
    { id: 'deals', label: 'Deals', icon: 'fas fa-handshake' },
    { id: 'calls', label: 'Calls & Messages', icon: 'fas fa-phone' },
    { id: 'tasks', label: 'Tasks', icon: 'fas fa-list-check' },
    { id: 'integrations', label: 'Integrations', icon: 'fas fa-plug' },
    { id: 'inventory', label: 'Inventory', icon: 'fas fa-warehouse' },
    { id: 'reports', label: 'Reports', icon: 'fas fa-chart-column' },
    { id: 'team', label: 'Team & Rules', icon: 'fas fa-users-cog' },
    { id: 'tools', label: 'Tools & Support', icon: 'fas fa-tools' },
  ];

  // A rail icon with nothing behind it is left out. The conditions are those of the panels below.
  const sectionHasPages: Record<string, boolean> = {
    leads: canAccessLeads,
    deals: canAccessDealsMenu,
    calls: canAccessCalling || hasLiveMessagesFeature,
    tasks: canAccessTasks,
    integrations: hasIntegrationsFeature || canAccessWhatsapp || canAccessGoogleAds,
    inventory: hasInventoryManagementFeature,
    reports: reports.length > 0,
    team:
      profile?.role === 'organization' ||
      canAccessTeamManagement ||
      (hasAssignmentRulesFeature && can('leads', 'assignment_rules.manage')),
  }

  // Render Mobile single-column drawer accordion layout
  if (isMobile) {
    return (
      <div ref={containerRef} className="h-full overflow-y-auto p-3 space-y-1.5 flex flex-col sidebar-scrollbar bg-white">

        <div>
          <div className={`flex flex-col space-y-1.5 ${collapsed ? 'items-center' : ''}`}>
            <NavItem to={getRoleBasedRoute('/dashboard', profile?.role)} icon={<i className="fas fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-primary" {...guardProps} />
          </div>
        </div>


        {canAccessLeads && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('leads')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Leads"
              icon={<i className="fas fa-users"></i>}
              isOpen={leadsOpen}
              onClick={() => handleDropdownToggle('leads')}
              collapsed={collapsed}
              disabled={navigationGuard.visualDisabled}
              guardActive={navigationGuard.disabled}
              iconColorClass="text-primary-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />


            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && leadsOpen ? 'max-h-48 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                <NavItem to={`${getRoleBasedRoute('/leads', profile?.role)}?status=all`} end icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Leads" onClick={handleLeadsClick} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                {canCreateLeads && (
                  <NavItem to={getRoleBasedRoute('/leads/create-leads', profile?.role)} icon={<i className="fas fa-plus-circle text-xs" aria-hidden></i>} label="Create Lead" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
                {canImportLeads && (
                  <NavItem to={getRoleBasedRoute('/leads/import', profile?.role)} icon={<i className="fas fa-file-arrow-up text-xs" aria-hidden></i>} label="Import Leads" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
              </div>
            </div>


            {collapsed && leadsOpen && (
              <CollapsedDropdown>
                <NavItem
                  to={`${getRoleBasedRoute('/leads', profile?.role)}?status=all`}
                  end
                  icon={<i className="fas fa-list text-xs" aria-hidden></i>}
                  label="View Leads"
                  onClick={() => {
                    setLeadsOpen(false);
                    handleLeadsClick();
                  }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                {canCreateLeads && (
                  <NavItem
                    to={getRoleBasedRoute('/leads/create-leads', profile?.role)}
                    icon={<i className="fas fa-plus-circle text-xs" aria-hidden></i>}
                    label="Create Lead"
                    onClick={() => {
                      setLeadsOpen(false);
                      onNavigate?.();
                    }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {canImportLeads && (
                  <NavItem
                    to={getRoleBasedRoute('/leads/import', profile?.role)}
                    icon={<i className="fas fa-file-arrow-up text-xs" aria-hidden></i>}
                    label="Import Leads"
                    onClick={() => {
                      setLeadsOpen(false);
                      onNavigate?.();
                    }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}


        {canAccessDealsMenu && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('deals')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Deals Management"
              icon={<i className="fas fa-handshake"></i>}
              isOpen={dealsOpen}
              onClick={() => handleDropdownToggle('deals')}
              collapsed={collapsed}
              disabled={navigationGuard.visualDisabled}
              guardActive={navigationGuard.disabled}
              iconColorClass="text-purple-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && dealsOpen ? 'max-h-80 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                {showDeals && <NavItem to={getRoleBasedRoute('/deals', profile?.role)} excludeActivePaths={OTHER_DEAL_PAGES} icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
                {showWonDeals && <NavItem to={getRoleBasedRoute('/deals/won', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Won Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
                {showLostDeals && <NavItem to={getRoleBasedRoute('/deals/lost', profile?.role)} icon={<i className="fas fa-times-circle text-xs" aria-hidden></i>} label="Lost Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
                {showReopenRequests && <NavItem to={getRoleBasedRoute('/deals/reopen', profile?.role)} icon={<i className="fas fa-undo text-xs" aria-hidden></i>} label="Reopen Requests" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
                {showDealStages && <NavItem to="/deals/stages" icon={<i className="fas fa-list-check text-xs" aria-hidden></i>} label="Deal Stages" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
                {showUnitReleaseRequests && (
                  <NavItem
                    to={getRoleBasedRoute('/deals/unit-release-requests', profile?.role)}
                    icon={<i className="fas fa-unlock text-xs" aria-hidden></i>}
                    label="Unit Release Requests"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </div>
            </div>


            {collapsed && dealsOpen && (
              <CollapsedDropdown>
                {showDeals && <NavItem to={getRoleBasedRoute('/deals', profile?.role)} excludeActivePaths={OTHER_DEAL_PAGES} icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
                {showWonDeals && <NavItem to={getRoleBasedRoute('/deals/won', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Won Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
                {showLostDeals && <NavItem to={getRoleBasedRoute('/deals/lost', profile?.role)} icon={<i className="fas fa-times-circle text-xs" aria-hidden></i>} label="Lost Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
                {showReopenRequests && <NavItem to={getRoleBasedRoute('/deals/reopen', profile?.role)} icon={<i className="fas fa-undo text-xs" aria-hidden></i>} label="Reopen Requests" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
                {showDealStages && <NavItem to="/deals/stages" icon={<i className="fas fa-list-check text-xs" aria-hidden></i>} label="Deal Stages" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
                {showUnitReleaseRequests && (
                  <NavItem
                    to={getRoleBasedRoute('/deals/unit-release-requests', profile?.role)}
                    icon={<i className="fas fa-unlock text-xs" aria-hidden></i>}
                    label="Unit Release Requests"
                    onClick={() => { setDealsOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}


        {canAccessCalling && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('calls')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Call Management"
              icon={<i className="fas fa-phone"></i>}
              isOpen={callsOpen}
              onClick={() => handleDropdownToggle('calls')}
              collapsed={collapsed}
              disabled={navigationGuard.visualDisabled}
              guardActive={navigationGuard.disabled}
              iconColorClass="text-blue-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && callsOpen ? 'max-h-32 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                {showCallHistory && (
                  <NavItem to={getRoleBasedRoute('/calls/history', profile?.role)} icon={<i className="fas fa-history text-xs" aria-hidden></i>} label="Call History" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
                {showLiveCalls && (
                  <NavItem to="/organization/calls/live" icon={<i className="fas fa-phone-volume text-xs" aria-hidden></i>} label=" View Live Calls" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
              </div>
            </div>

            {collapsed && callsOpen && (
              <CollapsedDropdown>
                {showCallHistory && (
                  <NavItem to={getRoleBasedRoute('/calls/history', profile?.role)} icon={<i className="fas fa-history text-xs" aria-hidden></i>} label="Call History" onClick={() => { setCallsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                )}
                {showLiveCalls && (
                  <NavItem to="/organization/calls/live" icon={<i className="fas fa-phone-volume text-xs" aria-hidden></i>} label="Live Calls" onClick={() => { setCallsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}


        {canAccessTasks && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('tasks')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Task Management"
              icon={<i className="fas fa-list-check"></i>}
              isOpen={tasksOpen}
              onClick={() => handleDropdownToggle('tasks')}
              collapsed={collapsed}
              disabled={navigationGuard.visualDisabled}
              guardActive={navigationGuard.disabled}
              iconColorClass="text-amber-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && tasksOpen ? 'max-h-48 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                {showOpenTasks && <NavItem to={getRoleBasedRoute('/activities', profile?.role)} excludeActivePaths={[getRoleBasedRoute('/activities/closed', profile?.role)]} icon={<i className="fas fa-list-check text-xs" aria-hidden></i>} label="View Open Tasks" onClick={handleOpenActivities} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />}
                {showClosedTasks && <NavItem to={getRoleBasedRoute('/activities/closed', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="View Closed Tasks" onClick={handleOpenClosedActivities} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />}
                {showTaskPerformance && <NavItem to="/performance" icon={<i className="fas fa-chart-bar text-xs" aria-hidden></i>} label="View Task Performance" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />}
              </div>
            </div>

            {collapsed && tasksOpen && (
              <CollapsedDropdown>
                {showOpenTasks && <NavItem to={getRoleBasedRoute('/activities', profile?.role)} excludeActivePaths={[getRoleBasedRoute('/activities/closed', profile?.role)]} icon={<i className="fas fa-list-check text-xs" aria-hidden></i>} label="Open Tasks" onClick={() => { setTasksOpen(false); handleOpenActivities(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />}
                {showClosedTasks && <NavItem to={getRoleBasedRoute('/activities/closed', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Closed Tasks" onClick={() => { setTasksOpen(false); handleOpenClosedActivities(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />}
                {showTaskPerformance && <NavItem to="/performance" icon={<i className="fas fa-chart-bar text-xs" aria-hidden></i>} label="Task Performance" onClick={() => { setTasksOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />}
              </CollapsedDropdown>
            )}
          </div>
        )}


        {reports.length > 0 && (
          <div className="relative">
            <SectionHeader
              title="Reports"
              icon={<i className="fas fa-chart-column"></i>}
              isOpen={reportsOpen}
              onClick={() => handleDropdownToggle('reports')}
              collapsed={collapsed}
              disabled={navigationGuard.visualDisabled}
              guardActive={navigationGuard.disabled}
              iconColorClass="text-primary-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            {reportsOpen && (
              <div className="mt-1 space-y-1 pl-10">
                {reports.map(({ to, icon, label }) => (
                  <NavItem key={to} to={to} end icon={<i className={`${icon} text-xs`} aria-hidden></i>} label={label} onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                ))}
              </div>
            )}
          </div>
        )}


        {hasLiveMessagesFeature && profile?.role !== 'administrator' && (
          <div>
            <div className={`flex flex-col space-y-1.5 ${collapsed ? 'items-center' : ''}`}>
              <NavItem
                to={getRoleBasedRoute('/live-messages', profile?.role)}
                icon={<i className="fab fa-whatsapp" aria-hidden></i>}
                label="Live Messages"
                onClick={onNavigate}
                collapsed={collapsed}
                iconColorClass="text-emerald-500"
                {...guardProps}
              />
            </div>
          </div>
        )}


        {hasIntegrationsFeature && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('integrations')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Platform Integrations"
              icon={<i className="fas fa-plug"></i>}
              isOpen={integrationsOpen}
              onClick={() => handleDropdownToggle('integrations')}
              collapsed={collapsed}
              disabled={navigationGuard.disabled}
              iconColorClass="text-indigo-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />

            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && integrationsOpen ? 'max-h-[800px] opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                <NavItem to={getIntegrationRoute('ad-platforms')} icon={<i className="fas fa-rectangle-ad text-xs" aria-hidden></i>} label="Ad Platforms" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to={getIntegrationRoute('calling')} icon={<i className="fas fa-phone-volume text-xs" aria-hidden></i>} label="Calling Platforms" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to={getIntegrationRoute('website')} icon={<i className="fas fa-globe text-xs" aria-hidden></i>} label="Website Integrations" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to={getIntegrationRoute('webhook')} icon={<i className="fas fa-circle-nodes text-xs" aria-hidden></i>} label="Webhook Integrations" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />

                {canAccessWhatsapp && (
                  <div>
                    <SectionHeader
                      title="WhatsApp"
                      icon={<i className="fab fa-whatsapp"></i>}
                      isOpen={whatsappOpen}
                      onClick={() => handleDropdownToggle('whatsapp')}
                      collapsed={collapsed}
                      disabled={navigationGuard.visualDisabled}
                      guardActive={navigationGuard.disabled}
                      iconColorClass="text-emerald-500"
                      onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
                    />
                    <div
                      className={`overflow-hidden transition-all duration-300 ease-in-out ${
                        !collapsed && whatsappOpen ? 'max-h-52 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
                      }`}
                    >
                      <div className="space-y-1 pl-10">
                        <NavItem to={getRoleBasedRoute('/integrations/whatsapp/templates', profile?.role)} icon={<i className="fas fa-file-alt text-xs" aria-hidden></i>} label="Templates" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to={getRoleBasedRoute('/integrations/whatsapp/conversations', profile?.role)} icon={<i className="fas fa-comments text-xs" aria-hidden></i>} label="Conversations" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to={getRoleBasedRoute('/integrations/whatsapp/workflow', profile?.role)} icon={<i className="fas fa-project-diagram text-xs" aria-hidden></i>} label="Workflow" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to={getRoleBasedRoute('/integrations/whatsapp/demo-chat', profile?.role)} icon={<i className="fas fa-vial" aria-hidden></i>} label="Demo Chat" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      </div>
                    </div>
                  </div>
                )}

                {canAccessGoogleAds && (
                  <div>
                    <SectionHeader
                      title="Google Ads"
                      icon={<i className="fab fa-google"></i>}
                      isOpen={googleAdsOpen}
                      onClick={() => handleDropdownToggle('googleAds')}
                      collapsed={collapsed}
                      disabled={navigationGuard.disabled}
                      iconColorClass="text-blue-600"
                      onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
                    />
                    <div
                      className={`overflow-hidden transition-all duration-300 ease-in-out ${
                        !collapsed && googleAdsOpen ? 'max-h-72 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
                      }`}
                    >
                      <div className="space-y-1 pl-10">
                        <NavItem to="/google-ads/dashboard" icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to="/google-ads/campaigns" icon={<i className="fas fa-bullhorn text-xs" aria-hidden></i>} label="Campaigns" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to="/google-ads/ad-groups" icon={<i className="fas fa-layer-group text-xs" aria-hidden></i>} label="Ad Groups" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to="/google-ads/keywords" icon={<i className="fas fa-key text-xs" aria-hidden></i>} label="Keywords" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to="/google-ads/ads" icon={<i className="fas fa-ad text-xs" aria-hidden></i>} label="Ads" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                        <NavItem to="/google-ads/conversions" icon={<i className="fas fa-trophy text-xs" aria-hidden></i>} label="Conversions" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {collapsed && integrationsOpen && (
              <CollapsedDropdown className="w-56">
                <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">General Setup</div>
                <NavItem to={getIntegrationRoute('ad-platforms')} icon={<i className="fas fa-rectangle-ad text-xs" aria-hidden></i>} label="Ad Platforms" onClick={() => { setIntegrationsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to={getIntegrationRoute('calling')} icon={<i className="fas fa-phone-volume text-xs" aria-hidden></i>} label="Calling Platforms" onClick={() => { setIntegrationsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to={getIntegrationRoute('website')} icon={<i className="fas fa-globe text-xs" aria-hidden></i>} label="Website Integrations" onClick={() => { setIntegrationsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to={getIntegrationRoute('webhook')} icon={<i className="fas fa-circle-nodes text-xs" aria-hidden></i>} label="Webhook Integrations" onClick={() => { setIntegrationsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />

                {canAccessWhatsapp && (
                  <>
                    <div className="h-px bg-neutral-100 my-2" />
                    <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">WhatsApp</div>
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/templates', profile?.role)} icon={<i className="fas fa-file-alt text-xs" aria-hidden></i>} label="Templates" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/conversations', profile?.role)} icon={<i className="fas fa-comments text-xs" aria-hidden></i>} label="Conversations" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/workflow', profile?.role)} icon={<i className="fas fa-project-diagram text-xs" aria-hidden></i>} label="Workflow" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/demo-chat', profile?.role)} icon={<i className="fas fa-vial" aria-hidden></i>} label="Demo Chat" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  </>
                )}
                {canAccessGoogleAds && (
                  <>
                    <div className="h-px bg-neutral-100 my-2" />
                    <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Google Ads</div>
                    <NavItem to="/google-ads/dashboard" icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>} label="Dashboard" onClick={() => { setIntegrationsOpen(false); setGoogleAdsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/campaigns" icon={<i className="fas fa-bullhorn text-xs" aria-hidden></i>} label="Campaigns" onClick={() => { setIntegrationsOpen(false); setGoogleAdsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/ad-groups" icon={<i className="fas fa-layer-group text-xs" aria-hidden></i>} label="Ad Groups" onClick={() => { setIntegrationsOpen(false); setGoogleAdsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/keywords" icon={<i className="fas fa-key text-xs" aria-hidden></i>} label="Keywords" onClick={() => { setIntegrationsOpen(false); setGoogleAdsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/ads" icon={<i className="fas fa-ad text-xs" aria-hidden></i>} label="Ads" onClick={() => { setIntegrationsOpen(false); setGoogleAdsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/conversions" icon={<i className="fas fa-trophy text-xs" aria-hidden></i>} label="Conversions" onClick={() => { setIntegrationsOpen(false); setGoogleAdsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  </>
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}


        {
          hasAssignmentRulesFeature && can('leads', 'assignment_rules.manage') && profile?.role !== 'administrator' && (
            <div className="relative" onMouseEnter={() => handleMouseEnter('rules')} onMouseLeave={handleMouseLeave}>
              <SectionHeader
                title="Rules Management"
                icon={<i className="fas fa-sitemap"></i>}
                isOpen={rulesOpen}
                onClick={() => handleDropdownToggle('rules')}
                collapsed={collapsed}
                disabled={navigationGuard.disabled}
                iconColorClass="text-rose-500"
                onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
              />
              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  !collapsed && rulesOpen ? 'max-h-16 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
                }`}
              >
                <div className="space-y-1 pl-10">
                  <NavItem to={getRoleBasedRoute('/lead-management', profile?.role)} icon={<i className="fas fa-route text-xs" aria-hidden></i>} label="View Rules" onClick={onNavigate} collapsed={collapsed} end={true} iconColorClass="text-neutral-400" {...guardProps} />
                </div>
              </div>

              {collapsed && rulesOpen && (
                <CollapsedDropdown className="w-44">
                  <NavItem to={getRoleBasedRoute('/lead-management', profile?.role)} icon={<i className="fas fa-route text-xs" aria-hidden></i>} label="View Rules" onClick={() => { setRulesOpen(false); onNavigate?.(); }} collapsed={false} end={true} iconColorClass="text-neutral-400" {...guardProps} />
                </CollapsedDropdown>
              )}
            </div>
          )
        }


        {
          canAccessTeamManagement && (
            <div className="relative" onMouseEnter={() => handleMouseEnter('team')} onMouseLeave={handleMouseLeave}>
              <SectionHeader
                title="Team Management"
                icon={<i className="fas fa-users-cog"></i>}
                isOpen={teamOpen}
                onClick={() => handleDropdownToggle('team')}
                collapsed={collapsed}
                disabled={navigationGuard.disabled}
                iconColorClass="text-cyan-500"
                onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
              />
              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  !collapsed && teamOpen ? 'max-h-32 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
                }`}
              >
                <div className="space-y-1 pl-10">
                  {showOrgTeamPage && (
                    <NavItem to={getRoleBasedRoute('/my-organization', profile?.role)} icon={<i className="fas fa-users text-xs" aria-hidden></i>} label="View Team" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {showMyTeamLink && (
                    <NavItem
                      to={getRoleBasedRoute('/my-team', profile?.role)}
                      icon={<i className="fas fa-users text-xs" aria-hidden></i>}
                      label="View Team"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                </div>
              </div>

              {collapsed && teamOpen && (
                <CollapsedDropdown className="w-48">
                  {showOrgTeamPage && (
                    <NavItem to={getRoleBasedRoute('/my-organization', profile?.role)} icon={<i className="fas fa-users text-xs" aria-hidden></i>} label="View Team" onClick={() => { setTeamOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {showMyTeamLink && (
                    <NavItem
                      to={getRoleBasedRoute('/my-team', profile?.role)}
                      icon={<i className="fas fa-users text-xs" aria-hidden></i>}
                      label="View Team"
                      onClick={() => { setTeamOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                </CollapsedDropdown>
              )}
            </div>
          )
        }


        {
          hasInventoryManagementFeature && (
            <div className="relative" onMouseEnter={() => handleMouseEnter('inventory')} onMouseLeave={handleMouseLeave}>
              <SectionHeader
                title="Inventory Management"
                icon={<i className="fas fa-warehouse"></i>}
                isOpen={inventoryOpen}
                onClick={() => handleDropdownToggle('inventory')}
                collapsed={collapsed}
                disabled={navigationGuard.disabled}
                iconColorClass="text-orange-500"
                onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
              />
              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  !collapsed && inventoryOpen ? 'max-h-72 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
                }`}
              >
                <div className="space-y-1 pl-10">
                  {showInventoryDashboard && (
                    <NavItem
                      to={getRoleBasedRoute('/inventory/dashboard', profile?.role)}
                      icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>}
                      label="Dashboard"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showInventoryProjects && (
                    <NavItem
                      to={getInventoryProjectsPath(profile)}
                      icon={<i className="fas fa-warehouse text-xs" aria-hidden></i>}
                      label="View Projects"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showOverdueUnits && (
                    <NavItem
                      to={getRoleBasedRoute('/inventory/overdue-units', profile?.role)}
                      icon={<i className="fas fa-clock text-xs" aria-hidden></i>}
                      label="View due Units"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showOverduePriceUnits && (
                    <NavItem
                      to={getRoleBasedRoute('/inventory/overdue-price-units', profile?.role)}
                      icon={<i className="fas fa-indian-rupee-sign" aria-hidden></i>}
                      label="View due Price Units"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showManagerUnitReleaseRequests && (
                    <NavItem
                      to={getRoleBasedRoute('/deals/unit-release-requests', profile?.role)}
                      icon={<i className="fas fa-unlock text-xs" aria-hidden></i>}
                      label="View Unit Release Requests"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                </div>
              </div>

              {collapsed && inventoryOpen && (
                <CollapsedDropdown className="w-56">
                  {showInventoryDashboard && (
                    <NavItem
                      to={getRoleBasedRoute('/inventory/dashboard', profile?.role)}
                      icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>}
                      label="Dashboard"
                      onClick={() => { setInventoryOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showInventoryProjects && (
                    <NavItem
                      to={getInventoryProjectsPath(profile)}
                      icon={<i className="fas fa-warehouse text-xs" aria-hidden></i>}
                      label="View Projects"
                      onClick={() => { setInventoryOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showOverdueUnits && (
                    <NavItem
                      to={getRoleBasedRoute('/inventory/overdue-units', profile?.role)}
                      icon={<i className="fas fa-clock text-xs" aria-hidden></i>}
                      label="View due Units"
                      onClick={() => { setInventoryOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showOverduePriceUnits && (
                    <NavItem
                      to={getRoleBasedRoute('/inventory/overdue-price-units', profile?.role)}
                      icon={<i className="fas fa-indian-rupee-sign text-xs" aria-hidden></i>}
                      label="View due Price Units"
                      onClick={() => { setInventoryOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                  {showManagerUnitReleaseRequests && (
                    <NavItem
                      to={getRoleBasedRoute('/deals/unit-release-requests', profile?.role)}
                      icon={<i className="fas fa-unlock text-xs" aria-hidden></i>}
                      label="View Unit Release Requests"
                      onClick={() => { setInventoryOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                  )}
                </CollapsedDropdown>
              )}
            </div>
          )
        }


        {
          showOrgSection && (
            <div className="relative" onMouseEnter={() => handleMouseEnter('org')} onMouseLeave={handleMouseLeave}>
              <SectionHeader
                title="Organizations"
                icon={<i className="fas fa-building"></i>}
                isOpen={orgOpen}
                onClick={() => handleDropdownToggle('org')}
                collapsed={collapsed}
                disabled={navigationGuard.disabled}
                iconColorClass="text-violet-500"
                onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
              />
              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  !collapsed && orgOpen ? 'max-h-64 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
                }`}
              >
                <div className="space-y-1 pl-10">
                  <NavItem end to={getRoleBasedRoute('/organizations', profile?.role)} icon={<i className="fas fa-building text-xs" aria-hidden></i>} label={profile?.role === 'administrator' ? 'Organizations' : 'My Organizations'} onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                  {organizationLinks()}
                </div>
              </div>

              {collapsed && orgOpen && (
                <CollapsedDropdown className="w-48">
                  <NavItem end to={getRoleBasedRoute('/organizations', profile?.role)} icon={<i className="fas fa-building text-xs" aria-hidden></i>} label={profile?.role === 'administrator' ? 'Organizations' : 'My Organizations'} onClick={() => { setOrgOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  {organizationLinks(() => setOrgOpen(false))}
                </CollapsedDropdown>
              )}
            </div>
          )
        }


        {
          (profile?.role === 'organization' || (profile?.role === 'administrator' && hasTeamManagementFeature)) && (
            <div className="relative" onMouseEnter={() => handleMouseEnter('independent')} onMouseLeave={handleMouseLeave}>
              <SectionHeader
                title="Independent Team"
                icon={<i className="fas fa-users"></i>}
                isOpen={independentOpen}
                onClick={() => handleDropdownToggle('independent')}
                collapsed={collapsed}
                disabled={navigationGuard.disabled}
                iconColorClass="text-primary-600"
                onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
              />
              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  !collapsed && independentOpen ? 'max-h-32 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
                }`}
              >
                <div className="space-y-1 pl-10">
                  <NavItem
                    to={getRoleBasedRoute('/channel-partners', profile?.role)}
                    icon={<i className="fas fa-handshake text-xs" aria-hidden></i>}
                    label="Channel Partners"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                  <NavItem
                    to={getRoleBasedRoute('/independent-team', profile?.role)}
                    icon={<i className="fas fa-user-friends text-xs" aria-hidden></i>}
                    label="Independent Agents"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                </div>
              </div>

              {collapsed && independentOpen && (
                <CollapsedDropdown className="w-56">
                  <NavItem
                    to={getRoleBasedRoute('/channel-partners', profile?.role)}
                    icon={<i className="fas fa-handshake text-xs" aria-hidden></i>}
                    label="Channel Partners"
                    onClick={() => { setIndependentOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                  <NavItem
                    to={getRoleBasedRoute('/independent-team', profile?.role)}
                    icon={<i className="fas fa-user-friends text-xs" aria-hidden></i>}
                    label="Independent Agents"
                    onClick={() => { setIndependentOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                </CollapsedDropdown>
              )}
            </div>
          )
        }


        {(profile?.role === 'organization' || profile?.role === 'administrator') && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('subscriptions')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Subscriptions"
              icon={<i className="fas fa-credit-card"></i>}
              isOpen={subscriptionsOpen}
              onClick={() => handleDropdownToggle('subscriptions')}
              collapsed={collapsed}
              disabled={navigationGuard.disabled}
              iconColorClass="text-indigo-600"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && subscriptionsOpen ? 'max-h-48 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                {profile?.role === 'administrator' ? (
                  <>
                    <NavItem to="/subscriptions/plans" icon={<i className="fas fa-list-ul text-xs" aria-hidden></i>} label="Plans" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/subscriptions/active" icon={<i className="fas fa-users-viewfinder text-xs" aria-hidden></i>} label="Subscriptions" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/subscriptions/requests" icon={<i className="fas fa-file-invoice text-xs" aria-hidden></i>} label="Subscription Requests" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                  </>
                ) : (
                  <NavItem to="/my-subscription" icon={<i className="fas fa-credit-card text-xs" aria-hidden></i>} label="My Subscription" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
              </div>
            </div>

            {collapsed && subscriptionsOpen && (
              <CollapsedDropdown className="w-56">
                {profile?.role === 'administrator' ? (
                  <>
                    <NavItem to="/subscriptions/plans" icon={<i className="fas fa-list-ul text-xs" aria-hidden></i>} label="Plans" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/subscriptions/active" icon={<i className="fas fa-users-viewfinder text-xs" aria-hidden></i>} label="Subscriptions" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/subscriptions/requests" icon={<i className="fas fa-file-invoice text-xs" aria-hidden></i>} label="Subscription Requests" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  </>
                ) : (
                  <NavItem to="/my-subscription" icon={<i className="fas fa-credit-card text-xs" aria-hidden></i>} label="My Subscription" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}


        {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('tools')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="System Tools"
              icon={<i className="fas fa-tools"></i>}
              isOpen={toolsOpen}
              onClick={() => handleDropdownToggle('tools')}
              collapsed={collapsed}
              disabled={navigationGuard.disabled}
              iconColorClass="text-gray-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && toolsOpen ? 'max-h-48 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                <NavItem to="/tools/notification" icon={<i className="fas fa-microchip text-xs" aria-hidden></i>} label="Communication Test" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to="/activity-logs" icon={<i className="fas fa-file-signature text-xs" aria-hidden></i>} label="Activity Logs" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                {profile?.role === 'administrator' && (
                  <>
                    <NavItem to="/settings/print-formats" icon={<i className="fas fa-print text-xs" aria-hidden />} label="Print Formats" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/settings/database-studio" icon={<i className="fas fa-database text-xs" aria-hidden />} label="Database Studio" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                  </>
                )}
              </div>
            </div>

            {collapsed && toolsOpen && (
              <CollapsedDropdown className="w-48">
                <NavItem to="/tools/notification" icon={<i className="fas fa-microchip text-xs" aria-hidden></i>} label="Communication Test" onClick={() => { setToolsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                <NavItem to="/activity-logs" icon={<i className="fas fa-file-signature text-xs" aria-hidden></i>} label="Activity Logs" onClick={() => { setToolsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                {profile?.role === 'administrator' && (
                  <>
                    <NavItem to="/settings/print-formats" icon={<i className="fas fa-print text-xs" aria-hidden />} label="Print Formats" onClick={() => { setToolsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/settings/database-studio" icon={<i className="fas fa-database text-xs" aria-hidden />} label="Database Studio" onClick={() => { setToolsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  </>
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}

        {(canViewTeamSessions(profile, hasPermission) || canViewPerformanceReports(profile, hasPermission)) && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('sessions')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Sessions and Report"
              icon={<i className="fas fa-folder-open"></i>}
              isOpen={sessionsOpen}
              onClick={() => handleDropdownToggle('sessions')}
              collapsed={collapsed}
              disabled={navigationGuard.visualDisabled}
              guardActive={navigationGuard.disabled}
              iconColorClass="text-emerald-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                !collapsed && sessionsOpen ? 'max-h-32 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                {canViewTeamSessions(profile, hasPermission) && (
                  <NavItem to="/active-sessions" icon={<i className="fas fa-user-clock text-xs" aria-hidden></i>} label="Active Sessions" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
                {canViewPerformanceReports(profile, hasPermission) && (
                  <NavItem to="/performance-reports" icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>} label="Performance Reports" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
              </div>
            </div>
            {collapsed && sessionsOpen && (
              <CollapsedDropdown className="w-56">
                {canViewTeamSessions(profile, hasPermission) && (
                  <NavItem to="/active-sessions" icon={<i className="fas fa-user-clock text-xs" aria-hidden></i>} label="Active Sessions" onClick={() => { setSessionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                )}
                {canViewPerformanceReports(profile, hasPermission) && (
                  <NavItem to="/performance-reports" icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>} label="Performance Reports" onClick={() => { setSessionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}



        {canAccessSupportTickets && (
          <div>
            <div className={`flex flex-col space-y-1.5 ${collapsed ? 'items-center' : ''}`}>
              <NavItem
                to="/support-tickets"
                icon={<i className="fas fa-ticket-alt" aria-hidden></i>}
                label="Support Tickets"
                onClick={onNavigate}
                collapsed={collapsed}
                iconColorClass="text-neutral-500"
                activeVariant="neutral"
                {...guardProps}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- RENDER DESKTOP DUAL COLUMN SIDEBAR ---
  const computedTotalSidebarWidth = 80 + (secondarySidebarOpen ? secondarySidebarWidth : 0);

  return (
    <div
      ref={containerRef}
      className="h-full flex relative select-none overflow-visible"
      style={{ width: computedTotalSidebarWidth }}
    >
      {/* Primary Sidebar - Narrow Icon Bar */}
      <aside
        className="relative h-full flex flex-col border-r border-primary-100/40 z-50 bg-gradient-to-b from-primary-50/90 to-primary-100/50 overflow-visible"
        style={{
          width: '80px'
        }}
      >
        {/* Logo / Profile Image */}
        <div
          className="h-11 flex items-center justify-center border-b border-primary-100/40 cursor-pointer hover:opacity-85 transition-opacity shrink-0"
          onClick={() => {
            void attemptGuardNavigation('/dashboard');
          }}
          title={profile?.name || 'User Profile'}
        >
          {effectiveProfileImage ? (
            <img
              src={effectiveProfileImage}
              alt={profile?.name || 'Profile'}
              className="h-8 w-8 object-cover shadow-sm rounded-lg border border-white/80"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/icons/v-logo.png';
              }}
            />
          ) : profile?.name ? (
            <Avatar name={profile.name} size="sm" className="rounded-lg border border-white/80 shadow-sm" />
          ) : (
            <img src="/icons/v-logo.png" alt="Vishray Logo" className="h-7 w-7 object-contain shadow-sm rounded-md" />
          )}
        </div>

        {/* Category Icons list */}
        <nav className="flex-1 py-6 overflow-visible flex flex-col items-center space-y-3">
          {CATEGORY_DEFINITIONS.filter(({ id }) => sectionHasPages[id] !== false).map((category) => {
            const isActive = activeCategory === category.id;
            return (
              <div key={category.id} className="relative group">
                <button
                  type="button"
                  onClick={() => {
                    if (activeCategory === category.id) {
                      setSecondarySidebarOpen(!secondarySidebarOpen);
                    } else {
                      setActiveCategory(category.id);
                      setSecondarySidebarOpen(true);
                    }
                  }}
                  className={`w-12 h-12 flex items-center justify-center rounded-xl transition-all duration-200 border border-transparent shadow-sm ${
                    isActive
                      ? 'bg-primary text-white shadow-md shadow-primary-200/50 scale-105 font-bold border-primary-500'
                      : 'text-neutral-500 bg-white/70 hover:bg-neutral-50 hover:text-primary hover:border-neutral-100'
                  }`}
                  aria-label={category.label}
                >
                  <i className={`${category.icon} text-lg`} />
                </button>
                {/* Custom Tooltip */}
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-neutral-900 text-white text-xs font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-[9999] shadow-xl">
                  {category.label}
                  <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="p-4 border-t border-neutral-100 flex flex-col items-center space-y-3 shrink-0">
          <div className="relative group">
            <button
              type="button"
              onClick={() => setSidebarPinned(!sidebarPinned)}
              className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors border border-transparent ${
                sidebarPinned ? 'text-primary-700 bg-primary/10 border-primary/20' : 'text-neutral-400 bg-white/50 hover:bg-neutral-50 hover:text-neutral-600'
              }`}
              aria-label={sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}
            >
              <i className={`fas ${sidebarPinned ? 'fa-thumbtack-slash' : 'fa-thumbtack'}`} />
            </button>
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-neutral-900 text-white text-xs font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-[9999] shadow-xl">
              {sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
            </div>
          </div>

          <div className="relative group">
            <button
              type="button"
              onClick={() => setSecondarySidebarOpen(!secondarySidebarOpen)}
              className="w-10 h-10 flex items-center justify-center rounded-xl text-neutral-400 bg-white/50 border border-transparent hover:bg-neutral-50 hover:text-neutral-600 transition-colors"
              aria-label={secondarySidebarOpen ? 'Collapse menu' : 'Expand menu'}
            >
              <i className={`fas ${secondarySidebarOpen ? 'fa-chevron-left' : 'fa-chevron-right'}`} />
            </button>
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-neutral-900 text-white text-xs font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-[9999] shadow-xl">
              {secondarySidebarOpen ? 'Collapse menu' : 'Expand menu'}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
            </div>
          </div>
        </div>
      </aside>

      {/* Secondary Sidebar - Detail panel */}
      <aside
        className={`h-full flex flex-col bg-gradient-to-b from-white via-primary-50/10 to-primary-50/30 border-r border-primary-100/30 transition-all duration-300 relative overflow-visible ${
          secondarySidebarOpen ? 'opacity-100 z-40' : 'opacity-0 pointer-events-none -z-10'
        }`}
        style={{ width: secondarySidebarOpen ? secondarySidebarWidth : 0 }}
        onMouseLeave={() => {
          if (!sidebarPinned && secondarySidebarOpen) {
            setSecondarySidebarOpen(false);
          }
        }}
      >
        {/* Brand header */}
        <div className="h-11 flex flex-col justify-center px-4 border-b border-primary-100/40 bg-gradient-to-br from-primary-50/30 to-white/50 shrink-0">
          <span className="text-neutral-900 font-bold text-sm leading-none tracking-tight truncate" title={organizationName}>{organizationName}</span>
          <span className="text-primary text-[9px] uppercase font-bold tracking-widest mt-0.5">Real Estate AI</span>
        </div>

        {/* Scrollable menu contents */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 sidebar-scrollbar">
          <div className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">
            {CATEGORY_DEFINITIONS.find(c => c.id === activeCategory)?.label}
          </div>

          {activeCategory === 'dashboard' && (
            <div className="space-y-1">
              <NavItem to={getRoleBasedRoute('/dashboard', profile?.role)} icon={<i className="fas fa-chart-pie" />} label="Dashboard" onClick={onNavigate} collapsed={false} iconColorClass="text-primary" {...guardProps} />
            </div>
          )}

          {activeCategory === 'subscriptions' && profile?.role === 'administrator' && (
            <div className="space-y-1">
              <NavItem to="/subscriptions/plans" icon={<i className="fas fa-list-ul text-xs" />} label="Plans" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              <NavItem to="/subscriptions/active" icon={<i className="fas fa-users-viewfinder text-xs" />} label="Subscriptions" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              <NavItem to="/subscriptions/requests" icon={<i className="fas fa-file-invoice text-xs" />} label="Subscription Requests" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
            </div>
          )}

          {activeCategory === 'org' && showOrgSection && (
            <div className="space-y-1">
              <NavItem to={getRoleBasedRoute('/organizations', profile?.role)} end icon={<i className="fas fa-building text-xs" />} label={profile?.role === 'administrator' ? 'Organizations' : 'My Organizations'} onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              {organizationLinks(undefined, [...ORGANIZATION_LINKS, ...INDEPENDENT_LINKS])}
            </div>
          )}

          {activeCategory === 'leads' && canAccessLeads && (
            <div className="space-y-1">
              <NavItem to={`${getRoleBasedRoute('/leads', profile?.role)}?status=all`} end icon={<i className="fas fa-list text-xs" />} label="View Leads" onClick={handleLeadsClick} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              {canCreateLeads && (
                <NavItem to={getRoleBasedRoute('/leads/create-leads', profile?.role)} icon={<i className="fas fa-plus-circle text-xs" />} label="Create Lead" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {canImportLeads && (
                <NavItem to={getRoleBasedRoute('/leads/import', profile?.role)} icon={<i className="fas fa-file-arrow-up text-xs" />} label="Import Leads" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </div>
          )}

          {activeCategory === 'deals' && canAccessDealsMenu && (
            <div className="space-y-1">
              {showDeals && <NavItem to={getRoleBasedRoute('/deals', profile?.role)} excludeActivePaths={OTHER_DEAL_PAGES} icon={<i className="fas fa-list text-xs" />} label="View Deals" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" />}
              {showWonDeals && <NavItem to={getRoleBasedRoute('/deals/won', profile?.role)} icon={<i className="fas fa-check-circle text-xs" />} label="Won Deals" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" />}
              {showLostDeals && <NavItem to={getRoleBasedRoute('/deals/lost', profile?.role)} icon={<i className="fas fa-times-circle text-xs" />} label="Lost Deals" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" />}
              {showReopenRequests && <NavItem to={getRoleBasedRoute('/deals/reopen', profile?.role)} icon={<i className="fas fa-undo text-xs" />} label="Reopen Requests" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" />}
              {showDealStages && <NavItem to="/deals/stages" icon={<i className="fas fa-list-check text-xs" />} label="Deal Stages" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" />}
              {showUnitReleaseRequests && (
                <NavItem to={getRoleBasedRoute('/deals/unit-release-requests', profile?.role)} icon={<i className="fas fa-unlock text-xs" />} label="Unit Release Requests" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </div>
          )}

          {activeCategory === 'calls' && (
            <div className="space-y-1">
              {canAccessCalling && showCallHistory && (
                <NavItem to={getRoleBasedRoute('/calls/history', profile?.role)} icon={<i className="fas fa-history text-xs" />} label="Call History" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {canAccessCalling && showLiveCalls && (
                <NavItem to="/organization/calls/live" icon={<i className="fas fa-phone-volume text-xs" />} label="Live Calls" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {hasLiveMessagesFeature && profile?.role !== 'administrator' && (
                <NavItem to={getRoleBasedRoute('/live-messages', profile?.role)} icon={<i className="fab fa-whatsapp" />} label="Live Messages" onClick={onNavigate} collapsed={false} iconColorClass="text-emerald-500" {...guardProps} />
              )}
            </div>
          )}

          {activeCategory === 'tasks' && canAccessTasks && (
            <div className="space-y-1">
              {showOpenTasks && <NavItem to={getRoleBasedRoute('/activities', profile?.role)} excludeActivePaths={[getRoleBasedRoute('/activities/closed', profile?.role)]} icon={<i className="fas fa-list-check text-xs" />} label="Open Tasks" onClick={handleOpenActivities} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />}
              {showClosedTasks && <NavItem to={getRoleBasedRoute('/activities/closed', profile?.role)} icon={<i className="fas fa-check-circle text-xs" />} label="Closed Tasks" onClick={handleOpenClosedActivities} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />}
              {showTaskPerformance && <NavItem to="/performance" icon={<i className="fas fa-chart-bar text-xs" />} label="Task Performance" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />}
            </div>
          )}

          {activeCategory === 'integrations' && (
            <div className="space-y-1">
              {hasIntegrationsFeature && (
                <>
                  <NavItem to={getIntegrationRoute('ad-platforms')} icon={<i className="fas fa-rectangle-ad text-xs" />} label="Ad Platforms" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getIntegrationRoute('calling')} icon={<i className="fas fa-phone-volume text-xs" />} label="Calling Platforms" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getIntegrationRoute('website')} icon={<i className="fas fa-globe text-xs" />} label="Website Integrations" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getIntegrationRoute('webhook')} icon={<i className="fas fa-circle-nodes text-xs" />} label="Webhook Integrations" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}

              {canAccessWhatsapp && (
                <div className="pt-2 border-t border-neutral-100 mt-2">
                  <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-2 flex items-center gap-1.5 pl-2">
                    <i className="fab fa-whatsapp text-emerald-500" /> WhatsApp
                  </div>
                  <div className="space-y-1 pl-2">
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/templates', profile?.role)} icon={<i className="fas fa-file-alt text-xs" />} label="Templates" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/conversations', profile?.role)} icon={<i className="fas fa-comments text-xs" />} label="Conversations" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/workflow', profile?.role)} icon={<i className="fas fa-project-diagram text-xs" />} label="Workflow" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to={getRoleBasedRoute('/integrations/whatsapp/demo-chat', profile?.role)} icon={<i className="fas fa-vial" />} label="Demo Chat" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  </div>
                </div>
              )}

              {canAccessGoogleAds && (
                <div className="pt-2 border-t border-neutral-100 mt-2">
                  <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-2 flex items-center gap-1.5 pl-2">
                    <i className="fab fa-google text-blue-500" /> Google Ads
                  </div>
                  <div className="space-y-1 pl-2">
                    <NavItem to="/google-ads/dashboard" icon={<i className="fas fa-chart-line text-xs" />} label="Dashboard" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/campaigns" icon={<i className="fas fa-bullhorn text-xs" />} label="Campaigns" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/ad-groups" icon={<i className="fas fa-layer-group text-xs" />} label="Ad Groups" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/keywords" icon={<i className="fas fa-key text-xs" />} label="Keywords" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/ads" icon={<i className="fas fa-ad text-xs" />} label="Ads" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    <NavItem to="/google-ads/conversions" icon={<i className="fas fa-trophy text-xs" />} label="Conversions" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeCategory === 'inventory' && hasInventoryManagementFeature && (
            <div className="space-y-1">
              {showInventoryDashboard && (
                <NavItem to={getRoleBasedRoute('/inventory/dashboard', profile?.role)} icon={<i className="fas fa-chart-line text-xs" />} label="Dashboard" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {showInventoryProjects && (
                <NavItem to={getInventoryProjectsPath(profile)} icon={<i className="fas fa-warehouse text-xs" />} label="View Projects" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {showOverdueUnits && (
                <NavItem to={getRoleBasedRoute('/inventory/overdue-units', profile?.role)} icon={<i className="fas fa-clock text-xs" />} label="View due Units" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {showOverduePriceUnits && (
                <NavItem to={getRoleBasedRoute('/inventory/overdue-price-units', profile?.role)} icon={<i className="fas fa-indian-rupee-sign text-xs" />} label="View due Price Units" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {showManagerUnitReleaseRequests && (
                <NavItem to={getRoleBasedRoute('/deals/unit-release-requests', profile?.role)} icon={<i className="fas fa-unlock text-xs" />} label="View Unit Release Requests" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </div>
          )}

          {activeCategory === 'team' && (
            <div className="space-y-1">
              {canAccessTeamManagement && (
                <>
                  {showOrgTeamPage && (
                    <NavItem to={getRoleBasedRoute('/my-organization', profile?.role)} icon={<i className="fas fa-users text-xs" />} label="View Team" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {showMyTeamLink && (
                    <NavItem to={getRoleBasedRoute('/my-team', profile?.role)} icon={<i className="fas fa-users text-xs" />} label="View Team" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                </>
              )}
              {hasAssignmentRulesFeature && can('leads', 'assignment_rules.manage') && profile?.role !== 'administrator' && (
                <NavItem to={getRoleBasedRoute('/lead-management', profile?.role)} icon={<i className="fas fa-route text-xs" />} label="View Rules" onClick={onNavigate} collapsed={false} end={true} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {showOrgSection && (
                <NavItem to={getRoleBasedRoute('/organizations', profile?.role)} icon={<i className="fas fa-building text-xs" />} label={profile?.role === 'administrator' ? 'Organizations' : 'My Organizations'} onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {(profile?.role === 'organization' || (profile?.role === 'administrator' && hasTeamManagementFeature)) && (
                <>
                  <NavItem to={getRoleBasedRoute('/channel-partners', profile?.role)} icon={<i className="fas fa-handshake text-xs" />} label="Channel Partners" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getRoleBasedRoute('/independent-team', profile?.role)} icon={<i className="fas fa-user-friends text-xs" />} label="Independent Agents" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}
            </div>
          )}
          {activeCategory === 'reports' && (
            <div className="space-y-1">
              {reports.map(({ to, icon, label }) => (
                <NavItem key={to} to={to} end icon={<i className={`${icon} text-xs`} aria-hidden></i>} label={label} onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              ))}
            </div>
          )}
          {activeCategory === 'tools' && (
            <div className="space-y-1">
              {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                <>
                  <NavItem to="/tools/notification" icon={<i className="fas fa-microchip text-xs" />} label="Communication Test" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/activity-logs" icon={<i className="fas fa-file-signature text-xs" />} label="Activity Logs" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  {profile?.role === 'administrator' && (
                    <>
                      <NavItem to="/settings/print-formats" icon={<i className="fas fa-print text-xs" />} label="Print Formats" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to="/settings/database-studio" icon={<i className="fas fa-database text-xs" />} label="Database Studio" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                    </>
                  )}
                </>
              )}
              {(canViewTeamSessions(profile, hasPermission) || canViewPerformanceReports(profile, hasPermission)) && (
                <>
                  {canViewTeamSessions(profile, hasPermission) && (
                     <NavItem to="/active-sessions" icon={<i className="fas fa-user-clock text-xs" />} label="Active Sessions" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {canViewPerformanceReports(profile, hasPermission) && (
                     <NavItem to="/performance-reports" icon={<i className="fas fa-chart-line text-xs" />} label="Performance Reports" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                </>
              )}
              {profile?.role === 'organization' && (
                <div className="pt-2 border-t border-neutral-100 mt-2">
                  <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-2 pl-2">
                    Subscriptions
                  </div>
                  <NavItem to="/my-subscription" icon={<i className="fas fa-credit-card text-xs" />} label="My Subscription" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </div>
              )}
              {canAccessSupportTickets && (
                <NavItem to="/support-tickets" icon={<i className="fas fa-ticket-alt text-xs" />} label="Support Tickets" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-500" activeVariant="neutral" {...guardProps} />
              )}
            </div>
          )}
        </div>

        {/* Resize handle */}
        {secondarySidebarOpen && (
          <div
            className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-primary/30 active:bg-primary/50 transition-colors flex items-center justify-center group/resize z-50"
            onMouseDown={handleResizeStart}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
          >
            <span className="w-0.5 h-12 rounded-full bg-neutral-200 group-hover/resize:bg-primary transition-colors" />
          </div>
        )}
      </aside>
    </div>
  );
}

