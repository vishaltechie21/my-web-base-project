import { NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useProfile } from '../../hooks/useProfile'

function NavItem({ to, icon, label, onClick, collapsed }: { to: string; icon: React.ReactNode; label: string; onClick?: () => void; collapsed?: boolean }) {    
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center ${collapsed ? 'h-12 justify-center px-0' : 'px-4'} ${collapsed ? 'gap-0' : 'gap-3'} rounded-xl border py-3 text-sm transition-all duration-200 ${
          isActive
            ? 'border-primary/30 bg-primary/10 text-primary shadow-sm'
            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 hover:border-primary/20 hover:text-primary'
        }`
      }
      title={label}
    >
      <span className={`text-lg transition-colors duration-200 ${collapsed ? 'text-primary' : 'text-gray-500 group-hover:text-primary'}`} aria-hidden>{icon}</span>
      {!collapsed && <span className="font-medium">{label}</span>}
    </NavLink>
  )
}

export default function SidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const [orgOpen, setOrgOpen] = useState(false)
  const [leadsOpen, setLeadsOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const { data: profile } = useProfile()
  const showOrgSection = profile?.role === 'administrator'

  const handleClick = () => {
    if (onNavigate) {
      onNavigate()
    }
  }

  return (
    <div className="flex h-full flex-col px-3 py-4">
      <div className="space-y-2">
        <div className={`px-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Main Navigation</div>
        
        <NavItem to="/dashboard" icon={<i className="fas fa-tachometer-alt"></i>} label="Dashboard" onClick={handleClick} collapsed={collapsed} />
        
        <NavItem to="/leads" icon={<i className="fas fa-users"></i>} label="Leads" onClick={handleClick} collapsed={collapsed} />
      </div>

      {showOrgSection && (
        <div className="mt-6">
          <div className={`px-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Organizations</div>
          
          <button
            onClick={() => setOrgOpen(!orgOpen)}
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : ''} ${collapsed ? 'gap-0 px-0' : 'gap-3 px-4'} rounded-xl border border-gray-200 bg-white py-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200`}
            title="Organizations"
          >
            <span className={`text-lg transition-colors duration-200 ${collapsed ? 'text-primary' : 'text-gray-500 group-hover:text-primary'}`} aria-hidden>
              <i className="fas fa-building"></i>
            </span>
            {!collapsed && (
              <>
                <span className="font-medium">Organizations</span>
                <i className={`fas fa-chevron-${orgOpen ? 'up' : 'down'} ml-auto text-xs transition-transform duration-200`}></i>
              </>
            )}
          </button>

          {(orgOpen || collapsed) && (
            <div className={`mt-2 space-y-2 pl-6 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
              <NavItem to="/organizations" icon={<i className="fas fa-list"></i>} label="All Organizations" onClick={handleClick} collapsed={collapsed} />
              <NavItem to="/organizations/super-admin-management" icon={<i className="fas fa-cog"></i>} label="Manage Super Admins" onClick={handleClick} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

      <div className="mt-6">
        <div className={`px-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Integrations</div>
        
        <NavItem to="/integrations" icon={<i className="fas fa-plug"></i>} label="Integrations" onClick={handleClick} collapsed={collapsed} />
      </div>

      <div className="mt-6">
        <div className={`px-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Leads</div>
        
        <button
          onClick={() => setLeadsOpen(!leadsOpen)}
          className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : ''} ${collapsed ? 'gap-0 px-0' : 'gap-3 px-4'} rounded-xl border border-gray-200 bg-white py-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200`}
          title="Leads"
        >
          <span className={`text-lg transition-colors duration-200 ${collapsed ? 'text-primary' : 'text-gray-500 group-hover:text-primary'}`} aria-hidden>
            <i className="fas fa-users"></i>
          </span>
          {!collapsed && (
            <>
              <span className="font-medium">Leads</span>
              <i className={`fas fa-chevron-${leadsOpen ? 'up' : 'down'} ml-auto text-xs transition-transform duration-200`}></i>
            </>
          )}
        </button>

        {(leadsOpen || collapsed) && (
          <div className={`mt-2 space-y-2 pl-6 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
            <NavItem to="/leads" icon={<i className="fas fa-list"></i>} label="All Leads" onClick={handleClick} collapsed={collapsed} />
            <NavItem to="/leads/create" icon={<i className="fas fa-plus"></i>} label="Create Lead" onClick={handleClick} collapsed={collapsed} />
            <NavItem to="/leads/import" icon={<i className="fas fa-upload"></i>} label="Import Leads" onClick={handleClick} collapsed={collapsed} />
          </div>
        )}
      </div>

      <div className="mt-6">
        <div className={`px-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>My Team</div>
        
        <button
          onClick={() => setTeamOpen(!teamOpen)}
          className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : ''} ${collapsed ? 'gap-0 px-0' : 'gap-3 px-4'} rounded-xl border border-gray-200 bg-white py-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200`}
          title="My Team"
        >
          <span className={`text-lg transition-colors duration-200 ${collapsed ? 'text-primary' : 'text-gray-500 group-hover:text-primary'}`} aria-hidden>
            <i className="fas fa-users"></i>
          </span>
          {!collapsed && (
            <>
              <span className="font-medium">My Team</span>
              <i className={`fas fa-chevron-${teamOpen ? 'up' : 'down'} ml-auto text-xs transition-transform duration-200`}></i>
            </>
          )}
        </button>

        {(teamOpen || collapsed) && (
          <div className={`mt-2 space-y-2 pl-6 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
            <NavItem to="/team/sub-admins" icon={<i className="fas fa-user-tie"></i>} label="Sub Admins" onClick={handleClick} collapsed={collapsed} />
            <NavItem to="/team/users" icon={<i className="fas fa-user"></i>} label="Users" onClick={handleClick} collapsed={collapsed} />
          </div>
        )}
      </div>
    </div>
  )
}