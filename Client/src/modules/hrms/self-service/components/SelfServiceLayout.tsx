import React, { useMemo } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { PageHeader } from '@shared/components/ui/PageHeader'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'

export function SelfServiceLayout({ children }: { children?: React.ReactNode }) {
  const location = useLocation()
  const { data: profile } = useProfile()
  const { data: portalSettings } = usePortalSettings()

  const tabs = useMemo(() => {
    const modulesAccess = portalSettings?.modules_access
    const userRole = profile?.role || 'user'
    const roleModules = modulesAccess?.role_matrix?.[userRole] || [
      'attendance',
      'leaves',
      'documents',
      'helpdesk',
      'directory',
    ]

    const allTabs = [
      { id: 'home', label: 'Home', path: '/hrms/me', icon: 'fa-house' },
      { id: 'profile', label: 'My Profile', path: '/hrms/me/profile', icon: 'fa-user' },
      {
        id: 'attendance',
        label: 'My Attendance',
        path: '/hrms/me/attendance',
        icon: 'fa-clock',
        visible: (modulesAccess?.attendance ?? true) && roleModules.includes('attendance'),
      },
      {
        id: 'leaves',
        label: 'My Leaves',
        path: '/hrms/me/leaves',
        icon: 'fa-calendar-days',
        visible: (modulesAccess?.leaves ?? true) && roleModules.includes('leaves'),
      },
      {
        id: 'documents',
        label: 'My Documents',
        path: '/hrms/me/documents',
        icon: 'fa-folder-open',
        visible: (modulesAccess?.documents ?? true) && roleModules.includes('documents'),
      },
      { id: 'requests', label: 'My Requests', path: '/hrms/me/requests', icon: 'fa-list-check' },
      {
        id: 'helpdesk',
        label: 'Helpdesk',
        path: '/hrms/me/helpdesk',
        icon: 'fa-headset',
        visible: (modulesAccess?.helpdesk ?? true) && roleModules.includes('helpdesk'),
      },
      {
        id: 'directory',
        label: 'Directory',
        path: '/hrms/me/directory',
        icon: 'fa-users',
        visible: (modulesAccess?.directory ?? true) && roleModules.includes('directory'),
      },
      { id: 'policies', label: 'Policies', path: '/hrms/me/policies', icon: 'fa-file-shield' },
      { id: 'settings', label: 'Settings', path: '/hrms/me/settings', icon: 'fa-gear' },
    ]

    return allTabs.filter(t => t.visible !== false)
  }, [portalSettings?.modules_access, profile?.role])

  const activeTab = tabs.find(t => location.pathname === t.path || (t.path !== '/hrms/me' && location.pathname.startsWith(t.path))) || tabs[0]
  const portalName = portalSettings?.general_branding?.portal_name || 'Employee Self-Service'

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-12">
      <PageHeader
        title={portalName}
        subtitle={`Welcome back, ${profile?.name || 'Employee'}. View your attendance, submit requests, and manage personal records.`}
        icon="fa-solid fa-id-card-clip"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: activeTab.label },
        ]}
      />

      {/* Horizontally scrollable tab bar on mobile */}
      <div className="border-b border-neutral-200/80 -mx-3 px-3 sm:mx-0 sm:px-0">
        <nav
          className="flex space-x-1 sm:space-x-2 overflow-x-auto no-scrollbar py-1"
          aria-label="Self Service Tabs"
        >
          {tabs.map((tab) => {
            const isExact = tab.path === '/hrms/me'
            const isActive = isExact
              ? location.pathname === '/hrms/me'
              : location.pathname.startsWith(tab.path)

            return (
              <NavLink
                key={tab.id}
                to={tab.path}
                className={`inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg shrink-0 transition-all min-h-[40px] cursor-pointer ${
                  isActive
                    ? 'bg-primary text-white shadow-2xs font-bold'
                    : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
                }`}
              >
                <i className={`fa-solid ${tab.icon} text-xs ${isActive ? 'text-white' : 'text-neutral-400'}`} aria-hidden />
                <span>{tab.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      <div className="mt-4">
        {children || <Outlet />}
      </div>
    </div>
  )
}

export default SelfServiceLayout
