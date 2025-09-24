import { Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from './auth-context'
import { useState } from 'react'
import SidebarNav from './SidebarNav'

// Nav items rendered via SidebarNav

export default function AppLayout() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="h-screen overflow-hidden bg-slate-50 text-slate-900">
      <div className="flex h-full">
        <aside className={`hidden ${sidebarCollapsed ? 'w-20' : 'w-72'} shrink-0 border-r bg-white/80 backdrop-blur lg:block transition-all duration-200`}>
          <div className="h-16 border-b px-3 lg:px-6 font-semibold text-red-600 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="h-7 w-7 rounded bg-red-600 inline-block" />
              {!sidebarCollapsed && <span>Administrator</span>}
            </div>
            <button
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              onClick={() => setSidebarCollapsed(v => !v)}
            >
              <i className={`fa-solid ${sidebarCollapsed ? 'fa-angles-right' : 'fa-angles-left'}`} aria-hidden></i>
            </button>
          </div>
          <SidebarNav collapsed={sidebarCollapsed} />
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden" aria-hidden="true">
            <div className="absolute inset-0 bg-black/30" onClick={() => setSidebarOpen(false)}></div>
            <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
              <div className="h-16 border-b px-6 font-semibold text-red-600 flex items-center justify-between">
                <span>Administrator</span>
                <button aria-label="Close sidebar" title="Close"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                  onClick={() => setSidebarOpen(false)}
                >
                  <i className="fa-solid fa-xmark" aria-hidden></i>
                </button>
              </div>
              <SidebarNav onNavigate={() => setSidebarOpen(false)} />
            </aside>
          </div>
        )}

        <main className="flex-1 flex flex-col min-h-0">
          <div className="flex h-16 shrink-0 items-center justify-between border-b bg-white/80 px-3 backdrop-blur lg:px-6">
            <div className="flex items-center gap-3">
              <button aria-label="Open sidebar" className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setSidebarOpen(true)}>
                <i className="fa-solid fa-bars" aria-hidden></i>
              </button>
              <span className="hidden h-7 w-7 rounded bg-red-600 lg:inline-block" />
              <span className="font-semibold hidden lg:inline">Administrator</span>
            </div>
            <div className="flex items-center">
              <button
                onClick={handleSignOut}
                aria-label="Sign out"
                className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                <i className="fa-solid fa-right-from-bracket" aria-hidden></i>
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-0 sm:p-4 lg:p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}