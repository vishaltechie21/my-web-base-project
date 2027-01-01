import { findFactoryPage } from '@shared/utils/factoryNav'
import { findReportPage, isReportsHome } from '@shared/utils/reportMenus'
import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { adminPageInfo } from '@app/layout/adminPageInfo'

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

function parseRoutePath(path: string): { pathname: string; searchParams: URLSearchParams } {
  const [withoutHash] = path.split('#')
  const queryIdx = withoutHash.indexOf('?')
  const rawPathname = queryIdx === -1 ? withoutHash : withoutHash.slice(0, queryIdx)
  const rawSearch = queryIdx === -1 ? '' : withoutHash.slice(queryIdx + 1)
  const pathname = !rawPathname || rawPathname === '/' ? '/' : rawPathname.replace(/\/+$/, '') || '/'
  return {
    pathname,
    searchParams: new URLSearchParams(rawSearch)
  }
}

function normalizePathname(path: string): string {
  return parseRoutePath(path).pathname
}

function getTabRouteKey(path: string): string {
  const { pathname, searchParams } = parseRoutePath(path)
  if (pathname === '/hrms/attendance/today' || pathname === '/hrms/today-attendance') {
    return '/hrms/attendance/today'
  }
  // The reports of a module share one tab: people go through them one after another.
  if (findReportPage(pathname)) return pathname.replace(/\/[^/]+$/, '/:report')
  if (isReportsHome(pathname)) return `${pathname}/:report`
  if (pathname === '/hrms/payroll' || pathname === '/hrms/payroll/dashboard') {
    return '/hrms/payroll'
  }
  if (pathname === '/hrms/leaves/policy') {
    return '/hrms/leaves/types'
  }
  if (pathname === '/hrms/leaves' || pathname === '/hrms/leaves/team') {
    const legacyTab = searchParams.get('tab')
    if (legacyTab === 'balance') return '/hrms/leaves/balance'
    if (legacyTab === 'calendar' || (pathname === '/hrms/leaves' && legacyTab === 'todayLeaves')) {
      return '/hrms/leaves/calendar'
    }
    if (legacyTab === 'types') return '/hrms/leaves/types'
    if (pathname === '/hrms/leaves' && searchParams.get('mode') === 'control') {
      return '/hrms/leaves?mode=control'
    }
  }
  return pathname
}

/** Refreshes names saved in the browser before the page had a proper one, or when a tab moves on to another report. */
function normalizeTabMeta(tab: WorkspaceTab): WorkspaceTab {
  const pathname = normalizePathname(tab.path)
  if (pathname === '/hr/leaves' || pathname.startsWith('/hrms/leaves') || findReportPage(pathname) || (!tab.isPinned && adminPageInfo(pathname))) {
    const resolved = resolveRouteInfo(tab.path)
    if (tab.title !== resolved.title || tab.icon !== resolved.icon) {
      return {
        ...tab,
        title: resolved.title,
        icon: resolved.icon
      }
    }
  }
  return tab
}

function dedupeModuleTabs(tabs: WorkspaceTab[], homeTab: WorkspaceTab): WorkspaceTab[] {
  const homeKey = getTabRouteKey(homeTab.path)
  const deduped: WorkspaceTab[] = []
  const keyToIndex = new Map<string, number>()

  for (const rawTab of tabs) {
    if (!rawTab || typeof rawTab.path !== 'string') continue
    const tab = normalizeTabMeta(rawTab)
    const key = getTabRouteKey(tab.path)
    const existingIdx = keyToIndex.get(key)

    if (existingIdx === undefined) {
      keyToIndex.set(key, deduped.length)
      deduped.push(tab)
    } else {
      const prevTab = deduped[existingIdx]
      const takeIncomingMeta = (tab.updatedAt ?? 0) >= (prevTab.updatedAt ?? 0)
      deduped[existingIdx] = {
        ...prevTab,
        title: takeIncomingMeta ? tab.title : prevTab.title,
        icon: takeIncomingMeta ? tab.icon : prevTab.icon,
        path:
          key === homeKey && (prevTab.isPinned || tab.isPinned)
            ? homeTab.path
            : takeIncomingMeta
              ? tab.path
              : prevTab.path,
        isPinned: Boolean(prevTab.isPinned || tab.isPinned),
        closable: prevTab.isPinned || tab.isPinned ? false : prevTab.closable,
        updatedAt: Math.max(prevTab.updatedAt ?? 0, tab.updatedAt ?? 0)
      }
    }
  }

  return deduped.length > 0 ? deduped : [homeTab]
}

