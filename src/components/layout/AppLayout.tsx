import { Outlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import SidebarNav from './SidebarNav'
import NotificationCentre from '../NotificationCentre'
import ProfileDropdown from './ProfileDropdown'
import type { Database } from '../../../supabase/types/database.types'

// Nav items rendered via SidebarNav
export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true)
  const [sidebarHovered, setSidebarHovered] = useState(false)
  const [userData, setUserData] = useState<{ name: string; role: string } | null>(null)

  useEffect(() => {
    let isMounted = true
    ;(async () => {
      // Get user session from localStorage (unified for all users)
      const savedSession = localStorage.getItem('user_session')
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession)
          if (isMounted) {
            setUserData({ name: parsed.name, role: parsed.role })
          }
        } catch (e) {
          console.error('Error parsing session:', e)
          localStorage.removeItem('user_session')
        }
      }
    })()
    return () => {
      isMounted = false
    }
  }, [])

  function formatRoleLabel(value: Database["public"]["Enums"]["crm_role"] | null): string {
    if (!value) return 'User'
    switch (value) {
      case 'administrator':
        return 'Administrator'
      case 'super_admin':
        return 'Super Admin'
      case 'sub_admin':
        return 'Sub Admin'
      case 'user':
        return 'User'
      default:
        return 'User'
    }
  }

  // Handle sidebar hover events
  const handleSidebarMouseEnter = () => {
    setSidebarHovered(true)
  }

  const handleSidebarMouseLeave = () => {
    setSidebarHovered(false)
  }

  // Determine if sidebar should be expanded (hover overrides manual collapse)
  const isSidebarExpanded = sidebarHovered || !sidebarCollapsed

  return (
    <div className="h-screen overflow-hidden bg-gray-50 text-gray-900">
      <div className="flex h-full">
        <aside 
          className={`hidden ${isSidebarExpanded ? 'w-72' : 'w-20'} shrink-0 border-r bg-white/95 backdrop-blur-lg shadow-lg lg:block transition-all duration-300 relative overflow-visible`}
          onMouseEnter={handleSidebarMouseEnter}
          onMouseLeave={handleSidebarMouseLeave}
        >
          <div className={`h-16 border-b border-gray-200 px-3 lg:px-6 font-semibold text-primary flex items-center justify-center relative bg-gradient-to-r from-primary/5 to-primary/10`}>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-md">
                <i className="fas fa-rocket text-white text-sm"></i>
              </div>
              {isSidebarExpanded && <span className="text-primary font-bold">RushClick CRM</span>}
            </div>
          </div>
          <SidebarNav collapsed={!isSidebarExpanded} />
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden" aria-hidden="true">
            <div className="absolute inset-0 bg-black/30" onClick={() => setSidebarOpen(false)}></div>
            <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-2xl">
              <div className="h-16 border-b border-gray-200 px-6 font-semibold text-primary flex items-center justify-between bg-gradient-to-r from-primary/5 to-primary/10">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-md">
                    <i className="fas fa-rocket text-white text-sm"></i>
                  </div>
                  <span className="text-primary font-bold">RushClick CRM</span>
                </div>
                <button aria-label="Close sidebar" title="Close"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm hover:bg-gray-50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-200"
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
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white/95 backdrop-blur-lg px-3 lg:px-6 shadow-sm relative z-50">
            <div className="flex items-center gap-3">
              <button aria-label="Open sidebar" className="rounded-lg p-2 hover:bg-gray-100 lg:hidden transition-colors duration-200" onClick={() => setSidebarOpen(true)}>
                <i className="fa-solid fa-bars text-gray-600" aria-hidden></i>
              </button>
              <div className="hidden lg:block">
                <div className="text-sm font-semibold text-gray-800">Welcome, {userData?.name || 'User'}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <NotificationCentre />
              <ProfileDropdown userData={userData} formatRoleLabel={formatRoleLabel} />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-0 sm:p-4 lg:p-6 bg-gray-50">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}