import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useProfile } from "@shared/hooks/useProfile";
import { hasFeatureSync } from "@shared/utils/features";
import { HrmsTaskService } from "@hrms/performance/api/hrmsTaskService";
import { EmployeeService } from "@shared/api/employeeService";
import { DocumentService } from "@shared/api/documentService";
import {
  isStructuralSupervisor,
  hasTeamVisibility,
} from "@shared/utils/teamVisibility";
import PageBanner from "@shared/components/ui/PageBanner";
import { CustomSelect } from "@shared/components/ui/CustomSelect";
import FilterSlidebar, {
  type ZohoFilterData,
  type FieldFilter,
} from "@shared/components/filters/FilterSlidebar";
import ActiveFiltersIndicator from "@shared/components/filters/ActiveFiltersIndicator";
import Swal from "sweetalert2";
import type {
  HrmsTask,
  CreateHrmsTaskData,
  HrmsTaskStatus,
  HrmsTaskPriority,
} from "@hrms/types";
import {
  validateInputLength,
  MAX_GENERAL_TEXT_LENGTH,
} from "@shared/utils/inputSanitizers";
import { formatDate } from "@shared/utils/dateFormat";
import Loader from "@shared/components/Loader";
import { format, parseISO, subDays, startOfDay } from "date-fns";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  Label,
} from "recharts";

type TaskAssignableUser = {
  id: string;
  name: string;
  email?: string | null;
  role: string;
  department?: string | null;
  designation?: string | null;
  hr_manager_id?: string | null;
  organization_id?: string | null;
};

type TabKey = "current" | "completed";

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

const OPEN_STATUSES = ["pending", "in_progress", "overdue"];
const CLOSED_STATUSES = ["completed", "cancelled"];

const TITLE_MAX = Math.min(100, MAX_GENERAL_TEXT_LENGTH);
const DESCRIPTION_MAX = Math.min(200, MAX_GENERAL_TEXT_LENGTH);

const EMPTY_CREATE_FORM: CreateHrmsTaskData = {
  title: "",
  description: "",
  assigned_to: "",
  priority: "normal",
  due_date: "",
  update_reminder_hours: 24,
};

const COLORS = {
  success: "rgb(5, 118, 66)",
  primary: "rgb(45, 101, 188)",
  warning: "rgb(227, 123, 0)",
  error: "rgb(211, 50, 47)",
  info: "rgb(14, 165, 233)",
};

const PRIORITY_COLORS: Record<string, string> = {
  low: COLORS.info,
  normal: COLORS.primary,
  high: COLORS.warning,
  urgent: COLORS.error,
};

// text-base on mobile stops iOS from zooming into the field on focus
const inputClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm";

const compactInputClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base text-neutral-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm";

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debounced;
}

const getStatusColor = (status: HrmsTaskStatus) => {
  switch (status) {
    case "completed":
      return "bg-success/10 text-success";
    case "in_progress":
      return "bg-info/10 text-info";
    case "overdue":
      return "bg-error/10 text-error";
    case "cancelled":
      return "bg-neutral-200 text-neutral-600";
    default:
      return "bg-warning/10 text-warning";
  }
};

const getPriorityColor = (priority: HrmsTaskPriority) => {
  switch (priority) {
    case "urgent":
      return "bg-error/10 text-error";
    case "high":
      return "bg-warning/10 text-warning";
    case "normal":
      return "bg-info/10 text-info";
    default:
      return "bg-neutral-200 text-neutral-600";
  }
};

const isTaskOverdue = (task: HrmsTask) => {
  if (task.status === "completed" || task.status === "cancelled") return false;
  return new Date(task.due_date) < new Date();
};

const isTaskNotUpdated = (task: HrmsTask) => {
  if (task.status === "completed" || task.status === "cancelled") return false;
  const lastUpdate = task.last_updated_at
    ? new Date(task.last_updated_at)
    : new Date(task.created_at);
  const updateDeadline = new Date(
    lastUpdate.getTime() + task.update_reminder_hours * 60 * 60 * 1000,
  );
  return updateDeadline < new Date() && new Date(task.due_date) > new Date();
};

const formatDateTime = (value: string): string => {
  if (!value) return "--/--/----";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--/--/----";
  const datePart = formatDate(date);
  const timePart = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${datePart} ${timePart}`;
};

/** Current local time as a datetime-local `min` value. */
const getNowLocalInput = () => {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
};

/** Convert the form's due date into a full ISO string. */
const toIsoDueDate = (value: string) => {
  const input = value.includes("T") ? value : `${value}T23:59:59`;
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid due date format");
  return date.toISOString();
};

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function FormField({
  label,
  required,
  hint,
  children,
}: {
  label: React.ReactNode;
  required?: boolean;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-neutral-700">
        {label} {required && <span className="text-error">*</span>}
      </label>
      {children}
      {hint}
    </div>
  );
}

/** Bottom sheet on mobile, centered dialog on desktop. */
function ModalShell({
  title,
  icon,
  onClose,
  size = "lg",
  children,
  footer,
}: {
  title: string;
  icon?: string;
  onClose: () => void;
  size?: "md" | "lg";
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-lg ${
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg">
                <i className={`fas ${icon} text-white`}></i>
              </div>
            )}
            <h2 className="min-w-0 break-words text-lg font-bold text-neutral-900 sm:text-2xl">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
            aria-label="Close"
          >
            <i className="fas fa-times text-lg"></i>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">{children}</div>

        {footer && (
          <div className="flex-shrink-0 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-6 sm:py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

function ChartCard({
  title,
  icon,
  right,
  className = "",
  children,
}: {
  title: string;
  icon: string;
  right?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border bg-background-secondary p-4 shadow-lg sm:p-6 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center text-base font-semibold text-neutral-900 sm:text-lg">
          <i className={`fas ${icon} mr-2 w-5 text-neutral-600`} />
          {title}
        </h2>
        {right}
      </div>
      {children}
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
      <span className="text-xs text-neutral-600">{label}</span>
    </div>
  );
}

function ChartTooltip({
  active,
  payload,
  render,
}: {
  active?: boolean;
  payload?: Array<{ payload: any }>;
  render: (data: any) => React.ReactNode;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-3 shadow-lg">
      {render(payload[0].payload)}
    </div>
  );
}

function PagerButton({
  onClick,
  disabled,
  children,
  hideOnMobile = false,
}: {
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
  hideOnMobile?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${
        hideOnMobile ? "hidden sm:inline-flex" : "inline-flex"
      } cursor-pointer items-center justify-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {children}
    </button>
  );
}

function Pagination({
  currentPage,
  totalPages,
  onChange,
}: {
  currentPage: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const atStart = currentPage === 1;
  const atEnd = currentPage === totalPages;
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <PagerButton hideOnMobile onClick={() => onChange(1)} disabled={atStart}>
          <i className="fas fa-angle-double-left"></i>First
        </PagerButton>
        <PagerButton onClick={() => onChange(Math.max(1, currentPage - 1))} disabled={atStart}>
          <i className="fas fa-angle-left"></i>
          <span className="hidden sm:inline">Previous</span>
          <span className="sm:hidden">Prev</span>
        </PagerButton>
      </div>
      <span className="whitespace-nowrap text-sm text-neutral-600">
        Page {currentPage} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <PagerButton onClick={() => onChange(Math.min(totalPages, currentPage + 1))} disabled={atEnd}>
          Next<i className="fas fa-angle-right"></i>
        </PagerButton>
        <PagerButton hideOnMobile onClick={() => onChange(totalPages)} disabled={atEnd}>
          Last<i className="fas fa-angle-double-right"></i>
        </PagerButton>
      </div>
    </div>
  );
}

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded px-2 py-1 text-xs capitalize sm:text-sm ${className}`}>
      {children}
    </span>
  );
}