function resolveModuleFromPath(pathname: string): 'crm' | 'hrms' | 'accounts' {
  if (pathname.startsWith('/hrms') || pathname.startsWith('/hr/') || pathname.startsWith('/org/hr')) {
    return 'hrms'
  }
  if (pathname.startsWith('/accounts')) {
    return 'accounts'
  }
  return 'crm'
}

function resolveRouteInfo(path: string): { title: string; icon: string } {
  const { pathname: normalizedPath, searchParams } = parseRoutePath(path)

  const adminPage = adminPageInfo(normalizedPath)
  if (adminPage) return adminPage

  const reportPage = findReportPage(normalizedPath)
  if (reportPage) return { title: reportPage.label, icon: reportPage.icon }

  // CRM Routes
  if (normalizedPath === '/dashboard') return { title: 'Dashboard', icon: 'fas fa-chart-pie' }
  if (normalizedPath.startsWith('/deals') || normalizedPath.startsWith('/crm/deals')) return { title: 'Deals', icon: 'fas fa-handshake' }
  if (normalizedPath.startsWith('/leads') || normalizedPath.startsWith('/crm/leads')) {
    if (normalizedPath.includes('/profile/')) return { title: 'Lead Profile', icon: 'fas fa-user' }
    return { title: 'Leads', icon: 'fas fa-users' }
  }
  if (normalizedPath.startsWith('/activities') || normalizedPath.startsWith('/crm/activities')) return { title: 'Activities', icon: 'fas fa-tasks' }
  if (normalizedPath.startsWith('/calls') || normalizedPath.startsWith('/callerdesk') || normalizedPath.startsWith('/crm/calls')) return { title: 'CallerDesk', icon: 'fas fa-phone-alt' }
  if (normalizedPath.startsWith('/call-history')) return { title: 'Call History', icon: 'fas fa-history' }
  if (normalizedPath.startsWith('/reports') || normalizedPath.startsWith('/crm/reports')) return { title: 'Reports', icon: 'fas fa-chart-line' }
  if (normalizedPath.startsWith('/inventory')) return { title: 'Inventory', icon: 'fas fa-warehouse' }
  if (normalizedPath.startsWith('/settings') || normalizedPath.startsWith('/crm/settings')) return { title: 'Settings', icon: 'fas fa-cog' }

  // HRMS Routes
  if (normalizedPath === '/hrms') return { title: 'HRMS Dashboard', icon: 'fas fa-chart-pie' }
  if (normalizedPath.startsWith('/hrms/employees')) {
    if (normalizedPath.match(/\/hrms\/employees\/.+/)) return { title: 'Employee Profile', icon: 'fas fa-user-tie' }
    return { title: 'Employees', icon: 'fas fa-users' }
  }
  if (normalizedPath.startsWith('/hrms/attendance/manual')) return { title: 'Manual Attendance', icon: 'fas fa-edit' }
  if (normalizedPath.startsWith('/hrms/attendance/today') || normalizedPath.startsWith('/hrms/today-attendance')) return { title: 'Attendance Summary', icon: 'fas fa-calendar-check' }
  if (normalizedPath.startsWith('/hrms/attendance/employee/')) return { title: 'Attendance Detail', icon: 'fas fa-user-clock' }
  if (normalizedPath.startsWith('/hrms/attendance')) return { title: 'Attendance', icon: 'fas fa-calendar-check' }
  if (normalizedPath.startsWith('/hrms/shifts')) return { title: 'Working Schedules', icon: 'fas fa-business-time' }
  if (normalizedPath === '/hr/leaves') return { title: 'HR Leaves', icon: 'fas fa-calendar-check' }
  if (normalizedPath === '/hrms/leaves' || normalizedPath === '/hrms/leaves/team') {
    const legacyTab = searchParams.get('tab')
    if (legacyTab === 'balance') return { title: 'Leave Balance', icon: 'fas fa-chart-pie' }
    if (legacyTab === 'calendar' || (normalizedPath === '/hrms/leaves' && legacyTab === 'todayLeaves')) {
      return { title: 'Leave Calendar', icon: 'fas fa-calendar-alt' }
    }
    if (legacyTab === 'types') return { title: 'Leave Types', icon: 'fas fa-sliders-h' }
    if (normalizedPath === '/hrms/leaves' && searchParams.get('mode') === 'control') {
      return { title: 'Leave Control', icon: 'fas fa-clipboard-check' }
    }
  }
  if (normalizedPath === '/hrms/leaves/apply') return { title: 'Apply Leave', icon: 'fas fa-paper-plane' }
  if (normalizedPath === '/hrms/leaves/balance') return { title: 'Leave Balance', icon: 'fas fa-chart-pie' }
  if (normalizedPath === '/hrms/leaves/team' || normalizedPath === '/hrms/leaves/approvals' || normalizedPath === '/hr/leaves') {
    return { title: 'Team Requests', icon: 'fas fa-users-cog' }
  }
  if (normalizedPath === '/hrms/leaves/calendar') return { title: 'Leave Calendar', icon: 'fas fa-calendar-alt' }
  if (normalizedPath === '/hrms/leaves/holidays') return { title: 'Holidays', icon: 'fas fa-umbrella-beach' }
  if (normalizedPath === '/hrms/leaves/types' || normalizedPath === '/hrms/leaves/policy') {
    return { title: 'Leave Types', icon: 'fas fa-sliders-h' }
  }
  if (normalizedPath.startsWith('/hrms/leaves')) return { title: 'Leave Requests', icon: 'fas fa-calendar-minus' }
  if (normalizedPath.startsWith('/hrms/tasks')) return { title: 'Tasks', icon: 'fas fa-list-check' }
  if (normalizedPath.startsWith('/hrms/team-performance')) return { title: 'Team Performance', icon: 'fas fa-users-cog' }
  if (normalizedPath.startsWith('/hrms/appraisal')) return { title: 'Appraisal Center', icon: 'fas fa-award' }
  if (normalizedPath.startsWith('/hrms/performance')) return { title: 'Performance', icon: 'fas fa-chart-line' }
  if (normalizedPath.startsWith('/hrms/recruitment') || normalizedPath.startsWith('/hrms/job-applications')) return { title: 'Recruitment', icon: 'fas fa-briefcase' }
  if (normalizedPath.startsWith('/hrms/documents')) return { title: 'Documents', icon: 'fas fa-folder-open' }
  if (normalizedPath === '/hrms/payroll' || normalizedPath === '/hrms/payroll/dashboard') {
    return { title: 'Payroll Dashboard', icon: 'fas fa-chart-pie' }
  }
  if (normalizedPath.startsWith('/hrms/payroll/monthly-run')) {
    return { title: 'Monthly Run', icon: 'fas fa-play-circle' }
  }
  if (normalizedPath.startsWith('/hrms/payroll/employee-salary')) {
    return { title: 'Employee Salary', icon: 'fas fa-user-check' }
  }
  if (normalizedPath.startsWith('/hrms/payroll/payslips')) {
    return { title: 'Payslips', icon: 'fas fa-file-invoice-dollar' }
  }
  if (normalizedPath.startsWith('/hrms/payroll/form-16')) {
    return { title: 'Form 16', icon: 'fas fa-file-invoice' }
  }
  if (normalizedPath.startsWith('/hrms/payroll/reports')) {
    return { title: 'Payroll Reports', icon: 'fas fa-chart-line' }
  }
  if (normalizedPath.startsWith('/hrms/payroll/masters/salary-setup')) {
    return { title: 'Salary Setup', icon: 'fas fa-layer-group' }
  }
  if (normalizedPath.startsWith('/hrms/payroll/masters/settings')) {
    return { title: 'Payroll Settings', icon: 'fas fa-cog' }
  }
  if (normalizedPath.startsWith('/hrms/payroll')) return { title: 'Payroll', icon: 'fas fa-calculator' }
  if (normalizedPath.startsWith('/hrms/my-salary')) return { title: 'My Salary', icon: 'fas fa-wallet' }
  if (normalizedPath.startsWith('/hrms/department')) return { title: 'Departments', icon: 'fas fa-building' }
  if (normalizedPath.startsWith('/hr/notices')) return { title: 'Notices', icon: 'fas fa-bullhorn' }

  // Portal Setup Routes
  if (normalizedPath === '/hrms/portal/general') return { title: 'General & Branding', icon: 'fas fa-paint-roller' }
  if (normalizedPath === '/hrms/portal/modules') return { title: 'Modules & Access', icon: 'fas fa-toggle-on' }
  if (normalizedPath === '/hrms/portal/workflows') return { title: 'Profile & Approvals', icon: 'fas fa-user-shield' }
  if (normalizedPath === '/hrms/portal/announcements') return { title: 'Announcements & Policies', icon: 'fas fa-bullhorn' }
  if (normalizedPath === '/hrms/portal/helpdesk') return { title: 'Helpdesk & Notifications', icon: 'fas fa-headset' }
  if (normalizedPath === '/hrms/portal/dashboard' || normalizedPath === '/hrms/portal/widgets') return { title: 'Dashboard & Calendar', icon: 'fas fa-table-cells-large' }
  if (normalizedPath === '/hrms/portal/audit') return { title: 'Portal Audit Logs', icon: 'fas fa-history' }
  if (normalizedPath.startsWith('/hrms/portal')) return { title: 'Employee Portal Setup', icon: 'fas fa-sliders-h' }

  if (normalizedPath === '/hrms/tutorials') return { title: 'Tutorials', icon: 'fas fa-circle-play' }

  // Self Service Routes
  if (normalizedPath === '/hrms/me') return { title: 'Portal Home', icon: 'fas fa-home' }
  if (normalizedPath === '/hrms/me/profile') return { title: 'My Profile', icon: 'fas fa-user-circle' }
  if (normalizedPath === '/hrms/me/attendance') return { title: 'My Attendance', icon: 'fas fa-calendar-check' }
  if (normalizedPath === '/hrms/me/leaves') return { title: 'My Leaves', icon: 'fas fa-calendar-times' }
  if (normalizedPath === '/hrms/me/documents') return { title: 'My Documents', icon: 'fas fa-folder-open' }
  if (normalizedPath === '/hrms/me/requests') return { title: 'My Requests', icon: 'fas fa-list-check' }
  if (normalizedPath === '/hrms/me/helpdesk') return { title: 'Helpdesk Support', icon: 'fas fa-headset' }
  if (normalizedPath === '/hrms/me/directory') return { title: 'Company Directory', icon: 'fas fa-users-rectangle' }
  if (normalizedPath === '/hrms/me/policies') return { title: 'Policies & Handbook', icon: 'fas fa-book-bookmark' }
  if (normalizedPath === '/hrms/me/settings') return { title: 'Preferences', icon: 'fas fa-sliders-h' }
if (normalizedPath === '/hrms/me/pay') return { title: 'My Pay & Loans', icon: 'fas fa-wallet' }
if (normalizedPath === '/hrms/me/resignation') return { title: 'Resignation & Exit', icon: 'fas fa-door-open' }
if (normalizedPath === '/hrms/me/team') return { title: 'My Team', icon: 'fas fa-users' }
if (normalizedPath === '/hrms/me/approvals') return { title: 'Approvals Inbox', icon: 'fas fa-inbox' }
if (normalizedPath === '/hrms/me/assets') return { title: 'My Assets', icon: 'fas fa-laptop' }

  // HRMS Asset Management Routes
  if (normalizedPath === '/hrms/assets') return { title: 'Assets Dashboard', icon: 'fas fa-laptop' }
  if (normalizedPath === '/hrms/assets/list') return { title: 'All Assets', icon: 'fas fa-laptop' }
  if (normalizedPath === '/hrms/assets/assignments') return { title: 'Assignments & Returns', icon: 'fas fa-right-left' }
  if (normalizedPath === '/hrms/assets/requests') return { title: 'Asset Requests', icon: 'fas fa-inbox' }
  if (normalizedPath === '/hrms/assets/maintenance') return { title: 'Maintenance & Warranty', icon: 'fas fa-screwdriver-wrench' }
  if (normalizedPath === '/hrms/assets/audits') return { title: 'Audits & Verification', icon: 'fas fa-clipboard-check' }
  if (normalizedPath === '/hrms/assets/reports') return { title: 'Asset Reports', icon: 'fas fa-file-export' }
  if (normalizedPath === '/hrms/assets/setup') return { title: 'Assets Setup', icon: 'fas fa-sliders-h' }
  if (normalizedPath.startsWith('/hrms/assets/')) return { title: 'Asset Details', icon: 'fas fa-laptop' }

  // Hospital Routes (friendly tab names instead of raw UUIDs)
  if (normalizedPath === '/hospital' || normalizedPath === '/hospital/dashboard') return { title: 'Hospital Dashboard', icon: 'fas fa-hospital' }
  if (normalizedPath === '/hospital/patients') return { title: 'Patients', icon: 'fas fa-hospital-user' }
  if (normalizedPath.startsWith('/hospital/patients/')) return { title: 'Patient Record', icon: 'fas fa-hospital-user' }
  if (normalizedPath === '/hospital/doctors') return { title: 'Doctors', icon: 'fas fa-user-doctor' }
  if (normalizedPath.startsWith('/hospital/doctors/')) return { title: 'Doctor Profile', icon: 'fas fa-user-doctor' }
  if (normalizedPath === '/hospital/departments') return { title: 'Departments', icon: 'fas fa-building' }
  if (normalizedPath === '/hospital/appointments/today') return { title: "Today's Queue", icon: 'fas fa-list-check' }
  if (normalizedPath === '/hospital/appointments/calendar') return { title: 'Appointment Calendar', icon: 'fas fa-calendar-days' }
  if (normalizedPath === '/hospital/appointments') return { title: 'Appointments', icon: 'fas fa-calendar-check' }
  if (normalizedPath === '/hospital/prescriptions/follow-ups') return { title: 'Follow-ups', icon: 'fas fa-calendar-plus' }
  if (normalizedPath === '/hospital/prescriptions') return { title: 'Prescriptions', icon: 'fas fa-file-prescription' }
  if (normalizedPath.startsWith('/hospital/prescriptions/')) return { title: 'Prescription Detail', icon: 'fas fa-file-prescription' }
  if (normalizedPath === '/hospital/pharmacy/pos') return { title: 'Billing Counter', icon: 'fas fa-cash-register' }
  if (normalizedPath === '/hospital/pharmacy/dispense') return { title: 'Dispense Medicine', icon: 'fas fa-prescription-bottle-medical' }
  if (normalizedPath === '/hospital/pharmacy/movements') return { title: 'Stock Movements', icon: 'fas fa-right-left' }
  if (normalizedPath === '/hospital/pharmacy/low-stock') return { title: 'Low Stock', icon: 'fas fa-triangle-exclamation' }
  if (normalizedPath === '/hospital/pharmacy/expiring') return { title: 'Expiring Stock', icon: 'fas fa-clock' }
  if (normalizedPath === '/hospital/pharmacy/inventory' || normalizedPath === '/hospital/pharmacy') return { title: 'Pharmacy Inventory', icon: 'fas fa-pills' }
  if (normalizedPath.startsWith('/hospital/pharmacy/inventory/')) return { title: 'Inventory Item', icon: 'fas fa-pills' }
  if (normalizedPath === '/hospital/billing/invoices') return { title: 'Invoices', icon: 'fas fa-file-invoice-dollar' }
  if (normalizedPath.startsWith('/hospital/billing/invoices/')) return { title: 'Invoice Detail', icon: 'fas fa-file-invoice-dollar' }
  if (normalizedPath === '/hospital/billing/reports') return { title: 'Sales Reports', icon: 'fas fa-chart-column' }
  if (normalizedPath === '/hospital/pharmacy/purchases') return { title: 'Purchase Bills', icon: 'fas fa-truck-ramp-box' }
  if (normalizedPath === '/hospital/pharmacy/suppliers') return { title: 'Suppliers', icon: 'fas fa-truck' }
  if (normalizedPath === '/hospital/pharmacy/drug-register') return { title: 'Drug Register', icon: 'fas fa-book-medical' }
  if (normalizedPath === '/hospital/billing/outstanding') return { title: 'Outstanding Dues', icon: 'fas fa-hand-holding-dollar' }
  if (normalizedPath === '/hospital/billing/revenue') return { title: 'Revenue Summary', icon: 'fas fa-chart-line' }
  if (normalizedPath.startsWith('/hospital/lab')) return { title: 'Laboratory', icon: 'fas fa-flask' }
  if (normalizedPath.startsWith('/hospital/ipd')) return { title: 'IPD & Wards', icon: 'fas fa-bed-pulse' }
  if (normalizedPath.startsWith('/hospital/staff')) return { title: 'Staff Logins', icon: 'fas fa-user-shield' }
  if (normalizedPath === '/hospital/tutorials') return { title: 'Tutorials', icon: 'fas fa-circle-play' }
  if (normalizedPath.startsWith('/hospital')) return { title: 'Hospital', icon: 'fas fa-hospital' }

  // Factory tabs take the name and icon of the sidebar entry.
  const factoryPage = findFactoryPage(normalizedPath)
  if (factoryPage) return { title: factoryPage.label, icon: factoryPage.icon }

  if (normalizedPath === '/whatsapp') return { title: 'WhatsApp', icon: 'fab fa-whatsapp text-emerald-500' }

  // Accounts Routes
  if (normalizedPath.startsWith('/accounts')) return { title: 'Accounts', icon: 'fas fa-file-invoice-dollar' }

  // Fallback: format path segment
  const segment = normalizedPath.split('/').filter(Boolean).pop() || 'Workspace'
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
            initial[mod] = dedupeModuleTabs(parsed, getDefaultHomeTab(mod))
          }
        }
      })
    } catch (e) {
      console.warn('Failed to load tabs from sessionStorage:', e)
    }
    return initial
  })

  // Current active tabs for the visible module (deduped by canonical route key)
  const currentTabs = useMemo(() => {
    const homeTab = getDefaultHomeTab(currentModule)
    return dedupeModuleTabs(tabsByModule[currentModule] || [homeTab], homeTab)
  }, [tabsByModule, currentModule])

  // Derive activeTabId deterministically from current location and currentTabs
  const activeTabId = useMemo(() => {
    const fullPath = location.pathname + location.search
    const routeKey = getTabRouteKey(fullPath)
    const homeTab = getDefaultHomeTab(currentModule)
    const homeKey = getTabRouteKey(homeTab.path)

    const matched = currentTabs.find(t => getTabRouteKey(t.path) === routeKey)
    if (matched) return matched.id

    if (routeKey === homeKey) {
      return (currentTabs.find(t => t.isPinned) || homeTab).id
    }

    return ''
  }, [currentTabs, currentModule, location.pathname, location.search])

  // Sync to sessionStorage whenever tabs change
  useEffect(() => {
    try {
      ;(['crm', 'hrms', 'accounts'] as const).forEach(mod => {
        const list = tabsByModule[mod]
        if (list && list.length > 0) {
          sessionStorage.setItem(`workspace_tabs_${mod}`, JSON.stringify(list))
        }
      })
    } catch {
      // ignore sessionStorage errors
    }
  }, [tabsByModule])

  // Synchronize tabs with location changes
  useEffect(() => {
    const fullPath = location.pathname + location.search
    const routeKey = getTabRouteKey(fullPath)
    const mod = resolveModuleFromPath(location.pathname)
    const homeTab = getDefaultHomeTab(mod)
    const homeKey = getTabRouteKey(homeTab.path)

    setTabsByModule(prev => {
      const moduleTabs = dedupeModuleTabs(prev[mod] || [homeTab], homeTab)
      const matchedIndex = moduleTabs.findIndex(t => getTabRouteKey(t.path) === routeKey)

      if (matchedIndex !== -1) {
        const currentTab = moduleTabs[matchedIndex]
        const nextPath =
          currentTab.isPinned && routeKey === homeKey
            ? homeTab.path
            : fullPath
        const nextTabs = moduleTabs.map((t, idx) =>
          idx === matchedIndex
            ? normalizeTabMeta({ ...t, path: nextPath, updatedAt: Date.now() })
            : t
        )
        return {
          ...prev,
          [mod]: nextTabs
        }
      }

      // Check if it's the home dashboard path
      if (routeKey === homeKey) {
        const pinnedIndex = moduleTabs.findIndex(t => t.isPinned)
        if (pinnedIndex !== -1) {
          return {
            ...prev,
            [mod]: moduleTabs.map((t, idx) =>
              idx === pinnedIndex ? { ...t, updatedAt: Date.now() } : t
            )
          }
        }
        return {
          ...prev,
          [mod]: [{ ...homeTab, updatedAt: Date.now() }, ...moduleTabs]
        }
      }

      // Create a new tab
      const { title, icon } = resolveRouteInfo(fullPath)
      const newTabId = `tab-${mod}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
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

      const updatedList = [...moduleTabs, newTab]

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

      return {
        ...prev,
        [mod]: updatedList
      }
    })
  }, [location.pathname, location.search])

  const switchTab = useCallback((id: string) => {
    const tab = currentTabs.find(t => t.id === id)
    if (!tab) return
    const currentFullPath = location.pathname + location.search
    if (tab.path !== currentFullPath) {
      navigate(tab.path)
    }
  }, [currentTabs, location.pathname, location.search, navigate])

  const openTab = useCallback((tabInput: Partial<WorkspaceTab> & { path: string }) => {
    const mod = tabInput.module || resolveModuleFromPath(tabInput.path)
    const homeTab = getDefaultHomeTab(mod)
    const routeKey = getTabRouteKey(tabInput.path)
    const { title, icon } = resolveRouteInfo(tabInput.path)
    const tabId = tabInput.id || `tab-${mod}-${Date.now()}`

    setTabsByModule(prev => {
      const moduleTabs = dedupeModuleTabs(prev[mod] || [homeTab], homeTab)
      const existingIndex = moduleTabs.findIndex(t => getTabRouteKey(t.path) === routeKey)
      if (existingIndex !== -1) {
        return {
          ...prev,
          [mod]: moduleTabs.map((t, idx) =>
            idx === existingIndex
              ? normalizeTabMeta({ ...t, path: tabInput.path, updatedAt: Date.now() })
              : t
          )
        }
      }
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
      return {
        ...prev,
        [mod]: [...moduleTabs, newTab]
      }
    })

    if (tabInput.path !== location.pathname + location.search) {
      navigate(tabInput.path)
    }
  }, [location.pathname, location.search, navigate])

  const closeTab = useCallback((id: string) => {
    const indexToClose = currentTabs.findIndex(t => t.id === id)
    if (indexToClose === -1) return

    const tabToClose = currentTabs[indexToClose]
    if (tabToClose.isPinned) return // Cannot close pinned tab

    const nextTabs = currentTabs.filter(t => t.id !== id)
    const nextActive =
      id === activeTabId
        ? (nextTabs[indexToClose - 1] || nextTabs[indexToClose] || nextTabs[0])
        : undefined

    setTabsByModule(prev => ({
      ...prev,
      [currentModule]: (prev[currentModule] || []).filter(t => t.id !== id)
    }))

    if (nextActive) {
      navigate(nextActive.path)
    }
  }, [currentTabs, currentModule, activeTabId, navigate])

  const closeOtherTabs = useCallback((id: string) => {
    const target = currentTabs.find(t => t.id === id)
    if (!target) return

    setTabsByModule(prev => {
      const moduleTabs = prev[currentModule] || []
      const preserved = moduleTabs.filter(t => t.isPinned || t.id === id)
      return {
        ...prev,
        [currentModule]: preserved
      }
    })

    if (target.path !== location.pathname + location.search) {
      navigate(target.path)
    }
  }, [currentTabs, currentModule, location.pathname, location.search, navigate])

  const closeRightTabs = useCallback((id: string) => {
    const targetIndex = currentTabs.findIndex(t => t.id === id)
    if (targetIndex === -1) return

    const preservedPreview = currentTabs.filter((t, idx) => t.isPinned || idx <= targetIndex)
    const target = currentTabs[targetIndex]
    const activeStillExists = preservedPreview.some(t => t.id === activeTabId)

    setTabsByModule(prev => {
      const moduleTabs = prev[currentModule] || []
      const preserved = moduleTabs.filter((t, idx) => t.isPinned || idx <= targetIndex)
      return {
        ...prev,
        [currentModule]: preserved
      }
    })

    if (!activeStillExists && target && target.path !== location.pathname + location.search) {
      navigate(target.path)
    }
  }, [currentTabs, currentModule, activeTabId, location.pathname, location.search, navigate])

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

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspaceTabs() {
  const context = useContext(TabsContext)
  if (!context) {
    throw new Error('useWorkspaceTabs must be used within a TabsProvider')
  }
  return context
}

