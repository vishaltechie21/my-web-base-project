import { NavLink } from "react-router-dom";
import { useState, type MouseEvent, useMemo } from "react";
import { useProfile } from "../../hooks/useProfile";
import { hasPermissionSync } from "../../utils/permissions";
import { getRoleBasedRoute } from "../../utils/roleBasedRoutes";
import { usePermissions } from "./permissions-context";
import { useNavigationGuard } from "../../hooks/useNavigationGuard";

type DisabledAttemptHandler = (to?: string) => void;

function NavItem({
  to,
  icon,
  label,
  onClick,
  collapsed,
  end,
  disabled = false,
  guardActive = false,
  onDisabledAttempt,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  collapsed?: boolean;
  end?: boolean;
  disabled?: boolean;
  guardActive?: boolean;
  onDisabledAttempt?: DisabledAttemptHandler;
}) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (disabled || guardActive) {
      event.preventDefault();
      event.stopPropagation();
      onDisabledAttempt?.(to);
      return;
    }
    onClick?.();
  };

  return (
    <NavLink
      to={to}
      end={end}
      onClick={handleClick}
      tabIndex={disabled ? -1 : undefined}
      className={({ isActive }) =>
        `flex items-center ${collapsed ? "h-12 justify-center px-0" : "px-4"} ${collapsed ? "gap-0" : "gap-3"} rounded-xl border py-3 text-sm transition-all duration-200 cursor-pointer ${
          isActive
            ? "border-primary/30 bg-primary/10 text-primary shadow-sm"
            : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 hover:border-primary/20 hover:text-primary"
        }`
      }
      title={label}
    >
      <span
        className={`text-lg transition-colors duration-200 ${collapsed ? "text-primary" : "text-neutral-500 group-hover:text-primary"}`}
        aria-hidden
      >
        {icon}
      </span>
      {!collapsed && <span className="font-medium">{label}</span>}
    </NavLink>
  );
}

