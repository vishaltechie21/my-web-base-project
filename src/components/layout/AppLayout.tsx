import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from './auth-context'
import { useState } from 'react'

function NavItem({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <NavLink
      to={to}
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

export default function AppLayout() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex">
        <aside className="hidden w-72 shrink-0 border-r bg-white/80 backdrop-blur lg:block">
          <div className="h-16 border-b px-6 font-semibold text-red-600 flex items-center">Administrator</div>
          <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-6">
            <div>
              <div className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Main Navigation</div>
              <div className="mt-2 space-y-2">
                <NavItem to="/dashboard" icon={<span>📊</span>} label="Dashboard" />
                <NavItem to="/leads" icon={<span>🧲</span>} label="Leads" />
              </div>
            </div>
          </div>
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden" aria-hidden="true">
            <div className="absolute inset-0 bg-black/30" onClick={() => setSidebarOpen(false)}></div>
            <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
              <div className="h-16 border-b px-6 font-semibold text-red-600 flex items-center justify-between">
                <span>Administrator</span>
                <button aria-label="Close sidebar" className="rounded-lg p-2 hover:bg-slate-100" onClick={() => setSidebarOpen(false)}>✕</button>
              </div>
              <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-6">
                <div>
                  <div className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Main Navigation</div>
                  <div className="mt-2 space-y-2" onClick={() => setSidebarOpen(false)}>
                    <NavItem to="/dashboard" icon={<span>📊</span>} label="Dashboard" />
                    <NavItem to="/leads" icon={<span>🧲</span>} label="Leads" />
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}

        <main className="flex-1">
          <div className="flex h-16 items-center justify-between border-b bg-white/80 px-3 backdrop-blur lg:px-6">
            <div className="flex items-center gap-3">
              <button aria-label="Open sidebar" className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setSidebarOpen(true)}>☰</button>
              <span className="hidden h-7 w-7 rounded bg-red-600 lg:inline-block" />
              <span className="font-semibold hidden lg:inline">Administrator</span>
            </div>
            <div className="flex items-center">
              <button onClick={handleSignOut} className="rounded-lg border px-3 py-1 text-sm text-slate-700 hover:bg-slate-50">Sign out</button>
            </div>
          </div>
          <div className="p-0 sm:p-4 lg:p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}