import { NavLink } from 'react-router-dom'
import { useState, type MouseEvent } from 'react'
import { usePermissions } from './permissions-context'
import type { OrganizationPermission } from '../../types/user'
import {
  Banknote,
  Trophy,
  Settings,
  ChevronDown,
  ChevronRight,
  CalendarCheck,
  FileText,
  ShieldCheck,
  UserPlus,
  Plug,
  Mic,
  List,
  Edit,
  CalendarDays,
  FolderOpen,
  MessageSquare,
  UserMinus,
  Fingerprint,
  RotateCcw,
  Contact,
  Megaphone
} from 'lucide-react'

type DisabledAttemptHandler = () => void

function NavItem({
  to,
  icon,
  label,
  onClick,
  collapsed,
  end,
  disabled = false,
  onDisabledAttempt
}: {
  to: string
  icon: React.ReactNode
  label: string
  onClick?: () => void
  collapsed?: boolean
  end?: boolean
  disabled?: boolean
  onDisabledAttempt?: DisabledAttemptHandler
}) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      event.preventDefault()
      event.stopPropagation()
      onDisabledAttempt?.()
      return
    }
    onClick?.()
  }

  return (
    <NavLink
      to={to}
      end={end}
      onClick={handleClick}
      tabIndex={disabled ? -1 : undefined}
      className={({ isActive }) =>
        `flex items-center ${collapsed ? 'h-12 justify-center px-0' : 'px-4'} ${collapsed ? 'gap-0' : 'gap-3'} rounded-xl border py-3 text-sm transition-all duration-200 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${isActive
          ? 'border-primary/35 bg-primary/10 text-primary shadow-sm'
          : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 hover:border-primary/35 hover:text-primary'
        }`
      }
      title={label}
      aria-disabled={disabled}
    >
      <span className={`text-lg transition-colors duration-200 [&>svg]:stroke-[2.4] ${collapsed ? 'text-primary' : 'text-neutral-500 group-hover:text-primary'}`} aria-hidden>{icon}</span>
      {!collapsed && <span className="font-medium">{label}</span>}
    </NavLink>
  )
}

