import { NavLink, useLocation } from "react-router-dom";
import { useState, useEffect, useRef, type MouseEvent, useMemo } from "react";
import { useProfile } from "@shared/hooks/useProfile";
import { useHRMSOrganization } from "@shared/hooks/useHRMSOrganization";
import { LeaveService } from "@hrms/leaves/api/leaveService";
import { canOpenAssets } from "@hrms/assets/utils/assetAccess";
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
import { useVisibleReports } from "@shared/reports/useVisibleReports";
import { REPORT_HOMES } from "@shared/utils/reportMenus";
import { isEssModuleAllowed } from "@hrms/self-service/utils/essModuleAccess";

type DisabledAttemptHandler = (to?: string) => void;

function NavItem({
  to,
  icon,
  label,
  onClick,
  end,
  activePaths,
  isActiveOverride,
  badge,
  disabled = false,
  guardActive = false,
  onDisabledAttempt,
  iconColorClass = "text-neutral-500",
  isSubItem = false,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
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
        return `relative flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
          effectiveActive
            ? "bg-primary/10 text-primary-700"
            : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        }`;
      }}
    >
      {({ isActive: linkActive }) => {
        const effectiveActive = resolvedCustomActive !== undefined ? resolvedCustomActive : linkActive;
        return (
          <>
            {effectiveActive && (
              <span
                aria-hidden
                className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary"
              />
            )}
            <span
              aria-hidden
              className={`flex h-5 w-5 shrink-0 items-center justify-center text-[13px] transition-colors duration-150 ${
                effectiveActive ? "text-primary" : iconColorClass
              }`}
            >
              {icon}
            </span>
            <span
              className={`min-w-0 flex-1 truncate leading-snug ${
                isSubItem ? "text-[13px]" : "text-[13px]"
              } ${effectiveActive ? "font-semibold" : "font-medium"}`}
            >
              {label}
            </span>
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

const CATEGORY_DEFINITIONS = [
  { id: "dashboard", label: "Dashboard & Notice", shortLabel: "Dashboard", icon: "fas fa-chart-pie", keywords: "home employees departments manage notices tutorials help video learn" },
  { id: "selfService", label: "Self Service", shortLabel: "Self Service", icon: "fas fa-user-circle", keywords: "my profile portal home me pay loans salary leaves attendance documents requests helpdesk support company directory policies handbook resignation exit approvals inbox team preferences assets laptop" },
  { id: "attendance", label: "Attendance", shortLabel: "Attendance", icon: "fas fa-calendar-check", keywords: "records manual shifts working schedules summary today biometric" },
  { id: "leaves", label: "Leaves", shortLabel: "Leaves", icon: "fas fa-calendar-times", keywords: "apply leave requests balance team calendar holidays types policies setup control" },
  { id: "workforce", label: "Workforce & Boarding", shortLabel: "Workforce", icon: "fas fa-users-cog", keywords: "hr directory create assign assigned team onboarding offboarding checklists my" },
  { id: "performance", label: "Performance", shortLabel: "Performance", icon: "fas fa-chart-line", keywords: "my team appraisal center" },
  { id: "recruitment", label: "Recruitment", shortLabel: "Recruitment", icon: "fas fa-user-tie", keywords: "job applications create hiring pipeline" },
  { id: "documents", label: "Documents", shortLabel: "Documents", icon: "fas fa-file", keywords: "my team manage documents vault" },
  { id: "tasks", label: "Tasks", shortLabel: "Tasks", icon: "fas fa-list-check", keywords: "my hrms task management" },
  { id: "payroll", label: "Payroll", shortLabel: "Payroll", icon: "fas fa-calculator", keywords: "dashboard monthly run employee salary payslips reports masters setup settings" },
  { id: "assets", label: "Assets", shortLabel: "Assets", icon: "fas fa-laptop", keywords: "asset management laptop device hardware software assignment return request maintenance warranty audit depreciation barcode sticker" },
  { id: "reports", label: "Reports", shortLabel: "Reports", icon: "fas fa-chart-column", keywords: "print employee attendance leaves salary register pf esi pt bank assets" },
  { id: "portalSetup", label: "Portal Setup", shortLabel: "Portal Setup", icon: "fas fa-sliders-h", keywords: "general branding modules access profile workflows approvals announcements policies helpdesk notifications dashboard calendar audit logs" },
] as const;

type CategoryId = (typeof CATEGORY_DEFINITIONS)[number]["id"];

function getCategoryFromPath(path: string): CategoryId {
  if (path.startsWith("/hrms/portal")) return "portalSetup";
  if (path.startsWith(REPORT_HOMES.hrms)) return "reports";
  if (path.startsWith("/hrms/assets")) return "assets";
  if (path.startsWith("/hrms/me")) return "selfService";
  if (
    path.startsWith("/hrms/employees") ||
    path.startsWith("/hrms/department") ||
    path === "/hrms" ||
    path.startsWith("/hr/notices") ||
    path === "/hrms/tutorials"
  ) {
    return "dashboard";
  }
  if (path.startsWith("/hrms/payroll") || path.startsWith("/hrms/my-salary")) return "payroll";
  if (
    path.startsWith("/hrms/attendance") ||
    path.startsWith("/hrms/today-attendance") ||
    path.startsWith("/hrms/shifts") ||
    path.startsWith("/hrms/biometric") ||
    path.startsWith("/hr/attendance")
  ) {
    return "attendance";
  }
  if (path.startsWith("/hrms/leaves") || path.startsWith("/hr/leaves")) return "leaves";
  if (path.startsWith("/hrms/tasks")) return "tasks";
  if (
    path.startsWith("/hrms/performance") ||
    path.startsWith("/hrms/team-performance") ||
    path.startsWith("/hrms/appraisal")
  ) {
    return "performance";
  }
  if (path.startsWith("/hrms/recruitment") || path.startsWith("/hrms/job-applications")) return "recruitment";
  if (
    path.startsWith("/hrms/documents") ||
    path.startsWith("/hrms/team-documents") ||
    path.startsWith("/hrms/ManageDocuments")
  ) {
    return "documents";
  }
  if (
    path.startsWith("/org/hr") ||
    path.startsWith("/hr/") ||
    path.startsWith("/hrms/onboarding") ||
    path.startsWith("/hrms/offboarding")
  ) {
    return "workforce";
  }
  return "dashboard";
}

export default function HRMSSidebarNav({
  onNavigate,
  isMobile = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  isMobile?: boolean;
}) {
  const { data: profile } = useProfile();
  const { data: portalSettings } = usePortalSettings();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();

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
    window.addEventListener("profile-image-preview", handleProfilePreview as EventListener);
    window.addEventListener("sessionUpdated", handleSessionUpdate as EventListener);
    return () => {
      window.removeEventListener("profile-image-preview", handleProfilePreview as EventListener);
      window.removeEventListener("sessionUpdated", handleSessionUpdate as EventListener);
    };
  }, []);

  const effectiveProfileImage =
    profileImageOverride !== undefined ? profileImageOverride : profile?.profile_image;

  const [organizationName, setOrganizationName] = useState<string>("HRMSHUB");

  useEffect(() => {
    const fetchOrg = async () => {
      if (!profile) return;
      if (profile.role === "organization") {
        setOrganizationName(profile.name || "HRMSHUB");
        return;
      }
      let targetOrgId = profile.organization_id;
      if (profile.role === "administrator") {
        targetOrgId = localStorage.getItem("hrms_selected_organization_id");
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

    window.addEventListener("hrmsOrgChanged", fetchOrg);
    return () => {
      window.removeEventListener("hrmsOrgChanged", fetchOrg);
    };
  }, [profile]);

  const [leaveSetupOpen, setLeaveSetupOpen] = useState(true);
  const [payrollMastersOpen, setPayrollMastersOpen] = useState(true);
  const [mobileFilter, setMobileFilter] = useState("");
  const [mobileOpenSections, setMobileOpenSections] = useState<Record<string, boolean>>(() => {
    const active = getCategoryFromPath(window.location.pathname);
    return { [active]: true };
  });

  const { organizationId: effectiveOrgId } = useHRMSOrganization();
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);

  const isAdministrator = profile?.role === "administrator";
  const isOrganization = profile?.role === "organization";
  const isHr = profile?.role === "hr";
  const isManager = profile?.role === "manager";
  const isAgent = profile?.role === "agent";
  const isOther = profile?.role === "other";
  const { permissions: contextPermissions, hasPermission } = usePermissions();

  const hasPersonalHrms = hasFeatureSync(profile, "personal_hrms");
  const hasFullHrms = hasFeatureSync(profile, "hrms") || isHr || isAdministrator || isOrganization;

  const { guardState: navigationGuard, attemptNavigation: attemptGuardNavigation } = useNavigationGuard();
  const guardProps = useMemo(
    () => ({
      disabled: navigationGuard.visualDisabled,
      guardActive: navigationGuard.disabled,
      onDisabledAttempt: (to?: string) => void attemptGuardNavigation(to || "#"),
    }),
    [navigationGuard.visualDisabled, navigationGuard.disabled, attemptGuardNavigation],
  );

  // Permission checks
  const canViewEmployees =
    isAdministrator ||
    isOrganization ||
    isHr ||
    hasPermissionSync(profile, "view_employees", contextPermissions) ||
    hasPermissionSync(profile, "create_employees", contextPermissions);
  const canViewAssets = canOpenAssets(profile, hasPermission);
  const reports = useVisibleReports("hrms");
  const hasReports = reports.length > 0;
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
    (isAdministrator ||
      isOrganization ||
      isHr ||
      hasPermissionSync(profile, "manage_payroll_management", contextPermissions) ||
      hasPermissionSync(profile, "view_payroll", contextPermissions) ||
      hasPermissionSync(profile, "generate_payroll", contextPermissions) ||
      hasPermissionSync(profile, "configure_payroll", contextPermissions) ||
      hasPermissionSync(profile, "approve_payroll_admin", contextPermissions) ||
      hasPermissionSync(profile, "approve_payroll_org", contextPermissions) ||
      hasFeatureSync(profile, "hrms_payroll"));
  const canManageDepartments =
    !isAgent &&
    (isAdministrator ||
      isOrganization ||
      hasPermissionSync(profile, "manage_departments", contextPermissions));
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

  const showEmployees =
    (isAdministrator || isOrganization || isHr || isManager || hasTeamVisibility(profile)) &&
    canViewEmployees &&
    hasFeatureSync(profile, "hrms_employees");
  const showAttendance =
    (canManageAttendance || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) &&
    (hasFeatureSync(profile, "hrms_attendance") || hasPersonalHrms);
  const showLeaves =
    (canApproveLeaves || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) &&
    (hasFeatureSync(profile, "hrms_leaves") || hasPersonalHrms);
  const showPerformance =
    (canManagePerformance || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) &&
    (hasFeatureSync(profile, "hrms_performance") || hasPersonalHrms);
  const showAppraisal =
    (isAdministrator || isOrganization || isHr) && hasFeatureSync(profile, "hrms_appraisal");
  const showDocuments =
    hasFullHrms &&
    (canManageDocuments || isOrganization || isHr || isManager || isAgent || isOther) &&
    hasFeatureSync(profile, "hrms_documents");
  const showTasks =
    (isAdministrator || isOrganization || isHr || isManager || isAgent || isOther || hasPersonalHrms) &&
    (hasFeatureSync(profile, "hrms_tasks") || hasPersonalHrms);
  const showBoarding =
    (canManageOnboarding || canManageOffboarding) &&
    !isAgent &&
    !isOther &&
    !isAdministrator &&
    hasFeatureSync(profile, "hrms_onboarding");
  const canAccessOnboarding =
    (isOrganization || isHr || isManager || hasTeamVisibility(profile)) && canManageOnboarding;
  const canAccessOffboarding =
    (isOrganization || isHr || isManager || hasTeamVisibility(profile)) && canManageOffboarding;
  const showDepartments =
    !isAgent && (canManageDepartments || isHr || isOrganization) && hasFeatureSync(profile, "hrms_departments");
  const showManageNotices = isAdministrator || isOrganization || isHr;
  const showTopLevelManageNotices = showManageNotices && !isOrganization;

  const [activeCategory, setActiveCategory] = useState<CategoryId>(() =>
    getCategoryFromPath(window.location.pathname),
  );
  const [secondarySidebarOpen, setSecondarySidebarOpen] = useState(true);
  const [sidebarPinned, setSidebarPinned] = useState(() => {
    if (typeof window === "undefined") return true;
    const stored = window.localStorage.getItem("hrms_sidebar_pinned");
    return stored !== "false";
  });
  const [secondarySidebarWidth, setSecondarySidebarWidth] = useState(() => {
    if (typeof window === "undefined") return 228;
    const stored = window.localStorage.getItem("hrms_secondary_sidebar_width");
    const parsed = stored ? parseInt(stored, 10) : NaN;
    if (!Number.isNaN(parsed)) {
      return Math.min(420, Math.max(200, parsed));
    }
    return 228;
  });
  const [isResizingSecondary, setIsResizingSecondary] = useState(false);

  // Sync activeCategory with pathname on route changes
  useEffect(() => {
    const matched = getCategoryFromPath(location.pathname);
    setActiveCategory(matched);
    if (isMobile) {
      setMobileOpenSections((prev) => ({ ...prev, [matched]: true }));
    }
    if (location.pathname.startsWith("/hrms/payroll/masters")) {
      setPayrollMastersOpen(true);
    }
    const mode = new URLSearchParams(location.search).get("mode");
    if (
      location.pathname.startsWith("/hrms/leaves/types") ||
      location.pathname.startsWith("/hrms/leaves/policy") ||
      mode === "control"
    ) {
      setLeaveSetupOpen(true);
    }
  }, [location.pathname, location.search, isMobile]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("hrms_secondary_sidebar_width", String(secondarySidebarWidth));
  }, [secondarySidebarWidth]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("hrms_sidebar_pinned", String(sidebarPinned));
  }, [sidebarPinned]);

  useEffect(() => {
    if (!isResizingSecondary || typeof window === "undefined") return;
    const handleMouseMove = (event: globalThis.MouseEvent) => {
      const primaryLeft = 72;
      const nextWidth = Math.min(420, Math.max(200, event.clientX - primaryLeft));
      setSecondarySidebarWidth(nextWidth);
    };
    const stopResizing = () => setIsResizingSecondary(false);
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", stopResizing);
    document.body.classList.add("select-none", "cursor-col-resize");
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", stopResizing);
      document.body.classList.remove("select-none", "cursor-col-resize");
    };
  }, [isResizingSecondary]);

  const handleResizeStart = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsResizingSecondary(true);
  };

  const visibleCategories = useMemo(() => {
    return CATEGORY_DEFINITIONS.filter((category) => {
      switch (category.id) {
        case "dashboard":
          return true;
        case "selfService":
          return true;
        case "portalSetup":
          return isAdministrator || isOrganization || isHr;
        case "reports":
          return hasReports;
        case "assets":
          return canViewAssets;
        case "attendance":
          return showAttendance;
        case "leaves":
          return showLeaves;
        case "workforce":
          return isOrganization || isHr || showBoarding;
        case "performance":
          return !isOrganization && showPerformance;
        case "recruitment":
          return canManageRecruitment;
        case "documents":
          return showDocuments;
        case "tasks":
          return showTasks;
        case "payroll":
          return canViewPayrollNative;
        default:
          return false;
      }
    });
  }, [
    isAdministrator,
    isOrganization,
    isHr,
    canViewAssets,
    hasReports,
    showAttendance,
    showLeaves,
    showBoarding,
    showPerformance,
    canManageRecruitment,
    showDocuments,
    showTasks,
    canViewPayrollNative,
  ]);

  const normalizedCurrentPath = location.pathname.replace(/\/+$/, "") || "/";
  const currentSearchMode = new URLSearchParams(location.search).get("mode");

  // Single source of truth for category items (shared by desktop & mobile!)
  const renderCategoryItems = (categoryId: CategoryId, handleItemClick?: () => void) => {
    switch (categoryId) {
      case "dashboard":
        return (
          <div className="space-y-0.5">
            <NavItem
              to="/hrms"
              icon={<i className="fas fa-chart-pie" />}
              label="Dashboard"
              onClick={handleItemClick}
              end={true}
              iconColorClass="text-primary"
              {...guardProps}
            />
            {showEmployees && (
              <NavItem
                to="/hrms/employees"
                icon={<i className="fas fa-users" />}
                label="Employees"
                onClick={handleItemClick}
                end={true}
                iconColorClass="text-primary-600"
                {...guardProps}
              />
            )}
            {showDepartments && (
              <NavItem
                to="/hrms/department"
                icon={<i className="fas fa-sitemap" />}
                label="Departments"
                onClick={handleItemClick}
                iconColorClass="text-lime-600"
                {...guardProps}
              />
            )}
            {showTopLevelManageNotices && (
              <NavItem
                to="/hr/notices"
                icon={<i className="fas fa-bullhorn" />}
                label="Manage Notices"
                onClick={handleItemClick}
                iconColorClass="text-amber-500"
                {...guardProps}
              />
            )}
            <NavItem
              to="/hrms/tutorials"
              icon={<i className="fas fa-circle-play" />}
              label="Tutorials"
              onClick={handleItemClick}
              iconColorClass="text-primary-600"
              {...guardProps}
            />
          </div>
        );

      case "selfService":
        return (
          <div className="space-y-0.5">
            <NavItem
              to="/hrms/me"
              end={true}
              icon={<i className="fas fa-home" />}
              label="Portal Home"
              onClick={handleItemClick}
              iconColorClass="text-primary"
              {...guardProps}
            />
            <NavItem
              to="/hrms/me/profile"
              icon={<i className="fas fa-user-circle" />}
              label="My Profile"
              onClick={handleItemClick}
              iconColorClass="text-neutral-500"
              {...guardProps}
            />
            {isEssModuleAllowed(portalSettings, profile?.role, "assets") && (
              <NavItem
                to="/hrms/me/assets"
                icon={<i className="fas fa-laptop" />}
                label="My Assets"
                onClick={handleItemClick}
                iconColorClass="text-sky-600"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "attendance") && (
              <NavItem
                to="/hrms/me/attendance"
                icon={<i className="fas fa-calendar-check" />}
                label="My Attendance"
                onClick={handleItemClick}
                iconColorClass="text-primary-600"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "leaves") && (
              <NavItem
                to="/hrms/me/leaves"
                icon={<i className="fas fa-calendar-times" />}
                label="My Leaves"
                onClick={handleItemClick}
                iconColorClass="text-amber-500"
                {...guardProps}
              />
            )}
            {!isTeamOnlyHrms && isEssModuleAllowed(portalSettings, profile?.role, "payslips") && (
              <NavItem
                to="/hrms/me/pay"
                icon={<i className="fas fa-wallet" />}
                label="My Pay & Loans"
                onClick={handleItemClick}
                iconColorClass="text-emerald-600"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "documents") && (
              <NavItem
                to="/hrms/me/documents"
                icon={<i className="fas fa-folder-open" />}
                label="My Documents"
                onClick={handleItemClick}
                iconColorClass="text-blue-500"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "requests") && (
              <NavItem
                to="/hrms/me/requests"
                icon={<i className="fas fa-list-check" />}
                label="My Requests"
                onClick={handleItemClick}
                iconColorClass="text-purple-500"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "helpdesk") && (
              <NavItem
                to="/hrms/me/helpdesk"
                icon={<i className="fas fa-headset" />}
                label="Helpdesk Support"
                onClick={handleItemClick}
                iconColorClass="text-rose-500"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "directory") && (
              <NavItem
                to="/hrms/me/directory"
                icon={<i className="fas fa-users-rectangle" />}
                label="Company Directory"
                onClick={handleItemClick}
                iconColorClass="text-emerald-500"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "policies") && (
              <NavItem
                to="/hrms/me/policies"
                icon={<i className="fas fa-book-bookmark" />}
                label="Policies & Handbook"
                onClick={handleItemClick}
                iconColorClass="text-primary-500"
                {...guardProps}
              />
            )}
            {isEssModuleAllowed(portalSettings, profile?.role, "resignation") && (
              <NavItem
                to="/hrms/me/resignation"
                icon={<i className="fas fa-door-open" />}
                label="Resignation & Exit"
                onClick={handleItemClick}
                iconColorClass="text-neutral-500"
                {...guardProps}
              />
            )}
            {(isAdministrator || isOrganization || isHr || isManager || hasTeamVisibility(profile)) && (
              <>
                <div className="pt-2 mt-2 border-t border-neutral-100 px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  Manager &amp; Approvals
                </div>
                {isEssModuleAllowed(portalSettings, profile?.role, "team") && (
                  <NavItem
                    to="/hrms/me/team"
                    icon={<i className="fas fa-users" />}
                    label="My Team"
                    onClick={handleItemClick}
                    iconColorClass="text-primary-600"
                    {...guardProps}
                  />
                )}
                {isEssModuleAllowed(portalSettings, profile?.role, "approvals") && (
                  <NavItem
                    to="/hrms/me/approvals"
                    icon={<i className="fas fa-inbox" />}
                    label="Approvals Inbox"
                    onClick={handleItemClick}
                    iconColorClass="text-amber-600"
                    {...guardProps}
                  />
                )}
              </>
            )}
            <div className="pt-2 mt-2 border-t border-neutral-100">
              <NavItem
                to="/hrms/me/settings"
                icon={<i className="fas fa-sliders-h" />}
                label="Preferences"
                onClick={handleItemClick}
                iconColorClass="text-neutral-500"
                {...guardProps}
              />
            </div>
          </div>
        );

      case "attendance":
        return (
          <div className="space-y-0.5">
            {isOrganization || isHr || isManager || hasTeamVisibility(profile) || canManageShiftsOrDays ? (
              <>
                <NavItem
                  to="/hrms/attendance"
                  end={true}
                  activePaths={["/hrms/attendance", "/hr/attendance"]}
                  icon={<i className="fas fa-list" />}
                  label="Attendance Records"
                  onClick={handleItemClick}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                {canManageManualAttendance && (
                  <NavItem
                    to="/hrms/attendance/manual"
                    icon={<i className="fas fa-edit" />}
                    label="Manual Attendance"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {canManageShiftsOrDays && (
                  <NavItem
                    to="/hrms/shifts"
                    icon={<i className="fas fa-business-time" />}
                    label="Working Schedules"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isAdministrator || isOrganization || isHr) && (
                  <NavItem
                    to="/hrms/attendance/today"
                    activePaths={["/hrms/attendance/today", "/hrms/today-attendance"]}
                    icon={<i className="fas fa-calendar-check" />}
                    label="Today's Summary"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </>
            ) : (
              <NavItem
                to="/hrms/attendance"
                icon={<i className="fas fa-calendar-check" />}
                label="Attendance"
                onClick={handleItemClick}
                iconColorClass="text-emerald-500"
                {...guardProps}
              />
            )}
          </div>
        );

      case "leaves":
        return (
          <div className="space-y-0.5">
            {!isTeamOnlyHrms && (
              <>
                <NavItem
                  to="/hrms/leaves/apply"
                  end={true}
                  icon={<i className="fas fa-paper-plane" />}
                  label="Apply Leave"
                  onClick={handleItemClick}
                  iconColorClass="text-primary"
                  {...guardProps}
                />
                <NavItem
                  to="/hrms/leaves"
                  end={true}
                  isActiveOverride={
                    normalizedCurrentPath === "/hrms/leaves" && currentSearchMode !== "control"
                  }
                  icon={<i className="fas fa-calendar-minus" />}
                  label="Leave Requests"
                  onClick={handleItemClick}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </>
            )}

            <NavItem
              to="/hrms/leaves/balance"
              end={true}
              icon={<i className="fas fa-chart-pie" />}
              label="Leave Balance"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />

            {canViewTeamRequests && (
              <NavItem
                to="/hrms/leaves/team"
                activePaths={["/hrms/leaves/team", "/hrms/leaves/approvals", "/hr/leaves"]}
                icon={<i className="fas fa-users-cog" />}
                label="Team Requests"
                badge={pendingLeaveCount > 0 ? pendingLeaveCount : undefined}
                onClick={handleItemClick}
                iconColorClass="text-neutral-400"
                {...guardProps}
              />
            )}

            <NavItem
              to="/hrms/leaves/calendar"
              icon={<i className="fas fa-calendar-alt" />}
              label="Leave Calendar"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />

            <NavItem
              to="/hrms/leaves/holidays"
              icon={<i className="fas fa-umbrella-beach" />}
              label="Holidays"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />

            {canManageLeaveSetup && (
              <div className="pt-2 mt-1 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setLeaveSetupOpen((prev) => !prev)}
                  aria-expanded={leaveSetupOpen}
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400 hover:text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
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
                  <div className="mt-1 ml-3 border-l border-neutral-200/70 pl-2 space-y-0.5">
                    <NavItem
                      to="/hrms/leaves/types"
                      activePaths={["/hrms/leaves/types", "/hrms/leaves/policy"]}
                      icon={<i className="fas fa-sliders-h" />}
                      label="Leave Types & Policies"
                      onClick={handleItemClick}
                      isSubItem={true}
                      iconColorClass="text-neutral-400"
                      {...guardProps}
                    />
                    <NavItem
                      to="/hrms/leaves?mode=control"
                      isActiveOverride={
                        normalizedCurrentPath === "/hrms/leaves" && currentSearchMode === "control"
                      }
                      icon={<i className="fas fa-clipboard-check" />}
                      label="Leave Control"
                      onClick={handleItemClick}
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

      case "workforce":
        return (
          <div className="space-y-0.5">
            {isOrganization && (
              <>
                <NavItem
                  to="/org/hr/list"
                  icon={<i className="fas fa-address-book" />}
                  label="HR Directory"
                  onClick={handleItemClick}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/org/hr/create"
                  icon={<i className="fas fa-user-plus" />}
                  label="Create HR"
                  onClick={handleItemClick}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                <NavItem
                  to="/org/hr/assign"
                  icon={<i className="fas fa-random" />}
                  label="Assign HR"
                  onClick={handleItemClick}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
              </>
            )}
            {isHr && (
              <NavItem
                to="/hr/employees"
                icon={<i className="fas fa-users" />}
                label="Assigned Team"
                onClick={handleItemClick}
                iconColorClass="text-neutral-400"
                {...guardProps}
              />
            )}
            {showBoarding && (
              <>
                {canAccessOnboarding && (
                  <NavItem
                    to="/hrms/onboarding"
                    end={true}
                    icon={<i className="fas fa-user-plus" />}
                    label="Onboarding"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {canAccessOffboarding && (
                  <NavItem
                    to="/hrms/offboarding"
                    end={true}
                    icon={<i className="fas fa-user-minus" />}
                    label="Offboarding"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isOrganization || isHr) && canManageOnboarding && (
                  <NavItem
                    to="/hrms/onboarding/checklists"
                    icon={<i className="fas fa-list-check" />}
                    label="Onboarding Checklists"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isOrganization || isHr) && canManageOffboarding && (
                  <NavItem
                    to="/hrms/offboarding/checklists"
                    icon={<i className="fas fa-list-check" />}
                    label="Offboarding Checklists"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {isAgent && canManageOffboarding && (
                  <NavItem
                    to="/hrms/offboarding/my"
                    icon={<i className="fas fa-user-shield" />}
                    label="My Offboarding"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </>
            )}
          </div>
        );

      case "performance":
        return (
          <div className="space-y-0.5">
            {isTeamOnlyHrms ? (
              <NavItem
                to="/hrms/team-performance"
                icon={<i className="fas fa-users-cog" />}
                label="Team Performance"
                onClick={handleItemClick}
                iconColorClass="text-purple-500"
                {...guardProps}
              />
            ) : isOther || isAgent ? (
              <NavItem
                to="/hrms/performance"
                icon={<i className="fas fa-chart-line" />}
                label="Performance"
                onClick={handleItemClick}
                iconColorClass="text-purple-500"
                {...guardProps}
              />
            ) : (
              <>
                {!isOrganization && (
                  <NavItem
                    to="/hrms/performance"
                    end={true}
                    icon={<i className="fas fa-chart-bar" />}
                    label="My Performance"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                  <NavItem
                    to="/hrms/team-performance"
                    icon={<i className="fas fa-users-cog" />}
                    label="Team Performance"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {showAppraisal && (
                  <NavItem
                    to="/hrms/appraisal"
                    icon={<i className="fas fa-award" />}
                    label="Appraisal Center"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </>
            )}
          </div>
        );

      case "recruitment":
        return (
          <div className="space-y-0.5">
            <NavItem
              to="/hrms/job-applications"
              icon={<i className="fas fa-file-lines" />}
              label="Job Applications"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />
            <NavItem
              to="/hrms/recruitment/create-application"
              icon={<i className="fas fa-file-upload" />}
              label="Create Application"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />
            <NavItem
              to="/hrms/recruitment"
              end={true}
              icon={<i className="fas fa-user-tie" />}
              label="Hiring Pipeline"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />
          </div>
        );

      case "documents":
        return (
          <div className="space-y-0.5">
            {isTeamOnlyHrms ? (
              <NavItem
                to="/hrms/team-documents"
                icon={<i className="fas fa-users-cog" />}
                label="Team Documents"
                onClick={handleItemClick}
                iconColorClass="text-blue-500"
                {...guardProps}
              />
            ) : (
              <>
                <NavItem
                  to="/hrms/documents"
                  icon={<i className="fas fa-file-alt" />}
                  label="My Documents"
                  onClick={handleItemClick}
                  iconColorClass="text-neutral-400"
                  {...guardProps}
                />
                {(isManager || hasTeamVisibility(profile) || isHr || isOrganization || isAdministrator) && (
                  <NavItem
                    to="/hrms/team-documents"
                    icon={<i className="fas fa-users-cog" />}
                    label="Team Documents"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
                {(isAdministrator || isOrganization || isHr) && canManageDocuments && (
                  <NavItem
                    to="/hrms/ManageDocuments"
                    icon={<i className="fas fa-folder-open" />}
                    label="Manage Documents"
                    onClick={handleItemClick}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                )}
              </>
            )}
          </div>
        );

      case "tasks":
        return (
          <div className="space-y-0.5">
            <NavItem
              to="/hrms/tasks"
              icon={<i className="fas fa-list-check" />}
              label={
                isTeamOnlyHrms
                  ? "HRMS Tasks"
                  : isHr || isManager || isAgent || isOther
                    ? "My Tasks"
                    : "Task Management"
              }
              onClick={handleItemClick}
              iconColorClass="text-indigo-500"
              {...guardProps}
            />
          </div>
        );

      case "payroll":
        return (
          <div className="space-y-0.5">
            <NavItem
              to="/hrms/payroll"
              end={true}
              activePaths={["/hrms/payroll", "/hrms/payroll/dashboard"]}
              icon={<i className="fas fa-chart-pie" />}
              label="Dashboard"
              onClick={handleItemClick}
              iconColorClass="text-emerald-500"
              {...guardProps}
            />
            <NavItem
              to="/hrms/payroll/monthly-run"
              icon={<i className="fas fa-play-circle" />}
              label="Monthly Run"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />
            <NavItem
              to="/hrms/payroll/employee-salary"
              icon={<i className="fas fa-user-check" />}
              label="Employee Salary"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />
            <NavItem
              to="/hrms/payroll/payslips"
              icon={<i className="fas fa-file-invoice-dollar" />}
              label="Payslips"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />
            <NavItem
              to="/hrms/payroll/form-16"
              icon={<i className="fas fa-file-invoice" />}
              label="Form 16"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />
            <NavItem
              to="/hrms/payroll/reports"
              icon={<i className="fas fa-chart-line" />}
              label="Reports"
              onClick={handleItemClick}
              iconColorClass="text-neutral-400"
              {...guardProps}
            />

            <div className="pt-2 mt-1 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setPayrollMastersOpen((prev) => !prev)}
                aria-expanded={payrollMastersOpen}
                className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400 hover:text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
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
                <div className="mt-1 ml-3 border-l border-neutral-200/70 pl-2 space-y-0.5">
                  <NavItem
                    to="/hrms/payroll/masters/salary-setup"
                    icon={<i className="fas fa-layer-group" />}
                    label="Salary Setup"
                    onClick={handleItemClick}
                    isSubItem={true}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                  <NavItem
                    to="/hrms/payroll/masters/settings"
                    icon={<i className="fas fa-cog" />}
                    label="Settings"
                    onClick={handleItemClick}
                    isSubItem={true}
                    iconColorClass="text-neutral-400"
                    {...guardProps}
                  />
                </div>
              )}
            </div>
          </div>
        );

      case "assets":
        return (
          <div className="space-y-0.5">
            <NavItem to="/hrms/assets" end={true} icon={<i className="fas fa-chart-pie" />} label="Assets Dashboard" onClick={handleItemClick} iconColorClass="text-primary" {...guardProps} />
            <NavItem to="/hrms/assets/list" icon={<i className="fas fa-laptop" />} label="All Assets" onClick={handleItemClick} iconColorClass="text-sky-600" {...guardProps} />
            <NavItem to="/hrms/assets/assignments" icon={<i className="fas fa-right-left" />} label="Assignments & Returns" onClick={handleItemClick} iconColorClass="text-blue-500" {...guardProps} />
            <NavItem to="/hrms/assets/requests" icon={<i className="fas fa-inbox" />} label="Asset Requests" onClick={handleItemClick} iconColorClass="text-amber-500" {...guardProps} />
            <NavItem to="/hrms/assets/maintenance" icon={<i className="fas fa-screwdriver-wrench" />} label="Maintenance & Warranty" onClick={handleItemClick} iconColorClass="text-purple-500" {...guardProps} />
            <NavItem to="/hrms/assets/audits" icon={<i className="fas fa-clipboard-check" />} label="Audits & Verification" onClick={handleItemClick} iconColorClass="text-emerald-600" {...guardProps} />
            <NavItem to="/hrms/assets/reports" icon={<i className="fas fa-file-export" />} label="Asset Reports" onClick={handleItemClick} iconColorClass="text-teal-600" {...guardProps} />
            <NavItem to="/hrms/assets/setup" icon={<i className="fas fa-sliders-h" />} label="Categories & Setup" onClick={handleItemClick} iconColorClass="text-neutral-500" {...guardProps} />
          </div>
        );

      case "reports":
        return (
          <div className="space-y-0.5">
            {reports.map(({ to, icon, label }) => (
              <NavItem key={to} to={to} icon={<i className={icon} />} label={label} onClick={handleItemClick} end {...guardProps} />
            ))}
          </div>
        );

      case "portalSetup":
        return (
          <div className="space-y-0.5">
            <NavItem
              to="/hrms/portal/general"
              icon={<i className="fas fa-paint-roller" />}
              label="General & Branding"
              onClick={handleItemClick}
              iconColorClass="text-primary-600"
              {...guardProps}
            />
            <NavItem
              to="/hrms/portal/modules"
              icon={<i className="fas fa-toggle-on" />}
              label="Modules & Access"
              onClick={handleItemClick}
              iconColorClass="text-blue-500"
              {...guardProps}
            />
            <NavItem
              to="/hrms/portal/workflows"
              icon={<i className="fas fa-user-shield" />}
              label="Profile & Approvals"
              onClick={handleItemClick}
              iconColorClass="text-purple-500"
              {...guardProps}
            />
            <NavItem
              to="/hrms/portal/announcements"
              icon={<i className="fas fa-bullhorn" />}
              label="Announcements & Policies"
              onClick={handleItemClick}
              iconColorClass="text-amber-500"
              {...guardProps}
            />
            <NavItem
              to="/hrms/portal/helpdesk"
              icon={<i className="fas fa-headset" />}
              label="Helpdesk & Notifications"
              onClick={handleItemClick}
              iconColorClass="text-rose-500"
              {...guardProps}
            />
            <NavItem
              to="/hrms/portal/dashboard"
              icon={<i className="fas fa-table-cells-large" />}
              label="Dashboard & Calendar"
              onClick={handleItemClick}
              iconColorClass="text-emerald-500"
              {...guardProps}
            />
            <NavItem
              to="/hrms/portal/audit"
              icon={<i className="fas fa-history" />}
              label="Portal Audit Logs"
              onClick={handleItemClick}
              iconColorClass="text-neutral-500"
              {...guardProps}
            />
          </div>
        );

      default:
        return null;
    }
  };

  // --- MOBILE DRAWER (100% parity with desktop categories + instant search) ---
  if (isMobile) {
    const queryTerms = mobileFilter.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filteredCategories =
      queryTerms.length > 0
        ? visibleCategories.filter((cat) => {
            const haystack = `${cat.label} ${cat.shortLabel} ${cat.keywords}`.toLowerCase();
            return queryTerms.every((term) => haystack.includes(term));
          })
        : visibleCategories;

    return (
      <div ref={containerRef} className="flex h-full w-full flex-col bg-white select-none">
        <div className="shrink-0 border-b border-neutral-100 px-3 pb-2.5 pt-1">
          <div className="relative">
            <i
              className="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-neutral-400"
              aria-hidden
            />
            <input
              type="text"
              value={mobileFilter}
              onChange={(e) => setMobileFilter(e.target.value)}
              placeholder="Filter HRMS menu..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50/80 py-2 pl-8 pr-7 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-primary focus:bg-white focus:outline-none"
            />
            {mobileFilter && (
              <button
                type="button"
                onClick={() => setMobileFilter("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-neutral-600 cursor-pointer"
                aria-label="Clear filter"
              >
                <i className="fa-solid fa-xmark" aria-hidden />
              </button>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-1 sidebar-scrollbar">
          {filteredCategories.map((category) => {
            const isOpen = queryTerms.length > 0 ? true : Boolean(mobileOpenSections[category.id]);
            const isActiveCat = activeCategory === category.id;
            return (
              <div key={category.id} className="rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setMobileOpenSections((prev) => ({
                      ...prev,
                      [category.id]: !prev[category.id],
                    }))
                  }
                  aria-expanded={isOpen}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                    isOpen || isActiveCat
                      ? "bg-primary/5 text-primary-700"
                      : "text-neutral-700 hover:bg-neutral-50"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs ${
                        isActiveCat || isOpen
                          ? "bg-primary text-white"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                      aria-hidden
                    >
                      <i className={category.icon} />
                    </span>
                    <span className="truncate text-xs font-bold uppercase tracking-wider">
                      {category.shortLabel}
                    </span>
                  </span>
                  <i
                    className={`fa-solid fa-chevron-down text-[10px] transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-primary" : "text-neutral-400"
                    }`}
                    aria-hidden
                  />
                </button>

                {isOpen && (
                  <div className="ml-5 mt-1 border-l border-primary-100/80 pl-2.5 pb-1.5">
                    {renderCategoryItems(category.id, onNavigate)}
                  </div>
                )}
              </div>
            );
          })}

          {filteredCategories.length === 0 && (
            <div className="py-8 text-center text-xs text-neutral-400">
              No menu items match &ldquo;{mobileFilter}&rdquo;
            </div>
          )}
        </nav>
      </div>
    );
  }

  // --- DESKTOP DUAL-COLUMN SIDEBAR ---
  const computedTotalSidebarWidth = 72 + (secondarySidebarOpen ? secondarySidebarWidth : 0);

  return (
    <div
      ref={containerRef}
      className="h-full flex relative select-none overflow-visible"
      style={{ width: computedTotalSidebarWidth }}
    >
      {/* Primary Narrow Icon Rail */}
      <aside
        className="relative h-full flex flex-col border-r border-neutral-200/80 z-50 bg-neutral-50/90 overflow-visible shrink-0"
        style={{ width: "72px" }}
      >
        {/* Logo / Profile Image */}
        <div
          className="h-12 flex items-center justify-center border-b border-neutral-200/80 cursor-pointer hover:opacity-85 transition-opacity shrink-0"
          onClick={() => {
            void attemptGuardNavigation("/hrms");
          }}
          title={profile?.name || "HRMS"}
        >
          {effectiveProfileImage ? (
            <img
              src={effectiveProfileImage}
              alt={profile?.name || "Profile"}
              className="h-8 w-8 object-cover rounded-lg border border-neutral-200 shadow-2xs"
              onError={(e) => {
                (e.target as HTMLImageElement).src = "/icons/v-logo.png";
              }}
            />
          ) : profile?.name ? (
            <Avatar name={profile.name} size="sm" className="!h-8 !w-8 rounded-lg shadow-2xs" />
          ) : (
            <img
              src="/icons/v-logo.png"
              alt="Vishray Logo"
              className="h-7 w-7 object-contain rounded-md"
            />
          )}
        </div>

        {/* Category Icons */}
        <nav className="flex-1 py-3 overflow-y-auto overflow-x-visible flex flex-col items-center space-y-1.5 sidebar-scrollbar">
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
                  className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    isActive
                      ? "bg-primary text-white shadow-sm"
                      : "text-neutral-500 hover:bg-white hover:text-primary"
                  }`}
                  aria-label={category.label}
                  title={category.label}
                >
                  <i className={`${category.icon} text-[15px]`} aria-hidden />
                </button>
              </div>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="p-2.5 border-t border-neutral-200/80 flex flex-col items-center space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarPinned(!sidebarPinned)}
            title={sidebarPinned ? "Unpin sidebar" : "Pin sidebar"}
            className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
              sidebarPinned
                ? "text-primary-700 bg-primary/10"
                : "text-neutral-400 hover:bg-white hover:text-neutral-700"
            }`}
            aria-label={sidebarPinned ? "Unpin sidebar" : "Pin sidebar"}
          >
            <i className={`fas ${sidebarPinned ? "fa-thumbtack-slash" : "fa-thumbtack"} text-xs`} />
          </button>

          <button
            type="button"
            onClick={() => setSecondarySidebarOpen(!secondarySidebarOpen)}
            title={secondarySidebarOpen ? "Collapse menu" : "Expand menu"}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-neutral-400 hover:bg-white hover:text-neutral-700 transition-colors cursor-pointer"
            aria-label={secondarySidebarOpen ? "Collapse menu" : "Expand menu"}
          >
            <i className={`fas ${secondarySidebarOpen ? "fa-chevron-left" : "fa-chevron-right"} text-xs`} />
          </button>
        </div>
      </aside>

      {/* Secondary Detail Panel */}
      <aside
        className={`h-full flex flex-col bg-white border-r border-neutral-200/80 transition-all duration-200 relative overflow-hidden ${
          secondarySidebarOpen ? "opacity-100 z-40" : "opacity-0 pointer-events-none -z-10"
        }`}
        style={{ width: secondarySidebarOpen ? secondarySidebarWidth : 0 }}
        onMouseLeave={() => {
          if (!sidebarPinned && secondarySidebarOpen) {
            setSecondarySidebarOpen(false);
          }
        }}
      >
        {/* Brand header (h-12 matches top navbar) */}
        <div className="h-12 flex flex-col justify-center px-4 border-b border-neutral-200/80 shrink-0">
          <span
            className="text-neutral-900 font-bold text-sm leading-none tracking-tight truncate"
            title={organizationName}
          >
            {organizationName}
          </span>
          <span className="text-primary text-[9px] uppercase font-bold tracking-widest mt-1 leading-none">
            HRMS Portal
          </span>
        </div>

        {/* Scrollable menu contents */}
        <div className="flex-1 overflow-y-auto p-2.5 sidebar-scrollbar">
          <div className="px-3 pt-1 pb-2 text-[11px] font-bold text-neutral-400 uppercase tracking-[0.08em]">
            {visibleCategories.find((c) => c.id === activeCategory)?.label}
          </div>
          {renderCategoryItems(activeCategory, onNavigate)}
        </div>

        {/* Resize handle */}
        {secondarySidebarOpen && (
          <div
            className="absolute top-0 right-0 h-full w-1 cursor-col-resize hover:bg-primary/40 active:bg-primary/60 transition-colors z-50"
            onMouseDown={handleResizeStart}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
          />
        )}
      </aside>
    </div>
  );
}
