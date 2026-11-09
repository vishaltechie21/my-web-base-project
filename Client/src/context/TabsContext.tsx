import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export interface WorkspaceTab {
  id: string
  title: string
  path: string
  icon?: string
  module: 'crm' | 'hrms' | 'accounts'
  isPinned?: boolean
  closable?: boolean
  badge?: string | number
  updatedAt: number
}

interface TabsContextType {
  tabs: WorkspaceTab[]
  activeTabId: string
  activeModule: 'crm' | 'hrms' | 'accounts'
  openTab: (tab: Partial<WorkspaceTab> & { path: string }) => void
  closeTab: (id: string) => void
  closeOtherTabs: (id: string) => void
  closeRightTabs: (id: string) => void
  pinTab: (id: string) => void
  switchTab: (id: string) => void
  updateTabTitle: (id: string, title: string) => void
}

const TabsContext = createContext<TabsContextType | undefined>(undefined)

const MAX_TABS_PER_MODULE = 10

function resolveModuleFromPath(pathname: string): 'crm' | 'hrms' | 'accounts' {
  if (pathname.startsWith('/hrms') || pathname.startsWith('/hr/') || pathname.startsWith('/org/hr')) {
    return 'hrms'
  }
  if (pathname.startsWith('/accounts')) {
    return 'accounts'
  }
  return 'crm'
}

function resolveRouteInfo(pathname: string): { title: string; icon: string } {
  // CRM Routes
  if (pathname === '/dashboard') return { title: 'Dashboard', icon: 'fas fa-chart-pie' }
  if (pathname.startsWith('/deals') || pathname.startsWith('/crm/deals')) return { title: 'Deals', icon: 'fas fa-handshake' }
  if (pathname.startsWith('/leads') || pathname.startsWith('/crm/leads')) {
    if (pathname.includes('/profile/')) return { title: 'Lead Profile', icon: 'fas fa-user' }
    return { title: 'Leads', icon: 'fas fa-users' }
  }
  if (pathname.startsWith('/activities') || pathname.startsWith('/crm/activities')) return { title: 'Activities', icon: 'fas fa-tasks' }
  if (pathname.startsWith('/calls') || pathname.startsWith('/callerdesk') || pathname.startsWith('/crm/calls')) return { title: 'CallerDesk', icon: 'fas fa-phone-alt' }
  if (pathname.startsWith('/call-history')) return { title: 'Call History', icon: 'fas fa-history' }
  if (pathname.startsWith('/reports') || pathname.startsWith('/crm/reports')) return { title: 'Reports', icon: 'fas fa-chart-line' }
  if (pathname.startsWith('/inventory')) return { title: 'Inventory', icon: 'fas fa-warehouse' }
  if (pathname.startsWith('/settings') || pathname.startsWith('/crm/settings')) return { title: 'Settings', icon: 'fas fa-cog' }

  // HRMS Routes
  if (pathname === '/hrms') return { title: 'HRMS Dashboard', icon: 'fas fa-chart-pie' }
  if (pathname.startsWith('/hrms/employees')) {
    if (pathname.match(/\/hrms\/employees\/.+/)) return { title: 'Employee Profile', icon: 'fas fa-user-tie' }
    return { title: 'Employees', icon: 'fas fa-users' }
  }
  if (pathname.startsWith('/hrms/attendance') || pathname.startsWith('/hrms/today-attendance')) return { title: 'Attendance', icon: 'fas fa-calendar-check' }
  if (pathname.startsWith('/hrms/shifts')) return { title: 'Working Schedules', icon: 'fas fa-business-time' }
  if (pathname.startsWith('/hrms/leaves')) return { title: 'Leaves', icon: 'fas fa-calendar-times' }
  if (pathname.startsWith('/hrms/tasks')) return { title: 'HR Tasks', icon: 'fas fa-clipboard-list' }
  if (pathname.startsWith('/hrms/performance') || pathname.startsWith('/hrms/appraisal')) return { title: 'Performance', icon: 'fas fa-chart-line' }
  if (pathname.startsWith('/hrms/recruitment') || pathname.startsWith('/hrms/job-applications')) return { title: 'Recruitment', icon: 'fas fa-briefcase' }
  if (pathname.startsWith('/hrms/documents')) return { title: 'Documents', icon: 'fas fa-folder-open' }
  if (pathname.startsWith('/hrms/payroll')) return { title: 'Payroll', icon: 'fas fa-calculator' }
  if (pathname.startsWith('/hrms/my-salary')) return { title: 'My Salary', icon: 'fas fa-wallet' }
  if (pathname.startsWith('/hrms/department')) return { title: 'Departments', icon: 'fas fa-building' }
  if (pathname.startsWith('/hr/notices')) return { title: 'Notices', icon: 'fas fa-bullhorn' }

  // Accounts Routes
  if (pathname.startsWith('/accounts')) return { title: 'Accounts', icon: 'fas fa-file-invoice-dollar' }

  // Fallback: format path segment
  const segment = pathname.split('/').filter(Boolean).pop() || 'Workspace'
  const title = segment.charAt(0).toUpperCase() + segment.slice(1).replace(/[-_]/g, ' ')
  return { title, icon: 'fas fa-folder' }
}

