import { NavLink, useLocation } from "react-router-dom";
import { useState, useEffect, useRef, type MouseEvent, useMemo } from "react";
import { useProfile } from "@shared/hooks/useProfile";
import { useHRMSOrganization } from "@shared/hooks/useHRMSOrganization";
import { LeaveService } from "@hrms/leaves/api/leaveService";
import { hasPermissionSync } from "@shared/utils/permissions";
import { hasFeatureSync } from "@shared/utils/features";
import { usePermissions } from "@core/auth/permissions-context";
import { useNavigationGuard } from "@shared/hooks/useNavigationGuard";
import { hasTeamVisibility } from "@shared/utils/teamVisibility";
import { isHrmsTeamOnly } from "@shared/utils/hrmsTeamOnly";
import { SessionContextApi } from "@core/auth/sessionContextService";
import { readStoredSessionRaw } from "@core/http/api";
import Avatar from "@shared/components/Avatar";
import { usePortalSettings } from "@hrms/portal/hooks/usePortalSettings";
import { isEssModuleAllowed } from "@hrms/self-service/utils/essModuleAccess";

type DisabledAttemptHandler = (to?: string) => void;

function NavItem({
  to,
  icon,
  label,
  onClick,
  collapsed,
  end,
  activePaths,
  isActiveOverride,
  badge,
  disabled = false,
  guardActive = false,
  onDisabledAttempt,
  iconColorClass = "text-neutral-500",
  isSubItem = false
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  collapsed?: boolean;
  end?: boolean;
  activePaths?: string[];
  isActiveOverride?: boolean;
  badge?: number | string;
  disabled?: boolean;
  guardActive?: boolean;
  onDisabledAttempt?: DisabledAttemptHandler;
  iconColorClass?: string;
  isSubItem?: boolean;
}) {
  const location = useLocation();
  const normalizedPathname = location.pathname.replace(/\/+$/, "") || "/";
  const customActive = activePaths ? activePaths.includes(normalizedPathname) : undefined;
  const resolvedCustomActive = isActiveOverride !== undefined ? isActiveOverride : customActive;
  const numericBadge = typeof badge === "number" ? badge : Number(badge);
  const showBadge =
    !collapsed &&
    badge !== undefined &&
    badge !== "" &&
    (!Number.isNaN(numericBadge) ? numericBadge > 0 : true);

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
      title={label}
      aria-disabled={disabled}
      className={({ isActive }) => {
        const effectiveActive = resolvedCustomActive !== undefined ? resolvedCustomActive : isActive;
        return collapsed
          ? `flex items-center h-14 w-14 justify-center px-0 gap-0 rounded-full py-0 text-sm transition-all duration-200 cursor-pointer border focus:outline-none ${effectiveActive
            ? "bg-primary/10 text-primary-700 font-semibold border-primary"
            : "bg-transparent text-neutral-700 hover:bg-neutral-50 hover:text-primary border-transparent"
          }`
          : `relative flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${effectiveActive
            ? "bg-primary/10 text-primary-700"
            : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          }`;
      }}
    >
      {({ isActive: linkActive }) => {
        const effectiveActive = resolvedCustomActive !== undefined ? resolvedCustomActive : linkActive;
        return (
          <>
            {!collapsed && effectiveActive && (
              <span aria-hidden className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />
            )}
            <span
              aria-hidden
              className={`transition-colors duration-150 ${collapsed
                ? "text-lg w-10 h-10 p-6 flex items-center shadow-sm justify-center border border-neutral-100 rounded-full bg-white"
                : "flex h-5 w-5 shrink-0 items-center justify-center text-[15px] [&_i]:!text-[15px]"
                } ${effectiveActive ? "text-primary" : iconColorClass}`}
            >
              {icon}
            </span>
            {!collapsed && (
              <span className={`min-w-0 flex-1 truncate leading-snug ${isSubItem ? "text-[13px]" : "text-[14px]"} ${effectiveActive ? "font-semibold" : "font-medium"}`}>
                {label}
              </span>
            )}
            {showBadge && (
              <span
                className="ml-auto inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-amber-800"
                aria-label={`${badge} pending requests`}
              >
                {!Number.isNaN(numericBadge) && numericBadge > 99 ? "99+" : badge}
              </span>
            )}
          </>
        );
      }}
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
  iconColorClass = "text-neutral-500"
}: {
  title: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onClick: () => void;
  collapsed: boolean;
  disabled?: boolean;
  guardActive?: boolean;
  onDisabledAttempt?: () => void;
  iconColorClass?: string;
}) {
  const handleClick = () => {
    if (disabled || guardActive) {
      onDisabledAttempt?.();
      return;
    }
    onClick();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  };

  return (
    <button
      type="button"
      className={`flex ${collapsed ? "w-14" : "w-full"} items-center ${collapsed ? "justify-center h-14" : "justify-between"} ${collapsed ? "rounded-full px-0 py-0" : "rounded-xl px-4 py-3"} bg-transparent text-left text-sm text-neutral-700 transition-all duration-200 cursor-pointer hover:bg-neutral-50 hover:text-primary focus:outline-none`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-expanded={isOpen}
      title={title}
    >
      <span
        className={`flex items-center ${collapsed ? "justify-center" : ""} ${collapsed ? "gap-0" : "gap-3"}`}
      >
        <span
          className={`transition-colors duration-200 ${collapsed
            ? "text-lg p-6 w-10 h-10 flex items-center justify-center border shadow-sm border-neutral-100 rounded-full bg-white"
            : "p-0 text-lg"
            } ${isOpen ? "text-primary" : iconColorClass}`}
          aria-hidden
        >
          {icon}
        </span>
        {!collapsed && <span className={`font-semibold tracking-wide ${isOpen ? "text-primary" : "text-neutral-700"}`}>{title}</span>}
      </span>
      {!collapsed && (
        <span className={`text-[10px] transition-transform duration-300 ${isOpen ? "rotate-180 text-primary" : "text-neutral-400"}`} aria-hidden>
          <i className="fas fa-chevron-down"></i>
        </span>
      )}
    </button>
  );
}

const CollapsedDropdown = ({ children, className = "w-64" }: { children: React.ReactNode; className?: string }) => {
  return (
    <div className={`absolute left-full top-0 ml-3 ${className} bg-white border border-neutral-100 rounded-2xl shadow-xl z-[90]`}>
      <div className="p-4 space-y-3">
        {children}
      </div>
    </div>
  );
};

export default function HRMSSidebarNav({
  onNavigate,
  collapsed = false,
  isMobile = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  isMobile?: boolean;
}) {
  const { data: profile } = useProfile();
  const { data: portalSettings } = usePortalSettings();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [profileImageOverride, setProfileImageOverride] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    const handleProfilePreview = (event: Event) => {
      const detail = (event as CustomEvent<{ image: string | null }>).detail;
      if (detail && detail.image !== undefined) {
        setProfileImageOverride(detail.image);
      }
    };
    const handleSessionUpdate = () => {
      try {
        const savedSession = readStoredSessionRaw();
        if (savedSession) {
          const parsed = JSON.parse(savedSession);
          if (parsed.profile_image) {
            setProfileImageOverride(parsed.profile_image);
          }
        }
      } catch {
        // ignore invalid stored session JSON
      }
    };
    window.addEventListener('profile-image-preview', handleProfilePreview as EventListener);
    window.addEventListener('sessionUpdated', handleSessionUpdate as EventListener);
    return () => {
      window.removeEventListener('profile-image-preview', handleProfilePreview as EventListener);
      window.removeEventListener('sessionUpdated', handleSessionUpdate as EventListener);
    };
  }, []);

  const effectiveProfileImage = profileImageOverride !== undefined ? profileImageOverride : profile?.profile_image;

  const [organizationName, setOrganizationName] = useState<string>("HRMSHUB");

  useEffect(() => {
    const fetchOrg = async () => {
      if (!profile) return;
      if (profile.role === 'organization') {
        setOrganizationName(profile.name || "HRMSHUB");
        return;
      }
      let targetOrgId = profile.organization_id;
      if (profile.role === 'administrator') {
        targetOrgId = localStorage.getItem('hrms_selected_organization_id');
      }
      if (targetOrgId) {
        try {
          const orgData = await SessionContextApi.getOrganizationProfile(targetOrgId);
          if (orgData && orgData.name) {
            setOrganizationName(orgData.name);
          }
        } catch (error) {
          console.error("Error fetching organization name for sidebar brand:", error);
        }
      }
    };
    void fetchOrg();

    // Listen for organization changes if administrator changes it
    window.addEventListener('hrmsOrgChanged', fetchOrg);
    return () => {
      window.removeEventListener('hrmsOrgChanged', fetchOrg);
    };
  }, [profile]);

  const [attendanceOpen, setAttendanceOpen] = useState(true);
  const [leavesOpen, setLeavesOpen] = useState(true);
  const [leaveSetupOpen, setLeaveSetupOpen] = useState(true);
  const [hrAdminOpen, setHrAdminOpen] = useState(false);
  const [hrWorkforceOpen, setHrWorkforceOpen] = useState(false);
  const [boardingOpen, setBoardingOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [recruitmentOpen, setRecruitmentOpen] = useState(false);
  const [performanceOpen, setPerformanceOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [payrollOpen, setPayrollOpen] = useState(false);
  const [payrollMastersOpen, setPayrollMastersOpen] = useState(true);

  const { organizationId: effectiveOrgId } = useHRMSOrganization();
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);

  const isAdministrator = profile?.role === "administrator";
  const isOrganization = profile?.role === "organization";
  const isHr = profile?.role === "hr";
  const isManager = profile?.role === "manager";
  const isAgent = profile?.role === "agent";
  const isOther = profile?.role === "other";
  const { permissions: contextPermissions } = usePermissions();

  /**
   * Personal HRMS: user has self-service access to their own HRMS pages
   * (attendance, leaves, performance, tasks) without full HRMS admin rights.
   */
  const hasPersonalHrms = hasFeatureSync(profile, "personal_hrms");
  /**
   * Full HRMS: user has full HRMS admin access.
   * Personal-only users should NOT see management-only sections.
   */
  const hasFullHrms = hasFeatureSync(profile, "hrms") || isHr || isAdministrator || isOrganization;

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
    isOrganization ||
    isHr ||
    hasPermissionSync(profile, "view_employees", contextPermissions) ||
    hasPermissionSync(profile, "create_employees", contextPermissions);
  const canManageAttendance =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "manage_attendance", contextPermissions);
  const canApproveLeaves =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "approve_leaves", contextPermissions);
  const canManagePerformance =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "manage_performance", contextPermissions);
  const canManageDocuments =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "manage_documents", contextPermissions);
  const canManageOnboarding =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "manage_onboarding", contextPermissions);
  const canManageOffboarding =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "manage_offboarding", contextPermissions);
  const canViewPayrollNative =
    !isAgent &&
    !isOther &&
    (
      isAdministrator ||
      isOrganization ||
      isHr ||
      hasPermissionSync(profile, "manage_payroll_management", contextPermissions) ||
      hasPermissionSync(profile, "view_payroll", contextPermissions) ||
      hasPermissionSync(profile, "generate_payroll", contextPermissions) ||
      hasPermissionSync(profile, "configure_payroll", contextPermissions) ||
      hasPermissionSync(profile, "approve_payroll_admin", contextPermissions) ||
      hasPermissionSync(profile, "approve_payroll_org", contextPermissions) ||
      hasFeatureSync(profile, "hrms_payroll")
    );
  const canManageDepartments =
    !isAgent && (
      isAdministrator ||
      isOrganization ||
      hasPermissionSync(profile, "manage_departments", contextPermissions)
    );
  const canManageRecruitment =
    (isAdministrator ||
      isOrganization ||
      hasPermissionSync(profile, "recruitment", contextPermissions)) &&
    hasFeatureSync(profile, "hrms_recruitment");

  const canManageManualAttendance =
    isAdministrator ||
    isOrganization ||
    hasPermissionSync(profile, "manage_manual_attendance", contextPermissions);
  const canManageShiftsOrDays =
    isAdministrator ||
    isOrganization ||
    isHr ||
    hasPermissionSync(profile, "working_shift", contextPermissions) ||
    hasPermissionSync(profile, "working_days", contextPermissions);
  /** True for managers/supervisors who have been granted leave approval rights */
  const canManageTeamLeaves =
    (isManager || hasTeamVisibility(profile)) &&
    hasPermissionSync(profile, "approve_leaves", contextPermissions);
  const canViewTeamRequests =
    isAdministrator ||
    isOrganization ||
    isHr ||
    isManager ||
    canManageTeamLeaves ||
    canApproveLeaves ||
    hasPermissionSync(profile, "accept_leave_request", contextPermissions);
  const canManageLeaveSetup = isAdministrator || isOrganization || isHr;
  const isTeamOnlyHrms = isHrmsTeamOnly(profile);

  useEffect(() => {
    let active = true;
    const loadPendingCount = async () => {
      if (!profile || !canViewTeamRequests || !effectiveOrgId) {
        if (active) setPendingLeaveCount(0);
        return;
      }
      try {
        const leaveService = new LeaveService(profile);
        const pending = await leaveService.getLeaveRequests({
          status: "pending",
          organizationId: effectiveOrgId,
        });
        if (!active) return;
        const teamPending = Array.isArray(pending)
          ? pending.filter((req) => req.user_id !== profile.id)
          : [];
        setPendingLeaveCount(teamPending.length);
      } catch {
        if (active) setPendingLeaveCount(0);
      }
    };

    void loadPendingCount();
    const handleRefresh = () => {
      void loadPendingCount();
    };
    window.addEventListener("hrms-leaves-updated", handleRefresh);
    window.addEventListener("hrmsOrgChanged", handleRefresh);
    return () => {
      active = false;
      window.removeEventListener("hrms-leaves-updated", handleRefresh);
      window.removeEventListener("hrmsOrgChanged", handleRefresh);
    };
  }, [profile, canViewTeamRequests, effectiveOrgId]);

  const showEmployees = (isAdministrator || isOrganization || isHr || isManager || hasTeamVisibility(profile)) && canViewEmployees && hasFeatureSync(profile, "hrms_employees");
  const showAttendance = (canManageAttendance || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) && (hasFeatureSync(profile, "hrms_attendance") || hasPersonalHrms);
  const showLeaves = (canApproveLeaves || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) && (hasFeatureSync(profile, "hrms_leaves") || hasPersonalHrms);
  const showPerformance = (canManagePerformance || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) && (hasFeatureSync(profile, "hrms_performance") || hasPersonalHrms);
  const showAppraisal = (isAdministrator || isOrganization || isHr) && hasFeatureSync(profile, "hrms_appraisal");
  const showDocuments = hasFullHrms && (canManageDocuments || isOrganization || isHr || isManager || isAgent || isOther) && hasFeatureSync(profile, "hrms_documents");
  const showTasks = (isAdministrator || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) && (hasFeatureSync(profile, "hrms_tasks") || hasPersonalHrms);
  const canViewTeamPerfOrAppraisal = (isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) || showAppraisal;
  const showPayroll = canViewPayrollNative || !isTeamOnlyHrms;
  const showBoarding =
    (canManageOnboarding || canManageOffboarding) &&
    !isAgent &&
    !isOther &&
    !isAdministrator &&
    hasFeatureSync(profile, "hrms_onboarding");
  const canAccessOnboarding = (isOrganization || isHr || isManager || hasTeamVisibility(profile)) && canManageOnboarding;
  const canAccessOffboarding =
    (isOrganization || isHr || isManager || hasTeamVisibility(profile)) && canManageOffboarding;
  const showDepartments = !isAgent && (canManageDepartments || isHr || isOrganization) && hasFeatureSync(profile, "hrms_departments");
  const showManageNotices = isAdministrator || isOrganization || isHr;
  const showTopLevelManageNotices = showManageNotices && !isOrganization;

  type SectionKey = 'attendance' | 'leaves' | 'hrAdmin' | 'hrWorkforce' | 'boarding' | 'documents' | 'recruitment' | 'performance' | 'payroll' | 'tasks';

  const toggleSection = (section: SectionKey) => {
    setAttendanceOpen(section === 'attendance' ? !attendanceOpen : false);
    setLeavesOpen(section === 'leaves' ? !leavesOpen : false);
    setHrAdminOpen(section === 'hrAdmin' ? !hrAdminOpen : false);
    setHrWorkforceOpen(section === 'hrWorkforce' ? !hrWorkforceOpen : false);
    setBoardingOpen(section === 'boarding' ? !boardingOpen : false);
    setDocumentsOpen(section === 'documents' ? !documentsOpen : false);
    setRecruitmentOpen(section === 'recruitment' ? !recruitmentOpen : false);
    setPerformanceOpen(section === 'performance' ? !performanceOpen : false);
    setPayrollOpen(section === 'payroll' ? !payrollOpen : false);
    setTasksOpen(section === 'tasks' ? !tasksOpen : false);
  };

  const handleDropdownToggle = (section: SectionKey) => {
    toggleSection(section);
  };

  const handleMouseEnter = (section: SectionKey) => {
    if (collapsed) {
      toggleSection(section);
    }
  };

  const handleMouseLeave = () => {
    if (collapsed) {
      setAttendanceOpen(false);
      setLeavesOpen(false);
      setHrAdminOpen(false);
      setHrWorkforceOpen(false);
      setBoardingOpen(false);
      setDocumentsOpen(false);
      setRecruitmentOpen(false);
      setPerformanceOpen(false);
      setPayrollOpen(false);
      setTasksOpen(false);
    }
  };

  useEffect(() => {
    const handleOutside = (e: Event) => {
      const target = e.target as Node;
      if (!containerRef.current) return;
      if (!containerRef.current.contains(target)) {
        setAttendanceOpen(false);
        setLeavesOpen(false);
        setHrAdminOpen(false);
        setHrWorkforceOpen(false);
        setBoardingOpen(false);
        setDocumentsOpen(false);
        setRecruitmentOpen(false);
        setPerformanceOpen(false);
        setPayrollOpen(false);
        setTasksOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // --- TWO-LEVEL SIDEBAR STATES FOR DESKTOP ---
  const location = useLocation();

  const getCategoryFromPath = (path: string): string => {
    if (path.startsWith('/hrms/portal')) return 'portalSetup';
    if (path.startsWith('/hrms/me')) return 'selfService';
    if (path.startsWith('/hrms/employees') || path.startsWith('/hrms/department') || path === '/hrms' || path.startsWith('/hr/notices')) return 'dashboard';
    if (path.startsWith('/hrms/payroll') || path.startsWith('/hrms/my-salary')) return 'payroll';
    if (path.startsWith('/hrms/attendance') || path.startsWith('/hrms/today-attendance') || path.startsWith('/hrms/shifts') || path.startsWith('/hrms/biometric') || path.startsWith('/hr/attendance')) return 'attendance';
    if (path.startsWith('/hrms/leaves') || path.startsWith('/hr/leaves')) return 'leaves';
    if (path.startsWith('/hrms/tasks') || path.startsWith('/hrms/team-performance') || path.startsWith('/hrms/appraisal')) return 'tasks';
    if (path.startsWith('/hrms/performance')) return 'performance';
    if (path.startsWith('/hrms/recruitment') || path.startsWith('/hrms/job-applications')) return 'recruitment';
    if (path.startsWith('/hrms/documents') || path.startsWith('/hrms/team-documents') || path.startsWith('/hrms/ManageDocuments')) return 'documents';
    if (path.startsWith('/org/hr') || path.startsWith('/hr/') || path.startsWith('/hrms/onboarding') || path.startsWith('/hrms/offboarding')) return 'workforce';
    return 'dashboard';
  };

  const [activeCategory, setActiveCategory] = useState<string>(() => {
    return getCategoryFromPath(window.location.pathname);
  });

  const [secondarySidebarOpen, setSecondarySidebarOpen] = useState(true);
  const [sidebarPinned, setSidebarPinned] = useState(() => {
    if (typeof window === 'undefined') return true;
    const stored = window.localStorage.getItem('hrms_sidebar_pinned');
    return stored !== 'false';
  });

  const [secondarySidebarWidth, setSecondarySidebarWidth] = useState(() => {
    if (typeof window === 'undefined') return 220;
    const stored = window.localStorage.getItem('hrms_secondary_sidebar_width');
    const parsed = stored ? parseInt(stored, 10) : NaN;
    if (!Number.isNaN(parsed)) {
      return Math.min(420, Math.max(200, parsed));
    }
    return 220;
  });

  const [isResizingSecondary, setIsResizingSecondary] = useState(false);

  // Sync activeCategory with pathname on route changes
  useEffect(() => {
    setActiveCategory(getCategoryFromPath(location.pathname));
    if (location.pathname.startsWith('/hrms/payroll/masters')) {
      setPayrollMastersOpen(true);
    }
    const mode = new URLSearchParams(location.search).get('mode');
    if (
      location.pathname.startsWith('/hrms/leaves/types') ||
      location.pathname.startsWith('/hrms/leaves/policy') ||
      mode === 'control'
    ) {
      setLeaveSetupOpen(true);
    }
  }, [location.pathname, location.search]);

  // Width persistence
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('hrms_secondary_sidebar_width', String(secondarySidebarWidth));
  }, [secondarySidebarWidth]);

  // Pinned state persistence
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('hrms_sidebar_pinned', String(sidebarPinned));
  }, [sidebarPinned]);

  // Resizing mouse listeners
  useEffect(() => {
    if (!isResizingSecondary || typeof window === 'undefined') return;
    const handleMouseMove = (event: globalThis.MouseEvent) => {
      const primaryLeft = 80; // primary sidebar width is 80px
      const nextWidth = Math.min(420, Math.max(200, event.clientX - primaryLeft));
      setSecondarySidebarWidth(nextWidth);
    };
    const stopResizing = () => setIsResizingSecondary(false);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', stopResizing);
    document.body.classList.add('select-none', 'cursor-col-resize');
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', stopResizing);
      document.body.classList.remove('select-none', 'cursor-col-resize');
    };
  }, [isResizingSecondary]);

  const handleResizeStart = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsResizingSecondary(true);
  };

  const CATEGORY_DEFINITIONS = useMemo(() => [
    { id: 'dashboard', label: 'Dashboard & Notice', icon: 'fas fa-chart-pie' },
    { id: 'selfService', label: 'Self Service', icon: 'fas fa-user-circle' },
    { id: 'attendance', label: 'Attendance Records', icon: 'fas fa-calendar-check' },
    { id: 'leaves', label: 'Leaves', icon: 'fas fa-calendar-times' },
    { id: 'workforce', label: 'Workforce & Boarding', icon: 'fas fa-users-cog' },
    { id: 'performance', label: 'Performance Tracker', icon: 'fas fa-chart-line' },
    { id: 'recruitment', label: 'Recruitment Hub', icon: 'fas fa-user-tie' },
    { id: 'documents', label: 'Document Vault', icon: 'fas fa-file' },
    { id: 'tasks', label: 'Task Center', icon: 'fas fa-list-check' },
    { id: 'portalSetup', label: 'Portal Setup', icon: 'fas fa-sliders-h' },
    { id: 'payroll', label: 'Payroll', icon: 'fas fa-calculator' },
  ], []);

  const visibleCategories = useMemo(() => {
    return CATEGORY_DEFINITIONS.filter(category => {
      switch (category.id) {
        case 'dashboard':
          return true;
        case 'selfService':
          return true;
        case 'portalSetup':
          return isAdministrator || isOrganization || isHr;
        case 'attendance':
          return showAttendance;
        case 'leaves':
          return showLeaves;
        case 'workforce':
          return isOrganization || isHr || showBoarding;
        case 'performance':
          return !isOrganization && showPerformance;
        case 'recruitment':
          return canManageRecruitment || (isHr && canManageRecruitment);
        case 'documents':
          return showDocuments;
        case 'tasks':
          return showTasks;
        case 'payroll':
          return showPayroll;
        default:
          return false;
      }
    });
  }, [
    CATEGORY_DEFINITIONS,
    showEmployees,
    showAttendance,
    showLeaves,
    isOrganization,
    isHr,
    showBoarding,
    showPerformance,
    canManageRecruitment,
    showDocuments,
    showTasks,
    showPayroll,
    showDepartments,
    isAdministrator
  ]);

  const normalizedCurrentPath = location.pathname.replace(/\/+$/, "") || "/";
  const currentSearchMode = new URLSearchParams(location.search).get("mode");

  const renderLeavesMenuItems = (handleItemClick?: () => void) => (
    <div className="space-y-1">
      {!isTeamOnlyHrms && (
        <>
          <NavItem
            to="/hrms/leaves/apply"
            end={true}
            icon={<i className="fas fa-paper-plane text-xs" aria-hidden />}
            label="Apply Leave"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-primary"
            {...guardProps}
          />
          <NavItem
            to="/hrms/leaves"
            end={true}
            isActiveOverride={normalizedCurrentPath === "/hrms/leaves" && currentSearchMode !== "control"}
            icon={<i className="fas fa-calendar-minus text-xs" aria-hidden />}
            label="My Leaves"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-neutral-400"
            {...guardProps}
          />
        </>
      )}

      <NavItem
        to="/hrms/leaves/balance"
        end={true}
        icon={<i className="fas fa-chart-pie text-xs" aria-hidden />}
        label="Leave Balance"
        onClick={handleItemClick}
        collapsed={false}
        iconColorClass="text-neutral-400"
        {...guardProps}
      />

      {canViewTeamRequests && (
        <NavItem
          to="/hrms/leaves/team"
          activePaths={["/hrms/leaves/team", "/hrms/leaves/approvals", "/hr/leaves"]}
          icon={<i className="fas fa-users-cog text-xs" aria-hidden />}
          label="Team Requests"
          badge={pendingLeaveCount > 0 ? pendingLeaveCount : undefined}
          onClick={handleItemClick}
          collapsed={false}
          iconColorClass="text-neutral-400"
          {...guardProps}
        />
      )}

      <NavItem
        to="/hrms/leaves/calendar"
        icon={<i className="fas fa-calendar-alt text-xs" aria-hidden />}
        label="Leave Calendar"
        onClick={handleItemClick}
        collapsed={false}
        iconColorClass="text-neutral-400"
        {...guardProps}
      />

      <NavItem
        to="/hrms/leaves/holidays"
        icon={<i className="fas fa-umbrella-beach text-xs" aria-hidden />}
        label="Holidays"
        onClick={handleItemClick}
        collapsed={false}
        iconColorClass="text-neutral-400"
        {...guardProps}
      />

      {canManageLeaveSetup && (
        <div className="pt-2 mt-1 border-t border-neutral-100/80">
          <button
            type="button"
            onClick={() => setLeaveSetupOpen((prev) => !prev)}
            aria-expanded={leaveSetupOpen}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.08em] text-neutral-400 hover:text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
          >
            <span>Leave Setup</span>
            <i
              className={`fas fa-chevron-down text-[9px] transition-transform duration-200 ${
                leaveSetupOpen ? "rotate-180 text-primary" : "text-neutral-400"
              }`}
              aria-hidden
            />
          </button>
          {leaveSetupOpen && (
            <div className="mt-1 ml-3 border-l border-neutral-200/70 pl-2 py-0.5 space-y-0.5">
              <NavItem
                to="/hrms/leaves/types"
                activePaths={["/hrms/leaves/types", "/hrms/leaves/policy"]}
                icon={<i className="fas fa-sliders-h text-xs" aria-hidden />}
                label="Leave Types & Policies"
                onClick={handleItemClick}
                collapsed={false}
                isSubItem={true}
                iconColorClass="text-neutral-400"
                {...guardProps}
              />
              <NavItem
                to="/hrms/leaves?mode=control"
                isActiveOverride={normalizedCurrentPath === "/hrms/leaves" && currentSearchMode === "control"}
                icon={<i className="fas fa-clipboard-check text-xs" aria-hidden />}
                label="Leave Control"
                onClick={handleItemClick}
                collapsed={false}
                isSubItem={true}
                iconColorClass="text-neutral-400"
                {...guardProps}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderPayrollMenuItems = (handleItemClick?: () => void) => (
    <div className="space-y-1">
      {canViewPayrollNative && (
        <>
          <NavItem
            to="/hrms/payroll/dashboard"
            end={true}
            activePaths={["/hrms/payroll", "/hrms/payroll/dashboard"]}
            icon={<i className="fas fa-chart-pie text-xs" aria-hidden />}
            label="Dashboard"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-emerald-500"
            {...guardProps}
          />
          <NavItem
            to="/hrms/payroll/monthly-run"
            icon={<i className="fas fa-play-circle text-xs" aria-hidden />}
            label="Monthly Run"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-neutral-400"
            {...guardProps}
          />
          <NavItem
            to="/hrms/payroll/employee-salary"
            icon={<i className="fas fa-user-check text-xs" aria-hidden />}
            label="Employee Salary"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-neutral-400"
            {...guardProps}
          />
          <NavItem
            to="/hrms/payroll/payslips"
            icon={<i className="fas fa-file-invoice-dollar text-xs" aria-hidden />}
            label="Payslips"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-neutral-400"
            {...guardProps}
          />
          <NavItem
            to="/hrms/payroll/reports"
            icon={<i className="fas fa-chart-line text-xs" aria-hidden />}
            label="Reports"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-neutral-400"
            {...guardProps}
          />

          <div className="pt-2 mt-1 border-t border-neutral-100/80">
            <button
              type="button"
              onClick={() => setPayrollMastersOpen((prev) => !prev)}
              aria-expanded={payrollMastersOpen}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.08em] text-neutral-400 hover:text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <span>Masters</span>
              <i
                className={`fas fa-chevron-down text-[9px] transition-transform duration-200 ${
                  payrollMastersOpen ? "rotate-180 text-primary" : "text-neutral-400"
                }`}
                aria-hidden
              />
            </button>
            {payrollMastersOpen && (
              <div className="mt-1 ml-3 border-l border-neutral-200/70 pl-2 py-0.5 space-y-0.5">
                <NavItem
                  to="/hrms/payroll/masters/salary-setup"
                  icon={<i className="fas fa-layer-group text-xs" aria-hidden />}
                  label="Salary Setup"
                  onClick={handleItemClick}
                  collapsed={false}
                  isSubItem={true}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/payroll/masters/settings"
                  icon={<i className="fas fa-cog text-xs" aria-hidden />}
                  label="Settings"
                  onClick={handleItemClick}
                  collapsed={false}
                  isSubItem={true}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </div>
            )}
          </div>
        </>
      )}

      {!isTeamOnlyHrms && (
        <div className={canViewPayrollNative ? "pt-2 mt-2 border-t border-neutral-100/80 space-y-1" : "space-y-1"}>
          <div className="px-3 pt-1 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
            My Salary
          </div>
          <NavItem
            to="/hrms/my-salary"
            icon={<i className="fas fa-wallet text-xs" aria-hidden />}
            label="My Salary"
            onClick={handleItemClick}
            collapsed={false}
            iconColorClass="text-primary-600"
            {...guardProps}
          />
        </div>
      )}
    </div>
  );

  // Render Mobile single-column drawer accordion layout
  if (isMobile) {
    return (
      <div ref={containerRef} className="h-full overflow-y-auto p-3 space-y-1.5 flex flex-col sidebar-scrollbar bg-white">

        <div>
          <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
            <NavItem
              to="/hrms"
              icon={<i className="fas fa-chart-pie" aria-hidden></i>}
              label="Dashboard"
              onClick={onNavigate}
              collapsed={collapsed}
              end={true}
              iconColorClass="text-primary"
              {...guardProps}
            />
            <NavItem
              to="/hrms/me"
              icon={<i className="fas fa-user-circle" aria-hidden></i>}
              label="Self Service"
              onClick={onNavigate}
              collapsed={collapsed}
              iconColorClass="text-primary-600"
              {...guardProps}
            />
            {(isAdministrator || isOrganization || isHr) && (
              <NavItem
                to="/hrms/portal/general"
                icon={<i className="fas fa-sliders-h" aria-hidden></i>}
                label="Portal Setup"
                onClick={onNavigate}
                collapsed={collapsed}
                iconColorClass="text-purple-600"
                {...guardProps}
              />
            )}
            {profile?.id && !isTeamOnlyHrms && (
              <NavItem
                to={`/hrms/employees/${profile.id}`}
                icon={<i className="fas fa-user-circle" aria-hidden></i>}
                label="My Profile"
                onClick={onNavigate}
                collapsed={collapsed}
                end={true}
                iconColorClass="text-zinc-500"
                {...guardProps}
              />
            )}
            {showEmployees && (
              <NavItem
                to="/hrms/employees"
                icon={<i className="fas fa-users" aria-hidden></i>}
                label="Employees"
                onClick={onNavigate}
                collapsed={collapsed}
                end={true}
                iconColorClass="text-primary-600"
                {...guardProps}
              />
            )}
            {showDepartments && (
              <NavItem
                to="/hrms/department"
                icon={<i className="fas fa-sitemap" aria-hidden></i>}
                label="Department"
                onClick={onNavigate}
                collapsed={collapsed}
                iconColorClass="text-lime-600"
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
                iconColorClass="text-amber-500"
                {...guardProps}
              />
            )}
          </div>
        </div>

        {showAttendance && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('attendance')} onMouseLeave={handleMouseLeave}>
            {isOrganization || isHr || isManager || hasTeamVisibility(profile) || canManageShiftsOrDays ? (
              <>
                <SectionHeader
                  title="Attendance"
                  icon={<i className="fas fa-calendar-check" aria-hidden></i>}
                  isOpen={attendanceOpen}
                  onClick={() => handleDropdownToggle('attendance')}
                  collapsed={collapsed}
                  iconColorClass="text-emerald-500"
                  {...guardProps}
                />
                {!collapsed && attendanceOpen && (
                  <div className="mt-1 space-y-1 pl-10">
                    <NavItem
                      to={isHr ? "/hr/attendance" : "/hrms/attendance"}
                      icon={<i className="fas fa-list text-xs" aria-hidden></i>}
                      label="Attendance Records"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                    {canManageManualAttendance && (
                      <NavItem
                        to="/hrms/attendance/manual"
                        icon={<i className="fas fa-edit text-xs" aria-hidden></i>}
                        label="Manual Attendance"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {canManageShiftsOrDays && (
                      <NavItem
                        to="/hrms/shifts"
                        icon={<i className="fas fa-business-time text-xs" aria-hidden></i>}
                        label="Working Schedules"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {(isAdministrator || isOrganization || isHr) && (
                      <NavItem
                        to="/hrms/today-attendance"
                        icon={<i className="fas fa-calendar-check text-xs" aria-hidden></i>}
                        label="Attendance Summary"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                  </div>
                )}
                {collapsed && attendanceOpen && (
                  <CollapsedDropdown className="w-56">
                    <NavItem
                      to={isHr ? "/hr/attendance" : "/hrms/attendance"}
                      icon={<i className="fas fa-list text-xs" aria-hidden></i>}
                      label="Attendance Records"
                      onClick={() => { setAttendanceOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                    {canManageManualAttendance && (
                      <NavItem
                        to="/hrms/attendance/manual"
                        icon={<i className="fas fa-edit text-xs" aria-hidden></i>}
                        label="Manual Attendance"
                        onClick={() => { setAttendanceOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {canManageShiftsOrDays && (
                      <NavItem
                        to="/hrms/shifts"
                        icon={<i className="fas fa-business-time text-xs" aria-hidden></i>}
                        label="Working Schedules"
                        onClick={() => { setAttendanceOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {(isAdministrator || isOrganization || isHr) && (
                      <NavItem
                        to="/hrms/today-attendance"
                        icon={<i className="fas fa-calendar-check text-xs" aria-hidden></i>}
                        label="Attendance Summary"
                        onClick={() => { setAttendanceOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                  </CollapsedDropdown>
                )}
              </>
            ) : (
              <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
                <NavItem
                  to="/hrms/attendance"
                  icon={<i className="fas fa-calendar-check" aria-hidden></i>}
                  label="Attendance"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-emerald-500"
                  {...guardProps}
                />
              </div>
            )}
          </div>
        )}

        {showLeaves && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('leaves')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Leaves"
              icon={<i className="fas fa-calendar-times" aria-hidden></i>}
              isOpen={leavesOpen}
              onClick={() => handleDropdownToggle('leaves')}
              collapsed={collapsed}
              iconColorClass="text-rose-500"
              {...guardProps}
            />
            {!collapsed && leavesOpen && (
              <div className="mt-1 pl-6">
                {renderLeavesMenuItems(onNavigate)}
              </div>
            )}
            {collapsed && leavesOpen && (
              <CollapsedDropdown className="w-64">
                {renderLeavesMenuItems(() => { setLeavesOpen(false); onNavigate?.(); })}
              </CollapsedDropdown>
            )}
          </div>
        )}

        {showPerformance && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('performance')} onMouseLeave={handleMouseLeave}>
            {isTeamOnlyHrms ? (
              <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
                <NavItem
                  to="/hrms/team-performance"
                  icon={<i className="fas fa-users-cog" aria-hidden></i>}
                  label="Team Performance"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-purple-500"
                  {...guardProps}
                />
              </div>
            ) : isOther || isAgent ? (
              <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
                <NavItem
                  to="/hrms/performance"
                  icon={<i className="fas fa-chart-line" aria-hidden></i>}
                  label="Performance"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-purple-500"
                  {...guardProps}
                />
              </div>
            ) : (
              <>
                <SectionHeader
                  title="Performance"
                  icon={<i className="fas fa-chart-line" aria-hidden></i>}
                  isOpen={performanceOpen}
                  onClick={() => handleDropdownToggle('performance')}
                  collapsed={collapsed}
                  iconColorClass="text-purple-500"
                  {...guardProps}
                />
                {!collapsed && performanceOpen && (
                  <div className="mt-1 space-y-1 pl-10">
                    {!isOrganization && (
                      <NavItem
                        to="/hrms/performance"
                        icon={<i className="fas fa-chart-bar text-xs" aria-hidden></i>}
                        label="My Performance"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                      <NavItem
                        to="/hrms/team-performance"
                        icon={<i className="fas fa-users-cog text-xs" aria-hidden></i>}
                        label="Team Performance"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {showAppraisal && (
                      <NavItem
                        to="/hrms/appraisal"
                        icon={<i className="fas fa-award text-xs" aria-hidden></i>}
                        label="Appraisal Center"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                  </div>
                )}
                {collapsed && performanceOpen && (
                  <CollapsedDropdown className="w-56">
                    {!isOrganization && (
                      <NavItem
                        to="/hrms/performance"
                        icon={<i className="fas fa-chart-bar text-xs" aria-hidden></i>}
                        label="My Performance"
                        onClick={() => { setPerformanceOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                      <NavItem
                        to="/hrms/team-performance"
                        icon={<i className="fas fa-users-cog text-xs" aria-hidden></i>}
                        label="Team Performance"
                        onClick={() => { setPerformanceOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {showAppraisal && (
                      <NavItem
                        to="/hrms/appraisal"
                        icon={<i className="fas fa-award text-xs" aria-hidden></i>}
                        label="Appraisal Center"
                        onClick={() => { setPerformanceOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                  </CollapsedDropdown>
                )}
              </>
            )}
          </div>
        )}

        {showDocuments && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('documents')} onMouseLeave={handleMouseLeave}>
            {isTeamOnlyHrms ? (
              <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
                <NavItem
                  to="/hrms/team-documents"
                  icon={<i className="fas fa-users-cog" aria-hidden></i>}
                  label="Team Documents"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-blue-500"
                  {...guardProps}
                />
              </div>
            ) : isOther || isAgent ? (
              hasTeamVisibility(profile) ? (
                <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
                  <NavItem
                    to="/hrms/documents"
                    icon={<i className="fas fa-file-alt" aria-hidden></i>}
                    label="My Documents"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-blue-500"
                    {...guardProps}
                  />
                  <NavItem
                    to="/hrms/team-documents"
                    icon={<i className="fas fa-users-cog" aria-hidden></i>}
                    label="Team Documents"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-blue-500"
                    {...guardProps}
                  />
                </div>
              ) : (
                <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
                  <NavItem
                    to="/hrms/documents"
                    icon={<i className="fas fa-file" aria-hidden></i>}
                    label="Documents"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-blue-500"
                    {...guardProps}
                  />
                </div>
              )
            ) : (
              <>
                <SectionHeader
                  title="Documents"
                  icon={<i className="fas fa-file" aria-hidden></i>}
                  isOpen={documentsOpen}
                  onClick={() => handleDropdownToggle('documents')}
                  collapsed={collapsed}
                  iconColorClass="text-blue-500"
                  {...guardProps}
                />
                {!collapsed && documentsOpen && (
                  <div className="mt-1 space-y-1 pl-10">
                    <NavItem
                      to="/hrms/documents"
                      icon={<i className="fas fa-file-alt text-xs" aria-hidden></i>}
                      label="My Documents"
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                    {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                      <NavItem
                        to="/hrms/team-documents"
                        icon={<i className="fas fa-users-cog text-xs" aria-hidden></i>}
                        label="Team Documents"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {(isAdministrator || isOrganization || isHr) &&
                      canManageDocuments && (
                        <NavItem
                          to="/hrms/ManageDocuments"
                          icon={<i className="fas fa-folder-open text-xs" aria-hidden></i>}
                          label="Manage Documents"
                          onClick={onNavigate}
                          collapsed={collapsed}
                          iconColorClass="text-neutral-400"
                          {...guardProps}
                        />
                      )}
                  </div>
                )}
                {collapsed && documentsOpen && (
                  <CollapsedDropdown className="w-56">
                    <NavItem
                      to="/hrms/documents"
                      icon={<i className="fas fa-file-alt text-xs" aria-hidden></i>}
                      label="My Documents"
                      onClick={() => { setDocumentsOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                    {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                      <NavItem
                        to="/hrms/team-documents"
                        icon={<i className="fas fa-users-cog text-xs" aria-hidden></i>}
                        label="Team Documents"
                        onClick={() => { setDocumentsOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {(isAdministrator || isOrganization || isHr) &&
                      canManageDocuments && (
                        <NavItem
                          to="/hrms/ManageDocuments"
                          icon={<i className="fas fa-folder-open text-xs" aria-hidden></i>}
                          label="Manage Documents"
                          onClick={() => { setDocumentsOpen(false); onNavigate?.(); }}
                          collapsed={false}
                          iconColorClass="text-neutral-400"
                          {...guardProps}
                        />
                      )}
                  </CollapsedDropdown>
                )}
              </>
            )}
          </div>
        )}

        {showTasks && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('tasks')} onMouseLeave={handleMouseLeave}>
            {canViewTeamPerfOrAppraisal ? (
              <>
                <SectionHeader
                  title="Task Center"
                  icon={<i className="fas fa-list-check" aria-hidden></i>}
                  isOpen={tasksOpen}
                  onClick={() => handleDropdownToggle('tasks')}
                  collapsed={collapsed}
                  iconColorClass="text-indigo-500"
                  {...guardProps}
                />
                {!collapsed && tasksOpen && (
                  <div className="mt-1 space-y-1 pl-10">
                    <NavItem
                      to="/hrms/tasks"
                      icon={<i className="fas fa-tasks text-xs" aria-hidden></i>}
                      label={isTeamOnlyHrms ? "Hrms Tasks" : (isHr || isManager || isAgent || isOther ? "My Tasks" : "Task Management")}
                      onClick={onNavigate}
                      collapsed={collapsed}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                    {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                      <NavItem
                        to="/hrms/team-performance"
                        icon={<i className="fas fa-users-cog text-xs" aria-hidden></i>}
                        label="Team Performance"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {showAppraisal && (
                      <NavItem
                        to="/hrms/appraisal"
                        icon={<i className="fas fa-award text-xs" aria-hidden></i>}
                        label="Appraisal Center"
                        onClick={onNavigate}
                        collapsed={collapsed}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                  </div>
                )}
                {collapsed && tasksOpen && (
                  <CollapsedDropdown className="w-56">
                    <NavItem
                      to="/hrms/tasks"
                      icon={<i className="fas fa-tasks text-xs" aria-hidden></i>}
                      label={isTeamOnlyHrms ? "Hrms Tasks" : (isHr || isManager || isAgent || isOther ? "My Tasks" : "Task Management")}
                      onClick={() => { setTasksOpen(false); onNavigate?.(); }}
                      collapsed={false}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                    {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                      <NavItem
                        to="/hrms/team-performance"
                        icon={<i className="fas fa-users-cog text-xs" aria-hidden></i>}
                        label="Team Performance"
                        onClick={() => { setTasksOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                    {showAppraisal && (
                      <NavItem
                        to="/hrms/appraisal"
                        icon={<i className="fas fa-award text-xs" aria-hidden></i>}
                        label="Appraisal Center"
                        onClick={() => { setTasksOpen(false); onNavigate?.(); }}
                        collapsed={false}
                        iconColorClass="text-neutral-400"
                        {...guardProps}
                      />
                    )}
                  </CollapsedDropdown>
                )}
              </>
            ) : (
              <div className={`flex flex-col space-y-1.5 ${collapsed ? "items-center" : ""}`}>
                <NavItem
                  to="/hrms/tasks"
                  icon={<i className="fas fa-list-check" aria-hidden></i>}
                  label={isTeamOnlyHrms ? "Hrms Tasks" : (isHr || isManager || isAgent || isOther ? "My Tasks" : "Task Management")}
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-indigo-500"
                  {...guardProps}
                />
              </div>
            )}
          </div>
        )}

        {(canManageRecruitment || (isHr && canManageRecruitment)) && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('recruitment')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Recruitment"
              icon={<i className="fas fa-user-tie"></i>}
              isOpen={recruitmentOpen}
              onClick={() => handleDropdownToggle('recruitment')}
              collapsed={collapsed}
              iconColorClass="text-pink-500"
              {...guardProps}
            />
            {!collapsed && recruitmentOpen && (
              <div className="mt-1 space-y-1 pl-10">
                <NavItem
                  to="/hrms/job-applications"
                  icon={<i className="fas fa-file-lines text-xs" aria-hidden></i>}
                  label="Recruitment Dashboard"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/recruitment/create-application"
                  icon={<i className="fas fa-file-upload text-xs" aria-hidden></i>}
                  label="Create Application"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/recruitment"
                  icon={<i className="fas fa-user-tie text-xs" aria-hidden></i>}
                  label="Hiring"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </div>
            )}
            {collapsed && recruitmentOpen && (
              <CollapsedDropdown className="w-56">
                <NavItem
                  to="/hrms/job-applications"
                  icon={<i className="fas fa-file-lines text-xs" aria-hidden></i>}
                  label="Recruitment Dashboard"
                  onClick={() => { setRecruitmentOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/recruitment/create-application"
                  icon={<i className="fas fa-file-upload text-xs" aria-hidden></i>}
                  label="Create Application"
                  onClick={() => { setRecruitmentOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/recruitment"
                  icon={<i className="fas fa-user-tie text-xs" aria-hidden></i>}
                  label="Hiring"
                  onClick={() => { setRecruitmentOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </CollapsedDropdown>
            )}
          </div>
        )}

        {showBoarding && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('boarding')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Boarding"
              icon={<i className="fas fa-user-plus"></i>}
              isOpen={boardingOpen}
              onClick={() => handleDropdownToggle('boarding')}
              collapsed={collapsed}
              iconColorClass="text-cyan-500"
              {...guardProps}
            />
            {!collapsed && boardingOpen && (
              <div className="mt-1 space-y-1 pl-10">
                {canAccessOnboarding && (
                  <NavItem
                    to="/hrms/onboarding"
                    icon={<i className="fas fa-user-plus text-xs" aria-hidden></i>}
                    label="Onboarding"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {canAccessOffboarding && (
                  <NavItem
                    to="/hrms/offboarding"
                    icon={<i className="fas fa-user-minus text-xs" aria-hidden></i>}
                    label="Offboarding"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isOrganization || isHr) && canManageOnboarding && (
                  <NavItem
                    to="/hrms/onboarding/checklists"
                    icon={<i className="fas fa-list-check text-xs" aria-hidden></i>}
                    label="Onboarding Checklists"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isOrganization || isHr) && canManageOffboarding && (
                  <NavItem
                    to="/hrms/offboarding/checklists"
                    icon={<i className="fas fa-list-check text-xs" aria-hidden></i>}
                    label="Offboarding Checklists"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {isAgent && canManageOffboarding && (
                  <NavItem
                    to="/hrms/offboarding/my"
                    icon={<i className="fas fa-user-shield text-xs" aria-hidden></i>}
                    label="My Offboarding"
                    onClick={onNavigate}
                    collapsed={collapsed}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </div>
            )}
            {collapsed && boardingOpen && (
              <CollapsedDropdown className="w-56">
                {canAccessOnboarding && (
                  <NavItem
                    to="/hrms/onboarding"
                    icon={<i className="fas fa-user-plus text-xs" aria-hidden></i>}
                    label="Onboarding"
                    onClick={() => { setBoardingOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {canAccessOffboarding && (
                  <NavItem
                    to="/hrms/offboarding"
                    icon={<i className="fas fa-user-minus text-xs" aria-hidden></i>}
                    label="Offboarding"
                    onClick={() => { setBoardingOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isOrganization || isHr) && canManageOnboarding && (
                  <NavItem
                    to="/hrms/onboarding/checklists"
                    icon={<i className="fas fa-list-check text-xs" aria-hidden></i>}
                    label="Onboarding Checklists"
                    onClick={() => { setBoardingOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isOrganization || isHr) && canManageOffboarding && (
                  <NavItem
                    to="/hrms/offboarding/checklists"
                    icon={<i className="fas fa-list-check text-xs" aria-hidden></i>}
                    label="Offboarding Checklists"
                    onClick={() => { setBoardingOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {isAgent && canManageOffboarding && (
                  <NavItem
                    to="/hrms/offboarding/my"
                    icon={<i className="fas fa-user-shield text-xs" aria-hidden></i>}
                    label="My Offboarding"
                    onClick={() => { setBoardingOpen(false); onNavigate?.(); }}
                    collapsed={false}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </CollapsedDropdown>
            )}
          </div>
        )}

        {isOrganization && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('hrAdmin')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="HR Administration"
              icon={<i className="fas fa-user-gear"></i>}
              isOpen={hrAdminOpen}
              onClick={() => handleDropdownToggle('hrAdmin')}
              collapsed={collapsed}
              iconColorClass="text-sky-500"
              {...guardProps}
            />
            {!collapsed && hrAdminOpen && (
              <div className="mt-1 space-y-1 pl-10">
                <NavItem
                  to="/org/hr/list"
                  icon={<i className="fas fa-address-book text-xs" aria-hidden></i>}
                  label="HR Directory"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/org/hr/create"
                  icon={<i className="fas fa-user-plus text-xs" aria-hidden></i>}
                  label="Create HR"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/org/hr/assign"
                  icon={<i className="fas fa-random text-xs" aria-hidden></i>}
                  label="Assign HR"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </div>
            )}
            {collapsed && hrAdminOpen && (
              <CollapsedDropdown className="w-56">
                <NavItem
                  to="/org/hr/list"
                  icon={<i className="fas fa-address-book text-xs" aria-hidden></i>}
                  label="HR Directory"
                  onClick={() => { setHrAdminOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/org/hr/create"
                  icon={<i className="fas fa-user-plus text-xs" aria-hidden></i>}
                  label="Create HR"
                  onClick={() => { setHrAdminOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/org/hr/assign"
                  icon={<i className="fas fa-random text-xs" aria-hidden></i>}
                  label="Assign HR"
                  onClick={() => { setHrAdminOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </CollapsedDropdown>
            )}
          </div>
        )}

        {isHr && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('hrWorkforce')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="My Workforce"
              icon={<i className="fas fa-people-group"></i>}
              isOpen={hrWorkforceOpen}
              onClick={() => handleDropdownToggle('hrWorkforce')}
              collapsed={collapsed}
              iconColorClass="text-primary-500"
              {...guardProps}
            />
            {!collapsed && hrWorkforceOpen && (
              <div className="mt-1 space-y-1 pl-10">
                <NavItem
                  to="/hr/employees"
                  icon={<i className="fas fa-users text-xs" aria-hidden></i>}
                  label="Assigned Team"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/leaves?mode=control"
                  isActiveOverride={normalizedCurrentPath === "/hrms/leaves" && currentSearchMode === "control"}
                  icon={<i className="fas fa-clipboard-check text-xs" aria-hidden></i>}
                  label="Leave Control"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hr/attendance"
                  icon={<i className="fas fa-clock text-xs" aria-hidden></i>}
                  label="Attendance Monitor"
                  onClick={onNavigate}
                  collapsed={collapsed}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </div>
            )}
            {collapsed && hrWorkforceOpen && (
              <CollapsedDropdown className="w-56">
                <NavItem
                  to="/hr/employees"
                  icon={<i className="fas fa-users text-xs" aria-hidden></i>}
                  label="Assigned Team"
                  onClick={() => { setHrWorkforceOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/leaves?mode=control"
                  isActiveOverride={normalizedCurrentPath === "/hrms/leaves" && currentSearchMode === "control"}
                  icon={<i className="fas fa-clipboard-check text-xs" aria-hidden></i>}
                  label="Leave Control"
                  onClick={() => { setHrWorkforceOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/hr/attendance"
                  icon={<i className="fas fa-clock text-xs" aria-hidden></i>}
                  label="Attendance Monitor"
                  onClick={() => { setHrWorkforceOpen(false); onNavigate?.(); }}
                  collapsed={false}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </CollapsedDropdown>
            )}
          </div>
        )}

        {showPayroll && (
          <div className="relative" onMouseEnter={() => handleMouseEnter('payroll')} onMouseLeave={handleMouseLeave}>
            <SectionHeader
              title="Payroll"
              icon={<i className="fas fa-calculator" aria-hidden></i>}
              isOpen={payrollOpen}
              onClick={() => handleDropdownToggle('payroll')}
              collapsed={collapsed}
              iconColorClass="text-emerald-500"
              {...guardProps}
            />
            {!collapsed && payrollOpen && (
              <div className="mt-1 pl-6">
                {renderPayrollMenuItems(onNavigate)}
              </div>
            )}
            {collapsed && payrollOpen && (
              <CollapsedDropdown className="w-64">
                {renderPayrollMenuItems(() => { setPayrollOpen(false); onNavigate?.(); })}
              </CollapsedDropdown>
            )}
          </div>
        )}

      </div>
    );
  }

  // --- RENDER DESKTOP DUAL COLUMN SIDEBAR ---
  const computedTotalSidebarWidth = 80 + (secondarySidebarOpen ? secondarySidebarWidth : 0);

  return (
    <div
      ref={containerRef}
      className="h-full flex relative select-none overflow-visible"
      style={{ width: computedTotalSidebarWidth }}
    >
      {/* Primary Sidebar - Narrow Icon Bar */}
      <aside
        className="relative h-full flex flex-col border-r border-primary-100/40 z-50 bg-gradient-to-b from-primary-50/90 to-primary-100/50 overflow-visible"
        style={{
          width: '80px'
        }}
      >
        {/* Logo / Profile Image */}
        <div
          className="h-11 flex items-center justify-center border-b border-primary-100/40 cursor-pointer hover:opacity-85 transition-opacity shrink-0"
          onClick={() => {
            window.location.href = '/hrms';
          }}
          title={profile?.name || 'User Profile'}
        >
          {effectiveProfileImage ? (
            <img
              src={effectiveProfileImage}
              alt={profile?.name || 'Profile'}
              className="h-8 w-8 object-cover shadow-sm rounded-lg border border-white/80"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/icons/v-logo.png';
              }}
            />
          ) : profile?.name ? (
            <Avatar name={profile.name} size="sm" className="rounded-lg border border-white/80 shadow-sm" />
          ) : (
            <img src="/icons/v-logo.png" alt="Vishray Logo" className="h-7 w-7 object-contain shadow-sm rounded-md" />
          )}
        </div>

        {/* Category Icons list */}
        <nav className="flex-1 py-6 overflow-visible flex flex-col items-center space-y-3">
          {visibleCategories.map((category) => {
            const isActive = activeCategory === category.id;
            return (
              <div key={category.id} className="relative group">
                <button
                  type="button"
                  onClick={() => {
                    if (activeCategory === category.id) {
                      setSecondarySidebarOpen(!secondarySidebarOpen);
                    } else {
                      setActiveCategory(category.id);
                      setSecondarySidebarOpen(true);
                    }
                  }}
                  className={`w-12 h-12 flex items-center justify-center rounded-xl transition-all duration-200 border border-transparent shadow-sm ${isActive
                    ? 'bg-primary text-white shadow-md shadow-primary-200/50 scale-105 font-bold border-primary-500'
                    : 'text-neutral-500 bg-white/70 hover:bg-neutral-50 hover:text-primary hover:border-neutral-100'
                    }`}
                  aria-label={category.label}
                >
                  <i className={`${category.icon} text-lg`} />
                </button>
                {/* Custom Tooltip */}
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-neutral-900 text-white text-xs font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-[9999] shadow-xl">
                  {category.label}
                  <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="p-4 border-t border-neutral-100 flex flex-col items-center space-y-3 shrink-0">
          <div className="relative group">
            <button
              type="button"
              onClick={() => setSidebarPinned(!sidebarPinned)}
              className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors border border-transparent ${sidebarPinned ? 'text-primary-700 bg-primary/10 border-primary/20' : 'text-neutral-400 bg-white/50 hover:bg-neutral-50 hover:text-neutral-600'
                }`}
              aria-label={sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}
            >
              <i className={`fas ${sidebarPinned ? 'fa-thumbtack-slash' : 'fa-thumbtack'}`} />
            </button>
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-neutral-900 text-white text-xs font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-[9999] shadow-xl">
              {sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
            </div>
          </div>

          <div className="relative group">
            <button
              type="button"
              onClick={() => setSecondarySidebarOpen(!secondarySidebarOpen)}
              className="w-10 h-10 flex items-center justify-center rounded-xl text-neutral-400 bg-white/50 border border-transparent hover:bg-neutral-50 hover:text-neutral-600 transition-colors"
              aria-label={secondarySidebarOpen ? 'Collapse menu' : 'Expand menu'}
            >
              <i className={`fas ${secondarySidebarOpen ? 'fa-chevron-left' : 'fa-chevron-right'}`} />
            </button>
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-neutral-900 text-white text-xs font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-[9999] shadow-xl">
              {secondarySidebarOpen ? 'Collapse menu' : 'Expand menu'}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-neutral-900" />
            </div>
          </div>
        </div>
      </aside>

      {/* Secondary Sidebar - Detail panel */}
      <aside
        className={`h-full flex flex-col bg-gradient-to-b from-white via-primary-50/10 to-primary-50/30 border-r border-primary-100/30 transition-all duration-300 relative overflow-visible ${secondarySidebarOpen ? 'opacity-100 z-40' : 'opacity-0 pointer-events-none -z-10'
          }`}
        style={{ width: secondarySidebarOpen ? secondarySidebarWidth : 0 }}
        onMouseLeave={() => {
          if (!sidebarPinned && secondarySidebarOpen) {
            setSecondarySidebarOpen(false);
          }
        }}
      >
        {/* Brand header */}
        <div className="h-11 flex flex-col justify-center px-4 border-b border-primary-100/40 bg-gradient-to-br from-primary-50/30 to-white/50 shrink-0">
          <span className="text-neutral-900 font-bold text-sm leading-none tracking-tight truncate" title={organizationName}>{organizationName}</span>
          <span className="text-primary text-[9px] uppercase font-bold tracking-widest mt-0.5">Management Portal</span>
        </div>

        {/* Scrollable menu contents */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 sidebar-scrollbar">
          <div className="px-3 pt-1 text-[11px] font-semibold text-neutral-400 uppercase tracking-[0.08em] mb-1">
            {visibleCategories.find(c => c.id === activeCategory)?.label}
          </div>

          {activeCategory === 'dashboard' && (
            <div className="space-y-1">
              <NavItem to="/hrms" icon={<i className="fas fa-chart-pie" />} label="Dashboard" onClick={onNavigate} collapsed={false} end={true} iconColorClass="text-primary" {...guardProps} />
              {profile?.id && !isTeamOnlyHrms && (
                <NavItem to={`/hrms/employees/${profile.id}`} icon={<i className="fas fa-user-circle" />} label="My Profile" onClick={onNavigate} collapsed={false} end={true} iconColorClass="text-zinc-500" {...guardProps} />
              )}
              {showEmployees && (
                <NavItem to="/hrms/employees" icon={<i className="fas fa-users" />} label="Employees" onClick={onNavigate} collapsed={false} end={true} iconColorClass="text-primary-600" {...guardProps} />
              )}
              {showDepartments && (
                <NavItem to="/hrms/department" icon={<i className="fas fa-sitemap text-xs" />} label="Department" onClick={onNavigate} collapsed={false} iconColorClass="text-lime-600" {...guardProps} />
              )}
              {showTopLevelManageNotices && (
                <NavItem to="/hr/notices" icon={<i className="fas fa-bullhorn" />} label="Manage Notices" onClick={onNavigate} collapsed={false} iconColorClass="text-amber-500" {...guardProps} />
              )}
            </div>
          )}

          {activeCategory === 'selfService' && (
            <div className="space-y-1">
              <NavItem to="/hrms/me" end={true} icon={<i className="fas fa-home text-xs" />} label="Portal Home" onClick={onNavigate} collapsed={false} iconColorClass="text-primary" {...guardProps} />
              <NavItem to="/hrms/me/profile" icon={<i className="fas fa-user-circle text-xs" />} label="My Profile" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-500" {...guardProps} />
              {isEssModuleAllowed(portalSettings, profile?.role, 'attendance') && (
                <NavItem to="/hrms/me/attendance" icon={<i className="fas fa-calendar-check text-xs" />} label="My Attendance" onClick={onNavigate} collapsed={false} iconColorClass="text-primary-600" {...guardProps} />
              )}
              {isEssModuleAllowed(portalSettings, profile?.role, 'leaves') && (
                <NavItem to="/hrms/me/leaves" icon={<i className="fas fa-calendar-times text-xs" />} label="My Leaves" onClick={onNavigate} collapsed={false} iconColorClass="text-amber-500" {...guardProps} />
              )}
              {!isTeamOnlyHrms && isEssModuleAllowed(portalSettings, profile?.role, 'payslips') && (
                <NavItem to="/hrms/me/pay" icon={<i className="fas fa-wallet text-xs" />} label="My Pay & Loans" onClick={onNavigate} collapsed={false} iconColorClass="text-emerald-600" {...guardProps} />
              )}
              {isEssModuleAllowed(portalSettings, profile?.role, 'documents') && (
                <NavItem to="/hrms/me/documents" icon={<i className="fas fa-folder-open text-xs" />} label="My Documents" onClick={onNavigate} collapsed={false} iconColorClass="text-blue-500" {...guardProps} />
              )}
              {isEssModuleAllowed(portalSettings, profile?.role, 'requests') && (
                <NavItem to="/hrms/me/requests" icon={<i className="fas fa-list-check text-xs" />} label="My Requests" onClick={onNavigate} collapsed={false} iconColorClass="text-purple-500" {...guardProps} />
              )}
              {isEssModuleAllowed(portalSettings, profile?.role, 'helpdesk') && (
                <NavItem to="/hrms/me/helpdesk" icon={<i className="fas fa-headset text-xs" />} label="Helpdesk Support" onClick={onNavigate} collapsed={false} iconColorClass="text-rose-500" {...guardProps} />
              )}
              {isEssModuleAllowed(portalSettings, profile?.role, 'directory') && (
                <NavItem to="/hrms/me/directory" icon={<i className="fas fa-users-rectangle text-xs" />} label="Company Directory" onClick={onNavigate} collapsed={false} iconColorClass="text-emerald-500" {...guardProps} />
              )}
              {isEssModuleAllowed(portalSettings, profile?.role, 'policies') && (
                <NavItem to="/hrms/me/policies" icon={<i className="fas fa-book-bookmark text-xs" />} label="Policies & Handbook" onClick={onNavigate} collapsed={false} iconColorClass="text-primary-500" {...guardProps} />
              )}
              {isEssModuleAllowed(portalSettings, profile?.role, 'resignation') && (
                <NavItem to="/hrms/me/resignation" icon={<i className="fas fa-door-open text-xs" />} label="Resignation & Exit" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-500" {...guardProps} />
              )}
              {(isAdministrator || isOrganization || isHr || isManager || hasTeamVisibility(profile)) && (
                <>
                  <div className="pt-2 mt-2 border-t border-neutral-100/80 px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    Manager & Approvals
                  </div>
                  {isEssModuleAllowed(portalSettings, profile?.role, 'team') && (
                    <NavItem to="/hrms/me/team" icon={<i className="fas fa-users text-xs" />} label="My Team" onClick={onNavigate} collapsed={false} iconColorClass="text-primary-600" {...guardProps} />
                  )}
                  {isEssModuleAllowed(portalSettings, profile?.role, 'approvals') && (
                    <NavItem to="/hrms/me/approvals" icon={<i className="fas fa-inbox text-xs" />} label="Approvals Inbox" onClick={onNavigate} collapsed={false} iconColorClass="text-amber-600" {...guardProps} />
                  )}
                </>
              )}
              <div className="pt-2 mt-2 border-t border-neutral-100/80">
                <NavItem to="/hrms/me/settings" icon={<i className="fas fa-sliders-h text-xs" />} label="Preferences" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-500" {...guardProps} />
              </div>
            </div>
          )}

          {activeCategory === 'portalSetup' && (isAdministrator || isOrganization || isHr) && (
            <div className="space-y-1">
              <NavItem to="/hrms/portal/general" icon={<i className="fas fa-paint-roller text-xs" />} label="General & Branding" onClick={onNavigate} collapsed={false} iconColorClass="text-primary-600" {...guardProps} />
              <NavItem to="/hrms/portal/modules" icon={<i className="fas fa-toggle-on text-xs" />} label="Modules & Access" onClick={onNavigate} collapsed={false} iconColorClass="text-blue-500" {...guardProps} />
              <NavItem to="/hrms/portal/workflows" icon={<i className="fas fa-user-shield text-xs" />} label="Profile & Approvals" onClick={onNavigate} collapsed={false} iconColorClass="text-purple-500" {...guardProps} />
              <NavItem to="/hrms/portal/announcements" icon={<i className="fas fa-bullhorn text-xs" />} label="Announcements & Policies" onClick={onNavigate} collapsed={false} iconColorClass="text-amber-500" {...guardProps} />
              <NavItem to="/hrms/portal/helpdesk" icon={<i className="fas fa-headset text-xs" />} label="Helpdesk & Notifications" onClick={onNavigate} collapsed={false} iconColorClass="text-rose-500" {...guardProps} />
              <NavItem to="/hrms/portal/dashboard" icon={<i className="fas fa-table-cells-large text-xs" />} label="Dashboard & Calendar" onClick={onNavigate} collapsed={false} iconColorClass="text-emerald-500" {...guardProps} />
              <NavItem to="/hrms/portal/audit" icon={<i className="fas fa-history text-xs" />} label="Portal Audit Logs" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-500" {...guardProps} />
            </div>
          )}

          {activeCategory === 'attendance' && showAttendance && (
            <div className="space-y-1">
              {isOrganization || isHr || isManager || hasTeamVisibility(profile) || canManageShiftsOrDays ? (
                <>
                  <NavItem to={isHr ? "/hr/attendance" : "/hrms/attendance"} icon={<i className="fas fa-list text-xs" />} label="Attendance Records" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  {canManageManualAttendance && (
                    <NavItem to="/hrms/attendance/manual" icon={<i className="fas fa-edit text-xs" />} label="Manual Attendance" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {canManageShiftsOrDays && (
                    <NavItem to="/hrms/shifts" icon={<i className="fas fa-business-time text-xs" />} label="Working Schedules" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {(isAdministrator || isOrganization || isHr) && (
                    <NavItem to="/hrms/today-attendance" icon={<i className="fas fa-calendar-check text-xs" />} label="Attendance Summary" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                </>
              ) : (
                <NavItem to="/hrms/attendance" icon={<i className="fas fa-calendar-check" />} label="Attendance" onClick={onNavigate} collapsed={false} iconColorClass="text-emerald-500" {...guardProps} />
              )}
            </div>
          )}

          {activeCategory === 'leaves' && showLeaves && renderLeavesMenuItems(onNavigate)}

          {activeCategory === 'workforce' && (
            <div className="space-y-1">
              {isOrganization && (
                <>
                  <NavItem to="/org/hr/list" icon={<i className="fas fa-address-book text-xs" />} label="HR Directory" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/org/hr/create" icon={<i className="fas fa-user-plus text-xs" />} label="Create HR" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/org/hr/assign" icon={<i className="fas fa-random text-xs" />} label="Assign HR" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}
              {isHr && (
                <>
                  <NavItem to="/hr/employees" icon={<i className="fas fa-users text-xs" />} label="Assigned Team" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/hrms/leaves?mode=control" isActiveOverride={normalizedCurrentPath === "/hrms/leaves" && currentSearchMode === "control"} icon={<i className="fas fa-clipboard-check text-xs" />} label="Leave Control" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  <NavItem to="/hr/attendance" icon={<i className="fas fa-clock text-xs" />} label="Attendance Monitor" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                </>
              )}
              {showBoarding && (
                <>
                  {canAccessOnboarding && (
                    <NavItem to="/hrms/onboarding" icon={<i className="fas fa-user-plus text-xs" />} label="Onboarding" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {canAccessOffboarding && (
                    <NavItem to="/hrms/offboarding" icon={<i className="fas fa-user-minus text-xs" />} label="Offboarding" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {(isOrganization || isHr) && canManageOnboarding && (
                    <NavItem to="/hrms/onboarding/checklists" icon={<i className="fas fa-list-check text-xs" />} label="Onboarding Checklists" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {(isOrganization || isHr) && canManageOffboarding && (
                    <NavItem to="/hrms/offboarding/checklists" icon={<i className="fas fa-list-check text-xs" />} label="Offboarding Checklists" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {isAgent && canManageOffboarding && (
                    <NavItem to="/hrms/offboarding/my" icon={<i className="fas fa-user-shield text-xs" />} label="My Offboarding" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                </>
              )}
            </div>
          )}

          {activeCategory === 'performance' && showPerformance && (
            <div className="space-y-1">
              {isTeamOnlyHrms ? (
                <NavItem to="/hrms/team-performance" icon={<i className="fas fa-users-cog" />} label="Team Performance" onClick={onNavigate} collapsed={false} iconColorClass="text-purple-500" {...guardProps} />
              ) : isOther || isAgent ? (
                <NavItem to="/hrms/performance" icon={<i className="fas fa-chart-line" />} label="Performance" onClick={onNavigate} collapsed={false} iconColorClass="text-purple-500" {...guardProps} />
              ) : (
                <>
                  {!isOrganization && (
                    <NavItem to="/hrms/performance" icon={<i className="fas fa-chart-bar text-xs" />} label="My Performance" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                    <NavItem to="/hrms/team-performance" icon={<i className="fas fa-users-cog text-xs" />} label="Team Performance" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {showAppraisal && (
                    <NavItem to="/hrms/appraisal" icon={<i className="fas fa-award text-xs" />} label="Appraisal Center" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                </>
              )}
            </div>
          )}

          {activeCategory === 'recruitment' && (canManageRecruitment || (isHr && canManageRecruitment)) && (
            <div className="space-y-1">
              <NavItem to="/hrms/job-applications" icon={<i className="fas fa-file-lines text-xs" />} label="Recruitment Dashboard" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              <NavItem to="/hrms/recruitment/create-application" icon={<i className="fas fa-file-upload text-xs" />} label="Create Application" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
              <NavItem to="/hrms/recruitment" icon={<i className="fas fa-user-tie text-xs" />} label="Hiring" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
            </div>
          )}

          {activeCategory === 'documents' && showDocuments && (
            <div className="space-y-1">
              {isTeamOnlyHrms ? (
                <NavItem to="/hrms/team-documents" icon={<i className="fas fa-users-cog" />} label="Team Documents" onClick={onNavigate} collapsed={false} iconColorClass="text-blue-500" {...guardProps} />
              ) : isOther || isAgent ? (
                <>
                  <NavItem to="/hrms/documents" icon={<i className="fas fa-file-alt" />} label="My Documents" onClick={onNavigate} collapsed={false} iconColorClass="text-blue-500" {...guardProps} />
                  {hasTeamVisibility(profile) && (
                    <NavItem to="/hrms/team-documents" icon={<i className="fas fa-users-cog" />} label="Team Documents" onClick={onNavigate} collapsed={false} iconColorClass="text-blue-500" {...guardProps} />
                  )}
                </>
              ) : (
                <>
                  <NavItem to="/hrms/documents" icon={<i className="fas fa-file-alt text-xs" />} label="My Documents" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                    <NavItem to="/hrms/team-documents" icon={<i className="fas fa-users-cog text-xs" />} label="Team Documents" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                  {(isAdministrator || isOrganization || isHr) && canManageDocuments && (
                    <NavItem to="/hrms/ManageDocuments" icon={<i className="fas fa-folder-open text-xs" />} label="Manage Documents" onClick={onNavigate} collapsed={false} iconColorClass="text-neutral-400" {...guardProps} />
                  )}
                </>
              )}
            </div>
          )}

          {activeCategory === 'tasks' && showTasks && (
            <div className="space-y-1">
              <NavItem to="/hrms/tasks" icon={<i className="fas fa-list-check" />} label={isTeamOnlyHrms ? "Hrms Tasks" : (isHr || isManager || isAgent || isOther ? "My Tasks" : "Task Management")} onClick={onNavigate} collapsed={false} iconColorClass="text-indigo-500" {...guardProps} />
              {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                <NavItem to="/hrms/team-performance" icon={<i className="fas fa-users-cog" />} label="Team Performance" onClick={onNavigate} collapsed={false} iconColorClass="text-purple-500" {...guardProps} />
              )}
              {showAppraisal && (
                <NavItem to="/hrms/appraisal" icon={<i className="fas fa-award" />} label="Appraisal Center" onClick={onNavigate} collapsed={false} iconColorClass="text-amber-500" {...guardProps} />
              )}
            </div>
          )}

          {activeCategory === 'payroll' && showPayroll && renderPayrollMenuItems(onNavigate)}

        </div>

        {/* Resize handle */}
        {secondarySidebarOpen && (
          <div
            className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-primary/30 active:bg-primary/50 transition-colors flex items-center justify-center group/resize z-50"
            onMouseDown={handleResizeStart}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
          >
            <span className="w-0.5 h-12 rounded-full bg-neutral-200 group-hover/resize:bg-primary transition-colors" />
          </div>
        )}
      </aside>
    </div>
  );
}
