import { Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from './auth-context'
import { useEffect, useState } from 'react'
import SidebarNav from './SidebarNav'
import NotificationCentre from '../NotificationCentre'
import type { Database } from '../../../supabase/types/database.types'

// Nav items rendered via SidebarNav
export default function AppLayout() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [userData, setUserData] = useState<{ name: string; role: string } | null>(null)

  // Handle navigation click - close mobile sidebar or collapse desktop sidebar
  const handleNavigationClick = () => {
    console.log('Navigation clicked - closing/collapsing sidebar')
    // On mobile: close the sidebar
    if (window.innerWidth < 1024) {
      console.log('Mobile detected - closing sidebar')
      setSidebarOpen(false)
    }
    // On desktop: collapse the sidebar
    else {
      console.log('Desktop detected - collapsing sidebar')
      setSidebarCollapsed(true)
    }
  }

  // Handle desktop sidebar collapse toggle
  const handleSidebarToggle = () => {
    setSidebarCollapsed(prev => !prev)
  }

  // Handle mobile sidebar close
  const handleMobileSidebarClose = () => {
    console.log('Mobile sidebar closing...')
    setSidebarOpen(false)
  }

  // Handle escape key to close mobile sidebar
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sidebarOpen) {
        setSidebarOpen(false)
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [sidebarOpen])

  // Prevent body scroll when mobile sidebar is open
  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = 'hidden'
      document.body.style.position = 'fixed'
      document.body.style.width = '100%'
    } else {
      document.body.style.overflow = 'unset'
      document.body.style.position = 'unset'
      document.body.style.width = 'unset'
    }

    return () => {
      document.body.style.overflow = 'unset'
      document.body.style.position = 'unset'
      document.body.style.width = 'unset'
    }
  }, [sidebarOpen])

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

  // Close sidebar after successful login
  useEffect(() => {
    if (userData) {
      console.log('User data loaded - closing sidebar after login')
      // Close mobile sidebar
      setSidebarOpen(false)
      // Collapse desktop sidebar
      setSidebarCollapsed(true)
    }
  }, [userData])

  // Monitor localStorage changes for login detection
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'user_session' && e.newValue) {
        console.log('Login detected via localStorage change - closing sidebar')
        // Close mobile sidebar
        setSidebarOpen(false)
        // Collapse desktop sidebar
        setSidebarCollapsed(true)
      }
    }

    window.addEventListener('storage', handleStorageChange)
    return () => window.removeEventListener('storage', handleStorageChange)
  }, [])

  function formatRoleLabel(value: Database["public"]["Enums"]["crm_role"] | null): string {
    if (!value) return 'RushClick CRM'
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
        return 'RushClick CRM'
    }
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="h-screen overflow-hidden bg-gray-50 text-gray-900">
      <div className="flex h-full">
        <aside className={`hidden ${sidebarCollapsed ? 'w-20 hover:w-72' : 'w-72'} shrink-0 border-r bg-white/95 backdrop-blur-lg shadow-lg lg:block transition-all duration-300 relative overflow-visible group`}>
          <div className={`h-16 border-b border-gray-200 px-3 lg:px-6 font-semibold text-primary flex items-center justify-center relative bg-gradient-to-r from-primary/5 to-primary/10`}>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-md">
                <i className="fas fa-rocket text-white text-sm"></i>
              </div>
              <span className={`text-primary font-bold transition-opacity duration-300 ${sidebarCollapsed ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>RushClick CRM</span>
            </div>
          </div>
          <SidebarNav 
            collapsed={sidebarCollapsed} 
            onToggleCollapse={handleSidebarToggle} 
            onNavigate={handleNavigationClick} 
          />
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" aria-hidden="true">
            <div 
              className="absolute inset-0 bg-black/30 transition-opacity duration-300 touch-none mobile-sidebar-overlay" 
              onClick={handleMobileSidebarClose}
            ></div>
            <aside className={`absolute inset-y-0 left-0 w-72 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} touch-pan-y`}>
              <div className="h-16 border-b border-gray-200 px-6 font-semibold text-primary flex items-center justify-between bg-gradient-to-r from-primary/5 to-primary/10">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-md">
                    <i className="fas fa-rocket text-white text-sm"></i>
                  </div>
                  <span className="text-primary font-bold">RushClick CRM</span>
                </div>
                <button 
                  aria-label="Close sidebar" 
                  title="Close"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm hover:bg-gray-50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-200 touch-manipulation"
                  onClick={() => setSidebarOpen(false)}
                >
                  <i className="fa-solid fa-xmark text-lg" aria-hidden></i>
                </button>
              </div>
              <SidebarNav 
                onNavigate={handleMobileSidebarClose} 
                onToggleCollapse={handleSidebarToggle} 
                collapsed={false}
              />
            </aside>
          </div>
        )}

        <main className="flex-1 flex flex-col min-h-0">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white/95 backdrop-blur-lg px-3 lg:px-6 shadow-sm">
            <div className="flex items-center gap-3">
              <button 
                aria-label="Open sidebar" 
                className="rounded-lg p-3 hover:bg-gray-100 lg:hidden transition-colors duration-200 touch-manipulation" 
                onClick={() => setSidebarOpen(true)}
              >
                <i className="fa-solid fa-bars text-gray-600 text-lg" aria-hidden></i>
              </button>
              <div className="hidden lg:block">
                <div className="text-sm font-semibold text-gray-800">Welcome, {userData?.name || 'User'}</div>
                <div className="text-xs text-gray-500">{formatRoleLabel(userData?.role as Database["public"]["Enums"]["crm_role"])}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <NotificationCentre />
              <button
                onClick={handleSignOut}
                aria-label="Sign out"
                className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 transition-colors duration-200"
              >
                <i className="fa-solid fa-right-from-bracket" aria-hidden></i>
                <span className="hidden sm:inline">Sign out</span>
              </button>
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