function SectionHeader({
  title,
  icon,
  isOpen,
  onClick,
  collapsed,
  disabled = false,
  guardActive = false,
  onDisabledAttempt,
}: {
  title: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onClick: () => void;
  collapsed: boolean;
  disabled?: boolean;
  guardActive?: boolean;
  onDisabledAttempt?: () => void;
}) {
  const handleClick = () => {
    if (disabled || guardActive) {
      onDisabledAttempt?.();
      return;
    }
    onClick();
  };

  return (
    <button
      type="button"
      className={`flex w-full items-center ${collapsed ? "justify-center h-12" : "justify-between"} rounded-xl border border-neutral-200 bg-white ${collapsed ? "px-0" : "px-4"} py-3 text-left text-sm text-neutral-700 shadow-sm transition-all duration-200 cursor-pointer hover:bg-neutral-50 hover:border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
      onClick={handleClick}
      aria-expanded={isOpen}
      title={title}
    >
      <span
        className={`flex items-center ${collapsed ? "justify-center" : ""} ${collapsed ? "gap-0" : "gap-3"}`}
      >
        <span className="text-neutral-500 text-lg" aria-hidden>
          {icon}
        </span>
        {!collapsed && <span className="font-medium">{title}</span>}
      </span>
      {!collapsed && (
        <span className="text-neutral-500" aria-hidden>
          <i
            className={`fas ${isOpen ? "fa-chevron-down" : "fa-chevron-right"} transition-transform duration-200`}
          ></i>
        </span>
      )}
    </button>
  );
}

export default function HRMSSidebarNav({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const { data: profile } = useProfile();
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [hrAdminOpen, setHrAdminOpen] = useState(false);
  const [hrWorkforceOpen, setHrWorkforceOpen] = useState(false);
  const [boardingOpen, setBoardingOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [departmentOpen, setDepartmentOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [recruitmentOpen, setRecruitmentOpen] = useState(false);

  const isAdministrator = profile?.role === "administrator";
  const isOrganization = profile?.role === "organization";
  const isHr = profile?.role === "hr";
  const isManager = profile?.role === "manager";
  const isAgent = profile?.role === "agent";
  const isOther = profile?.role === "other";
  const { hasPermission, permissions: contextPermissions } = usePermissions();

  const { guardState: navigationGuard, attemptNavigation: attemptGuardNavigation } = useNavigationGuard();
  const guardProps = useMemo(() => ({
    disabled: navigationGuard.visualDisabled,
    guardActive: navigationGuard.disabled,
    onDisabledAttempt: (to?: string) => void attemptGuardNavigation(to || '#')
  }), [navigationGuard.visualDisabled, navigationGuard.disabled, attemptGuardNavigation]);

  // Permission checks for each sidebar item
  // Administrator has all permissions, others need explicit permissions
  const canViewEmployees =
    isAdministrator ||
    isHr ||
    hasPermissionSync(profile, "view_employees", contextPermissions) ||
    hasPermissionSync(profile, "create_employees", contextPermissions);
  const canManageAttendance =
    isAdministrator ||
    hasPermissionSync(profile, "manage_attendance", contextPermissions);
  const canApproveLeaves =
    isAdministrator ||
    hasPermissionSync(profile, "approve_leaves", contextPermissions);
  const canManagePerformance =
    isAdministrator ||
    hasPermissionSync(profile, "manage_performance", contextPermissions);
  const canManageDocuments =
    isAdministrator ||
    hasPermissionSync(profile, "manage_documents", contextPermissions);
  const canManageHrTasks =
    isAdministrator ||
    hasPermissionSync(profile, "manage_hr_tasks", contextPermissions);
  const canManageOnboarding =
    isAdministrator ||
    hasPermissionSync(profile, "manage_onboarding", contextPermissions);
  const canManageOffboarding =
    isAdministrator ||
    hasPermissionSync(profile, "manage_offboarding", contextPermissions);
  const _canConfigurePayroll =
    isAdministrator ||
    hasPermissionSync(profile, "configure_payroll", contextPermissions);
  const _canConfigureBiometric =
    isAdministrator ||
    hasPermissionSync(profile, "configure_biometric", contextPermissions);
  const canViewPayrollNative =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "manage_payroll_management", contextPermissions);
  const canManageDepartments =
    isAdministrator ||
    hasPermissionSync(profile, "manage_departments", contextPermissions);
  const canManageRecruitment =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "recruitment", contextPermissions);

  // Show sections based on permissions - strict permission control
  const showEmployees = (isAdministrator || isOrganization || isHr) && canViewEmployees;
  const showAttendance = canManageAttendance || isHr || isManager || isAgent || isOther;
  const showLeaves = canApproveLeaves || isHr || isManager || isAgent || isOther;
  
  // CRM-linked permissions - strictly independent checks
  const hasAccessOpenTasks = hasPermission('access_open_tasks');
  const hasAccessClosedTasks = hasPermission('access_closed_tasks');
  const hasAccessTaskPerformance = hasPermission('access_task_performance');
  
  const showPerformance = (canManagePerformance || isHr || isManager || isAgent || isOther) && hasAccessTaskPerformance;
  const showDocuments = canManageDocuments || isHr || isManager || isAgent || isOther;
  const showTasks = (canManageHrTasks || isHr || isManager || isAgent || isOther) && (hasAccessOpenTasks || hasAccessClosedTasks || hasAccessTaskPerformance);
  const showBoarding =
    (canManageOnboarding || canManageOffboarding) &&
    !isAgent &&
    !isOther &&
    !isAdministrator;
  const canAccessOnboarding = (isOrganization || isHr) && canManageOnboarding;
  const canAccessOffboarding =
    (isOrganization || isHr || isManager) && canManageOffboarding;
  const showDepartments = canManageDepartments || isHr || isOrganization;
  const showManageNotices = isAdministrator || isOrganization || isHr;
  const showTopLevelManageNotices = showManageNotices && !isOrganization;

  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto p-4 space-y-4 flex flex-col sidebar-scrollbar">
      
      <div>
        <div className={`space-y-2 ${collapsed ? "items-center" : ""}`}>
          <NavItem
            to="/hrms"
            icon={<i className="fas fa-chart-pie" aria-hidden></i>}
            label="Dashboard"
            onClick={onNavigate}
            collapsed={collapsed}
            end={true}
            {...guardProps}
          />
          {profile?.id && (
            <NavItem
              to={`/hrms/employees/${profile.id}`}
              icon={<i className="fas fa-user-circle" aria-hidden></i>}
              label="My Profile"
              onClick={onNavigate}
              collapsed={collapsed}
              {...guardProps}
            />
          )}
          {showTopLevelManageNotices && (
            <NavItem
              to="/hr/notices"
              icon={<i className="fas fa-bullhorn" aria-hidden></i>}
              label="Manage Notices"
              onClick={onNavigate}
              collapsed={collapsed}
              {...guardProps}
            />
          )}
        </div>
      </div>


      

      {showEmployees && (
        <div>
          <NavItem
            to="/hrms/employees"
            icon={<i className="fas fa-users" aria-hidden></i>}
            label="Employees"
            onClick={onNavigate}
            collapsed={collapsed}
            {...guardProps}
          />
        </div>
      )}

      
      {showAttendance && (
        <div>
          {isOrganization || isHr ? (
            <>
              <SectionHeader
                title="Attendance"
                icon={<i className="fas fa-calendar-check" aria-hidden></i>}
                isOpen={attendanceOpen}
                onClick={() => setAttendanceOpen(!attendanceOpen)}
                collapsed={collapsed}
                {...guardProps}
              />
              {!collapsed && attendanceOpen && (
                <div className="pl-6 space-y-2 mt-2">
                  <NavItem
                    to={isHr ? "/hr/attendance" : "/hrms/attendance"}
                    icon={<i className="fas fa-list" aria-hidden></i>}
                    label="Attendance Records"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    {...guardProps}
                  />
                  {isHr && canManageAttendance && (
                    <NavItem
                      to="/hrms/attendance/manual"
                      icon={<i className="fas fa-edit" aria-hidden></i>}
                      label="Manual Attendance"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      {...guardProps}
                    />
                  )}
                  <NavItem
                    to="/hrms/shifts"
                    icon={<i className="fas fa-business-time" aria-hidden></i>}
                    label="Working Schedules"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    {...guardProps}
                  />
                </div>
              )}
            </>
          ) : (
            <NavItem
              to="/hrms/attendance"
              icon={<i className="fas fa-calendar-check" aria-hidden></i>}
              label="Attendance"
              onClick={onNavigate}
              collapsed={collapsed}
              {...guardProps}
            />
          )}
        </div>
      )}

      
      {showLeaves && (
        <div>
          <NavItem
            to="/hrms/leaves"
            icon={<i className="fas fa-calendar-times" aria-hidden></i>}
            label={isHr || isManager || isAgent || isOther ? "My Leaves" : "Leaves"}
            onClick={onNavigate}
            collapsed={collapsed}
            {...guardProps}
          />
        </div>
      )}

      
      {showPerformance && (
        <div className="space-y-2">
          <NavItem
            to="/hrms/performance"
            icon={<i className="fas fa-chart-line" aria-hidden></i>}
            label="Performance"
            onClick={onNavigate}
            collapsed={collapsed}
            {...guardProps}
          />
          {(isAdministrator || isOrganization || isHr) && (
            <NavItem
              to="/hrms/appraisal"
              icon={<i className="fas fa-award" aria-hidden></i>}
              label="Appraisal Center"
              onClick={onNavigate}
              collapsed={collapsed}
              {...guardProps}
            />
          )}
        </div>
      )}

      
      {showDocuments && (
        <div>
          {/* For employees (other role), agents, and managers, show simple Documents link */}
          {isOther || isAgent || isManager ? (
            <NavItem
              to="/hrms/documents"
              icon={<i className="fas fa-file" aria-hidden></i>}
              label="Documents"
              onClick={onNavigate}
              collapsed={collapsed}
              {...guardProps}
            />
          ) : (
            <>
              <SectionHeader
                title="Documents"
                icon={<i className="fas fa-file" aria-hidden></i>}
                isOpen={documentsOpen}
                onClick={() => setDocumentsOpen(!documentsOpen)}
                collapsed={collapsed}
                {...guardProps}
              />
              {!collapsed && documentsOpen && (
                <div className="pl-6 space-y-2 mt-2">
                  {/* Manage Documents - For Administrator, Organization, and HR */}
                  {(isAdministrator || isOrganization || isHr) &&
                    canManageDocuments && (
                      <NavItem
                        to="/hrms/ManageDocuments"
                        icon={
                          <i className="fas fa-folder-open" aria-hidden></i>
                        }
                        label="Manage Documents"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        {...guardProps}
                      />
                    )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      
      {showTasks && (
        <div className="relative">
          <SectionHeader
            title="Task Management"
            icon={<i className="fas fa-list-check"></i>}
            isOpen={tasksOpen}
            onClick={() => setTasksOpen(!tasksOpen)}
            collapsed={collapsed}
            disabled={navigationGuard.visualDisabled}
            guardActive={navigationGuard.disabled}
            onDisabledAttempt={() => guardProps.onDisabledAttempt('#')}
          />
          {!collapsed && tasksOpen && (
            <div className="mt-2 space-y-2 pl-6">
              {hasAccessOpenTasks && (
                <NavItem 
                  to={getRoleBasedRoute('/activities', profile?.role)} 
                  icon={<i className="fas fa-list-check" aria-hidden></i>} 
                  label="Open Tasks" 
                  onClick={onNavigate} 
                  collapsed={collapsed} 
                  {...guardProps} 
                />
              )}
              {hasAccessClosedTasks && (
                <NavItem 
                  to={getRoleBasedRoute('/activities/closed', profile?.role)} 
                  icon={<i className="fas fa-check-circle" aria-hidden></i>} 
                  label="Closed Tasks" 
                  onClick={onNavigate} 
                  collapsed={collapsed} 
                  {...guardProps} 
                />
              )}
              {hasAccessTaskPerformance && (
                <NavItem 
                  to="/hrms/performance" 
                  icon={<i className="fas fa-chart-bar" aria-hidden></i>} 
                  label="Task Performance" 
                  onClick={onNavigate} 
                  collapsed={collapsed} 
                  {...guardProps} 
                />
              )}
            </div>
          )}
        </div>
      )}

      
      <div>
        <NavItem
          to="/feedback"
          icon={<i className="fas fa-comment-dots" aria-hidden></i>}
          label="Feedback"
          onClick={onNavigate}
          collapsed={collapsed}
          {...guardProps}
        />
      </div>

      {/* Recruitment Section */}
      {(canManageRecruitment || (isHr && canManageRecruitment)) && (
        <div>
          <SectionHeader
            title="Recruitment"
            icon={<i className="fas fa-user-tie"></i>}
            isOpen={recruitmentOpen}
            onClick={() => setRecruitmentOpen(!recruitmentOpen)}
            collapsed={collapsed}
            {...guardProps}
          />
          {!collapsed && recruitmentOpen && (
            <div className="pl-6 space-y-2 mt-2">
              <NavItem
                to="/hrms/job-applications"
                icon={<i className="fas fa-file-lines" aria-hidden></i>}
                label="Job Applications"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
              <NavItem
                to="/hrms/recruitment/create-application"
                icon={<i className="fas fa-file-upload" aria-hidden></i>}
                label="Create Application"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
              <NavItem
                to="/hrms/recruitment"
                icon={<i className="fas fa-user-tie" aria-hidden></i>}
                label="Recruitment"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
            </div>
          )}
        </div>
      )}

      
      {showBoarding && (
        <div>
          <SectionHeader
            title="Boarding"
            icon={<i className="fas fa-user-plus"></i>}
            isOpen={boardingOpen}
            onClick={() => setBoardingOpen(!boardingOpen)}
            collapsed={collapsed}
            {...guardProps}
          />
          {!collapsed && boardingOpen && (
            <div className="pl-6 space-y-2 mt-2">
              {canAccessOnboarding && (
                <NavItem
                  to="/hrms/onboarding"
                  icon={<i className="fas fa-user-plus" aria-hidden></i>}
                  label="Onboarding"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  {...guardProps}
                />
              )}
              {canAccessOffboarding && (
                <NavItem
                  to="/hrms/offboarding"
                  icon={<i className="fas fa-user-minus" aria-hidden></i>}
                  label="Offboarding"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  {...guardProps}
                />
              )}
              {(isOrganization || isHr) && canManageOnboarding && (
                <NavItem
                  to="/hrms/onboarding/checklists"
                  icon={<i className="fas fa-list-check" aria-hidden></i>}
                  label="Onboarding Checklists"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  {...guardProps}
                />
              )}
              {(isOrganization || isHr) && canManageOffboarding && (
                <NavItem
                  to="/hrms/offboarding/checklists"
                  icon={<i className="fas fa-list-check" aria-hidden></i>}
                  label="Offboarding Checklists"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  {...guardProps}
                />
              )}
              {isAgent && canManageOffboarding && (
                <NavItem
                  to="/hrms/offboarding/my"
                  icon={<i className="fas fa-user-shield" aria-hidden></i>}
                  label="My Offboarding"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  {...guardProps}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Integration Section - Admin/Organization Only - Hidden from sidebar but accessible by URL */}
      {/* {showIntegrationSection && (
        <div>
          <SectionHeader
            title="Integration"
            icon={<i className="fas fa-plug"></i>}
            isOpen={integrationsOpen}
            onClick={() => setIntegrationsOpen(!integrationsOpen)}
            collapsed={collapsed}
            {...guardProps}
          />
          {!collapsed && integrationsOpen && (
            <div className="mt-2 space-y-2 pl-6">
              {showBiometricIntegration && (
                <NavItem
                  to="/hrms/biometric"
                  icon={<i className="fas fa-fingerprint" aria-hidden></i>}
                  label="Bio Integration"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  {...guardProps}
                />
              )}
              {showPayrollIntegration && (
                <NavItem
                  to="/hrms/payroll/integration"
                  icon={<i className="fas fa-plug" aria-hidden></i>}
                  label="External Sync"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  {...guardProps}
                />
              )}
            </div>
          )}
        </div>
      )} */}
      {/* HR Admin specific navigation */}
      {isOrganization && (
        <div className="space-y-2">
          <SectionHeader
            title="HR Administration"
            icon={<i className="fas fa-user-gear"></i>}
            isOpen={hrAdminOpen}
            onClick={() => setHrAdminOpen(!hrAdminOpen)}
            collapsed={collapsed}
            {...guardProps}
          />
          {!collapsed && hrAdminOpen && (
            <div className="pl-6 space-y-2">
              <NavItem
                to="/org/hr/list"
                icon={<i className="fas fa-address-book" aria-hidden></i>}
                label="HR Directory"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
              <NavItem
                to="/org/hr/create"
                icon={<i className="fas fa-user-plus" aria-hidden></i>}
                label="Create HR"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
              <NavItem
                to="/org/hr/assign"
                icon={<i className="fas fa-random" aria-hidden></i>}
                label="Assign HR"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
              <NavItem
                to="/hr/notices"
                icon={<i className="fas fa-bullhorn" aria-hidden></i>}
                label="Manage Notices"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
            </div>
          )}
        </div>
      )}

      
      {isHr && (
        <div className="space-y-2">
          <SectionHeader
            title="My Workforce"
            icon={<i className="fas fa-people-group"></i>}
            isOpen={hrWorkforceOpen}
            onClick={() => setHrWorkforceOpen(!hrWorkforceOpen)}
            collapsed={collapsed}
            {...guardProps}
          />
          {!collapsed && hrWorkforceOpen && (
            <div className="pl-6 space-y-2">
              <NavItem
                to="/hr/employees"
                icon={<i className="fas fa-users" aria-hidden></i>}
                label="Assigned Team"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
              <NavItem
                to="/hrms/leaves?mode=control"
                icon={<i className="fas fa-clipboard-check" aria-hidden></i>}
                label="Leave Control"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
              <NavItem
                to="/hr/attendance"
                icon={<i className="fas fa-clock" aria-hidden></i>}
                label="Attendance Monitor"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />
            </div>
          )}
        </div>
      )}

      {/* Department Section */}
      {showDepartments && (
        <div>
          <SectionHeader
            title="Department"
            icon={<i className="fas fa-building"></i>}
            isOpen={departmentOpen}
            onClick={() => setDepartmentOpen(!departmentOpen)}
            collapsed={collapsed}
            {...guardProps}
          />

          {!collapsed && departmentOpen && (
            <div className="pl-6 space-y-2 mt-2">
              {/* Main Department Page */}
              <NavItem
                to="/hrms/department"
                icon={<i className="fas fa-sitemap" aria-hidden></i>}
                label="Department Management"
                onClick={onNavigate}
                collapsed={collapsed}
                {...guardProps}
              />

            </div>
          )}
        </div>
      )}

      {canViewPayrollNative && (
        <NavItem
          to="/hrms/payroll"
          icon={<i className="fas fa-calculator" aria-hidden></i>}
          label="Payroll Management"
          onClick={onNavigate}
          collapsed={collapsed}
          {...guardProps}
        />
      )}
    </div>
  );
}
