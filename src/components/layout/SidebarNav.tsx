import { NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useProfile } from '../../hooks/useProfile'

function NavItem({ to, icon, label, onClick, collapsed }: { to: string; icon: React.ReactNode; label: string; onClick?: () => void; collapsed?: boolean }) {
  const handleClick = () => {
    // Call the onClick handler if provided (for mobile sidebar close)
    if (onClick) {
      console.log(`Closing sidebar after clicking: ${label}`)
      // Small delay to ensure navigation happens first
      setTimeout(() => {
        onClick()
      }, 100)
    }
  }

  return (
    <NavLink
      to={to}
      onClick={handleClick}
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
      <span className={`font-medium transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>{label}</span>
    </NavLink>
  )
}

export default function SidebarNav({ onNavigate, collapsed = false, onToggleCollapse }: { onNavigate?: () => void; collapsed?: boolean; onToggleCollapse?: () => void }) {
  const [orgOpen, setOrgOpen] = useState(false)
  const [leadsOpen, setLeadsOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const { data: profile } = useProfile()
  const showOrgSection = profile?.role === 'administrator'
  const showTeamSection = profile?.role === 'super_admin'
  
  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-6 flex flex-col">
      <div>
        <div className={`px-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Main Navigation</div>
        <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to="/dashboard" icon={<i className="fa-solid fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} />
        </div>
      </div>

      {/* Collapsible Leads Section */}
      <div>
        <button
          type="button"
          className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-gray-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-gray-700 shadow-sm hover:bg-gray-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200`}
          onClick={() => {
            if (!collapsed) {
              setLeadsOpen((v) => !v)
            }
          }}
          aria-expanded={leadsOpen}
          title="Leads"
        >
          <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
            <span className="text-gray-500 text-lg" aria-hidden><i className="fa-solid fa-users"></i></span>
            <span className={`font-medium transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Leads</span>
          </span>
          {!collapsed && (
            <span className="text-gray-500" aria-hidden>
              <i className={`fa-solid ${leadsOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
            </span>
          )}
        </button>
        {(leadsOpen || collapsed) && (
          <div className={`mt-2 space-y-2 pl-6 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
            <NavItem to="/leads" icon={<i className="fa-solid fa-list" aria-hidden></i>} label="View Leads" onClick={onNavigate} collapsed={collapsed} />
            {/* Hide Create Lead for administrators */}
            {profile?.role !== 'administrator' && (
              <NavItem to="/leads/new" icon={<i className="fa-solid fa-plus-circle" aria-hidden></i>} label="Create Lead" onClick={onNavigate} collapsed={collapsed} />
            )}
            <NavItem to="/leads/import" icon={<i className="fa-solid fa-file-import" aria-hidden></i>} label="Import Leads" onClick={onNavigate} collapsed={collapsed} />
          </div>
        )}
      </div>

      {/* Integrations Section */}
      <div>
        <div className={`px-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Integrations</div>
        <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to="/integrations" icon={<i className="fa-solid fa-plug" aria-hidden></i>} label="Ad Platforms" onClick={onNavigate} collapsed={collapsed} />
        </div>
      </div>

      {/* Collapsible Organizations Section - Only shown to administrators */}
      {showOrgSection && (
        <div>
          <button
            type="button"
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-gray-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-gray-700 shadow-sm hover:bg-gray-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200`}
            onClick={() => {
              if (!collapsed) {
                setOrgOpen((v) => !v)
              }
            }}
            aria-expanded={orgOpen}
            title="Organizations"
          >
            <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
              <span className="text-gray-500 text-lg" aria-hidden><i className="fa-solid fa-building"></i></span>
              <span className={`font-medium transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>Organizations</span>
            </span>
            {!collapsed && (
              <span className="text-gray-500" aria-hidden>
                <i className={`fa-solid ${orgOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
              </span>
            )}
          </button>
          {(orgOpen || collapsed) && (
            <div className={`mt-2 space-y-2 pl-6 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
              <NavItem to="/organizations" icon={<i className="fa-solid fa-list" aria-hidden></i>} label="View Organizations" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/organizations/new" icon={<i className="fa-solid fa-plus-circle" aria-hidden></i>} label="Add Organization" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/super-admin-management" icon={<i className="fa-solid fa-user-shield" aria-hidden></i>} label="Super Admin Management" onClick={onNavigate} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

      {/* Team Management Section - Only shown to super admins */}
      {showTeamSection && (
        <div>
          <button
            type="button"
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-gray-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-gray-700 shadow-sm hover:bg-gray-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200`}
            onClick={() => {
              if (!collapsed) {
                setTeamOpen((v) => !v)
              }
            }}
            aria-expanded={teamOpen}
            title="Team Management"
          >
            <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
              <span className="text-gray-500 text-lg" aria-hidden><i className="fa-solid fa-users"></i></span>
              <span className={`font-medium transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>My Team</span>
            </span>
            {!collapsed && (
              <span className="text-gray-500" aria-hidden>
                <i className={`fa-solid ${teamOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
              </span>
            )}
          </button>
          {(teamOpen || collapsed) && (
            <div className={`mt-2 space-y-2 pl-6 transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
              <NavItem to="/super-admin-dashboard" icon={<i className="fa-solid fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/user-management/sub-admins" icon={<i className="fa-solid fa-user-tie" aria-hidden></i>} label="Sub Admins" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/user-management/users" icon={<i className="fa-solid fa-user" aria-hidden></i>} label="Users" onClick={onNavigate} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

      {onToggleCollapse && (
        <div className="mt-auto">
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : ''} ${collapsed ? 'gap-0 px-0' : 'gap-3 px-4'} rounded-xl border border-gray-200 bg-white py-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200`}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <div className="relative w-6 h-6 flex items-center justify-center">
              <div className="w-5 h-4 rounded border border-gray-400 bg-white shadow-sm flex items-center justify-center">
                <div className="w-3 h-3 flex">
                  <div className="w-0.5 h-full bg-gray-400 rounded-full"></div>
                  <div className="w-2 h-0.5 bg-gray-400 rounded-full ml-0.5 mt-1"></div>
                </div>
              </div> 
            </div>
            <span className={`transition-opacity duration-300 ${collapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>{collapsed ? 'Expand' : 'Collapse'}</span>
          </button>
        </div>
      )}
    </div>
  )
}


