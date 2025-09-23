import { NavLink } from 'react-router-dom'
import { useState } from 'react'

function NavItem({ to, icon, label, onClick }: { to: string; icon: React.ReactNode; label: string; onClick?: () => void }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
          isActive ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`
      }
    >
      <span className="text-slate-500">{icon}</span>
      <span className="font-medium">{label}</span>
    </NavLink>
  )
}

export default function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const [orgOpen, setOrgOpen] = useState(false)
  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-6">
      <div>
        <div className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Main Navigation</div>
        <div className="mt-2 space-y-2">
          <NavItem to="/dashboard" icon={<span>📊</span>} label="Dashboard" onClick={onNavigate} />
          <NavItem to="/leads" icon={<span>🧲</span>} label="Leads" onClick={onNavigate} />
        </div>
      </div>

      <div>
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
          onClick={() => setOrgOpen((v) => !v)}
        >
          <span className="flex items-center gap-3"><span className="text-slate-500">🏢</span><span className="font-medium">Organizations</span></span>
          <span className="text-slate-500">{orgOpen ? '▾' : '▸'}</span>
        </button>
        {orgOpen && (
          <div className="mt-2 space-y-2 pl-6">
            <NavItem to="/organizations" icon={<span>📁</span>} label="View Organizations" onClick={onNavigate} />
            <NavItem to="/organizations/new" icon={<span>➕</span>} label="Add Organization" onClick={onNavigate} />
          </div>
        )}
      </div>
    </div>
  )
}