function getDefaultHomeTab(module: 'crm' | 'hrms' | 'accounts'): WorkspaceTab {
  if (module === 'hrms') {
    return {
      id: 'tab-hrms-home',
      title: 'HRMS',
      path: '/hrms',
      icon: 'fas fa-home',
      module: 'hrms',
      isPinned: true,
      closable: false,
      updatedAt: Date.now()
    }
  }
  if (module === 'accounts') {
    return {
      id: 'tab-accounts-home',
      title: 'Accounts',
      path: '/accounts',
      icon: 'fas fa-home',
      module: 'accounts',
      isPinned: true,
      closable: false,
      updatedAt: Date.now()
    }
  }
  return {
    id: 'tab-crm-home',
    title: 'Home',
    path: '/dashboard',
    icon: 'fas fa-home',
    module: 'crm',
    isPinned: true,
    closable: false,
    updatedAt: Date.now()
  }
}

export function TabsProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()

  const currentModule = resolveModuleFromPath(location.pathname)

  // Store tabs state per module in memory and sessionStorage
  const [tabsByModule, setTabsByModule] = useState<Record<string, WorkspaceTab[]>>(() => {
    const initial: Record<string, WorkspaceTab[]> = {
      crm: [getDefaultHomeTab('crm')],
      hrms: [getDefaultHomeTab('hrms')],
      accounts: [getDefaultHomeTab('accounts')]
    }
    try {
      ;(['crm', 'hrms', 'accounts'] as const).forEach(mod => {
        const stored = sessionStorage.getItem(`workspace_tabs_${mod}`)
        if (stored) {
          const parsed = JSON.parse(stored)
          if (Array.isArray(parsed) && parsed.length > 0) {
            initial[mod] = parsed
          }
        }
      })
    } catch (e) {
      console.warn('Failed to load tabs from sessionStorage:', e)
    }
    return initial
  })

  const [activeTabId, setActiveTabId] = useState<string>('')

  // Current active tabs for the visible module
  const currentTabs = useMemo(() => {
    return tabsByModule[currentModule] || [getDefaultHomeTab(currentModule)]
  }, [tabsByModule, currentModule])

  // Sync to sessionStorage whenever tabs change
  useEffect(() => {
    try {
      ;(['crm', 'hrms', 'accounts'] as const).forEach(mod => {
        const list = tabsByModule[mod]
        if (list && list.length > 0) {
          sessionStorage.setItem(`workspace_tabs_${mod}`, JSON.stringify(list))
        }
      })
    } catch {}
  }, [tabsByModule])

  // Synchronize tabs with location changes
  useEffect(() => {
    const fullPath = location.pathname + location.search
    const mod = resolveModuleFromPath(location.pathname)
    const homeTab = getDefaultHomeTab(mod)

    setTabsByModule(prev => {
      const moduleTabs = [...(prev[mod] || [homeTab])]
      const existingTab = moduleTabs.find(t => t.path === fullPath || (t.isPinned && (t.path === location.pathname || t.path === fullPath)))

      if (existingTab) {
        existingTab.updatedAt = Date.now()
        setActiveTabId(existingTab.id)
        return {
          ...prev,
          [mod]: moduleTabs
        }
      }

      // Check if it's the home dashboard path
      if (location.pathname === homeTab.path) {
        const pinnedHome = moduleTabs.find(t => t.isPinned) || homeTab
        setActiveTabId(pinnedHome.id)
        return prev
      }

      // Create a new tab
      const { title, icon } = resolveRouteInfo(location.pathname)
      const newTabId = `tab-${mod}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`
      const newTab: WorkspaceTab = {
        id: newTabId,
        title,
        path: fullPath,
        icon,
        module: mod,
        closable: true,
        isPinned: false,
        updatedAt: Date.now()
      }

      let updatedList = [...moduleTabs, newTab]

      // Evict oldest unpinned tab if over limit
      if (updatedList.length > MAX_TABS_PER_MODULE) {
        let oldestIndex = -1
        let oldestTime = Infinity
        for (let i = 0; i < updatedList.length; i++) {
          if (!updatedList[i].isPinned && updatedList[i].id !== newTabId) {
            if (updatedList[i].updatedAt < oldestTime) {
              oldestTime = updatedList[i].updatedAt
              oldestIndex = i
            }
          }
        }
        if (oldestIndex !== -1) {
          updatedList.splice(oldestIndex, 1)
        }
      }

      setActiveTabId(newTabId)
      return {
        ...prev,
        [mod]: updatedList
      }
    })
  }, [location.pathname, location.search])

  const switchTab = useCallback((id: string) => {
    const tab = currentTabs.find(t => t.id === id)
    if (tab) {
      setActiveTabId(id)
      navigate(tab.path)
    }
  }, [currentTabs, navigate])

  const openTab = useCallback((tabInput: Partial<WorkspaceTab> & { path: string }) => {
    const mod = tabInput.module || resolveModuleFromPath(tabInput.path)
    const { title, icon } = resolveRouteInfo(tabInput.path)
    const tabId = tabInput.id || `tab-${mod}-${Date.now()}`

    const newTab: WorkspaceTab = {
      id: tabId,
      title: tabInput.title || title,
      path: tabInput.path,
      icon: tabInput.icon || icon,
      module: mod,
      closable: tabInput.closable !== false,
      isPinned: Boolean(tabInput.isPinned),
      badge: tabInput.badge,
      updatedAt: Date.now()
    }

    setTabsByModule(prev => {
      const moduleTabs = [...(prev[mod] || [getDefaultHomeTab(mod)])]
      const existing = moduleTabs.find(t => t.path === tabInput.path)
      if (existing) {
        existing.updatedAt = Date.now()
        setActiveTabId(existing.id)
        return prev
      }
      return {
        ...prev,
        [mod]: [...moduleTabs, newTab]
      }
    })

    setActiveTabId(tabId)
    navigate(tabInput.path)
  }, [navigate])

  const closeTab = useCallback((id: string) => {
    setTabsByModule(prev => {
      const moduleTabs = prev[currentModule] || []
      const indexToClose = moduleTabs.findIndex(t => t.id === id)
      if (indexToClose === -1) return prev

      const tabToClose = moduleTabs[indexToClose]
      if (tabToClose.isPinned) return prev // Cannot close pinned tab

      const nextTabs = moduleTabs.filter(t => t.id !== id)

      // If closing the active tab, switch to adjacent tab
      if (id === activeTabId) {
        const nextActive = nextTabs[indexToClose - 1] || nextTabs[indexToClose] || nextTabs[0]
        if (nextActive) {
          setActiveTabId(nextActive.id)
          navigate(nextActive.path)
        }
      }

      return {
        ...prev,
        [currentModule]: nextTabs
      }
    })
  }, [currentModule, activeTabId, navigate])

  const closeOtherTabs = useCallback((id: string) => {
    setTabsByModule(prev => {
      const moduleTabs = prev[currentModule] || []
      const target = moduleTabs.find(t => t.id === id)
      if (!target) return prev

      const preserved = moduleTabs.filter(t => t.isPinned || t.id === id)
      setActiveTabId(target.id)
      navigate(target.path)

      return {
        ...prev,
        [currentModule]: preserved
      }
    })
  }, [currentModule, navigate])

  const closeRightTabs = useCallback((id: string) => {
    setTabsByModule(prev => {
      const moduleTabs = prev[currentModule] || []
      const targetIndex = moduleTabs.findIndex(t => t.id === id)
      if (targetIndex === -1) return prev

      const preserved = moduleTabs.filter((t, idx) => t.isPinned || idx <= targetIndex)

      // If active tab was to the right, activate target
      const target = moduleTabs[targetIndex]
      const activeStillExists = preserved.some(t => t.id === activeTabId)
      if (!activeStillExists && target) {
        setActiveTabId(target.id)
        navigate(target.path)
      }

      return {
        ...prev,
        [currentModule]: preserved
      }
    })
  }, [currentModule, activeTabId, navigate])

  const pinTab = useCallback((id: string) => {
    setTabsByModule(prev => {
      const moduleTabs = prev[currentModule] || []
      const nextTabs = moduleTabs.map(t => {
        if (t.id === id) {
          return { ...t, isPinned: !t.isPinned }
        }
        return t
      })
      return {
        ...prev,
        [currentModule]: nextTabs
      }
    })
  }, [currentModule])

  const updateTabTitle = useCallback((id: string, title: string) => {
    setTabsByModule(prev => {
      const moduleTabs = prev[currentModule] || []
      const nextTabs = moduleTabs.map(t => {
        if (t.id === id || t.path === id) {
          return { ...t, title }
        }
        return t
      })
      return {
        ...prev,
        [currentModule]: nextTabs
      }
    })
  }, [currentModule])

  return (
    <TabsContext.Provider
      value={{
        tabs: currentTabs,
        activeTabId,
        activeModule: currentModule,
        openTab,
        closeTab,
        closeOtherTabs,
        closeRightTabs,
        pinTab,
        switchTab,
        updateTabTitle
      }}
    >
      {children}
    </TabsContext.Provider>
  )
}

export function useWorkspaceTabs() {
  const context = useContext(TabsContext)
  if (!context) {
    throw new Error('useWorkspaceTabs must be used within a TabsProvider')
  }
  return context
}

