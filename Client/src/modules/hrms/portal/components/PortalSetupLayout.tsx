import React from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { PageHeader } from '@shared/components/ui/PageHeader'

const PORTAL_TABS = [
  { id: 'general', label: 'General & Branding', path: '/hrms/portal/general', icon: 'fa-palette' },
  { id: 'modules', label: 'Modules & Access', path: '/hrms/portal/modules', icon: 'fa-shield-halved' },
  { id: 'workflows', label: 'Profile Workflows', path: '/hrms/portal/workflows', icon: 'fa-user-pen' },
  { id: 'announcements', label: 'Announcements & Policies', path: '/hrms/portal/announcements', icon: 'fa-bullhorn' },
  { id: 'helpdesk', label: 'Helpdesk & Alerts', path: '/hrms/portal/helpdesk', icon: 'fa-headset' },
  { id: 'widgets', label: 'Dashboard & Calendar', path: '/hrms/portal/widgets', icon: 'fa-table-cells-large' },
  { id: 'audit', label: 'Audit Log', path: '/hrms/portal/audit', icon: 'fa-clock-rotate-left' },
] as const

export function PortalSetupLayout({ children }: { children?: React.ReactNode }) {
  const location = useLocation()
  const currentTab = PORTAL_TABS.find(t => location.pathname.startsWith(t.path)) || PORTAL_TABS[0]

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-10">
      <PageHeader
        title="Employee Portal Setup"
        subtitle="Configure branding, self-service tabs, approval chains, announcements, and helpdesk SLA for your organization."
        icon="fa-solid fa-sliders"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Portal Setup', href: '/hrms/portal/general' },
          { label: currentTab.label },
        ]}
      />

      {/* Responsive Horizontal Tab Bar (Scrollable on mobile) */}
      <div className="border-b border-neutral-200/80 -mx-3 px-3 sm:mx-0 sm:px-0">
        <nav
          className="flex space-x-1 sm:space-x-2 overflow-x-auto no-scrollbar py-1"
          aria-label="Portal Setup Tabs"
        >
          {PORTAL_TABS.map((tab) => {
            const isActive = location.pathname.startsWith(tab.path)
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

      {/* Main Tab Content */}
      <div className="mt-4">
        {children || <Outlet />}
      </div>
    </div>
  )
}

export default PortalSetupLayout
