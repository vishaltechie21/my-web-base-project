import { NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from './auth-context'
import { useProfile } from '../../hooks/useProfile'

function NavItem({ to, icon, label, onClick, collapsed }: { to: string; icon: React.ReactNode; label: string; onClick?: () => void; collapsed?: boolean }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center ${collapsed ? 'h-12 justify-center px-0' : 'px-4'} ${collapsed ? 'gap-0' : 'gap-3'} rounded-xl border py-3 text-sm ${
          isActive ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`
      }
      title={label}
    >
      <span className="text-slate-500 text-lg" aria-hidden>{icon}</span>
      {!collapsed && <span className="font-medium">{label}</span>}
    </NavLink>
  )
}

export default function SidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const [orgOpen, setOrgOpen] = useState(false)
  const [leadsOpen, setLeadsOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const { signOut } = useAuth()
  const { data: profile } = useProfile()
  const showOrgSection = profile?.role === 'administrator'
  const showTeamSection = profile?.role === 'super_admin'
  
  // Debug logging
  console.log('Current profile:', profile)
  console.log('Show team section:', showTeamSection)
  console.log('Role check:', profile?.role === 'super_admin')
  async function handleSignOut() {
    await signOut()
    if (onNavigate) onNavigate()
  }
  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-6 flex flex-col">
      <div>
        {!collapsed && (
          <div className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Main Navigation</div>
        )}
        <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to="/dashboard" icon={<i className="fa-solid fa-chart-line" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} />
        </div>
      </div>

      {/* Collapsible Leads Section */}
      <div>
        <button
          type="button"
          className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-slate-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400`}
          onClick={() => setLeadsOpen((v) => !v)}
          aria-expanded={leadsOpen}
          title="Leads"
        >
          <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
            <span className="text-slate-500 text-lg" aria-hidden><i className="fa-solid fa-magnet"></i></span>
            {!collapsed && <span className="font-medium">Leads</span>}
          </span>
          {!collapsed && (
            <span className="text-slate-500" aria-hidden>
              <i className={`fa-solid ${leadsOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
            </span>
          )}
        </button>
        {!collapsed && leadsOpen && (
          <div className={`mt-2 space-y-2 ${collapsed ? '' : 'pl-6'}`}>
            <NavItem to="/leads" icon={<i className="fa-solid fa-folder" aria-hidden></i>} label="View Leads" onClick={onNavigate} collapsed={collapsed} />
            {/* Hide Create Lead for administrators */}
            {profile?.role !== 'administrator' && (
              <NavItem to="/leads/new" icon={<i className="fa-solid fa-plus" aria-hidden></i>} label="Create Lead" onClick={onNavigate} collapsed={collapsed} />
            )}
            <NavItem to="/leads/import" icon={<i className="fa-solid fa-file-import" aria-hidden></i>} label="Import Leads" onClick={onNavigate} collapsed={collapsed} />
          </div>
        )}
      </div>

      {/* Integrations Section */}
      <div>
        {!collapsed && (
          <div className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Integrations</div>
        )}
        <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to="/integrations" icon={<i className="fa-solid fa-plug" aria-hidden></i>} label="Ad Platforms" onClick={onNavigate} collapsed={collapsed} />
        </div>
      </div>

      {/* Collapsible Organizations Section - Only shown to administrators */}
      {showOrgSection && (
        <div>
          <button
            type="button"
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-slate-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400`}
            onClick={() => setOrgOpen((v) => !v)}
            aria-expanded={orgOpen}
            title="Organizations"
          >
            <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
              <span className="text-slate-500 text-lg" aria-hidden><i className="fa-solid fa-building"></i></span>
              {!collapsed && <span className="font-medium">Organizations</span>}
            </span>
            {!collapsed && (
              <span className="text-slate-500" aria-hidden>
                <i className={`fa-solid ${orgOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
              </span>
            )}
          </button>
          {!collapsed && orgOpen && (
            <div className={`mt-2 space-y-2 ${collapsed ? '' : 'pl-6'}`}>
              <NavItem to="/organizations" icon={<i className="fa-solid fa-folder" aria-hidden></i>} label="View Organizations" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/organizations/new" icon={<i className="fa-solid fa-plus" aria-hidden></i>} label="Add Organization" onClick={onNavigate} collapsed={collapsed} />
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
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-slate-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400`}
            onClick={() => setTeamOpen((v) => !v)}
            aria-expanded={teamOpen}
            title="Team Management"
          >
            <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
              <span className="text-slate-500 text-lg" aria-hidden><i className="fa-solid fa-users"></i></span>
              {!collapsed && <span className="font-medium">My Team</span>}
            </span>
            {!collapsed && (
              <span className="text-slate-500" aria-hidden>
                <i className={`fa-solid ${teamOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
              </span>
            )}
          </button>
          {!collapsed && teamOpen && (
            <div className={`mt-2 space-y-2 ${collapsed ? '' : 'pl-6'}`}>
              <NavItem to="/super-admin-dashboard" icon={<i className="fa-solid fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/user-management/sub-admins" icon={<i className="fa-solid fa-user-tie" aria-hidden></i>} label="Sub Admins" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/user-management/users" icon={<i className="fa-solid fa-user" aria-hidden></i>} label="Users" onClick={onNavigate} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

      <div className="mt-auto">
        <button
          type="button"
          onClick={handleSignOut}
          className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : ''} ${collapsed ? 'gap-0 px-0' : 'gap-3 px-4'} rounded-xl border border-red-200 bg-red-50 py-3 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400`}
          title="Sign out"
        >
          <i className="fa-solid fa-right-from-bracket text-lg" aria-hidden></i>
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  )
}


