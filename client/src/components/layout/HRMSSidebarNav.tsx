import { NavLink } from 'react-router-dom'
import { useState, type MouseEvent } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { hasPermissionSync } from '../../utils/permissions'
import {
  LayoutDashboard,
  Users,
  Clock,
  Calendar,
  Banknote,
  Trophy,
  Settings,
  ChevronDown,
  ChevronRight,
  UserCheck,
  Building2,
  CalendarCheck,
  CalendarX,
  CreditCard,
  FileText,
  ShieldCheck,
  UserPlus,
  Plug,
  Mic,
  List,
  Edit,
  CalendarDays,
  FolderOpen,
  FileDigit,
  MessageSquare,
  UserMinus,
  Fingerprint,
  RotateCcw,
  Contact,
  Megaphone,
  Briefcase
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

export default function HRMSSidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const { data: profile } = useProfile()
  const [attendanceOpen, setAttendanceOpen] = useState(false)
  const [integrationsOpen, setIntegrationsOpen] = useState(false)
  const [hrAdminOpen, setHrAdminOpen] = useState(false)
  const [hrWorkforceOpen, setHrWorkforceOpen] = useState(false)
  const [boardingOpen, setBoardingOpen] = useState(false)
  const [documentsOpen, setDocumentsOpen] = useState(false)

  const isAdministrator = profile?.role === 'administrator'
  const isOrganization = profile?.role === 'organization'
  const isHr = profile?.role === 'hr'
  const isManager = profile?.role === 'manager'
  const isAgent = profile?.role === 'agent'
  const isOther = profile?.role === 'other'
  const orgPermissions = profile?.permissions ?? undefined

  // Permission checks for each sidebar item
  // Administrator has all permissions, others need explicit permissions
  const canViewEmployees = isAdministrator || hasPermissionSync(profile, 'view_employees', orgPermissions) || hasPermissionSync(profile, 'create_employees', orgPermissions)
  const canManageAttendance = isAdministrator || hasPermissionSync(profile, 'manage_attendance', orgPermissions)
  const canApproveLeaves = isAdministrator || hasPermissionSync(profile, 'approve_leaves', orgPermissions)
  const canManagePerformance = isAdministrator || hasPermissionSync(profile, 'manage_performance', orgPermissions)
  const canManageDocuments = isAdministrator || hasPermissionSync(profile, 'manage_documents', orgPermissions)
  const canManageHrTasks = isAdministrator || hasPermissionSync(profile, 'manage_hr_tasks', orgPermissions)
  const canManageOnboarding = isAdministrator || hasPermissionSync(profile, 'manage_onboarding', orgPermissions)
  const canManageOffboarding = isAdministrator || hasPermissionSync(profile, 'manage_offboarding', orgPermissions)
  const canConfigurePayroll = isAdministrator || hasPermissionSync(profile, 'configure_payroll', orgPermissions)
  const canConfigureBiometric = isAdministrator || hasPermissionSync(profile, 'configure_biometric', orgPermissions)

  // Show sections based on permissions - strict permission control
  const showEmployees = (isAdministrator || isOrganization) && canViewEmployees
  const showAttendance = canManageAttendance || isHr || isManager || isAgent
  const showLeaves = canApproveLeaves || isHr || isManager || isAgent
  const showPerformance = canManagePerformance || isHr || isManager || isAgent
  const showDocuments = canManageDocuments || isHr || isManager || isAgent
  const showTasks = canManageHrTasks || isHr || isManager || isAgent
  const showBoarding = (canManageOnboarding || canManageOffboarding) && !isAgent && !isOther && !isAdministrator
  const showPayrollIntegration = (isAdministrator || isOrganization) && canConfigurePayroll
  const showBiometricIntegration = (isAdministrator || isOrganization) && canConfigureBiometric
  const showIntegrationSection = showPayrollIntegration || showBiometricIntegration
  const canAccessOnboarding = (isOrganization || isHr) && canManageOnboarding
  const canAccessOffboarding = (isOrganization || isHr || isManager) && canManageOffboarding

  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-4 flex flex-col sidebar-scrollbar">
      {/* HRMS Dashboard - Always visible */}
      <div>
        <div className={`space-y-2 ${collapsed ? 'items-center' : ''}`}>
          <NavItem
            to="/hrms"
            icon={<img src="/hrms-asset.png" className="w-5 h-5 object-contain" />}
            label="Dashboard"
            onClick={onNavigate}
            collapsed={collapsed}
            end={true}
          />
        </div>
      </div>

      {/* Trainer - Recording Link */}
      {isOther && profile?.profile_type === 'trainer' && (
        <div>
          <NavItem
            to="/hrms/recordings"
            icon={<Mic className="w-5 h-5" />}
            label="Recording"
            onClick={onNavigate}
            collapsed={collapsed}
          />
        </div>
      )}

      {/* Employees - Permission controlled */}
      {showEmployees && (
        <div>
          <NavItem
            to="/hrms/employees"
            icon={<img src="/users.png" className="w-5 h-5 object-contain" />}
            label="Employees"
            onClick={onNavigate}
            collapsed={collapsed}
          />
        </div>
      )}

      {/* Attendance - Permission controlled */}
      {showAttendance && (
        <div>
          {(isOrganization || isHr) ? (
            <>
              <SectionHeader
                title="Attendance"
                icon={<CalendarCheck className="w-5 h-5" />}
                isOpen={attendanceOpen}
                onClick={() => setAttendanceOpen(!attendanceOpen)}
                collapsed={collapsed}
              />
              {!collapsed && attendanceOpen && (
                <div className="pl-6 space-y-2 mt-2">
                  <NavItem
                    to={isHr ? '/hr/attendance' : '/hrms/attendance'}
                    icon={<List className="w-4 h-4" />}
                    label="Attendance Records"
                    onClick={onNavigate}
                    collapsed={collapsed}
                  />
                  {isHr && canManageAttendance && (
                    <NavItem
                      to="/hrms/attendance/manual"
                      icon={<Edit className="w-4 h-4" />}
                      label="Manual Attendance"
                      onClick={onNavigate}
                      collapsed={collapsed}
                    />
                  )}
                </div>
              )}
            </>
          ) : (
            <NavItem
              to="/hrms/attendance"
              icon={<CalendarCheck className="w-5 h-5" />}
              label="Attendance"
              onClick={onNavigate}
              collapsed={collapsed}
            />
          )}
        </div>
      )}

      {/* Leaves - Permission controlled */}
      {showLeaves && (
        <div>
          <NavItem
            to="/hrms/leaves"
            icon={<CalendarDays className="w-5 h-5" />}
            label="Leaves"
            onClick={onNavigate}
            collapsed={collapsed}
          />
        </div>
      )}

      {/* Performance - Permission controlled */}
      {showPerformance && (
        <div>
          <NavItem
            to="/hrms/performance"
            icon={<Trophy className="w-5 h-5" />}
            label="Performance"
            onClick={onNavigate}
            collapsed={collapsed}
          />
        </div>
      )}

      {/* Documents - Permission controlled with dropdown */}
      {showDocuments && (
        <div>
          {/* For employees (other role), agents, and managers, show simple Documents link */}
          {(isOther || isAgent || isManager) ? (
            <NavItem
              to="/hrms/documents"
              icon={<FileText className="w-5 h-5" />}
              label="Documents"
              onClick={onNavigate}
              collapsed={collapsed}
            />
          ) : (
            <>
              <SectionHeader
                title="Documents"
                icon={<FileText className="w-5 h-5" />}
                isOpen={documentsOpen}
                onClick={() => setDocumentsOpen(!documentsOpen)}
                collapsed={collapsed}
              />
              {!collapsed && documentsOpen && (
                <div className="pl-6 space-y-2 mt-2">
                  {/* Manage Documents - For Administrator, Organization, and HR */}
                  {(isAdministrator || isOrganization || isHr) && canManageDocuments && (
                    <NavItem
                      to="/hrms/ManageDocuments"
                      icon={<FolderOpen className="w-4 h-4" />}
                      label="Manage Documents"
                      onClick={onNavigate}
                      collapsed={collapsed}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tasks - Permission controlled */}
      {showTasks && (
        <div>
          <NavItem
            to="/hrms/tasks"
            icon={<img src="/task-management-asset.png" className="w-5 h-5 object-contain" />}
            label="Task Management"
            onClick={onNavigate}
            collapsed={collapsed}
          />
        </div>
      )}

      {/* Feedback - Always visible */}
      <div>
        <NavItem
          to="/feedback"
          icon={<MessageSquare className="w-5 h-5" />}
          label="Feedback"
          onClick={onNavigate}
          collapsed={collapsed}
        />
      </div>

      {/* Boarding (Onboarding + Offboarding) - Permission controlled */}
      {showBoarding && (
        <div>
          <SectionHeader
            title="Boarding"
            icon={<UserPlus className="w-5 h-5" />}
            isOpen={boardingOpen}
            onClick={() => setBoardingOpen(!boardingOpen)}
            collapsed={collapsed}
          />
          {!collapsed && boardingOpen && (
            <div className="pl-6 space-y-2 mt-2">
              {canAccessOnboarding && (
                <NavItem
                  to="/hrms/onboarding"
                  icon={<UserPlus className="w-4 h-4" />}
                  label="Onboarding"
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              )}
              {canAccessOffboarding && (
                <NavItem
                  to="/hrms/offboarding"
                  icon={<UserMinus className="w-4 h-4" />}
                  label="Offboarding"
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              )}
              {(isOrganization || isHr) && canManageOnboarding && (
                <NavItem
                  to="/hrms/onboarding/checklists"
                  icon={<List className="w-4 h-4" />}
                  label="Onboarding Checklists"
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              )}
              {(isOrganization || isHr) && canManageOffboarding && (
                <NavItem
                  to="/hrms/offboarding/checklists"
                  icon={<List className="w-4 h-4" />}
                  label="Offboarding Checklists"
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              )}
              {isAgent && canManageOffboarding && (
                <NavItem
                  to="/hrms/offboarding/my"
                  icon={<ShieldCheck className="w-4 h-4" />}
                  label="My Offboarding"
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Integration Section - Admin/Organization Only */}
      {showIntegrationSection && (
        <div>
          <SectionHeader
            title="Integration"
            icon={<Plug className="w-5 h-5" />}
            isOpen={integrationsOpen}
            onClick={() => setIntegrationsOpen(!integrationsOpen)}
            collapsed={collapsed}
          />
          {!collapsed && integrationsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              {showBiometricIntegration && (
                <NavItem
                  to="/hrms/biometric"
                  icon={<Fingerprint className="w-4 h-4" />}
                  label="Bio Integration"
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              )}
              {showPayrollIntegration && (
                <NavItem
                  to="/hrms/payroll"
                  icon={<Banknote className="w-4 h-4" />}
                  label="Payroll Integration"
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              )}
            </div>
          )}
        </div>
      )}
      {/* HR Admin specific navigation */}
      {isOrganization && (
        <div className="space-y-2">
          <SectionHeader
            title="HR Administration"
            icon={<Settings className="w-5 h-5" />}
            isOpen={hrAdminOpen}
            onClick={() => setHrAdminOpen(!hrAdminOpen)}
            collapsed={collapsed}
          />
          {!collapsed && hrAdminOpen && (
            <div className="pl-6 space-y-2">
              <NavItem
                to="/org/hr/list"
                icon={<Contact className="w-4 h-4" />}
                label="HR Directory"
                onClick={onNavigate}
                collapsed={collapsed}
              />
              <NavItem
                to="/org/hr/create"
                icon={<UserPlus className="w-4 h-4" />}
                label="Create HR"
                onClick={onNavigate}
                collapsed={collapsed}
              />
              <NavItem
                to="/org/hr/assign"
                icon={<RotateCcw className="w-4 h-4" />}
                label="Assign HR"
                onClick={onNavigate}
                collapsed={collapsed}
              />
              <NavItem
                to="/hr/notices"
                icon={<Megaphone className="w-4 h-4" />}
                label="Manage Notices"
                onClick={onNavigate}
                collapsed={collapsed}
              />
            </div>
          )}
        </div>
      )}

      {/* HR executive quick links */}
      {isHr && (
        <div className="space-y-2">
          <SectionHeader
            title="My Workforce"
            icon={<i className="fas fa-people-group"></i>}
            isOpen={hrWorkforceOpen}
            onClick={() => setHrWorkforceOpen(!hrWorkforceOpen)}
            collapsed={collapsed}
          />
          {!collapsed && hrWorkforceOpen && (
            <div className="pl-6 space-y-2">
              <NavItem
                to="/hr/employees"
                icon={<i className="fas fa-users" aria-hidden></i>}
                label="Assigned Team"
                onClick={onNavigate}
                collapsed={collapsed}
              />
              <NavItem
                to="/hrms/leaves"
                icon={<i className="fas fa-clipboard-check" aria-hidden></i>}
                label="Leave Control"
                onClick={onNavigate}
                collapsed={collapsed}
              />
              <NavItem
                to="/hr/notices"
                icon={<i className="fas fa-bullhorn" aria-hidden></i>}
                label="Add Notice"
                onClick={onNavigate}
                collapsed={collapsed}
              />
              <NavItem
                to="/hr/attendance"
                icon={<i className="fas fa-clock" aria-hidden></i>}
                label="Attendance Monitor"
                onClick={onNavigate}
                collapsed={collapsed}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

