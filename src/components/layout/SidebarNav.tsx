import { NavLink } from 'react-router-dom'
import { useEffect, useState, type MouseEvent } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from './FeatureProvider'
import Swal from 'sweetalert2'

type DisabledAttemptHandler = () => void

function NavItem({
  to,
  icon,
  label,
  onClick,
  collapsed,
  end,
  disabled = false,
  onDisabledAttempt
}: {
  to: string
  icon: React.ReactNode
  label: string
  onClick?: () => void
  collapsed?: boolean
  end?: boolean
  disabled?: boolean
  onDisabledAttempt?: DisabledAttemptHandler
}) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      event.preventDefault()
      event.stopPropagation()
      onDisabledAttempt?.()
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
        `flex items-center ${collapsed ? 'h-12 justify-center px-0' : 'px-4'} ${collapsed ? 'gap-0' : 'gap-3'} rounded-xl border py-3 text-sm transition-all duration-200 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${isActive
          ? 'border-primary/30 bg-primary/10 text-primary shadow-sm'
          : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 hover:border-primary/20 hover:text-primary'
        }`
      }
      title={label}
      aria-disabled={disabled}
    >
      <span className={`text-lg transition-colors duration-200 ${collapsed ? 'text-primary' : 'text-neutral-500 group-hover:text-primary'}`} aria-hidden>{icon}</span>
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
  onDisabledAttempt
}: {
  title: string
  icon: React.ReactNode
  isOpen: boolean
  onClick: () => void
  collapsed: boolean
  disabled?: boolean
  onDisabledAttempt?: DisabledAttemptHandler
}) {
  const handleClick = () => {
    if (disabled) {
      onDisabledAttempt?.()
      return
    }
    onClick()
  }

  return (
    <button
      type="button"
      className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-neutral-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-neutral-700 shadow-sm transition-all duration-200 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-neutral-50 hover:border-primary/20'} focus:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
      onClick={handleClick}
      aria-expanded={isOpen}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : undefined}
      title={title}
    >
      <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
        <span className="text-neutral-500 text-lg" aria-hidden>{icon}</span>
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

export default function SidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  // Section states for expanded navigation
  const [leadsOpen, setLeadsOpen] = useState(false)
  const [dealsOpen, setDealsOpen] = useState(false)
  const [callsOpen, setCallsOpen] = useState(false)
  const [tasksOpen, setTasksOpen] = useState(false)
  const [integrationsOpen, setIntegrationsOpen] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const [inventoryOpen, setInventoryOpen] = useState(false)
  const [orgOpen, setOrgOpen] = useState(false)
  const [hrmsOpen, setHrmsOpen] = useState(false)

  const defaultGuardMessage = 'Please save or cancel your changes before navigating away.'
  const [navigationGuard, setNavigationGuard] = useState<{ disabled: boolean; message: string }>({
    disabled: false,
    message: defaultGuardMessage
  })

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<{ disabled?: boolean; message?: string }>
      const disabled = Boolean(customEvent.detail?.disabled)
      const messageFromDetail = customEvent.detail?.message?.trim()

      setNavigationGuard({
        disabled,
        message: messageFromDetail && messageFromDetail.length > 0 ? messageFromDetail : defaultGuardMessage
      })
    }

    window.addEventListener('lead-profile-edit-state-change', handler as EventListener)

    return () => {
      window.removeEventListener('lead-profile-edit-state-change', handler as EventListener)
    }
  }, [defaultGuardMessage])

  const handleDisabledNavigationAttempt: DisabledAttemptHandler = () => {
    if (!navigationGuard.disabled) {
      return
    }

    void Swal.fire({
      title: 'Finish Editing',
      text: navigationGuard.message || defaultGuardMessage,
      icon: 'info',
      confirmButtonText: 'OK'
    })
  }

  const guardProps = {
    disabled: navigationGuard.disabled,
    onDisabledAttempt: handleDisabledNavigationAttempt
  }

  const { data: profile } = useProfile()
  const { hasFeature } = useFeatures()

  // Role-based sections (not feature-dependent)
  const showOrgSection = profile?.role === 'administrator'
  const showTeamSection = profile?.role === 'organization'
  const showManagerOrgSection = profile?.role === 'manager'

  // Feature-based access
  const hasLeadsFeature = hasFeature('leads')
  const hasDealsFeature = hasFeature('deals')
  const hasCallingFeature = hasFeature('calling')
  const hasTasksFeature = hasFeature('tasks')
  const hasIntegrationsFeature = hasFeature('integrations')
  const hasAssignmentRulesFeature = hasFeature('assignment_rules')
  const hasTeamManagementFeature = hasFeature('team_management')
  const hasInventoryManagementFeature = hasFeature('inventory_management')
  const hasHRMSFeature = hasFeature('hrms')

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

  type SectionKey = 'leads' | 'deals' | 'calls' | 'tasks' | 'integrations' | 'rules' | 'team' | 'inventory' | 'org' | 'hrms'

  const toggleSection = (section: SectionKey) => {
    setLeadsOpen((prev) => (section === 'leads' ? !prev : false))
    setDealsOpen((prev) => (section === 'deals' ? !prev : false))
    setCallsOpen((prev) => (section === 'calls' ? !prev : false))
    setTasksOpen((prev) => (section === 'tasks' ? !prev : false))
    setIntegrationsOpen((prev) => (section === 'integrations' ? !prev : false))
    setRulesOpen((prev) => (section === 'rules' ? !prev : false))
    setTeamOpen((prev) => (section === 'team' ? !prev : false))
    setInventoryOpen((prev) => (section === 'inventory' ? !prev : false))
    setOrgOpen((prev) => (section === 'org' ? !prev : false))
    setHrmsOpen((prev) => (section === 'hrms' ? !prev : false))
  }

  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-4 flex flex-col sidebar-scrollbar">
      {/* Dashboard - Always visible */}
      <div>
        <div className={`space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to="/dashboard" icon={<i className="fas fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
        </div>
      </div>

      {/* Lead Management Section */}
      {hasLeadsFeature && (
        <div>
          <SectionHeader
            title="Lead Management"
            icon={<i className="fas fa-users"></i>}
            isOpen={leadsOpen}
            onClick={() => toggleSection('leads')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && leadsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/leads?status=all" end icon={<i className="fas fa-list" aria-hidden></i>} label="View Leads" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              {profile?.role !== 'administrator' && (
                <NavItem to="/leads/create-leads" icon={<i className="fas fa-plus-circle" aria-hidden></i>} label="Create Lead" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              )}
              {profile?.role === 'organization' && (
                <NavItem to="/leads/import" icon={<i className="fas fa-file-arrow-up" aria-hidden></i>} label="Import Leads" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              )}
            </div>
          )}
        </div>
      )}

      {/* Deals Management Section */}
      {hasDealsFeature && (
        <div>
          <SectionHeader
            title="Deals Management"
            icon={<i className="fas fa-handshake"></i>}
            isOpen={dealsOpen}
            onClick={() => toggleSection('deals')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && dealsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/deals" icon={<i className="fas fa-list" aria-hidden></i>} label="View Deals" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/deals/won" icon={<i className="fas fa-check-circle" aria-hidden></i>} label="Won Deals" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/deals/lost" icon={<i className="fas fa-times-circle" aria-hidden></i>} label="Lost Deals" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/deals/reopen" icon={<i className="fas fa-undo" aria-hidden></i>} label="Reopen Requests" onClick={onNavigate} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

      {/* Call Management Section */}
      {hasCallingFeature && (
        <div>
          <SectionHeader
            title="Call Management"
            icon={<i className="fas fa-phone"></i>}
            isOpen={callsOpen}
            onClick={() => toggleSection('calls')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && callsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/calls" icon={<i className="fas fa-phone" aria-hidden></i>} label="Call History" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/calls/completed" icon={<i className="fas fa-check-circle" aria-hidden></i>} label="Completed Calls" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/calls/missed" icon={<i className="fas fa-phone-slash" aria-hidden></i>} label="Missed Calls" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
            </div>
          )}
        </div>
      )}

      {/* Task Management Section */}
      {hasTasksFeature && (
        <div>
          <SectionHeader
            title="Task Management"
            icon={<i className="fas fa-tasks"></i>}
            isOpen={tasksOpen}
            onClick={() => toggleSection('tasks')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && tasksOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/activities" icon={<i className="fas fa-list-check" aria-hidden></i>} label="Open Tasks" onClick={handleOpenActivities} collapsed={collapsed} {...guardProps} />
              <NavItem to="/activities/closed" icon={<i className="fas fa-check-circle" aria-hidden></i>} label="Closed Tasks" onClick={handleOpenClosedActivities} collapsed={collapsed} {...guardProps} />
            </div>
          )}
        </div>
      )}

      {/* Platform Integrations Section */}
      {hasIntegrationsFeature && profile?.role === 'organization' && (
        <div>
          <SectionHeader
            title="Platform Integrations"
            icon={<i className="fas fa-plug"></i>}
            isOpen={integrationsOpen}
            onClick={() => toggleSection('integrations')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && integrationsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/integrations/ad-platforms" icon={<i className="fas fa-ad" aria-hidden></i>} label="Ad Platforms" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/integrations/calling" icon={<i className="fas fa-phone-alt" aria-hidden></i>} label="Calling Platform" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/integrations/website" icon={<i className="fas fa-globe" aria-hidden></i>} label="Website" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/integrations/webhook" icon={<i className="fas fa-code" aria-hidden></i>} label="Webhook" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
            </div>
          )}
        </div>
      )}

      {/* Rules Management Section */}
      {hasAssignmentRulesFeature && profile?.role === 'organization' && (
        <div>
          <SectionHeader
            title="Rules Management"
            icon={<i className="fas fa-sitemap"></i>}
            isOpen={rulesOpen}
            onClick={() => toggleSection('rules')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && rulesOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/lead-management" icon={<i className="fas fa-route" aria-hidden></i>} label="Rules" onClick={onNavigate} collapsed={collapsed} end={true} {...guardProps} />
            </div>
          )}
        </div>
      )}

      {/* Team Management Section */}
      {hasTeamManagementFeature && (showTeamSection || showManagerOrgSection) && (
        <div>
          <SectionHeader
            title="Team Management"
            icon={<i className="fas fa-users-cog"></i>}
            isOpen={teamOpen}
            onClick={() => toggleSection('team')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && teamOpen && (
            <div className="mt-2 space-y-2 pl-6">
              {showTeamSection && (
                <NavItem to="/my-organization" icon={<i className="fas fa-users" aria-hidden></i>} label="Team Members" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              )}
              {showManagerOrgSection && (
                <NavItem to="/manager/my-team" icon={<i className="fas fa-users" aria-hidden></i>} label="My Team" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              )}
            </div>
          )}
        </div>
      )}

      {/* Inventory Management Section - Not shown to Administrators */}
      {hasInventoryManagementFeature && profile?.role !== 'administrator' && (
        <div>
          <SectionHeader
            title="Inventory Management"
            icon={<i className="fas fa-warehouse"></i>}
            isOpen={inventoryOpen}
            onClick={() => toggleSection('inventory')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && inventoryOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/projects" icon={<i className="fas fa-warehouse" aria-hidden></i>} label="Projects" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
            </div>
          )}
        </div>
      )}

      {/* HRMS Section */}
      {hasHRMSFeature && (
        <div>
          <SectionHeader
            title="HRMS"
            icon={<i className="fas fa-user-tie"></i>}
            isOpen={hrmsOpen}
            onClick={() => toggleSection('hrms')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && hrmsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/hrms" icon={<i className="fas fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/hrms/employees" icon={<i className="fas fa-users" aria-hidden></i>} label="Employees" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/hrms/attendance" icon={<i className="fas fa-calendar-check" aria-hidden></i>} label="Attendance" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/hrms/leaves" icon={<i className="fas fa-calendar-times" aria-hidden></i>} label="Leaves" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/hrms/performance" icon={<i className="fas fa-chart-line" aria-hidden></i>} label="Performance" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/hrms/documents" icon={<i className="fas fa-file" aria-hidden></i>} label="Documents" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/hrms/onboarding" icon={<i className="fas fa-user-plus" aria-hidden></i>} label="Onboarding" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/hrms/offboarding" icon={<i className="fas fa-user-minus" aria-hidden></i>} label="Offboarding" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              {(profile?.role === 'administrator' || profile?.role === 'organization') && (
                <>
                  <NavItem to="/hrms/payroll" icon={<i className="fas fa-dollar-sign" aria-hidden></i>} label="Payroll Integration" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
                  <NavItem to="/hrms/biometric" icon={<i className="fas fa-fingerprint" aria-hidden></i>} label="Biometric Integration" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Organizations Section - Only shown to administrators */}
      {showOrgSection && (
        <div>
          <SectionHeader
            title="Organizations"
            icon={<i className="fas fa-building"></i>}
            isOpen={orgOpen}
            onClick={() => toggleSection('org')}
            collapsed={collapsed}
            disabled={navigationGuard.disabled}
            onDisabledAttempt={handleDisabledNavigationAttempt}
          />
          {!collapsed && orgOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/organizations" icon={<i className="fas fa-building" aria-hidden></i>} label="All Organizations" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/organizations/new" icon={<i className="fas fa-plus-circle" aria-hidden></i>} label="Add Organization" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/organizations/tokens" icon={<i className="fas fa-key" aria-hidden></i>} label="Integration Tokens" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
              <NavItem to="/organizations/analytics" icon={<i className="fas fa-chart-pie" aria-hidden></i>} label="Organization Analytics" onClick={onNavigate} collapsed={collapsed} {...guardProps} />
            </div>
          )}
        </div>
      )}

    </div>
  )
}