function SectionHeader({
  title,
  icon,
  isOpen,
  onClick,
  collapsed,
  disabled = false,
  onDisabledAttempt
}: {
  title: string
  icon: React.ReactNode
  isOpen: boolean
  onClick: () => void
  collapsed: boolean
  disabled?: boolean
  onDisabledAttempt?: DisabledAttemptHandler
}) {
  const handleClick = () => {
    if (disabled) {
      onDisabledAttempt?.()
      return
    }
    onClick()
  }

  return (
    <button
      type="button"
      className={`flex w-full items-center ${collapsed ? 'justify-center h-12' : 'justify-between'} rounded-xl border border-neutral-200 bg-white ${collapsed ? 'px-0' : 'px-4'} py-3 text-left text-sm text-neutral-700 shadow-sm transition-all duration-200 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-neutral-50 hover:border-primary/35'} focus:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
      onClick={handleClick}
      aria-expanded={isOpen}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : undefined}
      title={title}
    >
      <span className={`flex items-center ${collapsed ? 'justify-center' : ''} ${collapsed ? 'gap-0' : 'gap-3'}`}>
        <span className="text-neutral-500 text-lg [&>svg]:stroke-[2.4]" aria-hidden>{icon}</span>
        {!collapsed && <span className="font-medium">{title}</span>}
      </span>
      {!collapsed && (
        <span className="text-neutral-500" aria-hidden>
          {isOpen ? <ChevronDown className="w-4 h-4 transition-transform duration-200" /> : <ChevronRight className="w-4 h-4 transition-transform duration-200" />}
        </span>
      )}
    </button>
  )
}

type CrmRole = 'administrator' | 'organization' | 'hr' | 'manager' | 'agent' | 'other'

function roleIs(role: string | null | undefined, expected: CrmRole): boolean {
  return role === expected
}

function roleIn(role: string | null | undefined, roles?: readonly CrmRole[]): boolean {
  if (!roles || roles.length === 0) return true
  return role ? roles.includes(role as CrmRole) : false
}

type NavActionItem = {
  type: 'item'
  key: string
  to: string
  icon: React.ReactNode
  label: string
  end?: boolean
  roles?: readonly CrmRole[]
  anyPermissions?: readonly OrganizationPermission[]
  when?: (ctx: { role: CrmRole | null; isAdministrator: boolean }) => boolean
}

type NavActionSection = {
  type: 'section'
  key: string
  title: string
  icon: React.ReactNode
  isOpen: boolean
  setOpen: (next: boolean) => void
  roles?: readonly CrmRole[]
  anyPermissions?: readonly OrganizationPermission[]
  when?: (ctx: { role: CrmRole | null; isAdministrator: boolean }) => boolean
  children: readonly NavActionItem[]
}

export default function HRMSSidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const { user: profile, hasPermission, isLoading } = usePermissions()
  const [attendanceOpen, setAttendanceOpen] = useState(false)
  const [integrationsOpen, setIntegrationsOpen] = useState(false)
  const [hrAdminOpen, setHrAdminOpen] = useState(false)
  const [hrWorkforceOpen, setHrWorkforceOpen] = useState(false)
  const [boardingOpen, setBoardingOpen] = useState(false)
  const [documentsOpen, setDocumentsOpen] = useState(false)

  const role = (profile?.role ?? null) as CrmRole | null
  const isAdministrator = roleIs(role, 'administrator')
  const isOrganization = roleIs(role, 'organization')
  const isHr = roleIs(role, 'hr')
  const isManager = roleIs(role, 'manager')
  const isAgent = roleIs(role, 'agent')
  const isOther = roleIs(role, 'other')

  const allowAnyPermission = (permissions?: readonly OrganizationPermission[]): boolean => {
    if (!permissions || permissions.length === 0) return true
    if (isAdministrator) return true
    return permissions.some((p) => hasPermission(p))
  }

  const ctxForWhen = { role, isAdministrator } as const

  const navEntries: readonly (NavActionItem | NavActionSection)[] = [
    {
      type: 'item',
      key: 'hrms-dashboard',
      to: '/hrms',
      icon: <img src="/hrms-asset.png" className="w-5 h-5 object-contain" />,
      label: 'Dashboard',
      end: true
    },
    {
      type: 'item',
      key: 'trainer-recording',
      to: '/hrms/recordings',
      icon: <Mic className="w-5 h-5" />,
      label: 'Recording',
      roles: ['other'],
      when: () => Boolean(profile?.profile_type === 'trainer')
    },
    {
      type: 'item',
      key: 'employees',
      to: '/hrms/employees',
      icon: <img src="/users.png" className="w-5 h-5 object-contain" />,
      label: 'Employees',
      roles: ['administrator', 'organization'],
      anyPermissions: ['view_employees', 'create_employees', 'edit_employees']
    },
    {
      type: 'section',
      key: 'attendance-section',
      title: 'Attendance',
      icon: <CalendarCheck className="w-5 h-5" />,
      isOpen: attendanceOpen,
      setOpen: setAttendanceOpen,
      roles: ['organization', 'hr'],
      when: ({ isAdministrator }) => isAdministrator || isHr || (isOrganization && hasPermission('manage_attendance')),
      children: [
        {
          type: 'item',
          key: 'attendance-records',
          to: isHr ? '/hr/attendance' : '/hrms/attendance',
          icon: <List className="w-4 h-4" />,
          label: 'Attendance Records',
          roles: ['organization', 'hr']
        },
        {
          type: 'item',
          key: 'attendance-manual',
          to: '/hrms/attendance/manual',
          icon: <Edit className="w-4 h-4" />,
          label: 'Manual Attendance',
          roles: ['hr'],
          anyPermissions: ['manage_attendance']
        }
      ]
    },
    {
      type: 'item',
      key: 'attendance-link',
      to: '/hrms/attendance',
      icon: <CalendarCheck className="w-5 h-5" />,
      label: 'Attendance',
      roles: ['administrator', 'manager', 'agent'],
      when: () => true
    },
    {
      type: 'item',
      key: 'leaves',
      to: '/hrms/leaves',
      icon: <CalendarDays className="w-5 h-5" />,
      label: 'Leaves',
      roles: ['administrator', 'organization', 'hr', 'manager', 'agent'],
      when: () => {
        if (isHr || isManager || isAgent || isAdministrator) return true
        return hasPermission('approve_leaves')
      }
    },
    {
      type: 'item',
      key: 'performance',
      to: '/hrms/performance',
      icon: <Trophy className="w-5 h-5" />,
      label: 'Performance',
      roles: ['administrator', 'organization', 'hr', 'manager', 'agent'],
      when: () => {
        if (isHr || isManager || isAgent || isAdministrator) return true
        return hasPermission('manage_performance')
      }
    },
    {
      type: 'section',
      key: 'documents-section',
      title: 'Documents',
      icon: <FileText className="w-5 h-5" />,
      isOpen: documentsOpen,
      setOpen: setDocumentsOpen,
      roles: ['administrator', 'organization', 'hr'],
      when: () => {
        if (isAdministrator || isHr) return true
        return hasPermission('manage_documents')
      },
      children: [
        {
          type: 'item',
          key: 'manage-documents',
          to: '/hrms/ManageDocuments',
          icon: <FolderOpen className="w-4 h-4" />,
          label: 'Manage Documents',
          roles: ['administrator', 'organization', 'hr'],
          anyPermissions: ['manage_documents']
        }
      ]
    },
    {
      type: 'item',
      key: 'documents-link',
      to: '/hrms/documents',
      icon: <FileText className="w-5 h-5" />,
      label: 'Documents',
      roles: ['other', 'agent', 'manager']
    },
    {
      type: 'item',
      key: 'tasks',
      to: '/hrms/tasks',
      icon: <img src="/task-management-asset.png" className="w-5 h-5 object-contain" />,
      label: 'Task Management',
      roles: ['administrator', 'organization', 'hr', 'manager', 'agent'],
      when: () => {
        if (isHr || isManager || isAgent || isAdministrator) return true
        return hasPermission('manage_hr_tasks')
      }
    },
    {
      type: 'item',
      key: 'feedback',
      to: '/feedback',
      icon: <MessageSquare className="w-5 h-5" />,
      label: 'Feedback'
    },
    {
      type: 'section',
      key: 'boarding-section',
      title: 'Boarding',
      icon: <UserPlus className="w-5 h-5" />,
      isOpen: boardingOpen,
      setOpen: setBoardingOpen,
      roles: ['organization', 'hr', 'manager'],
      when: () => {
        if (isAgent || isOther || isAdministrator) return false
        return hasPermission('manage_onboarding') || hasPermission('manage_offboarding')
      },
      children: [
        {
          type: 'item',
          key: 'onboarding',
          to: '/hrms/onboarding',
          icon: <UserPlus className="w-4 h-4" />,
          label: 'Onboarding',
          roles: ['organization', 'hr'],
          anyPermissions: ['manage_onboarding']
        },
        {
          type: 'item',
          key: 'offboarding',
          to: '/hrms/offboarding',
          icon: <UserMinus className="w-4 h-4" />,
          label: 'Offboarding',
          roles: ['organization', 'hr', 'manager'],
          anyPermissions: ['manage_offboarding']
        },
        {
          type: 'item',
          key: 'onboarding-checklists',
          to: '/hrms/onboarding/checklists',
          icon: <List className="w-4 h-4" />,
          label: 'Onboarding Checklists',
          roles: ['organization', 'hr'],
          anyPermissions: ['manage_onboarding']
        },
        {
          type: 'item',
          key: 'offboarding-checklists',
          to: '/hrms/offboarding/checklists',
          icon: <List className="w-4 h-4" />,
          label: 'Offboarding Checklists',
          roles: ['organization', 'hr'],
          anyPermissions: ['manage_offboarding']
        },
        {
          type: 'item',
          key: 'offboarding-my',
          to: '/hrms/offboarding/my',
          icon: <ShieldCheck className="w-4 h-4" />,
          label: 'My Offboarding',
          roles: ['agent'],
          anyPermissions: ['manage_offboarding']
        }
      ]
    },
    {
      type: 'section',
      key: 'integration-section',
      title: 'Integration',
      icon: <Plug className="w-5 h-5" />,
      isOpen: integrationsOpen,
      setOpen: setIntegrationsOpen,
      roles: ['administrator', 'organization'],
      when: () => isAdministrator || isOrganization,
      children: [
        {
          type: 'item',
          key: 'biometric',
          to: '/hrms/biometric',
          icon: <Fingerprint className="w-4 h-4" />,
          label: 'Bio Integration',
          roles: ['administrator', 'organization'],
          anyPermissions: ['configure_biometric']
        },
        {
          type: 'item',
          key: 'payroll',
          to: '/hrms/payroll',
          icon: <Banknote className="w-4 h-4" />,
          label: 'Payroll Integration',
          roles: ['administrator', 'organization'],
          anyPermissions: ['configure_payroll']
        }
      ]
    },
    {
      type: 'section',
      key: 'hr-admin-section',
      title: 'HR Administration',
      icon: <Settings className="w-5 h-5" />,
      isOpen: hrAdminOpen,
      setOpen: setHrAdminOpen,
      roles: ['organization'],
      when: () => isOrganization,
      children: [
        {
          type: 'item',
          key: 'hr-directory',
          to: '/org/hr/list',
          icon: <Contact className="w-4 h-4" />,
          label: 'HR Directory',
          roles: ['organization']
        },
        {
          type: 'item',
          key: 'hr-create',
          to: '/org/hr/create',
          icon: <UserPlus className="w-4 h-4" />,
          label: 'Create HR',
          roles: ['organization']
        },
        {
          type: 'item',
          key: 'hr-assign',
          to: '/org/hr/assign',
          icon: <RotateCcw className="w-4 h-4" />,
          label: 'Assign HR',
          roles: ['organization']
        },
        {
          type: 'item',
          key: 'manage-notices',
          to: '/hr/notices',
          icon: <Megaphone className="w-4 h-4" />,
          label: 'Manage Notices',
          roles: ['organization']
        }
      ]
    },
    {
      type: 'section',
      key: 'hr-workforce-section',
      title: 'My Workforce',
      icon: <i className="fas fa-people-group" />,
      isOpen: hrWorkforceOpen,
      setOpen: setHrWorkforceOpen,
      roles: ['hr'],
      when: () => isHr,
      children: [
        {
          type: 'item',
          key: 'assigned-team',
          to: '/hr/employees',
          icon: <i className="fas fa-users" aria-hidden />,
          label: 'Assigned Team',
          roles: ['hr']
        },
        {
          type: 'item',
          key: 'leave-control',
          to: '/hrms/leaves',
          icon: <i className="fas fa-clipboard-check" aria-hidden />,
          label: 'Leave Control',
          roles: ['hr']
        },
        {
          type: 'item',
          key: 'add-notice',
          to: '/hr/notices',
          icon: <i className="fas fa-bullhorn" aria-hidden />,
          label: 'Add Notice',
          roles: ['hr']
        },
        {
          type: 'item',
          key: 'attendance-monitor',
          to: '/hr/attendance',
          icon: <i className="fas fa-clock" aria-hidden />,
          label: 'Attendance Monitor',
          roles: ['hr']
        }
      ]
    }
  ]

  const isItemVisible = (item: NavActionItem): boolean => {
    if (!profile) return false
    if (!roleIn(profile.role, item.roles)) return false
    if (!allowAnyPermission(item.anyPermissions)) return false
    if (item.when && !item.when(ctxForWhen)) return false
    return true
  }

  const isSectionVisible = (section: NavActionSection): { visible: boolean; children: NavActionItem[] } => {
    if (!profile) return { visible: false, children: [] }
    if (!roleIn(profile.role, section.roles)) return { visible: false, children: [] }
    if (!allowAnyPermission(section.anyPermissions)) return { visible: false, children: [] }
    if (section.when && !section.when(ctxForWhen)) return { visible: false, children: [] }

    const children = section.children.filter(isItemVisible)
    return { visible: children.length > 0, children }
  }

  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-4 flex flex-col sidebar-scrollbar">
      {isLoading ? null : (
        <div className={`space-y-4 ${collapsed ? 'items-center' : ''}`}>
          {navEntries.map((entry) => {
            if (entry.type === 'item') {
              if (!isItemVisible(entry)) return null
              return (
                <div key={entry.key}>
                  <NavItem
                    to={entry.to}
                    icon={entry.icon}
                    label={entry.label}
                    onClick={onNavigate}
                    collapsed={collapsed}
                    end={entry.end}
                  />
                </div>
              )
            }

            const { visible, children } = isSectionVisible(entry)
            if (!visible) return null

            return (
              <div key={entry.key}>
                <SectionHeader
                  title={entry.title}
                  icon={entry.icon}
                  isOpen={entry.isOpen}
                  onClick={() => entry.setOpen(!entry.isOpen)}
                  collapsed={collapsed}
                />
                {!collapsed && entry.isOpen && (
                  <div className="mt-2 space-y-2 pl-6">
                    {children.map((child) => (
                      <NavItem
                        key={child.key}
                        to={child.to}
                        icon={child.icon}
                        label={child.label}
                        onClick={onNavigate}
                        collapsed={collapsed}
                      />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