function PerformanceFlag({ impacted }: { impacted: boolean }) {
  return impacted ? (
    <div className="flex items-center text-error">
      <i className="fas fa-exclamation-triangle mr-1"></i>
      <span className="text-sm font-medium">Impacted</span>
    </div>
  ) : (
    <div className="flex items-center text-success">
      <i className="fas fa-check-circle mr-1"></i>
      <span className="text-sm">Good</span>
    </div>
  );
}

function TaskActions({
  canComplete,
  canDelete,
  onView,
  onComplete,
  onDelete,
  fullWidth = false,
}: {
  canComplete: boolean;
  canDelete: boolean;
  onView: () => void;
  onComplete: () => void;
  onDelete: () => void;
  fullWidth?: boolean;
}) {
  const base =
    "inline-flex items-center justify-center whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer";
  const grow = fullWidth ? "flex-1" : "";
  return (
    <div className="flex items-center gap-2">
      <button onClick={onView} className={`${base} ${grow} bg-primary text-white hover:bg-primary/90`}>
        <i className="fas fa-eye mr-1.5"></i>View
      </button>
      {canComplete && (
        <button onClick={onComplete} className={`${base} ${grow} bg-success text-white hover:bg-success/90`}>
          <i className="fas fa-check mr-1.5"></i>Complete
        </button>
      )}
      {canDelete && (
        <button
          onClick={onDelete}
          className={`${base} bg-error text-white hover:bg-error/90`}
          aria-label="Delete task"
          title="Delete task"
        >
          <i className="fas fa-trash"></i>
        </button>
      )}
    </div>
  );
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function Tasks() {
  const { data: profile } = useProfile();

  const isSupervisor = useMemo(() => {
    return profile
      ? profile.role === "manager" ||
          isStructuralSupervisor(profile) ||
          hasTeamVisibility(profile)
      : false;
  }, [profile]);

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<HrmsTask[]>([]);

  const setAndFilterTasks = useCallback(
    (loadedTasks: HrmsTask[]) => {
      let userTasks = loadedTasks || [];
      if ((profile?.role === "agent" || profile?.role === "other") && !isSupervisor) {
        userTasks = userTasks.filter((t) => t.assigned_to === profile?.id);
      }
      setTasks(userTasks);
    },
    [profile, isSupervisor],
  );

  const [employees, setEmployees] = useState<TaskAssignableUser[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTask, setSelectedTask] = useState<HrmsTask | null>(null);
  const [createForm, setCreateForm] = useState<CreateHrmsTaskData>({ ...EMPTY_CREATE_FORM });
  const [createFormErrors, setCreateFormErrors] = useState<{ title?: string; description?: string }>({});

  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      setSelectedFiles((prev) => [...prev, ...newFiles]);
    }
    // Allow picking the same file again after removing it
    e.target.value = "";
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Filter state
  const [showFilters, setShowFilters] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("current");

  // Inline filter state
  const [inlineStatusFilter, setInlineStatusFilter] = useState<string>("all");
  const [inlinePriorityFilter, setInlinePriorityFilter] = useState<string>("all");
  const [inlineDateFrom, setInlineDateFrom] = useState<string>("");
  const [inlineDateTo, setInlineDateTo] = useState<string>("");
  const [inlineSearchTerm, setInlineSearchTerm] = useState("");
  const [showInlineFilters, setShowInlineFilters] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const debouncedInlineSearchTerm = useDebounce(inlineSearchTerm, 300);

  /* ----------------------------- Data loading ----------------------------- */

  useEffect(() => {
    if (!profile) return;

    const loadData = async () => {
      setLoading(true);
      try {
        const taskService = new HrmsTaskService(profile);
        const employeeService = new EmployeeService(profile);

        // Load employees for task assignment (matching the logic in Employees.tsx)
        if (["administrator", "organization", "hr"].includes(profile.role) || isSupervisor) {
          const targetOrgId =
            profile.role === "administrator" ? "" : profile.organization_id || profile.id;
          const loadedEmployees = await employeeService.getEmployeesByOrganization(targetOrgId, {
            roles: ["manager", "agent", "hr", "other", "sub_admin", "user"],
          });

          const mappedEmployees: TaskAssignableUser[] = (loadedEmployees || []).map((emp) => ({
            id: emp.id,
            name: emp.name,
            email: emp.email,
            role: emp.role,
            department: emp.department,
            designation: emp.designation,
            hr_manager_id: emp.hr_manager_id,
            organization_id: emp.organization_id,
          }));

          // Ensure the user themselves is in the list
          if (!mappedEmployees.some((emp) => emp.id === profile.id)) {
            mappedEmployees.unshift({
              id: profile.id,
              name: profile.name || "Myself",
              email: profile.email,
              role: profile.role,
              department: profile.department,
              designation: profile.designation,
              hr_manager_id: null,
              organization_id: profile.organization_id,
            });
          }

          setEmployees(mappedEmployees);
        }

        const loadedTasks = await taskService.getTasks();
        setAndFilterTasks(loadedTasks || []);

        // Mark overdue tasks (only for administrators, organizations, and HR)
        if (["administrator", "organization", "hr"].includes(profile.role)) {
          await taskService.markOverdueTasks();
        }
      } catch (error) {
        console.error("Error loading tasks:", error);
        setTasks([]);
        if (error instanceof Error) {
          await Swal.fire({
            title: "Error Loading Tasks",
            text: error.message || "Failed to load tasks. Please try again.",
            icon: "error",
            confirmButtonText: "OK",
          });
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [profile, setAndFilterTasks, isSupervisor]);

  /* ----------------------------- Filtering ----------------------------- */

  const filteredTasks = useMemo(() => {
    let filtered = [...tasks];

    filtered = filtered.filter((t) =>
      (activeTab === "current" ? OPEN_STATUSES : CLOSED_STATUSES).includes(t.status),
    );

    if (debouncedSearchTerm) {
      const q = debouncedSearchTerm.toLowerCase();
      filtered = filtered.filter((task) => {
        const title = task.title?.toLowerCase() || "";
        const description = task.description?.toLowerCase() || "";
        const assignedToName = task.assigned_to_user?.name?.toLowerCase() || "";
        const assignedByName = task.assigned_by_user?.name?.toLowerCase() || "";
        return (
          title.includes(q) ||
          description.includes(q) ||
          assignedToName.includes(q) ||
          assignedByName.includes(q)
        );
      });
    }

    if (zohoFilters?.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return;

        if (filter.type === "multiselect" && Array.isArray(filter.value) && filter.value.length > 0) {
          const values = filter.value as string[];
          const pick = (t: HrmsTask): string | undefined =>
            filter.field === "status"
              ? t.status
              : filter.field === "priority"
                ? t.priority
                : filter.field === "assigned_to"
                  ? t.assigned_to
                  : undefined;
          if (!["status", "priority", "assigned_to"].includes(filter.field as string)) return;

          filtered = filtered.filter((t) => {
            const included = values.includes(pick(t) as string);
            return filter.operator === "include" ? included : !included;
          });
        } else if (
          filter.type === "daterange" &&
          filter.value &&
          typeof filter.value === "object" &&
          "from" in filter.value &&
          "to" in filter.value
        ) {
          const from = filter.value.from ? new Date(filter.value.from) : null;
          const to = filter.value.to ? new Date(filter.value.to) : null;
          if (from || to) {
            filtered = filtered.filter((t) => {
              const taskDate = new Date(t.due_date);
              if (from && taskDate < from) return false;
              if (to && taskDate > to) return false;
              return true;
            });
          }
        }
      });
    }

    return filtered;
  }, [tasks, zohoFilters, debouncedSearchTerm, activeTab]);

  const inlineFilteredTasks = useMemo(() => {
    let result = [...filteredTasks];

    if (inlineStatusFilter !== "all") result = result.filter((t) => t.status === inlineStatusFilter);
    if (inlinePriorityFilter !== "all") result = result.filter((t) => t.priority === inlinePriorityFilter);

    if (debouncedInlineSearchTerm.trim()) {
      const q = debouncedInlineSearchTerm.trim().toLowerCase();
      result = result.filter((task) => {
        const title = task.title?.toLowerCase() || "";
        const assignedToName = task.assigned_to_user?.name?.toLowerCase() || "";
        return title.includes(q) || assignedToName.includes(q);
      });
    }

    if (inlineDateFrom || inlineDateTo) {
      const from = inlineDateFrom ? new Date(inlineDateFrom) : null;
      const to = inlineDateTo ? new Date(inlineDateTo) : null;
      if (to) to.setHours(23, 59, 59, 999);

      result = result.filter((task) => {
        const taskDate = new Date(task.due_date);
        if (Number.isNaN(taskDate.getTime())) return false;
        if (from && taskDate < from) return false;
        if (to && taskDate > to) return false;
        return true;
      });
    }

    return result;
  }, [
    filteredTasks,
    inlineStatusFilter,
    inlinePriorityFilter,
    inlineDateFrom,
    inlineDateTo,
    debouncedInlineSearchTerm,
  ]);

  /* ----------------------------- Pagination ----------------------------- */

  const totalPages = Math.max(1, Math.ceil(inlineFilteredTasks.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTasks = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage;
    return inlineFilteredTasks.slice(start, start + itemsPerPage);
  }, [inlineFilteredTasks, safePage, itemsPerPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    inlineStatusFilter,
    inlinePriorityFilter,
    inlineDateFrom,
    inlineDateTo,
    debouncedInlineSearchTerm,
    debouncedSearchTerm,
    zohoFilters,
  ]);

  /* ----------------------------- Chart data ----------------------------- */

  const weeklyTrendData = useMemo(() => {
    const today = startOfDay(new Date());
    const days: { date: string; created: number; completed: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const dayStr = format(subDays(today, i), "yyyy-MM-dd");
      const created = tasks.filter((t) => t.created_at.split("T")[0] === dayStr).length;
      const completed = tasks.filter(
        (t) =>
          t.status === "completed" &&
          (t.completed_at || t.updated_at || t.created_at).split("T")[0] === dayStr,
      ).length;
      days.push({ date: dayStr, created, completed });
    }
    return days;
  }, [tasks]);

  const isEmployeeSelfViewing =
    (profile?.role === "agent" || profile?.role === "other") && !isSupervisor;

  const selfPieData = useMemo(() => {
    if (!isEmployeeSelfViewing) return [];
    const open = tasks.filter((t) => ["pending", "in_progress"].includes(t.status)).length;
    const completed = tasks.filter((t) => t.status === "completed").length;
    const overdue = tasks.filter(isTaskOverdue).length;
    return [
      { name: "Completed", value: completed, fill: COLORS.success },
      { name: "Open", value: open, fill: COLORS.warning },
      { name: "Overdue", value: overdue, fill: COLORS.error },
    ];
  }, [tasks, isEmployeeSelfViewing]);

  const openTasks = useMemo(
    () => tasks.filter((t) => OPEN_STATUSES.includes(t.status)),
    [tasks],
  );

  const priorityBreakdownData = useMemo(
    () =>
      (["low", "normal", "high", "urgent"] as const).map((p) => ({
        priority: p.charAt(0).toUpperCase() + p.slice(1),
        count: openTasks.filter((t) => t.priority === p).length,
        fill: PRIORITY_COLORS[p],
      })),
    [openTasks],
  );

  const currentCount = openTasks.length;
  const completedCount = useMemo(
    () => tasks.filter((t) => CLOSED_STATUSES.includes(t.status)).length,
    [tasks],
  );

  /* ----------------------------- Filter handlers ----------------------------- */

  const handleClearInlineFilters = () => {
    setInlineStatusFilter("all");
    setInlinePriorityFilter("all");
    setInlineDateFrom("");
    setInlineDateTo("");
    setInlineSearchTerm("");
  };

  const hasActiveInlineFilters =
    inlineStatusFilter !== "all" ||
    inlinePriorityFilter !== "all" ||
    inlineDateFrom !== "" ||
    inlineDateTo !== "" ||
    inlineSearchTerm.trim() !== "";

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters);
    if (!isAutoApply) setShowFilters(false);
  };

  const handleClearFilters = () => setZohoFilters(null);

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0;
    return zohoFilters.fieldFilters.filter((f) => {
      if (f.type === "multiselect") return f.active && Array.isArray(f.value) && f.value.length > 0;
      if (f.type === "daterange" && f.value && typeof f.value === "object" && "from" in f.value && "to" in f.value) {
        return f.active && (f.value.from || f.value.to);
      }
      return f.active && f.value;
    }).length;
  }, [zohoFilters]);

  /* ----------------------------- Task handlers ----------------------------- */

  const resetCreateModal = () => {
    setShowCreateModal(false);
    setSelectedFiles([]);
    setUploadStatus("");
    setCreateForm({ ...EMPTY_CREATE_FORM });
    setCreateFormErrors({});
  };

  const handleCreateTask = async () => {
    if (!profile) {
      await Swal.fire({
        title: "Validation Error",
        text: "User information is missing. Please refresh and try again.",
        icon: "error",
        confirmButtonText: "OK",
      });
      return;
    }

    const trimmedTitle = createForm.title.trim();
    const trimmedDescription = (createForm.description || "").trim();

    const titleLengthError = validateInputLength(trimmedTitle, "text", TITLE_MAX);
    const descriptionLengthError = validateInputLength(trimmedDescription, "text", DESCRIPTION_MAX);

    const nextErrors: { title?: string; description?: string } = {};
    if (titleLengthError) nextErrors.title = titleLengthError;
    if (descriptionLengthError) nextErrors.description = descriptionLengthError;
    setCreateFormErrors(nextErrors);

    if (!trimmedTitle || !createForm.assigned_to || !createForm.due_date) {
      await Swal.fire({
        title: "Validation Error",
        text: "Please fill in all required fields",
        icon: "error",
        confirmButtonText: "OK",
      });
      return;
    }

    // Prevent creating tasks with a due date/time in the past
    const localDueDate = new Date(createForm.due_date);
    if (Number.isNaN(localDueDate.getTime())) {
      await Swal.fire({
        title: "Validation Error",
        text: "Please select a valid due date and time.",
        icon: "error",
        confirmButtonText: "OK",
      });
      return;
    }
    if (localDueDate < new Date()) {
      await Swal.fire({
        title: "Validation Error",
        text: "Due date and time cannot be in the past. Please select the current time or a future time.",
        icon: "error",
        confirmButtonText: "OK",
      });
      return;
    }

    if (nextErrors.title || nextErrors.description) {
      await Swal.fire({
        title: "Validation Error",
        text: "Please respect the character limits for title and description.",
        icon: "error",
        confirmButtonText: "OK",
      });
      return;
    }

    try {
      const formattedDueDate = toIsoDueDate(createForm.due_date);

      // Upload files first
      const attachments: { file_url: string; file_name: string; file_type: string }[] = [];
      if (selectedFiles.length > 0) {
        setUploadStatus("Uploading attachments...");
        const docService = new DocumentService(profile);

        for (const file of selectedFiles) {
          try {
            const doc = await docService.uploadDocument(profile.id, file, "other", {
              title: `Task Attachment: ${file.name}`,
              is_confidential: false,
              metadata: { description: "Attached to task", source: "task_attachment" },
            });
            attachments.push({
              file_url: `doc_id:${doc.id}`,
              file_name: doc.file_name,
              file_type: doc.mime_type,
            });
          } catch (uploadErr) {
            console.error("Failed to upload file:", file.name, uploadErr);
            // Continue with other files even if one fails
          }
        }
      }

      const taskService = new HrmsTaskService(profile);

      // Administrators pass the organization_id of the assigned employee
      let organizationId: string | undefined = undefined;
      if (profile.role === "administrator") {
        const assignedEmployee = employees.find((emp) => emp.id === createForm.assigned_to);
        organizationId = assignedEmployee?.organization_id || undefined;
      }

      await taskService.createTask({
        ...createForm,
        title: trimmedTitle,
        description: trimmedDescription,
        due_date: formattedDueDate,
        organization_id: organizationId,
        attachments,
      });

      await Swal.fire({
        title: "Success!",
        text: "Task created successfully",
        icon: "success",
        confirmButtonText: "OK",
      });

      resetCreateModal();

      const loadedTasks = await taskService.getTasks();
      setAndFilterTasks(loadedTasks);
    } catch (error) {
      console.error("Error creating task:", error);
      setUploadStatus("");
      await Swal.fire({
        title: "Error",
        text: error instanceof Error ? error.message : "Failed to create task",
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, newStatus: HrmsTaskStatus) => {
    if (!profile) return;

    let statusUpdateNote: string | null = null;
    const requiresNote =
      profile.role === "agent" || profile.role === "manager" || profile.role === "other";

    if (requiresNote) {
      const noteResult = await Swal.fire({
        title: "Add Status Note",
        text: "Please provide a brief note to explain this status update.",
        input: "textarea",
        inputPlaceholder: "Describe what changed...",
        inputAttributes: { "aria-label": "Status update note" },
        showCancelButton: true,
        confirmButtonText: "Save Note",
        cancelButtonText: "Cancel",
        inputValidator: (value) => {
          if (!value || !value.trim()) return "A note is required to change the status.";
          return null;
        },
      });

      if (noteResult.isDismissed) return;
      statusUpdateNote = (noteResult.value || "").trim();
    }

    try {
      const taskService = new HrmsTaskService(profile);
      await taskService.updateTask(taskId, {
        status: newStatus,
        status_update_note: statusUpdateNote || undefined,
      });

      const loadedTasks = await taskService.getTasks();
      setAndFilterTasks(loadedTasks);

      await Swal.fire({
        title: "Success!",
        text: "Task updated successfully",
        icon: "success",
        confirmButtonText: "OK",
      });
    } catch (error) {
      console.error("Error updating task:", error);
      await Swal.fire({
        title: "Error",
        text: error instanceof Error ? error.message : "Failed to update task",
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!profile) return;

    const result = await Swal.fire({
      title: "Delete Task?",
      text: "This action cannot be undone",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, delete it",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#ef4444",
    });
    if (!result.isConfirmed) return;

    try {
      const taskService = new HrmsTaskService(profile);
      await taskService.deleteTask(taskId);

      await Swal.fire({
        title: "Deleted!",
        text: "Task has been deleted",
        icon: "success",
        confirmButtonText: "OK",
      });

      const loadedTasks = await taskService.getTasks();
      setAndFilterTasks(loadedTasks);
    } catch (error) {
      console.error("Error deleting task:", error);
      await Swal.fire({
        title: "Error",
        text: error instanceof Error ? error.message : "Failed to delete task",
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  };

  const handleViewAttachment = async (attachment: { file_url: string; file_name: string }) => {
    if (!profile) return;
    try {
      if (attachment.file_url.startsWith("doc_id:")) {
        const docId = attachment.file_url.split(":")[1];
        const docService = new DocumentService(profile);
        const blob = await docService.downloadDocument(docId);

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = attachment.file_name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      } else {
        window.open(attachment.file_url, "_blank");
      }
    } catch (error) {
      console.error("Error viewing attachment:", error);
      await Swal.fire({
        title: "Error",
        text: "Failed to view attachment. It may have been deleted.",
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  };

  /* ----------------------------- Permissions ----------------------------- */

  const hasPersonalHrms = useMemo(
    () => (profile ? hasFeatureSync(profile, "personal_hrms") : false),
    [profile],
  );

  const hasFullHrms = useMemo(
    () =>
      profile
        ? hasFeatureSync(profile, "hrms") ||
          ["administrator", "organization", "hr"].includes(profile.role)
        : false,
    [profile],
  );

  const canCreateTask = useMemo(() => {
    if (hasPersonalHrms && !hasFullHrms) return false;
    return isSupervisor;
  }, [isSupervisor, hasPersonalHrms, hasFullHrms]);

  const canDeleteTask =
    profile?.role === "administrator" ||
    profile?.role === "organization" ||
    profile?.role === "hr";

  const canCompleteTask = (task: HrmsTask) =>
    (profile?.role === "agent" || profile?.role === "manager" || profile?.role === "other") &&
    task.assigned_to === profile.id &&
    task.status !== "completed";

  const employeeOptions = useMemo(
    () => [
      { value: "", label: "Select employee" },
      ...employees.map((emp) => ({
        value: emp.id,
        label: `${emp.name} (${emp.designation || emp.role})`,
      })),
    ],
    [employees],
  );

  /* ----------------------------- Render ----------------------------- */

  if (loading) return <Loader />;

  const emptyMessage =
    searchTerm || activeFilterCount > 0 || hasActiveInlineFilters
      ? "Try adjusting your search or filters"
      : canCreateTask
        ? "Create your first task to get started"
        : "No tasks have been assigned to you yet";

  return (
    <div className="flex min-h-full">
      {/* Filter sidebar: slide-in drawer on mobile, inline column on desktop */}
      {showFilters && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setShowFilters(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-40 w-[88%] max-w-sm overflow-y-auto bg-white shadow-xl lg:static lg:z-auto lg:mr-5 lg:w-80 lg:max-w-none lg:flex-shrink-0 lg:overflow-hidden lg:rounded-lg lg:border-r lg:border-neutral-200 lg:shadow-lg">
            <FilterSlidebar
              entityType="employees"
              userRole={profile?.role || "agent"}
              userId={profile?.id || ""}
              organizationId={
                profile?.role === "administrator" ? undefined : profile?.organization_id || undefined
              }
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleClearFilters}
              activeFilterCount={activeFilterCount}
              isCollapsed={false}
              onClose={() => setShowFilters(false)}
            />
          </aside>
        </>
      )}

      {/* min-w-0 stops wide content from stretching the page on mobile */}
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-7xl pb-6 pt-0">
          <PageBanner
            title="Task Management"
            subtitle="Manage employee tasks and track performance"
            icon={<i className="fas fa-tasks text-primary"></i>}
            showSearch={true}
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search tasks..."
            actions={
              canCreateTask ? (
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-all duration-200 hover:bg-[#0B7F74] cursor-pointer sm:w-auto sm:gap-2 sm:px-4 sm:text-sm"
                >
                  <i className="fas fa-plus text-xs"></i>
                  <span>Create Task</span>
                </button>
              ) : undefined
            }
          />

          {activeFilterCount > 0 && (
            <div className="mb-4">
              <ActiveFiltersIndicator
                filterCount={activeFilterCount}
                onClear={handleClearFilters}
                onToggleFilters={() => setShowFilters(!showFilters)}
                filtersVisible={showFilters}
              />
            </div>
          )}

          {/* ======================= Charts ======================= */}
          <div
            className={`mb-6 grid grid-cols-1 gap-4 sm:mb-8 sm:gap-6 ${
              isEmployeeSelfViewing ? "md:grid-cols-2" : "lg:grid-cols-3"
            }`}
          >
            <ChartCard
              title={isEmployeeSelfViewing ? "Task Distribution" : "Weekly Performance Trend"}
              icon={isEmployeeSelfViewing ? "fa-chart-pie" : "fa-chart-line"}
              className={isEmployeeSelfViewing ? "" : "lg:col-span-2"}
            >
              <div className="h-[260px] sm:h-[310px]">
                <ResponsiveContainer width="100%" height="100%">
                  {isEmployeeSelfViewing ? (
                    <PieChart>
                      <Pie
                        data={selfPieData}
                        cx="50%"
                        cy="50%"
                        innerRadius="50%"
                        outerRadius="85%"
                        dataKey="value"
                        stroke="none"
                      >
                        {selfPieData.map((entry, index) => (
                          <Cell key={`pie-cell-${index}`} fill={entry.fill} />
                        ))}
                        <Label
                          content={({ viewBox }) => {
                            const vc = viewBox as { cx?: number; cy?: number } | undefined;
                            if (vc && typeof vc.cx === "number" && typeof vc.cy === "number") {
                              return (
                                <text x={vc.cx} y={vc.cy} textAnchor="middle" dominantBaseline="central">
                                  <tspan x={vc.cx} dy="-8" fontSize="26" fontWeight="700" fill="#1a1a1a">
                                    {tasks.length}
                                  </tspan>
                                  <tspan x={vc.cx} dy="22" fontSize="12" fill="#6b7280">
                                    Total Tasks
                                  </tspan>
                                </text>
                              );
                            }
                            return null;
                          }}
                        />
                      </Pie>
                      <Tooltip
                        content={
                          <ChartTooltip
                            render={(d) => (
                              <>
                                <p className="font-semibold text-neutral-900">{d.name}</p>
                                <p className="text-sm text-neutral-600">
                                  Count: <span className="font-semibold">{d.value}</span>
                                </p>
                              </>
                            )}
                          />
                        }
                      />
                    </PieChart>
                  ) : (
                    <LineChart data={weeklyTrendData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v: string) => format(parseISO(v), "dd MMM")}
                        stroke="var(--color-gray-500)"
                        style={{ fontSize: "11px" }}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        domain={[0, (dataMax: number) => Math.max(5, dataMax)]}
                        stroke="var(--color-gray-500)"
                        style={{ fontSize: "11px" }}
                        allowDecimals={false}
                      />
                      <Tooltip
                        content={
                          <ChartTooltip
                            render={(d) => (
                              <>
                                <p className="mb-1 font-semibold text-neutral-900">{d.date}</p>
                                <p className="text-sm text-success">Tasks Completed : {d.completed}</p>
                                <p className="text-sm text-info">Tasks Created : {d.created}</p>
                              </>
                            )}
                          />
                        }
                      />
                      <Line
                        type="monotone"
                        dataKey="completed"
                        name="Tasks Completed"
                        stroke={COLORS.success}
                        strokeWidth={2}
                        dot={{ fill: COLORS.success, strokeWidth: 2, r: 4, stroke: "#fff" }}
                        activeDot={{ r: 6 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="created"
                        name="Tasks Created"
                        stroke={COLORS.primary}
                        strokeWidth={2}
                        dot={{ fill: COLORS.info, strokeWidth: 2, r: 4, stroke: "#fff" }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                {isEmployeeSelfViewing ? (
                  <>
                    <LegendDot color={COLORS.success} label="Completed" />
                    <LegendDot color={COLORS.warning} label="Open" />
                    <LegendDot color={COLORS.error} label="Overdue" />
                  </>
                ) : (
                  <>
                    <LegendDot color={COLORS.success} label="Tasks Completed" />
                    <LegendDot color={COLORS.info} label="Tasks Created" />
                  </>
                )}
              </div>
            </ChartCard>

            <ChartCard
              title="Breakdown by Priority"
              icon="fa-chart-bar"
              right={
                <span className="flex-shrink-0 rounded-full bg-neutral-100 px-3 py-1 text-sm font-semibold text-neutral-700">
                  {currentCount} Open
                </span>
              }
            >
              <div className="h-[260px] sm:h-[310px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={priorityBreakdownData} margin={{ top: 10, right: 10, left: -16, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
                    <XAxis dataKey="priority" stroke="var(--color-gray-500)" style={{ fontSize: "12px" }} />
                    <YAxis
                      domain={[0, (dataMax: number) => Math.max(5, dataMax)]}
                      stroke="var(--color-gray-500)"
                      style={{ fontSize: "11px" }}
                      allowDecimals={false}
                    />
                    <Tooltip
                      content={
                        <ChartTooltip
                          render={(d) => (
                            <>
                              <p className="mb-1 font-semibold text-neutral-900">{d.priority} Priority</p>
                              <p className="text-sm text-neutral-600">
                                Count: <span className="font-semibold">{d.count}</span>
                              </p>
                            </>
                          )}
                        />
                      }
                    />
                    <Bar dataKey="count" name="Tasks" radius={[4, 4, 0, 0]} barSize={36}>
                      {priorityBreakdownData.map((entry, index) => (
                        <Cell key={`priority-cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* ======================= Tabs + inline filters toggle ======================= */}
          <div className="mb-4 flex flex-col gap-3 border-b border-neutral-200 md:flex-row md:items-center md:justify-between">
            <div className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
              <nav className="-mb-px flex min-w-max space-x-6 sm:space-x-8" aria-label="Tabs">
                {(
                  [
                    { key: "current", label: "Current Tasks", count: currentCount },
                    { key: "completed", label: "Completed Tasks", count: completedCount },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center whitespace-nowrap border-b-2 px-1 py-3 text-sm font-medium cursor-pointer sm:py-4 ${
                      activeTab === tab.key
                        ? "border-primary text-primary"
                        : "border-transparent text-neutral-500 hover:border-neutral-300 hover:text-neutral-700"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`ml-2 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        activeTab === tab.key
                          ? "bg-primary/10 text-primary"
                          : "bg-neutral-100 text-neutral-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2 pb-3 md:pb-1">
              {hasActiveInlineFilters && (
                <button
                  onClick={handleClearInlineFilters}
                  className="inline-flex items-center rounded-lg bg-error/10 px-3 py-2 text-xs font-semibold text-error transition-colors hover:bg-error/20 cursor-pointer"
                >
                  <i className="fas fa-times mr-1"></i> Clear
                </button>
              )}
              <button
                onClick={() => setShowInlineFilters(!showInlineFilters)}
                className="inline-flex flex-1 items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 cursor-pointer md:flex-none"
              >
                <i className="fas fa-filter mr-1.5 text-neutral-500"></i>
                {showInlineFilters ? "Hide Filters" : "Show Filters"}
              </button>
            </div>
          </div>

          {/* ======================= Inline filters ======================= */}
          {showInlineFilters && (
            <div className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Search">
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-400"></i>
                  <input
                    type="text"
                    value={inlineSearchTerm}
                    onChange={(e) => setInlineSearchTerm(e.target.value)}
                    placeholder="Title or assigned to..."
                    className={`${compactInputClass} pl-9`}
                  />
                </div>
              </FormField>

              <FormField label="Status">
                <select
                  value={inlineStatusFilter}
                  onChange={(e) => setInlineStatusFilter(e.target.value)}
                  className={compactInputClass}
                >
                  <option value="all">All</option>
                  {activeTab === "current" ? (
                    <>
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="overdue">Overdue</option>
                    </>
                  ) : (
                    <>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </>
                  )}
                </select>
              </FormField>

              <FormField label="Priority">
                <select
                  value={inlinePriorityFilter}
                  onChange={(e) => setInlinePriorityFilter(e.target.value)}
                  className={compactInputClass}
                >
                  <option value="all">All</option>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </FormField>

              <FormField label="Due Date">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={inlineDateFrom}
                    onChange={(e) => setInlineDateFrom(e.target.value)}
                    className={compactInputClass}
                    aria-label="Due date from"
                  />
                  <input
                    type="date"
                    value={inlineDateTo}
                    onChange={(e) => setInlineDateTo(e.target.value)}
                    min={inlineDateFrom || undefined}
                    className={compactInputClass}
                    aria-label="Due date to"
                  />
                </div>
              </FormField>
            </div>
          )}

          {/* ======================= Tasks list ======================= */}
          <div className="overflow-hidden rounded-xl border bg-background-secondary shadow-lg">
            <div className="flex flex-col gap-3 border-b border-neutral-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-neutral-900">Tasks</h2>
                <span className="text-sm text-neutral-500">
                  ({inlineFilteredTasks.length} task{inlineFilteredTasks.length !== 1 ? "s" : ""})
                </span>
              </div>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value={5}>Show: 5</option>
                <option value={10}>Show: 10</option>
                <option value={20}>Show: 20</option>
                <option value={50}>Show: 50</option>
              </select>
            </div>

            {paginatedTasks.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100">
                  <i className="fas fa-tasks text-2xl text-neutral-400"></i>
                </div>
                <p className="mb-2 text-lg text-neutral-600">No tasks found</p>
                <p className="text-sm text-neutral-400">{emptyMessage}</p>
              </div>
            ) : (
              <>
                {/* Mobile: cards */}
                <div className="divide-y divide-neutral-100 bg-white lg:hidden">
                  {paginatedTasks.map((task) => {
                    const overdue = isTaskOverdue(task);
                    const impacted =
                      Boolean(task.performance_impacted) || overdue || isTaskNotUpdated(task);
                    return (
                      <div
                        key={task.id}
                        className={`space-y-3 p-4 ${impacted ? "bg-error/5" : ""}`}
                      >
                        <div>
                          <p className="break-words text-sm font-semibold text-neutral-900">{task.title}</p>
                          {task.description && (
                            <p className="mt-1 line-clamp-2 text-sm text-neutral-500">{task.description}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className={getPriorityColor(task.priority)}>{task.priority}</Badge>
                          <Badge className={getStatusColor(task.status)}>
                            {task.status.replace("_", " ")}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 p-3 text-sm">
                          <div className="col-span-2 min-w-0">
                            <p className="text-xs text-neutral-500">Assigned To</p>
                            {task.assigned_to_user ? (
                              <p className="truncate font-medium text-neutral-900">
                                {task.assigned_to_user.name}
                                <span className="ml-1 text-xs font-normal capitalize text-neutral-500">
                                  (
                                  {task.assigned_to_user.designation ||
                                    task.assigned_to_user.department ||
                                    "Unknown"}
                                  )
                                </span>
                              </p>
                            ) : (
                              <p className="text-neutral-400">Unknown</p>
                            )}
                          </div>
                          <div>
                            <p className="text-xs text-neutral-500">Due Date</p>
                            <p className="text-neutral-700">{format(parseISO(task.due_date), "dd/MM/yyyy")}</p>
                            {overdue && (
                              <p className="text-xs text-error">
                                <i className="fas fa-exclamation-circle mr-1"></i>Overdue
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="mb-0.5 text-xs text-neutral-500">Performance</p>
                            <PerformanceFlag impacted={impacted} />
                          </div>
                        </div>

                        <TaskActions
                          fullWidth
                          canComplete={canCompleteTask(task)}
                          canDelete={canDeleteTask}
                          onView={() => setSelectedTask(task)}
                          onComplete={() => handleUpdateTaskStatus(task.id, "completed")}
                          onDelete={() => handleDeleteTask(task.id)}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Desktop: table */}
                <div className="hidden overflow-x-auto px-2 pb-2 lg:block">
                  <table className="w-full min-w-[900px]">
                    <thead>
                      <tr className="border-b border-neutral-200">
                        {["Title", "Assigned To", "Priority", "Status", "Due Date", "Performance", "Actions"].map(
                          (h) => (
                            <th key={h} className="px-4 py-3 text-left font-semibold text-neutral-900">
                              {h}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedTasks.map((task) => {
                        const overdue = isTaskOverdue(task);
                        const impacted =
                          Boolean(task.performance_impacted) || overdue || isTaskNotUpdated(task);
                        return (
                          <tr
                            key={task.id}
                            className={`border-b border-neutral-200 transition-colors hover:bg-neutral-50 ${
                              impacted ? "bg-error/5" : ""
                            }`}
                          >
                            <td className="max-w-xs px-4 py-3">
                              <div className="max-w-[300px] truncate font-medium text-neutral-900" title={task.title}>
                                {task.title}
                              </div>
                              {task.description && (
                                <div
                                  className="mt-1 max-w-[300px] truncate text-sm text-neutral-500"
                                  title={task.description}
                                >
                                  {task.description}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {task.assigned_to_user ? (
                                <div className="flex min-w-[160px] flex-col">
                                  <span className="truncate text-sm font-medium text-neutral-900">
                                    {task.assigned_to_user.name}
                                  </span>
                                  <span className="text-xs capitalize text-neutral-500">
                                    {task.assigned_to_user.designation ||
                                      task.assigned_to_user.department ||
                                      "Unknown"}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-sm text-neutral-400">Unknown</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <Badge className={getPriorityColor(task.priority)}>{task.priority}</Badge>
                            </td>
                            <td className="px-4 py-3">
                              <Badge className={getStatusColor(task.status)}>
                                {task.status.replace("_", " ")}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <div className="whitespace-nowrap text-sm text-neutral-700">
                                {format(parseISO(task.due_date), "dd/MM/yyyy")}
                              </div>
                              {overdue && (
                                <div className="mt-1 text-xs text-error">
                                  <i className="fas fa-exclamation-circle mr-1"></i>Overdue
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <PerformanceFlag impacted={impacted} />
                            </td>
                            <td className="px-4 py-3">
                              <TaskActions
                                canComplete={canCompleteTask(task)}
                                canDelete={canDeleteTask}
                                onView={() => setSelectedTask(task)}
                                onComplete={() => handleUpdateTaskStatus(task.id, "completed")}
                                onDelete={() => handleDeleteTask(task.id)}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {inlineFilteredTasks.length > 0 && (
              <div className="border-t border-neutral-200 bg-background-secondary px-4 py-3 sm:px-6 sm:py-4">
                <Pagination currentPage={safePage} totalPages={totalPages} onChange={setCurrentPage} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ======================= Create task modal ======================= */}
      {showCreateModal && (
        <ModalShell
          title="Create Task"
          onClose={resetCreateModal}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <button
                onClick={resetCreateModal}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateTask}
                disabled={
                  !createForm.title || !createForm.assigned_to || !createForm.due_date || !!uploadStatus
                }
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                Create Task
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <FormField
              label={
                <>
                  Title{" "}
                  <span className="text-xs font-normal text-neutral-500">(max {TITLE_MAX} characters)</span>
                </>
              }
              required
              hint={
                createFormErrors.title ? (
                  <p className="mt-1 text-xs text-error">{createFormErrors.title}</p>
                ) : undefined
              }
            >
              <input
                type="text"
                value={createForm.title}
                onChange={(e) => {
                  const value = e.target.value;
                  setCreateForm({ ...createForm, title: value });
                  const error = validateInputLength(value, "text", TITLE_MAX);
                  setCreateFormErrors((prev) => ({ ...prev, title: error || undefined }));
                }}
                className={inputClass}
                placeholder="Enter task title"
                maxLength={TITLE_MAX}
                required
              />
            </FormField>

            <FormField
              label={
                <>
                  Description{" "}
                  <span className="text-xs font-normal text-neutral-500">(max {DESCRIPTION_MAX} characters)</span>
                </>
              }
              required
              hint={
                createFormErrors.description ? (
                  <p className="mt-1 text-xs text-error">{createFormErrors.description}</p>
                ) : (
                  <p className="mt-1 text-xs text-neutral-500">Maximum {DESCRIPTION_MAX} characters.</p>
                )
              }
            >
              <textarea
                value={createForm.description}
                onChange={(e) => {
                  const value = e.target.value;
                  setCreateForm({ ...createForm, description: value });
                  const error = validateInputLength(value, "text", DESCRIPTION_MAX);
                  setCreateFormErrors((prev) => ({ ...prev, description: error || undefined }));
                }}
                className={inputClass}
                placeholder="Enter task description"
                rows={4}
                maxLength={DESCRIPTION_MAX}
                required
              />
            </FormField>

            <FormField label="Assign To" required>
              <CustomSelect
                value={createForm.assigned_to}
                onChange={(val) => setCreateForm({ ...createForm, assigned_to: String(val) })}
                options={employeeOptions}
                placeholder="Select employee"
                searchable
                fullWidth
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Priority">
                <select
                  value={createForm.priority}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, priority: e.target.value as HrmsTaskPriority })
                  }
                  className={inputClass}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </FormField>

              <FormField
                label="Due Date"
                required
                hint={<p className="mt-1 text-xs text-neutral-500">Time is in 24-hour format (HH:mm)</p>}
              >
                <input
                  type="datetime-local"
                  value={createForm.due_date}
                  onChange={(e) => setCreateForm({ ...createForm, due_date: e.target.value })}
                  min={getNowLocalInput()}
                  step="60"
                  className={inputClass}
                  required
                />
              </FormField>
            </div>

            <FormField
              label="Update Reminder (hours)"
              hint={
                <p className="mt-1 text-xs text-neutral-500">
                  Task will be marked as not updated if employee doesn't update within this time
                </p>
              }
            >
              <input
                type="number"
                value={createForm.update_reminder_hours}
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2.5 text-base text-neutral-500 sm:text-sm"
                placeholder="24"
              />
            </FormField>

            <FormField label="Attachments">
              <div
                className="cursor-pointer rounded-lg border-2 border-dashed border-neutral-300 p-4 text-center transition-colors hover:bg-neutral-50"
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  multiple
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                />
                <i className="fas fa-cloud-upload-alt mb-2 text-3xl text-neutral-400"></i>
                <p className="text-sm font-medium text-neutral-600">Tap to upload documents</p>
                <p className="mt-1 text-xs text-neutral-500">
                  Supports PDF, Images, Excel, Word (Max 10MB)
                </p>
              </div>

              {selectedFiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {selectedFiles.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3"
                    >
                      <div className="flex min-w-0 items-center">
                        <div className="mr-3 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-500 shadow-sm">
                          <i className="fas fa-file"></i>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-neutral-700">{file.name}</p>
                          <p className="text-xs text-neutral-500">{(file.size / 1024).toFixed(1)} KB</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFile(index);
                        }}
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-neutral-400 transition-all hover:bg-white hover:text-error cursor-pointer"
                        aria-label={`Remove ${file.name}`}
                      >
                        <i className="fas fa-times"></i>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {uploadStatus && (
                <div className="mt-2 flex items-center text-sm text-primary">
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  {uploadStatus}
                </div>
              )}
            </FormField>
          </div>
        </ModalShell>
      )}

      {/* ======================= Task details modal ======================= */}
      {selectedTask && (
        <ModalShell
          title={selectedTask.title}
          icon="fa-tasks"
          onClose={() => setSelectedTask(null)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <button
                onClick={() => setSelectedTask(null)}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Close
              </button>
              {canCompleteTask(selectedTask) && (
                <button
                  onClick={() => {
                    handleUpdateTaskStatus(selectedTask.id, "completed");
                    setSelectedTask(null);
                  }}
                  className="rounded-lg bg-success px-4 py-2.5 text-sm font-medium text-white hover:bg-success/90 cursor-pointer"
                >
                  <i className="fas fa-check mr-2"></i>
                  Mark as Completed
                </button>
              )}
            </div>
          }
        >
          <div className="space-y-4">
            <DetailRow icon="fa-align-left" label="Description">
              <p className="break-words text-neutral-600">{selectedTask.description || "No description"}</p>
            </DetailRow>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DetailRow icon="fa-user-check" label="Assigned To">
                <p className="break-words text-neutral-600">
                  {selectedTask.assigned_to_user?.name || "Unknown"} (
                  {selectedTask.assigned_to_user?.designation ||
                    selectedTask.assigned_to_user?.department ||
                    selectedTask.assigned_to_user?.role ||
                    "Unknown"}
                  )
                </p>
              </DetailRow>
              <DetailRow icon="fa-user-tie" label="Assigned By">
                <p className="break-words text-neutral-600">
                  {selectedTask.assigned_by_user?.name || "Unknown"} (
                  {selectedTask.assigned_by_user?.designation ||
                    selectedTask.assigned_by_user?.department ||
                    selectedTask.assigned_by_user?.role ||
                    "Unknown"}
                  )
                </p>
              </DetailRow>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <DetailRow icon="fa-info-circle" label="Status">
                <Badge className={getStatusColor(selectedTask.status)}>
                  {selectedTask.status.replace("_", " ")}
                </Badge>
              </DetailRow>
              <DetailRow icon="fa-flag" label="Priority">
                <Badge className={getPriorityColor(selectedTask.priority)}>{selectedTask.priority}</Badge>
              </DetailRow>
            </div>

            <DetailRow icon="fa-calendar-alt" label="Due Date">
              <p className="text-neutral-600">{formatDateTime(selectedTask.due_date)}</p>
            </DetailRow>

            {selectedTask.completed_at && (
              <DetailRow label="Completed">
                <p className="text-neutral-600">
                  {formatDateTime(selectedTask.completed_at)} by{" "}
                  {selectedTask.completed_by_user?.name || "Unknown"}
                </p>
              </DetailRow>
            )}

            {selectedTask.last_updated_at && (
              <DetailRow label="Last Updated">
                <p className="text-neutral-600">
                  {formatDateTime(selectedTask.last_updated_at)} by{" "}
                  {selectedTask.last_updated_by_user?.name || "Unknown"}
                </p>
              </DetailRow>
            )}

            {selectedTask.performance_impacted && (
              <div className="rounded-lg border border-error/20 bg-error/10 p-4">
                <div className="flex items-start text-error">
                  <i className="fas fa-exclamation-triangle mr-2 mt-0.5"></i>
                  <span className="font-medium">This task has impacted employee performance rating</span>
                </div>
              </div>
            )}

            {selectedTask.notes && (
              <DetailRow label="Notes">
                <p className="break-words text-neutral-600">{selectedTask.notes}</p>
              </DetailRow>
            )}

            {selectedTask.status_update_note && (
              <DetailRow label="Latest Status Note">
                <p className="break-words text-neutral-600">{selectedTask.status_update_note}</p>
              </DetailRow>
            )}

            {selectedTask.attachments && selectedTask.attachments.length > 0 && (
              <DetailRow icon="fa-paperclip" label="Attachments">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {selectedTask.attachments.map((attachment, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3"
                    >
                      <div className="flex min-w-0 items-center">
                        <div className="mr-3 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-primary shadow-sm">
                          <i className="fas fa-file-alt"></i>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-neutral-700" title={attachment.file_name}>
                            {attachment.file_name}
                          </p>
                          <p className="text-xs uppercase text-neutral-500">
                            {attachment.file_type.split("/")[1] || "FILE"}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleViewAttachment(attachment)}
                        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-transparent text-primary shadow-sm transition-all hover:border-neutral-200 hover:bg-white hover:text-primary-dark cursor-pointer"
                        title="View/Download"
                        aria-label="View or download attachment"
                      >
                        <i className="fas fa-download"></i>
                      </button>
                    </div>
                  ))}
                </div>
              </DetailRow>
            )}
          </div>
        </ModalShell>
      )}
    </div>
  );
}

function DetailRow({
  icon,
  label,
  children,
}: {
  icon?: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1 flex items-center gap-2 text-sm font-medium text-neutral-700">
        {icon && <i className={`fas ${icon} text-neutral-500`}></i>}
        {label}
      </p>
      {children}
    </div>
  );
}