import { NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useProfile } from '../../hooks/useProfile'

function NavItem({ to, icon, label, onClick, collapsed }: { to: string; icon: React.ReactNode; label: string; onClick?: () => void; collapsed?: boolean }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      end={to === '/organizations'} // Use exact matching for organizations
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

export default function SidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const [orgOpen, setOrgOpen] = useState(false)
  const [leadsOpen, setLeadsOpen] = useState(false)
  const [managerOrgOpen, setManagerOrgOpen] = useState(false)
  const [adPlatformsOpen, setAdPlatformsOpen] = useState(false)
  const { data: profile } = useProfile()
  const showOrgSection = profile?.role === 'administrator'
  const showTeamSection = profile?.role === 'organization'
  const showManagerOrgSection = profile?.role === 'manager'
  
  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-6 flex flex-col">
      <div>
        {!collapsed && (
          <div className="px-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-3">Main Navigation</div>
        )}
        <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem to="/dashboard" icon={<i className="fa-solid fa-chart-pie" aria-hidden></i>} label="Dashboard" onClick={onNavigate} collapsed={collapsed} />
        </div>
      </div>

      {/* Collapsible Leads Section */}
      <div>
        <button
          type="button"
          className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-neutral-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-neutral-700 shadow-sm hover:bg-neutral-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200 cursor-pointer`}
          onClick={() => setLeadsOpen((v) => !v)}
          aria-expanded={leadsOpen}
          title="Leads"
        >
          <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
            <span className="text-neutral-500 text-lg" aria-hidden><i className="fa-solid fa-users"></i></span>
            {!collapsed && <span className="font-medium">Leads</span>}
          </span>
          {!collapsed && (
            <span className="text-neutral-500" aria-hidden>
              <i className={`fa-solid ${leadsOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
            </span>
          )}
        </button>
        {!collapsed && leadsOpen && (
          <div className={`mt-2 space-y-2 ${collapsed ? '' : 'pl-6'}`}>
            <NavItem to="/leads?status=all" icon={<i className="fa-solid fa-list" aria-hidden></i>} label="View Leads" onClick={onNavigate} collapsed={collapsed} />
            {/* Deals - Only show for Organization role */}
            {profile?.role === 'organization' && (
              <NavItem to="/leads?status=Qualified" icon={<i className="fa-solid fa-handshake" aria-hidden></i>} label="Deals" onClick={onNavigate} collapsed={collapsed} />
            )}
            {/* Hide Create Lead for administrators */}
            {profile?.role !== 'administrator' && (
              <NavItem to="/leads/new" icon={<i className="fa-solid fa-plus-circle" aria-hidden></i>} label="Create Lead" onClick={onNavigate} collapsed={collapsed} />
            )}
          </div>
        )}
      </div>

      {/* Calls Section - Only shown to organizations, managers, and agents */}
      {(profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'agent') && (
        <div>
          {!collapsed && (
            <div className="px-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-3">Communication</div>
          )}
          <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
            <NavItem to="/calls" icon={<i className="fa-solid fa-phone" aria-hidden></i>} label="Call Management" onClick={onNavigate} collapsed={collapsed} />
          </div>
        </div>
      )}

      {/* Collapsible Organizations Section - Only shown to administrators */}
      {showOrgSection && (
        <div>
          <button
            type="button"
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-neutral-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-neutral-700 shadow-sm hover:bg-neutral-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200 cursor-pointer`}
            onClick={() => setOrgOpen((v) => !v)}
            aria-expanded={orgOpen}
            title="Organizations"
          >
            <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
              <span className="text-neutral-500 text-lg" aria-hidden><i className="fa-solid fa-building"></i></span>
              {!collapsed && <span className="font-medium">Organizations</span>}
            </span>
            {!collapsed && (
              <span className="text-neutral-500" aria-hidden>
                <i className={`fa-solid ${orgOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
              </span>
            )}
          </button>
          {!collapsed && orgOpen && (
            <div className={`mt-2 space-y-2 ${collapsed ? '' : 'pl-6'}`}>
              <NavItem to="/organizations" icon={<i className="fa-solid fa-building" aria-hidden></i>} label="Organizations" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/organizations/new" icon={<i className="fa-solid fa-plus-circle" aria-hidden></i>} label="Add Organization" onClick={onNavigate} collapsed={collapsed} />
              <NavItem to="/organizations/tokens" icon={<i className="fa-solid fa-key" aria-hidden></i>} label="Integration Tokens" onClick={onNavigate} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

      {/* Integrations Section - Only shown to organizations */}
      {profile?.role === 'organization' && (
        <div>
          {!collapsed && (
            <div className="px-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-3">Integrations</div>
          )}
          <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
            <button
              type="button"
              className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-neutral-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-neutral-700 shadow-sm hover:bg-neutral-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200 cursor-pointer`}
              onClick={() => setAdPlatformsOpen((v) => !v)}
              aria-expanded={adPlatformsOpen}
              title="Lead-chain"
            >
              <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
                <span className="text-neutral-500 text-lg" aria-hidden><i className="fa-solid fa-plug"></i></span>
                {!collapsed && <span className="font-medium">Ad Platforms</span>}
              </span>
              {!collapsed && (
                <span className="text-neutral-500" aria-hidden>
                  <i className={`fa-solid ${adPlatformsOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
                </span>
              )}
            </button>
            {!collapsed && adPlatformsOpen && (
              <div className={`mt-2 space-y-2 ${collapsed ? '' : 'pl-6'}`}>
                <NavItem to="/integrations" icon={<i className="fa-solid fa-cog" aria-hidden></i>} label="Integration" onClick={onNavigate} collapsed={collapsed} />
                <NavItem to="/integrations/chain" icon={<i className="fa-solid fa-link" aria-hidden></i>} label="Chain" onClick={onNavigate} collapsed={collapsed} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Organization Management Section - Only shown to organizations */}
      {showTeamSection && (
        <div>
          {!collapsed && (
            <div className="px-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-3">Organization</div>
          )}
          <div className={`mt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
            <NavItem to="/my-organization" icon={<i className="fa-solid fa-building" aria-hidden></i>} label="Team Management" onClick={onNavigate} collapsed={collapsed} />
            <NavItem to="/lead-management" icon={<i className="fa-solid fa-sitemap" aria-hidden></i>} label="Lead Management" onClick={onNavigate} collapsed={collapsed} />
          </div>
        </div>
      )}

      {/* Organization Section - Only shown to managers */}
      {showManagerOrgSection && (
        <div>
          <button
            type="button"
            className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-neutral-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-neutral-700 shadow-sm hover:bg-neutral-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-200 cursor-pointer`}
            onClick={() => setManagerOrgOpen((v) => !v)}
            aria-expanded={managerOrgOpen}
            title="Organization"
          >
            <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
              <span className="text-neutral-500 text-lg" aria-hidden><i className="fa-solid fa-building"></i></span>
              {!collapsed && <span className="font-medium">Organization</span>}
            </span>
            {!collapsed && (
              <span className="text-neutral-500" aria-hidden>
                <i className={`fa-solid ${managerOrgOpen ? 'fa-chevron-down' : 'fa-chevron-right'} transition-transform duration-200`}></i>
              </span>
            )}
          </button>
          {!collapsed && managerOrgOpen && (
            <div className={`mt-2 space-y-2 ${collapsed ? '' : 'pl-6'}`}>
              <NavItem to="/manager/my-team" icon={<i className="fa-solid fa-users" aria-hidden></i>} label="My Team" onClick={onNavigate} collapsed={collapsed} />
            </div>
          )}
        </div>
      )}

    </div>
  )
}

