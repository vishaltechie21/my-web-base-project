import { NavLink, useLocation } from 'react-router-dom'
import { useEffect, useState, useRef, type MouseEvent, useMemo } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from '../../hooks/useFeatures'
import { usePermissions } from './permissions-context'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import {
  canUserViewOpenTasks,
  canUserViewClosedTasks,
  canUserViewTaskPerformance,
  canUserViewCallerDesk,
  canUserViewIvrWale,
  canUserViewDeals,
  canUserViewWonDeals,
  canUserViewLostDeals,
  canUserViewReopenRequests
} from '../../utils/crmAccess'

type DisabledAttemptHandler = (to?: string) => void

function NavItem({
  to,
  icon,
  label,
  onClick,
  collapsed,
  end,
  disabled = false,
  guardActive = false,
  onDisabledAttempt,
  iconColorClass = 'text-neutral-500'
}: {
  to: string
  icon: React.ReactNode
  label: string
  onClick?: () => void
  collapsed?: boolean
  end?: boolean
  disabled?: boolean
  guardActive?: boolean
  onDisabledAttempt?: DisabledAttemptHandler
  iconColorClass?: string
}) {
  const location = useLocation()
  const isActive = end ? location.pathname === to : location.pathname.startsWith(to)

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
      className={({ isActive }) =>
        `flex items-center ${collapsed ? 'h-14 w-14 justify-center px-0' : 'px-4'} ${collapsed ? 'gap-0' : 'gap-3'} ${collapsed ? 'rounded-full' : 'rounded-xl'} ${collapsed ? 'py-0' : 'py-3'} text-sm transition-all duration-200 cursor-pointer border focus:outline-none ${isActive
          ? 'bg-primary/10 text-primary font-semibold border-[#20AE9B]'
          : 'bg-transparent text-neutral-700 hover:bg-neutral-50 hover:text-primary border-transparent'
        }`
      }
      title={label}
      aria-disabled={disabled}
    >
      <span className={`transition-colors duration-200 ${collapsed ? 'text-lg w-10 h-10 p-6 flex items-center shadow-sm justify-center border border-neutral-100 rounded-full bg-white' : 'p-0 text-lg'} ${isActive ? 'text-primary' : iconColorClass}`} aria-hidden>{icon}</span>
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
        <span className="text-neutral-500" aria-hidden>
          <i className={`fas ${isOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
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

  // Role-based sections (not feature-dependent)
  const showTeamSection = profile?.role === 'organization'
  const showManagerOrgSection = profile?.role === 'manager'

  // Feature-based access
  const hasLeadsFeature = hasFeature('leads')
  const hasIntegrationsFeature = hasFeature('integrations')
  const hasAssignmentRulesFeature = hasFeature('assignment_rules')
  const hasTeamManagementFeature = hasFeature('team_management')
  const hasInventoryManagementFeature = hasFeature('units')
  const hasOrganizationsManagementFeature = hasFeature('organizations_management')
  const hasLiveMessagesFeature = hasFeature('live_messages')

  // Derived Access Controls (Cleaner Logic)
  const canAccessLeads = hasLeadsFeature || hasPermission('access_leads') || hasPermission('access_leads_readonly')

  const showOpenTasks = canUserViewOpenTasks(profile || null, hasPermission, hasFeature)
  const showClosedTasks = canUserViewClosedTasks(profile || null, hasPermission, hasFeature)
  const showTaskPerformance = canUserViewTaskPerformance(profile || null, hasPermission, hasFeature)
  const canAccessTasks = showOpenTasks || showClosedTasks || showTaskPerformance

  // Removed Call History page in favor of IVRWale Call Logs
  const showCallerDesk = canUserViewCallerDesk(profile || null, hasPermission, hasFeature)
  const showIvrWale = canUserViewIvrWale(profile || null, hasPermission, hasFeature)
  const canAccessCalling = (showCallerDesk || showIvrWale) && profile?.role !== 'administrator' && hasFeature('calling')

  const showDeals = canUserViewDeals(profile || null, hasPermission, hasFeature)
  const showWonDeals = canUserViewWonDeals(profile || null, hasPermission, hasFeature)
  const showLostDeals = canUserViewLostDeals(profile || null, hasPermission, hasFeature)
  const showReopenRequests = canUserViewReopenRequests(profile || null, hasPermission, hasFeature)
  const canAccessDealsMenu = showDeals || showWonDeals || showLostDeals || showReopenRequests || profile?.role === 'agent'

  // Manager module access permissions
  const isManager = profile?.role === 'manager'
  const managerLeadsAccess = !isManager || hasPermission('module_access_leads')
  const managerDealsAccess = !isManager || hasPermission('module_access_deals')
  const managerCallsAccess = !isManager || hasPermission('module_access_calls')
  const managerTasksAccess = !isManager || hasPermission('module_access_tasks')
  const managerInventoryAccess = !isManager || hasPermission('module_access_inventory')
  const managerTeamAccess = !isManager || hasPermission('module_access_team')


  // Specific Action Permissions
  const isReadOnly = hasPermission('access_leads_readonly')
  const canCreateLeads = profile?.role !== 'administrator' && (profile?.role === 'organization' || !isReadOnly)
  const canImportLeads = profile?.role === 'organization' || hasPermission('export_leads')

  // Organizations section - only for administrators with the feature
  const showOrgSection = profile?.role === 'administrator' && hasOrganizationsManagementFeature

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


      {canAccessLeads && managerLeadsAccess && (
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


          {!collapsed && leadsOpen && (
            <div className="mt-1 space-y-1 pl-10">
              <NavItem to={`${getRoleBasedRoute('/leads', profile?.role)}?status=all`} end icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Leads" onClick={handleLeadsClick} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              {canCreateLeads && (
                <NavItem to={getRoleBasedRoute('/leads/create-leads', profile?.role)} icon={<i className="fas fa-plus-circle text-xs" aria-hidden></i>} label="Create Lead" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {canImportLeads && (
                <NavItem to={getRoleBasedRoute('/leads/import', profile?.role)} icon={<i className="fas fa-file-arrow-up text-xs" aria-hidden></i>} label="Import Leads" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </div>
          )}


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


      {canAccessDealsMenu && managerDealsAccess && (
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
          {!collapsed && dealsOpen && (
            <div className="mt-1 space-y-1 pl-10">
              {showDeals && <NavItem to={getRoleBasedRoute('/deals', profile?.role)} icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
              {showWonDeals && <NavItem to={getRoleBasedRoute('/deals/won', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Won Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
              {showLostDeals && <NavItem to={getRoleBasedRoute('/deals/lost', profile?.role)} icon={<i className="fas fa-times-circle text-xs" aria-hidden></i>} label="Lost Deals" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
              {showReopenRequests && <NavItem to={getRoleBasedRoute('/deals/reopen', profile?.role)} icon={<i className="fas fa-undo text-xs" aria-hidden></i>} label="Reopen Requests" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" />}
              {profile?.role === 'agent' && (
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
          )}


          {collapsed && dealsOpen && (
            <CollapsedDropdown>
              {showDeals && <NavItem to={getRoleBasedRoute('/deals', profile?.role)} icon={<i className="fas fa-list text-xs" aria-hidden></i>} label="View Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
              {showWonDeals && <NavItem to={getRoleBasedRoute('/deals/won', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Won Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
              {showLostDeals && <NavItem to={getRoleBasedRoute('/deals/lost', profile?.role)} icon={<i className="fas fa-times-circle text-xs" aria-hidden></i>} label="Lost Deals" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
              {showReopenRequests && <NavItem to={getRoleBasedRoute('/deals/reopen', profile?.role)} icon={<i className="fas fa-undo text-xs" aria-hidden></i>} label="Reopen Requests" onClick={() => { setDealsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" />}
              {profile?.role === 'agent' && (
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


      {canAccessCalling && managerCallsAccess && (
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
          {!collapsed && callsOpen && (
            <div className="mt-1 space-y-1 pl-10">
              {showIvrWale && (
                <NavItem to={getRoleBasedRoute('/calls/ivr-wale', profile?.role)} icon={<i className="fas fa-phone text-xs" aria-hidden></i>} label="IVRWale Call Logs" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {showCallerDesk && (
                <NavItem to={getRoleBasedRoute('/calls/caller-desk', profile?.role)} icon={<i className="fas fa-headset text-xs" aria-hidden></i>} label="Caller Desk" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {(profile?.role === 'organization' || (profile?.role === 'administrator' && hasFeature('calling'))) && (
                <NavItem to="/organization/calls/live" icon={<i className="fas fa-phone-volume text-xs" aria-hidden></i>} label="Live Calls" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </div>
          )}

          {collapsed && callsOpen && (
            <CollapsedDropdown>
              {showIvrWale && (
                <NavItem to={getRoleBasedRoute('/calls/ivr-wale', profile?.role)} icon={<i className="fas fa-phone text-xs" aria-hidden></i>} label="IVRWale" onClick={() => { setCallsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {showCallerDesk && (
                <NavItem to={getRoleBasedRoute('/calls/caller-desk', profile?.role)} icon={<i className="fas fa-headset text-xs" aria-hidden></i>} label="Caller Desk" onClick={() => { setCallsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
              {(profile?.role === 'organization' || (profile?.role === 'administrator' && hasFeature('calling'))) && (
                <NavItem to="/organization/calls/live" icon={<i className="fas fa-phone-volume text-xs" aria-hidden></i>} label="Live Calls" onClick={() => { setCallsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              )}
            </CollapsedDropdown>
          )}
        </div>
      )}


      {canAccessTasks && managerTasksAccess && (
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
          {!collapsed && tasksOpen && (
            <div className="mt-1 space-y-1 pl-10">
              {showOpenTasks && <NavItem to={getRoleBasedRoute('/activities', profile?.role)} icon={<i className="fas fa-list-check text-xs" aria-hidden></i>} label="Open Tasks" onClick={handleOpenActivities} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />}
              {showClosedTasks && <NavItem to={getRoleBasedRoute('/activities/closed', profile?.role)} icon={<i className="fas fa-check-circle text-xs" aria-hidden></i>} label="Closed Tasks" onClick={handleOpenClosedActivities} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />}
              {showTaskPerformance && <NavItem to="/performance" icon={<i className="fas fa-chart-bar text-xs" aria-hidden></i>} label="Task Performance" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />}
            </div>
          )}

          {collapsed && tasksOpen && (
            <CollapsedDropdown>
              {showOpenTasks && <NavItem to={getRoleBasedRoute('/activities', profile?.role)} icon={<i className="fas fa-list-check text-xs" aria-hidden></i>} label="Open Tasks" onClick={() => { setTasksOpen(false); handleOpenActivities(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />}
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


      {hasIntegrationsFeature && (profile?.role === 'organization' || hasPermission('access_whatsapp') || hasPermission('access_google_ads')) && (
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

          {!collapsed && integrationsOpen && (
            <div className="mt-1 space-y-1 pl-10">
              {(profile?.role === 'organization' || hasPermission('access_whatsapp')) && (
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
                  {!collapsed && whatsappOpen && (
                    <div className="mt-1 space-y-1 pl-10">
                      <NavItem to={getRoleBasedRoute('/integrations/whatsapp/templates', profile?.role)} icon={<i className="fas fa-file-alt text-xs" aria-hidden></i>} label="Templates" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to={getRoleBasedRoute('/integrations/whatsapp/conversations', profile?.role)} icon={<i className="fas fa-comments text-xs" aria-hidden></i>} label="Conversations" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to={getRoleBasedRoute('/integrations/whatsapp/workflow', profile?.role)} icon={<i className="fas fa-project-diagram text-xs" aria-hidden></i>} label="Workflow" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to={getRoleBasedRoute('/integrations/whatsapp/demo-chat', profile?.role)} icon={<i className="fas fa-vial" aria-hidden></i>} label="Demo Chat" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                    </div>
                  )}
                </div>
              )}

              {(profile?.role === 'organization' || hasPermission('access_google_ads')) && (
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
                  {!collapsed && googleAdsOpen && (
                    <div className="mt-1 space-y-1 pl-10">
                      <NavItem to="/google-ads/dashboard" icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to="/google-ads/campaigns" icon={<i className="fas fa-bullhorn text-xs" aria-hidden></i>} label="Campaigns" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to="/google-ads/ad-groups" icon={<i className="fas fa-layer-group text-xs" aria-hidden></i>} label="Ad Groups" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to="/google-ads/keywords" icon={<i className="fas fa-key text-xs" aria-hidden></i>} label="Keywords" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to="/google-ads/ads" icon={<i className="fas fa-ad text-xs" aria-hidden></i>} label="Ads" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                      <NavItem to="/google-ads/conversions" icon={<i className="fas fa-trophy text-xs" aria-hidden></i>} label="Conversions" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {collapsed && integrationsOpen && (
            <CollapsedDropdown>
              {(profile?.role === 'organization' || hasPermission('access_whatsapp')) && (
                <>
                  <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">WhatsApp</div>
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/templates', profile?.role)} icon={<i className="fas fa-file-alt text-xs" aria-hidden></i>} label="Templates" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/conversations', profile?.role)} icon={<i className="fas fa-comments text-xs" aria-hidden></i>} label="Conversations" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/workflow', profile?.role)} icon={<i className="fas fa-project-diagram text-xs" aria-hidden></i>} label="Workflow" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to={getRoleBasedRoute('/integrations/whatsapp/demo-chat', profile?.role)} icon={<i className="fas fa-vial" aria-hidden></i>} label="Demo Chat" onClick={() => { setIntegrationsOpen(false); setWhatsappOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}
              {(profile?.role === 'organization' || hasPermission('access_google_ads')) && (
                <>
                  {(profile?.role === 'organization' || hasPermission('access_whatsapp')) ? <div className="h-px bg-neutral-100 my-2" /> : null}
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
        hasAssignmentRulesFeature && (profile?.role === 'organization' || hasPermission('manage_assignment_rules')) && profile?.role !== 'administrator' && (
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
            {!collapsed && rulesOpen && (
              <div className="mt-1 space-y-1 pl-10">
                <NavItem to={getRoleBasedRoute('/lead-management', profile?.role)} icon={<i className="fas fa-route text-xs" aria-hidden></i>} label="Rules" onClick={onNavigate} collapsed={collapsed} end={true} iconColorClass="text-neutral-400" {...guardProps} />
              </div>
            )}

            {collapsed && rulesOpen && (
              <CollapsedDropdown className="w-44">
                <NavItem to={getRoleBasedRoute('/lead-management', profile?.role)} icon={<i className="fas fa-route text-xs" aria-hidden></i>} label="Rules" onClick={() => { setRulesOpen(false); onNavigate?.(); }} collapsed={false} end={true} iconColorClass="text-neutral-400" {...guardProps} />
              </CollapsedDropdown>
            )}
          </div>
        )
      }


      {
        hasTeamManagementFeature && (showTeamSection || showManagerOrgSection) && managerTeamAccess && (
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
            {!collapsed && teamOpen && (
              <div className="mt-1 space-y-1 pl-10">
                {showTeamSection && (
                  <NavItem to={getRoleBasedRoute('/my-organization', profile?.role)} icon={<i className="fas fa-users text-xs" aria-hidden></i>} label="Team Members" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
                )}
                {showManagerOrgSection && (
                  <NavItem
                    to={getRoleBasedRoute('/manager/my-team', profile?.role)}
                    icon={<i className="fas fa-users text-xs" aria-hidden></i>}
                    label="My Team"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </div>
            )}

            {collapsed && teamOpen && (
              <CollapsedDropdown className="w-48">
                {showTeamSection && (
                  <NavItem to={getRoleBasedRoute('/my-organization', profile?.role)} icon={<i className="fas fa-users text-xs" aria-hidden></i>} label="Team Members" onClick={() => { setTeamOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                )}
                {showManagerOrgSection && (
                  <NavItem
                    to={getRoleBasedRoute('/manager/my-team', profile?.role)}
                    icon={<i className="fas fa-users text-xs" aria-hidden></i>}
                    label="My Team"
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
        hasInventoryManagementFeature && ['administrator', 'organization', 'manager', 'agent'].includes(profile?.role || '') && managerInventoryAccess && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('inventory')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title={['administrator', 'agent'].includes(profile?.role || '') ? 'Units' : 'Inventory Management'}
              icon={<i className="fas fa-warehouse"></i>}
              isOpen={inventoryOpen}
              onClick={() => handleDropdownToggle('inventory')}
              collapsed={collapsed}
              disabled={navigationGuard.disabled}
              iconColorClass="text-orange-500"
              onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
            />
            {!collapsed && inventoryOpen && (
              <div className="mt-1 space-y-1 pl-10">
                {profile?.role === 'administrator' && (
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
                {profile?.role !== 'administrator' && (
                  profile?.role === 'organization' ||
                  ((profile?.role === 'manager' || profile?.role === 'agent') &&
                    (hasPermission('access_units_table_view') || hasPermission('access_units_grid_view')))
                ) && (
                  <NavItem
                    to={profile?.role === 'manager' ? "/manager/manage-inventory" : getRoleBasedRoute('/projects', profile?.role)}
                    icon={<i className="fas fa-warehouse text-xs" aria-hidden></i>}
                    label={profile?.role === 'manager' ? "Manage Inventory" : "Projects"}
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                <NavItem
                  to={getRoleBasedRoute('/inventory/overdue-units', profile?.role)}
                  icon={<i className="fas fa-clock text-xs" aria-hidden></i>}
                  label="Overdue Units"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                {profile?.role === 'manager' && (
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
            )}

            {collapsed && inventoryOpen && (
              <CollapsedDropdown className="w-56">
                {profile?.role === 'administrator' && (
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
                {profile?.role !== 'administrator' && (
                  profile?.role === 'organization' ||
                  ((profile?.role === 'manager' || profile?.role === 'agent') &&
                    (hasPermission('access_units_table_view') || hasPermission('access_units_grid_view')))
                ) && (
                  <NavItem
                    to={profile?.role === 'manager' ? "/manager/manage-inventory" : getRoleBasedRoute('/projects', profile?.role)}
                    icon={<i className="fas fa-warehouse text-xs" aria-hidden></i>}
                    label={profile?.role === 'manager' ? "Manage Inventory" : "Projects"}
                    onClick={() => { setInventoryOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                <NavItem
                  to={getRoleBasedRoute('/inventory/overdue-units', profile?.role)}
                  icon={<i className="fas fa-clock text-xs" aria-hidden></i>}
                  label="Overdue Units"
                  onClick={() => { setInventoryOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                {profile?.role === 'manager' && (
                  <NavItem
                    to={getRoleBasedRoute('/deals/unit-release-requests', profile?.role)}
                    icon={<i className="fas fa-unlock text-xs" aria-hidden></i>}
                    label="Unit Release Requests"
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
            {!collapsed && orgOpen && (
              <div className="mt-1 space-y-1 pl-10">
                <NavItem to={getRoleBasedRoute('/organizations', profile?.role)} icon={<i className="fas fa-building text-xs" aria-hidden></i>} label="My Organizations" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />


              </div>
            )}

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
            {!collapsed && independentOpen && (
              <div className="mt-1 space-y-1 pl-10">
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
            )}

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
      {/* {profile?.role === 'organization' && (
        <div className="relative" onMouseEnter={() => handleMouseEnter('subscriptions')} onMouseLeave={handleMouseLeave}>
          <SectionHeader
            title="Subscriptions"
            icon={<i className="fas fa-credit-card"></i>}
            isOpen={subscriptionsOpen}
            onClick={() => handleDropdownToggle('subscriptions')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
          />
          {!collapsed && subscriptionsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/subscriptions/plans" icon={<i className="fas fa-list-ul" aria-hidden></i>} label="Plan Management" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/subscriptions/active" icon={<i className="fas fa-users-viewfinder" aria-hidden></i>} label="Sellers & Subs" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
            </div>
          )}

          {collapsed && subscriptionsOpen && (
            <div className="absolute left-full top-0 ml-3 w-56 bg-white border border-neutral-200 rounded-lg shadow-lg z-[90]">
              <div className="p-3 space-y-2">
                <NavItem to="/subscriptions/plans" icon={<i className="fas fa-list-ul" aria-hidden></i>} label="Plan Management" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} {...guardProps} />
                <NavItem to="/subscriptions/active" icon={<i className="fas fa-users-viewfinder" aria-hidden></i>} label="Sellers & Subs" onClick={() => { setSubscriptionsOpen(false); onNavigate?.(); }} collapsed={false} {...guardProps} />
              </div>
            </div>
          )}
        </div>
      )} */}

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

      {profile?.role === 'organization' && (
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
          {!collapsed && sessionsOpen && (
            <div className="mt-1 space-y-1 pl-10">
              <NavItem to="/active-sessions" icon={<i className="fas fa-user-clock text-xs" aria-hidden></i>} label="Active Sessions" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
              <NavItem to="/performance-reports" icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>} label="Performance Reports" onClick={onNavigate} collapsed={collapsed} iconColorClass="text-neutral-400" {...guardProps} />
            </div>
          )}
          {collapsed && sessionsOpen && (
            <CollapsedDropdown className="w-56">
              <NavItem to="/active-sessions" icon={<i className="fas fa-user-clock text-xs" aria-hidden></i>} label="Active Sessions" onClick={() => { setSessionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              <NavItem to="/performance-reports" icon={<i className="fas fa-chart-line text-xs" aria-hidden></i>} label="Performance Reports" onClick={() => { setSessionsOpen(false); onNavigate?.(); }} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
            </CollapsedDropdown>
          )}
        </div>
      )}
    </div>
  );
}
