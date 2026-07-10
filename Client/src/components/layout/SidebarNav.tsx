import { NavLink, useLocation } from 'react-router-dom'
import { useEffect, useState, useRef, type MouseEvent, useMemo } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from '../../hooks/useFeatures'
import { usePermissions } from './permissions-context'
import { useAuthorizationAccess } from './authorization-context'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { getSidebarAccess } from '../../utils/navAccess'
import { canViewTeamSessions, canViewPerformanceReports } from '../../utils/teamSessionAccess'
import { getInventoryProjectsPath } from '../../utils/unitsAccess'
import { UserService } from '../../services/userService'

type DisabledAttemptHandler = (to?: string) => void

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
      : 'bg-primary/10 text-primary font-semibold border-[#20AE9B]'
  const activeIconClass = activeVariant === 'neutral' ? iconColorClass : 'text-primary'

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
        }`
      }
      title={label}
      aria-disabled={disabled}
      aria-current={isActive ? 'page' : undefined}
    >
      <span className={`transition-colors duration-200 ${collapsed ? 'text-lg w-10 h-10 p-6 flex items-center shadow-sm justify-center border border-neutral-100 rounded-full bg-white' : 'p-0 text-lg'} ${isActive ? activeIconClass : iconColorClass}`} aria-hidden>{icon}</span>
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
      className={`flex ${collapsed ? 'w-14' : 'w-full'} items-center ${collapsed ? 'justify-center h-14' : 'justify-between'} ${collapsed ? 'rounded-full px-0 py-0' : 'rounded-xl px-4 py-3'} bg-transparent text-left text-sm text-neutral-700 transition-all duration-200 cursor-pointer hover:bg-neutral-50 hover:text-primary focus:outline-none`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-expanded={isOpen}
      title={title}
    >
      <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
        <span className={`transition-colors duration-200 ${collapsed ? 'text-lg p-6 w-10 h-10 flex items-center justify-center border shadow-sm border-neutral-100 rounded-full bg-white' : 'p-0 text-lg'} ${isOpen ? 'text-primary' : iconColorClass}`} aria-hidden>{icon}</span>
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
    <div className={`absolute left-full top-0 ml-3 ${className} bg-white border border-neutral-100 rounded-2xl shadow-xl z-[90]`}>
      <div className="p-4 space-y-3">
        {children}
      </div>
    </div>
  );
};

export default function SidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const location = useLocation()
  const containerRef = useRef<HTMLDivElement | null>(null)
  // Section states for expanded navigation
  const [leadsOpen, setLeadsOpen] = useState(false)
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
  // Auto-expand sections based on current route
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
  const { hasFeature } = useFeatures()
  const { hasPermission } = usePermissions()
  const { can } = useAuthorizationAccess()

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
  type SectionKey = 'leads' | 'deals' | 'calls' | 'tasks' | 'integrations' | 'whatsapp' | 'googleAds' | 'rules' | 'team' | 'inventory' | 'org' | 'independent' | 'subscriptions' | 'tools' | 'sessions';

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

    if (section !== 'integrations') {
      setWhatsappOpen(false);
      setGoogleAdsOpen(false);
    }
  }

  const handleLeadsClick = () => {
    onNavigate?.();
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

  return (
    <div ref={containerRef} className="h-full overflow-y-auto p-3 space-y-1.5 flex flex-col sidebar-scrollbar bg-white">

      <div>
        <div className={`flex flex-col space-y-1.5 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to={getRoleBasedRoute('/dashboard', profile?.role)} icon={<i className="fas fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-[#20AE9B]" {...guardProps} />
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
            iconColorClass="text-teal-500"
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
              !collapsed && dealsOpen ? 'max-h-72 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
            }`}
          >
            <div className="space-y-1 pl-10">
              {showDeals && <NavItem to={getRoleBasedRoute('/deals', profile?.role)} icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
              {showWonDeals && <NavItem to={getRoleBasedRoute('/deals/won', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Won Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
              {showLostDeals && <NavItem to={getRoleBasedRoute('/deals/lost', profile?.role)} icon={<i className="fas fa-times-circle text-xs" aria-hidden></i>} label="Lost Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
              {showReopenRequests && <NavItem to={getRoleBasedRoute('/deals/reopen', profile?.role)} icon={<i className="fas fa-undo text-xs" aria-hidden></i>} label="Reopen Requests" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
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
              {showDeals && <NavItem to={getRoleBasedRoute('/deals', profile?.role)} icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
              {showWonDeals && <NavItem to={getRoleBasedRoute('/deals/won', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Won Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
              {showLostDeals && <NavItem to={getRoleBasedRoute('/deals/lost', profile?.role)} icon={<i className="fas fa-times-circle text-xs" aria-hidden></i>} label="Lost Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
              {showReopenRequests && <NavItem to={getRoleBasedRoute('/deals/reopen', profile?.role)} icon={<i className="fas fa-undo text-xs" aria-hidden></i>} label="Reopen Requests" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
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


      {hasIntegrationsFeature && (canAccessWhatsapp || canAccessGoogleAds) && (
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
              !collapsed && integrationsOpen ? 'max-h-[600px] opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
            }`}
          >
            <div className="space-y-1 pl-10">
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
            <CollapsedDropdown>
              {canAccessWhatsapp && (
                <>
                  <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">WhatsApp</div>
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/templates', profile?.role)} icon={<i className="fas fa-file-alt text-xs" aria-hidden></i>} label="Templates" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/conversations', profile?.role)} icon={<i className="fas fa-comments text-xs" aria-hidden></i>} label="Conversations" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/workflow', profile?.role)} icon={<i className="fas fa-project-diagram text-xs" aria-hidden></i>} label="Workflow" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/demo-chat', profile?.role)} icon={<i className="fas fa-vial" aria-hidden></i>} label="Demo Chat" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}
              {canAccessGoogleAds && (
                <>
                  {canAccessWhatsapp ? <div className="h-px bg-neutral-100 my-2" /> : null}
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
                !collapsed && orgOpen ? 'max-h-16 opacity-100 mt-1' : 'max-h-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="space-y-1 pl-10">
                <NavItem to={getRoleBasedRoute('/organizations', profile?.role)} icon={<i className="fas fa-building text-xs" aria-hidden></i>} label="My Organizations" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              </div>
            </div>

            {collapsed && orgOpen && (
              <CollapsedDropdown className="w-48">
                <NavItem to={getRoleBasedRoute('/organizations', profile?.role)} icon={<i className="fas fa-building text-xs" aria-hidden></i>} label="My Organizations" onClick={() => { setOrgOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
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
              iconColorClass="text-teal-600"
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
                  label="Manage Channel Partner"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to={getRoleBasedRoute('/independent-team', profile?.role)}
                  icon={<i className="fas fa-user-friends text-xs" aria-hidden></i>}
                  label="Manage Independent Team"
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
                  label="Manage Channel Partner"
                  onClick={() => { setIndependentOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to={getRoleBasedRoute('/independent-team', profile?.role)}
                  icon={<i className="fas fa-user-friends text-xs" aria-hidden></i>}
                  label="Manage Independent Team"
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
      {/* Subscription Management Section */}
      {canAccessSubscriptions && (
        <div className="relative" onMouseEnter={() => handleMouseEnter('subscriptions')} onMouseLeave={handleMouseLeave}>
          <SectionHeader
            title="Subscriptions"
            icon={<i className="fas fa-credit-card"></i>}
            isOpen={subscriptionsOpen}
            onClick={() => handleDropdownToggle('subscriptions')}
            collapsed={collapsed}
            disabled={navigationGuard.visualDisabled}
            guardActive={navigationGuard.disabled}
            iconColorClass="text-emerald-500"
            onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
          />
          {!collapsed && subscriptionsOpen && (
            <div className="space-y-1 pl-10">
              {profile?.role === 'administrator' && (
                <>
                  <NavItem to="/subscriptions/plans" icon={<i className="fas fa-list-ul text-xs" aria-hidden></i>} label="Plan Management" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/subscriptions/active" icon={<i className="fas fa-users-viewfinder text-xs" aria-hidden></i>} label="Organization Subscriptions" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/subscriptions/create" icon={<i className="fas fa-file-circle-plus text-xs" aria-hidden></i>} label="Create Subscription" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/subscriptions/requests" icon={<i className="fas fa-inbox text-xs" aria-hidden></i>} label="Modification Requests" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}
              {profile?.role === 'organization' && (
                <NavItem to="/my-subscription" icon={<i className="fas fa-receipt text-xs" aria-hidden></i>} label="My Subscription" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </div>
          )}

          {collapsed && subscriptionsOpen && (
            <CollapsedDropdown className="w-72">
              {profile?.role === 'administrator' && (
                <>
                  <NavItem to="/subscriptions/plans" icon={<i className="fas fa-list-ul text-xs" aria-hidden></i>} label="Plan Management" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/subscriptions/active" icon={<i className="fas fa-users-viewfinder text-xs" aria-hidden></i>} label="Organization Subscriptions" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/subscriptions/create" icon={<i className="fas fa-file-circle-plus text-xs" aria-hidden></i>} label="Create Subscription" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/subscriptions/requests" icon={<i className="fas fa-inbox text-xs" aria-hidden></i>} label="Modification Requests" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}
              {profile?.role === 'organization' && (
                <NavItem to="/my-subscription" icon={<i className="fas fa-receipt text-xs" aria-hidden></i>} label="My Subscription" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </CollapsedDropdown>
          )}
        </div>
      )}

      {/* System Tools Section */}
      {/* {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
        <div className="relative" onMouseEnter={() => handleMouseEnter('tools')} onMouseLeave={handleMouseLeave}>
          <SectionHeader
            title="System Tools"
            icon={<i className="fas fa-tools"></i>}
            isOpen={toolsOpen}
            onClick={() => handleDropdownToggle('tools')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
          />
          {!collapsed && toolsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/tools/notification" icon={<i className="fas fa-microchip" aria-hidden></i>} label="Comm. Test" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
            </div>
          )}

          {collapsed && toolsOpen && (
            <div className="absolute left-full top-0 ml-3 w-48 bg-white border border-neutral-200 rounded-lg shadow-lg z-[90]">
              <div className="p-3 space-y-2">
                <NavItem to="/tools/notification" icon={<i className="fas fa-microchip" aria-hidden></i>} label="Comm. Test" onClick={() => { setToolsOpen(false); onNavigate?.(); }} collapsed={false} {...guardProps} />
              </div>
            </div>
          )}
        </div>
      )} */}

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

