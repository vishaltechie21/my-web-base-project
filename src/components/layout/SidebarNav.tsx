import { NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from './FeatureProvider'

function NavItem({ to, icon, label, onClick, collapsed, end }: { to: string; icon: React.ReactNode; label: string; onClick?: () => void; collapsed?: boolean; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center ${collapsed ? 'h-12 justify-center px-0' : 'px-4'} ${collapsed ? 'gap-0' : 'gap-3'} rounded-xl border py-3 text-sm transition-all duration-200 cursor-pointer ${
          isActive 
            ? 'border-primary/30 bg-primary/10 text-primary shadow-sm' 
            : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 hover:border-primary/20 hover:text-primary'
        }`
      }
      title={label}
    >
      <span className={`text-lg transition-colors duration-200 ${collapsed ? 'text-primary' : 'text-neutral-500 group-hover:text-primary'}`} aria-hidden>{icon}</span>
      {!collapsed && <span className="font-medium">{label}</span>}
    </NavLink>
  )
}

function SectionHeader({ title, icon, isOpen, onClick, collapsed }: { title: string; icon: React.ReactNode; isOpen: boolean; onClick: () => void; collapsed: boolean }) {
  return (
    <button
      type="button"
      className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-neutral-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-neutral-700 shadow-sm hover:bg-neutral-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200 cursor-pointer`}
      onClick={onClick}
      aria-expanded={isOpen}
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
  const [orgOpen, setOrgOpen] = useState(false)
  const [managerOrgOpen, setManagerOrgOpen] = useState(false)
  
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
  
  // Ensure Activities opened from sidebar show all tasks
  const handleOpenActivities = () => {
    try { sessionStorage.removeItem('activitiesLeadId') } catch {}
    onNavigate?.()
  }
  const handleOpenClosedActivities = () => {
    try { sessionStorage.removeItem('activitiesLeadId') } catch {}
    onNavigate?.()
  }
  
  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-4 flex flex-col">
      {/* Dashboard - Always visible */}
      <div>
        <div className={`space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to="/dashboard" icon={<i className="fas fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} />
        </div>
      </div>

      {/* Lead Management Section */}
      {hasLeadsFeature && (
        <div>
          <SectionHeader 
            title="Lead Management" 
            icon={<i className="fas fa-users"></i>} 
            isOpen={leadsOpen} 
            onClick={() => setLeadsOpen(!leadsOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && leadsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/leads?status=all" end icon={<i className="fas fa-list" aria-hidden></i>} label="View Leads" onClick={onNavigate} collapsed={collapsed} />
              {profile?.role !== 'administrator' && (
                <NavItem to="/leads/create-leads" icon={<i className="fas fa-plus-circle" aria-hidden></i>} label="Create Lead" onClick={onNavigate} collapsed={collapsed} />
              )}
              {profile?.role === 'organization' && (
                <NavItem to="/leads/import" icon={<i className="fas fa-file-arrow-up" aria-hidden></i>} label="Import Leads" onClick={onNavigate} collapsed={collapsed} />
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
            onClick={() => setDealsOpen(!dealsOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && dealsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/deals" icon={<i className="fas fa-list" aria-hidden></i>} label="View Deals" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/deals/won" icon={<i className="fas fa-check-circle" aria-hidden></i>} label="Won Deals" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/deals/lost" icon={<i className="fas fa-times-circle" aria-hidden></i>} label="Lost Deals" onClick={onNavigate} collapsed={collapsed} />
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
            onClick={() => setCallsOpen(!callsOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && callsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/calls" icon={<i className="fas fa-phone" aria-hidden></i>} label="Call History" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/calls/completed" icon={<i className="fas fa-check-circle" aria-hidden></i>} label="Completed Calls" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/calls/missed" icon={<i className="fas fa-phone-slash" aria-hidden></i>} label="Missed Calls" onClick={onNavigate} collapsed={collapsed} />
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
            onClick={() => setTasksOpen(!tasksOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && tasksOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/activities" icon={<i className="fas fa-list-check" aria-hidden></i>} label="Open Tasks" onClick={handleOpenActivities} collapsed={collapsed} />
              <NavItem to="/activities/closed" icon={<i className="fas fa-check-circle" aria-hidden></i>} label="Closed Tasks" onClick={handleOpenClosedActivities} collapsed={collapsed} />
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
            onClick={() => setIntegrationsOpen(!integrationsOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && integrationsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/integrations/ad-platforms" icon={<i className="fas fa-ad" aria-hidden></i>} label="Ad Platforms" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/integrations/calling" icon={<i className="fas fa-phone-alt" aria-hidden></i>} label="Calling Platform" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/integrations/website" icon={<i className="fas fa-globe" aria-hidden></i>} label="Website" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/integrations/webhook" icon={<i className="fas fa-code" aria-hidden></i>} label="Webhook" onClick={onNavigate} collapsed={collapsed} />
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
            onClick={() => setRulesOpen(!rulesOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && rulesOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/lead-management" icon={<i className="fas fa-route" aria-hidden></i>} label="Rules" onClick={onNavigate} collapsed={collapsed} end={true} />
              <NavItem to="/lead-management/create" icon={<i className="fas fa-plus-circle" aria-hidden></i>} label="Create Rule" onClick={onNavigate} collapsed={collapsed} />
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
            onClick={() => setTeamOpen(!teamOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && teamOpen && (
            <div className="mt-2 space-y-2 pl-6">
              {showTeamSection && (
                <NavItem to="/my-organization" icon={<i className="fas fa-users" aria-hidden></i>} label="Team Members" onClick={onNavigate} collapsed={collapsed} />
              )}
              {showManagerOrgSection && (
                <NavItem to="/manager/my-team" icon={<i className="fas fa-users" aria-hidden></i>} label="My Team" onClick={onNavigate} collapsed={collapsed} />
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
            onClick={() => setOrgOpen(!orgOpen)} 
            collapsed={collapsed} 
          />
          {!collapsed && orgOpen && (
            <div className="mt-2 space-y-2 pl-6">
              <NavItem to="/organizations" icon={<i className="fas fa-building" aria-hidden></i>} label="All Organizations" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/organizations/new" icon={<i className="fas fa-plus-circle" aria-hidden></i>} label="Add Organization" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/organizations/tokens" icon={<i className="fas fa-key" aria-hidden></i>} label="Integration Tokens" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/organizations/analytics" icon={<i className="fas fa-chart-pie" aria-hidden></i>} label="Organization Analytics" onClick={onNavigate} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

    </div>
  )
}