import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useProfile } from "../../hooks/useProfile";
import { hasFeatureSync } from "../../utils/features";
import { HrmsTaskService } from "../../services/hrmsTaskService";
import { EmployeeService } from "../../services/employeeService";
import { DocumentService } from "../../services/documentService";
import {
  isStructuralSupervisor,
  hasTeamVisibility,
} from "../../utils/teamVisibility";
import { CustomSelect } from "../../components/ui/CustomSelect";

import FilterSlidebar, {
  type ZohoFilterData,
  type FieldFilter,
} from "../../components/filters/FilterSlidebar";
import ActiveFiltersIndicator from "../../components/filters/ActiveFiltersIndicator";
import Swal from "sweetalert2";
import type {
  HrmsTask,
  CreateHrmsTaskData,
  HrmsTaskStatus,
  HrmsTaskPriority,
} from "../../types/hrms";
import {
  validateInputLength,
  MAX_GENERAL_TEXT_LENGTH,
} from "../../utils/inputSanitizers";
import { formatDate } from "../../utils/dateFormat";
import Loader from "../../components/Loader";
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

// Import useDebounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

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
      if (
        (profile?.role === "agent" || profile?.role === "other") &&
        !isSupervisor
      ) {
        userTasks = userTasks.filter((t) => t.assigned_to === profile?.id);
      }
      setTasks(userTasks);
    },
    [profile, isSupervisor],
  );

  const [employees, setEmployees] = useState<TaskAssignableUser[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTask, setSelectedTask] = useState<HrmsTask | null>(null);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [createForm, setCreateForm] = useState<CreateHrmsTaskData>({
    title: "",
    description: "",
    assigned_to: "",
    priority: "normal",
    due_date: "",
    update_reminder_hours: 24,
  });
  const [createFormErrors, setCreateFormErrors] = useState<{
    title?: string;
    description?: string;
  }>({});

  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      setSelectedFiles((prev) => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Filter state
  const [showFilters, setShowFilters] = useState(false);
  const [isFilterCollapsed] = useState(false);
  const [isFilterHovered, setIsFilterHovered] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<"current" | "completed">(
    "current",
  );

  // Inline filter state
  const [inlineStatusFilter, setInlineStatusFilter] = useState<string>("all");
  const [inlinePriorityFilter, setInlinePriorityFilter] =
    useState<string>("all");
  const [inlineDateFrom, setInlineDateFrom] = useState<string>('')
  const [inlineDateTo, setInlineDateTo] = useState<string>("");
  const [inlineSearchTerm, setInlineSearchTerm] = useState('')
  const [showInlineFilters, setShowInlineFilters] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const debouncedInlineSearchTerm = useDebounce(inlineSearchTerm, 300)

  useEffect(() => {
    if (!profile) return;

    const loadData = async () => {
      setLoading(true);
      try {
        const taskService = new HrmsTaskService(profile);
        const employeeService = new EmployeeService(profile);

        // Load employees for task assignment (matching the logic in Employees.tsx)
        if (
          ["administrator", "organization", "hr"].includes(profile.role) ||
          isSupervisor
        ) {
          const targetOrgId =
            profile.role === "administrator"
              ? ""
              : profile.organization_id || profile.id;
          const loadedEmployees =
            await employeeService.getEmployeesByOrganization(targetOrgId, {
              roles: ["manager", "agent", "hr", "other", "sub_admin", "user"],
            });

          const mappedEmployees: TaskAssignableUser[] = (
            loadedEmployees || []
          ).map((emp) => ({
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
          const hasSelf = mappedEmployees.some((emp) => emp.id === profile.id);
          if (!hasSelf) {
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

        // Load tasks
        const loadedTasks = await taskService.getTasks();
        setAndFilterTasks(loadedTasks || []);

        // Mark overdue tasks periodically (only for administrators, organizations, and HR)
        if (["administrator", "organization", "hr"].includes(profile.role)) {
          await taskService.markOverdueTasks();
        }
      } catch (error) {
        console.error("Error loading tasks:", error);
        setTasks([]);
        // Show error message to user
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

  // Apply filters and search to tasks
  const filteredTasks = useMemo(() => {
    let filtered = [...tasks];

    // Apply Tab Filter
    if (activeTab === "current") {
      filtered = filtered.filter((t) =>
        ["pending", "in_progress", "overdue"].includes(t.status),
      );
    } else {
      filtered = filtered.filter((t) =>
        ["completed", "cancelled"].includes(t.status),
      );
    }

    // Apply search filter
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase();
      filtered = filtered.filter((task) => {
        const title = task.title?.toLowerCase() || "";
        const description = task.description?.toLowerCase() || "";
        const assignedToName = task.assigned_to_user?.name?.toLowerCase() || "";
        const assignedByName = task.assigned_by_user?.name?.toLowerCase() || "";

        return (
          title.includes(searchLower) ||
          description.includes(searchLower) ||
          assignedToName.includes(searchLower) ||
          assignedByName.includes(searchLower)
        );
      });
    }

    // Apply Zoho filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return;

        if (
          filter.type === "multiselect" &&
          Array.isArray(filter.value) &&
          filter.value.length > 0
        ) {
          const filterValues = filter.value as string[];
          if (filter.field === "status") {
            const match =
              filter.operator === "include"
                ? filtered.filter((t) => filterValues.includes(t.status))
                : filtered.filter((t) => !filterValues.includes(t.status));
            filtered = match;
          } else if (filter.field === "priority") {
            const match =
              filter.operator === "include"
                ? filtered.filter((t) => filterValues.includes(t.priority))
                : filtered.filter((t) => !filterValues.includes(t.priority));
            filtered = match;
          } else if (filter.field === "assigned_to") {
            const match =
              filter.operator === "include"
                ? filtered.filter((t) => filterValues.includes(t.assigned_to))
                : filtered.filter((t) => !filterValues.includes(t.assigned_to));
            filtered = match;
          }
        } else if (
          filter.type === "daterange" &&
          filter.value &&
          typeof filter.value === "object" &&
          "from" in filter.value &&
          "to" in filter.value
        ) {
          const fromDate = filter.value.from
            ? new Date(filter.value.from)
            : null;
          const toDate = filter.value.to ? new Date(filter.value.to) : null;

          if (fromDate || toDate) {
            filtered = filtered.filter((t) => {
              const taskDate = new Date(t.due_date);
              if (fromDate && taskDate < fromDate) return false;
              if (toDate && taskDate > toDate) return false;
              return true;
            });
          }
        }
      });
    }

    return filtered;
  }, [tasks, zohoFilters, debouncedSearchTerm, activeTab]);

  // Apply inline filters on top of filteredTasks
  const inlineFilteredTasks = useMemo(() => {
    let result = [...filteredTasks];

    if (inlineStatusFilter !== "all") {
      result = result.filter((t) => t.status === inlineStatusFilter);
    }
    if (inlinePriorityFilter !== "all") {
      result = result.filter((t) => t.priority === inlinePriorityFilter);
    }
    if (debouncedInlineSearchTerm.trim()) {
      const query = debouncedInlineSearchTerm.trim().toLowerCase()
      result = result.filter((task) => {
        const title = task.title?.toLowerCase() || ''
        const assignedToName = task.assigned_to_user?.name?.toLowerCase() || ''
        return title.includes(query) || assignedToName.includes(query)
      })
    }
    if (inlineDateFrom || inlineDateTo) {
      const fromDate = inlineDateFrom ? new Date(inlineDateFrom) : null
      const toDate = inlineDateTo ? new Date(inlineDateTo) : null
      if (toDate) {
        toDate.setHours(23, 59, 59, 999)
      }

      result = result.filter((task) => {
        const taskDate = new Date(task.due_date)
        if (Number.isNaN(taskDate.getTime())) return false
        if (fromDate && taskDate < fromDate) return false
        if (toDate && taskDate > toDate) return false
        return true
      })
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

  // Pagination
  const totalPages = Math.ceil(inlineFilteredTasks.length / itemsPerPage);
  const paginatedTasks = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return inlineFilteredTasks.slice(start, start + itemsPerPage);
  }, [inlineFilteredTasks, currentPage, itemsPerPage]);

  // Reset page when filters change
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

  // Weekly trend chart data
  const weeklyTrendData = useMemo(() => {
    const today = startOfDay(new Date());
    const days: { date: string; created: number; completed: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const day = subDays(today, i);
      const dayStr = format(day, "yyyy-MM-dd");
      const created = tasks.filter(
        (t) => t.created_at.split("T")[0] === dayStr,
      ).length;
      const completed = tasks.filter(
        (t) =>
          t.status === "completed" &&
          (t.completed_at || t.updated_at || t.created_at).split("T")[0] ===
            dayStr,
      ).length;
      days.push({ date: dayStr, created, completed });
    }

    return days;
  }, [tasks]);

  const isEmployeeSelfViewing =
    (profile?.role === "agent" || profile?.role === "other") && !isSupervisor;

  // Derived data for self viewing pie chart
  const selfPieData = useMemo(() => {
    if (!isEmployeeSelfViewing) return [];
    const open = tasks.filter((t) =>
      ["pending", "in_progress"].includes(t.status),
    ).length;
    const completed = tasks.filter((t) => t.status === "completed").length;
    const overdue = tasks.filter((t) => {
      if (t.status === "overdue") return true;
      if (t.status === "completed" || t.status === "cancelled") return false;
      return new Date(t.due_date) < new Date();
    }).length;
    return [
      { name: "Completed", value: completed, fill: "rgb(5, 118, 66)" },
      { name: "Open", value: open, fill: "rgb(227, 123, 0)" },
      { name: "Overdue", value: overdue, fill: "rgb(211, 50, 47)" },
    ];
  }, [tasks, isEmployeeSelfViewing]);

  // Priority breakdown data (currently open tasks)
  const priorityBreakdownData = useMemo(() => {
    const openTasks = tasks.filter((t) =>
      ["pending", "in_progress", "overdue"].includes(t.status),
    );
    const PRIORITY_COLORS: Record<string, string> = {
      low: "rgb(14, 165, 233)", // info-ish
      normal: "rgb(45, 101, 188)", // primary
      high: "rgb(227, 123, 0)", // warning
      urgent: "rgb(211, 50, 47)", // error
    };

    return (["low", "normal", "high", "urgent"] as const).map((p) => ({
      priority: p.charAt(0).toUpperCase() + p.slice(1),
      count: openTasks.filter((t) => t.priority === p).length,
      fill: PRIORITY_COLORS[p],
    }));
  }, [tasks]);

  const totalOpenTasks = useMemo(() => {
    return tasks.filter((t) =>
      ["pending", "in_progress", "overdue"].includes(t.status),
    ).length;
  }, [tasks]);

  // Clear inline filters handler
  const handleClearInlineFilters = () => {
    setInlineStatusFilter("all");
    setInlinePriorityFilter("all");
    setInlineDateFrom('')
    setInlineDateTo('')
    setInlineSearchTerm("");
  };

  const hasActiveInlineFilters =
   
    inlineStatusFilter !== "all" ||
   
    inlinePriorityFilter !== "all" ||
   
    inlineDateFrom !== '' ||
    inlineDateTo !== '' ||
    inlineSearchTerm.trim() !== "";

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters);
    if (!isAutoApply) {
      setShowFilters(false);
    }
  };

  const handleClearFilters = () => {
    setZohoFilters(null);
  };

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0;
    return zohoFilters.fieldFilters.filter((f) => {
      if (f.type === "multiselect") {
        return f.active && Array.isArray(f.value) && f.value.length > 0;
      }
      if (
        f.type === "daterange" &&
        f.value &&
        typeof f.value === "object" &&
        "from" in f.value &&
        "to" in f.value
      ) {
        return f.active && (f.value.from || f.value.to);
      }
      return f.active && f.value;
    }).length;
  }, [zohoFilters]);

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

    // Validate lengths using shared sanitization utils
    const titleLengthError = validateInputLength(
      trimmedTitle,
      "text",
      Math.min(100, MAX_GENERAL_TEXT_LENGTH),
    );
    const descriptionLengthError = validateInputLength(
      trimmedDescription,
      "text",
      Math.min(200, MAX_GENERAL_TEXT_LENGTH),
    );

    const nextErrors: { title?: string; description?: string } = {};
    if (titleLengthError) {
      nextErrors.title = titleLengthError;
    }
    if (descriptionLengthError) {
      nextErrors.description = descriptionLengthError;
    }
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
    try {
      const rawDueDate = createForm.due_date;
      const localDueDate = rawDueDate ? new Date(rawDueDate) : null;

      if (!localDueDate || Number.isNaN(localDueDate.getTime())) {
        await Swal.fire({
          title: "Validation Error",
          text: "Please select a valid due date and time.",
          icon: "error",
          confirmButtonText: "OK",
        });
        return;
      }

      const now = new Date();
      if (localDueDate < now) {
        await Swal.fire({
          title: "Validation Error",
          text: "Due date and time cannot be in the past. Please select the current time or a future time.",
          icon: "error",
          confirmButtonText: "OK",
        });
        return;
      }
    } catch {
      await Swal.fire({
        title: "Validation Error",
        text: "Please select a valid due date and time.",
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
      // Ensure due_date is properly formatted in ISO 8601 format with timezone
      let formattedDueDate = createForm.due_date;
      if (formattedDueDate) {
        if (!formattedDueDate.includes("T")) {
          const localDate = new Date(`${formattedDueDate}T23:59:59`);
          formattedDueDate = localDate.toISOString();
        } else if (formattedDueDate.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)) {
          const localDate = new Date(formattedDueDate);
          if (isNaN(localDate.getTime())) {
            throw new Error("Invalid due date format");
          }
          formattedDueDate = localDate.toISOString();
        } else if (
          formattedDueDate.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
        ) {
          const localDate = new Date(formattedDueDate);
          if (isNaN(localDate.getTime())) {
            throw new Error("Invalid due date format");
          }
          formattedDueDate = localDate.toISOString();
        } else if (
          formattedDueDate.includes("Z") ||
          formattedDueDate.includes("+") ||
          formattedDueDate.includes("-", 10)
        ) {
          // Already in ISO format
        } else {
          const localDate = new Date(formattedDueDate);
          if (isNaN(localDate.getTime())) {
            throw new Error("Invalid due date format");
          }
          formattedDueDate = localDate.toISOString();
        }
      }

      // Upload files first
      const attachments: {
        file_url: string;
        file_name: string;
        file_type: string;
      }[] = [];
      if (selectedFiles.length > 0) {
        setUploadStatus("Uploading attachments...");
        const docService = new DocumentService(profile!);

        for (const file of selectedFiles) {
          try {
            const doc = await docService.uploadDocument(
              profile.id,
              file,
              "other",
              {
                title: `Task Attachment: ${file.name}`,
                is_confidential: false,
                metadata: {
                  description: "Attached to task",
                  source: "task_attachment",
                },
              },
            );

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

      const taskService = new HrmsTaskService(profile!);

      // If administrator, we need to pass the organization_id of the assigned employee
      let organizationId = undefined;
      if (profile.role === "administrator") {
        const assignedEmployee = employees.find(
          (emp) => emp.id === createForm.assigned_to,
        );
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

      setShowCreateModal(false);
      setSelectedFiles([]);
      setUploadStatus("");
      setCreateForm({
        title: "",
        description: "",
        assigned_to: "",
        priority: "normal",
        due_date: "",
        update_reminder_hours: 24,
      });

      // Reload tasks
      const loadedTasks = await taskService.getTasks();
      setAndFilterTasks(loadedTasks);
    } catch (error) {
      console.error("Error creating task:", error);
      await Swal.fire({
        title: "Error",
        text: error instanceof Error ? error.message : "Failed to create task",
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  };

  const handleUpdateTaskStatus = async (
    taskId: string,
    newStatus: HrmsTaskStatus,
  ) => {
    if (!profile) return;

    let statusUpdateNote: string | null = null;
    const requiresNote =
      profile.role === "agent" ||
      profile.role === "manager" ||
      profile.role === "other";

    if (requiresNote) {
      const noteResult = await Swal.fire({
        title: "Add Status Note",
        text: "Please provide a brief note to explain this status update.",
        input: "textarea",
        inputPlaceholder: "Describe what changed...",
        inputAttributes: {
          "aria-label": "Status update note",
        },
        showCancelButton: true,
        confirmButtonText: "Save Note",
        cancelButtonText: "Cancel",
        inputValidator: (value) => {
          if (!value || !value.trim()) {
            return "A note is required to change the status.";
          }
          return null;
        },
      });

      if (noteResult.isDismissed) {
        return;
      }

      statusUpdateNote = (noteResult.value || "").trim();
    }

    try {
      const taskService = new HrmsTaskService(profile!);
      await taskService.updateTask(taskId, {
        status: newStatus,
        status_update_note: statusUpdateNote || undefined,
      });

      // Reload tasks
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
      const taskService = new HrmsTaskService(profile!);
      await taskService.deleteTask(taskId);

      await Swal.fire({
        title: "Deleted!",
        text: "Task has been deleted",
        icon: "success",
        confirmButtonText: "OK",
      });

      // Reload tasks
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

  const hasPersonalHrms = useMemo(() => {
    return profile ? hasFeatureSync(profile, "personal_hrms") : false;
  }, [profile]);

  const hasFullHrms = useMemo(() => {
    return profile
      ? hasFeatureSync(profile, "hrms") ||
          ["administrator", "organization", "hr"].includes(profile.role)
      : false;
  }, [profile]);

  const canCreateTask = useMemo(() => {
    if (hasPersonalHrms && !hasFullHrms) {
      return false;
    }
    return isSupervisor;
  }, [isSupervisor, hasPersonalHrms, hasFullHrms]);
  const canDeleteTask =
    profile?.role === "administrator" ||
    profile?.role === "organization" ||
    profile?.role === "hr";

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
    if (task.status === "completed" || task.status === "cancelled")
      return false;
    return new Date(task.due_date) < new Date();
  };

  const isTaskNotUpdated = (task: HrmsTask) => {
    if (task.status === "completed" || task.status === "cancelled")
      return false;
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

  const handleViewAttachment = async (attachment: {
    file_url: string;
    file_name: string;
  }) => {
    if (!profile) return;
    try {
      if (attachment.file_url.startsWith("doc_id:")) {
        const docId = attachment.file_url.split(":")[1];
        const docService = new DocumentService(profile);

        // Show loading toast or indicator if needed, but for now just wait
        const blob = await docService.downloadDocument(docId);

        // Create a temporary link to trigger download
        const url = window.URL.createObjectURL(blob);
        let fileName = attachment.file_name;
        const extMatch = attachment.file_url.match(/\.([a-zA-Z0-9]+)$/);
        if (
          extMatch &&
          !fileName.toLowerCase().endsWith(`.${extMatch[1].toLowerCase()}`)
        ) {
          fileName += `.${extMatch[1]}`;
        }

        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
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

  const employeeOptions = useMemo(() => {
    return [
      { value: "", label: "Select employee" },
      ...employees.map((emp) => ({
        value: emp.id,
        label: `${emp.name} (${emp.designation || emp.role})`,
      })),
    ];
  }, [employees]);

  if (loading) {
    return <Loader />;
  }

  return (
    <div className="flex min-h-full">
      {/* Filter Sidebar */}
      {showFilters && (
        <div
          className={`${isFilterCollapsed && !isFilterHovered ? "w-20" : "w-80"} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <FilterSlidebar
            entityType="employees"
            userRole={profile?.role || "agent"}
            userId={profile?.id || ""}
            organizationId={
              profile?.role === "administrator"
                ? undefined
                : profile?.organization_id || undefined
            }
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            activeFilterCount={activeFilterCount}
            isCollapsed={isFilterCollapsed && !isFilterHovered}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1">
        <div className="mx-auto w-full max-w-7xl p-6">
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-tasks text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                    Task Management
                  </h1>
                  <p className="text-neutral-600 text-lg">
                    Manage employee tasks and track performance
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search tasks..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                {/* Create Task Button - Only for supervisors */}
                {canCreateTask && (
                  <button
                    onClick={() => setShowCreateModal(true)}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors flex items-center whitespace-nowrap"
                  >
                    <i className="fas fa-plus mr-2"></i>
                    Create Task
                  </button>
                )}
              </div>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <ActiveFiltersIndicator
              filterCount={activeFilterCount}
              onClear={handleClearFilters}
              onToggleFilters={() => setShowFilters(!showFilters)}
              filtersVisible={showFilters}
            />
          )}
          {/* Charts Section */}
          <div
            className={`grid grid-cols-1 ${isEmployeeSelfViewing ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3"} gap-6 mb-8`}
          >
            {/* Weekly Performance Trend OR Pie Chart for self viewing */}
            <div
              className={`bg-background-secondary p-6 rounded-lg shadow-lg border ${isEmployeeSelfViewing ? "md:col-span-1" : "md:col-span-2 lg:col-span-2"}`}
              style={{ height: "420px" }}
            >
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
                {isEmployeeSelfViewing ? (
                  <>
                    <i className="fas fa-chart-pie w-5 h-5 mr-2 text-neutral-600" />{" "}
                    Task Distribution
                  </>
                ) : (
                  <>
                    <i className="fas fa-chart-line w-5 h-5 mr-2 text-neutral-600" />{" "}
                    Weekly Performance Trend
                  </>
                )}
              </h2>

              {isEmployeeSelfViewing ? (
                <>
                  <ResponsiveContainer
                    width="100%"
                    height={310}
                    className="pb-4"
                  >
                    <PieChart>
                      <Pie
                        data={selfPieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={115}
                        dataKey="value"
                        stroke="none"
                      >
                        {selfPieData.map((entry, index) => (
                          <Cell key={`pie-cell-${index}`} fill={entry.fill} />
                        ))}
                        <Label
                          content={({ viewBox }) => {
                            const vc = viewBox as
                              | { cx?: number; cy?: number }
                              | undefined;
                            if (
                              vc &&
                              typeof vc.cx === "number" &&
                              typeof vc.cy === "number"
                            ) {
                              return (
                                <text
                                  x={vc.cx}
                                  y={vc.cy}
                                  textAnchor="middle"
                                  dominantBaseline="central"
                                >
                                  <tspan
                                    x={vc.cx}
                                    dy="-8"
                                    fontSize="26"
                                    fontWeight="700"
                                    fill="#1a1a1a"
                                  >
                                    {tasks.length}
                                  </tspan>
                                  <tspan
                                    x={vc.cx}
                                    dy="22"
                                    fontSize="12"
                                    fill="#6b7280"
                                  >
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
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const d = payload[0].payload;
                            return (
                              <div className="bg-white border border-neutral-200 rounded-lg p-3 shadow-lg">
                                <p className="font-semibold text-neutral-900">
                                  {d.name}
                                </p>
                                <p className="text-sm text-neutral-600">
                                  Count:{" "}
                                  <span className="font-semibold">
                                    {d.value}
                                  </span>
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex items-center justify-center gap-6 mt-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: "rgb(5, 118, 66)" }}
                      />
                      <span className="text-xs text-neutral-600">
                        Completed
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: "rgb(227, 123, 0)" }}
                      />
                      <span className="text-xs text-neutral-600">Open</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: "rgb(211, 50, 47)" }}
                      />
                      <span className="text-xs text-neutral-600">Overdue</span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <ResponsiveContainer
                    width="100%"
                    height={310}
                    className="pb-4"
                  >
                    <LineChart
                      data={weeklyTrendData}
                      margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--color-gray-200)"
                      />
                      <XAxis
                        dataKey="date"
                        stroke="var(--color-gray-500)"
                        style={{ fontSize: "11px" }}
                      />
                      <YAxis
                        domain={[0, 15]}
                        stroke="var(--color-gray-500)"
                        style={{ fontSize: "11px" }}
                        allowDecimals={false}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const d = payload[0].payload;
                            return (
                              <div className="bg-white border border-neutral-200 rounded-lg p-3 shadow-lg">
                                <p className="font-semibold text-neutral-900 mb-1">
                                  {d.date}
                                </p>
                                <p className="text-sm text-success">
                                  Tasks Completed : {d.completed}
                                </p>
                                <p className="text-sm text-info">
                                  Tasks Created : {d.created}
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="completed"
                        name="Tasks Completed"
                        stroke="rgb(5, 118, 66)"
                        strokeWidth={2}
                        dot={{
                          fill: "rgb(5, 118, 66)",
                          strokeWidth: 2,
                          r: 4,
                          stroke: "#fff",
                        }}
                        activeDot={{ r: 6 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="created"
                        name="Tasks Created"
                        stroke="rgb(45, 101, 188)"
                        strokeWidth={2}
                        dot={{
                          fill: "rgb(14, 165, 233)",
                          strokeWidth: 2,
                          r: 4,
                          stroke: "#fff",
                        }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                  <div className="flex items-center justify-center gap-6 mt-2">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-success" />
                      <span className="text-xs text-neutral-600">
                        Tasks Completed
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-info" />
                      <span className="text-xs text-neutral-600">
                        Tasks Created
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Breakdown by Priority */}
            <div
              className="bg-background-secondary p-6 rounded-lg shadow-lg border"
              style={{ height: "420px" }}
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                  <i className="fas fa-chart-bar w-5 h-5 mr-2 text-neutral-600" />
                  Breakdown by Priority
                </h2>
                <span className="text-sm font-semibold text-neutral-700 bg-neutral-100 px-3 py-1 rounded-full">
                  {totalOpenTasks} Open
                </span>
              </div>
              <ResponsiveContainer width="100%" height={325}>
                <BarChart
                  data={priorityBreakdownData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 10 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--color-gray-200)"
                  />
                  <XAxis
                    dataKey="priority"
                    stroke="var(--color-gray-500)"
                    style={{ fontSize: "12px" }}
                  />
                  <YAxis
                    domain={[0, 15]}
                    stroke="var(--color-gray-500)"
                    style={{ fontSize: "11px" }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="bg-white border border-neutral-200 rounded-lg p-3 shadow-lg">
                            <p className="font-semibold text-neutral-900 mb-1">
                              {d.priority} Priority
                            </p>
                            <p className="text-sm text-neutral-600">
                              Count:{" "}
                              <span className="font-semibold">{d.count}</span>
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Tasks"
                    radius={[4, 4, 0, 0]}
                    barSize={40}
                  >
                    {priorityBreakdownData.map((entry, index) => (
                      <Cell key={`priority-cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Tabs + Inline Filters Toggle */}
          <div className="mb-4">
            <div className="flex items-center justify-between border-b border-neutral-200">
              <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                <button
                  onClick={() => setActiveTab("current")}
                  className={`${
                    activeTab === "current"
                      ? "border-primary text-primary"
                      : "border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300"
                  } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center`}
                >
                  Current Tasks
                  <span
                    className={`ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium md:inline-block ${
                      activeTab === "current"
                        ? "bg-primary/10 text-primary"
                        : "bg-neutral-100 text-neutral-600"
                    }`}
                  >
                    {
                      tasks.filter((t) =>
                        ["pending", "in_progress", "overdue"].includes(
                          t.status,
                        ),
                      ).length
                    }
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab("completed")}
                  className={`${
                    activeTab === "completed"
                      ? "border-primary text-primary"
                      : "border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300"
                  } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center`}
                >
                  Completed Tasks
                  <span
                    className={`ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium md:inline-block ${
                      activeTab === "completed"
                        ? "bg-primary/10 text-primary"
                        : "bg-neutral-100 text-neutral-600"
                    }`}
                  >
                    {
                      tasks.filter((t) =>
                        ["completed", "cancelled"].includes(t.status),
                      ).length
                    }
                  </span>
                </button>
              </nav>
              <div className="flex items-center gap-2 pb-1">
                {hasActiveInlineFilters && (
                  <button
                    onClick={handleClearInlineFilters}
                    className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg bg-error/10 text-error hover:bg-error/20 transition-colors cursor-pointer"
                  >
                    <i className="fas fa-times mr-1"></i> Clear
                  </button>
                )}
                <button
                  onClick={() => setShowInlineFilters(!showInlineFilters)}
                  className="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-lg border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <i className="fas fa-filter mr-1.5 text-neutral-500"></i>
                  {showInlineFilters ? "Hide Filters" : "Show Filters"}
                </button>
              </div>
            </div>
          </div>

          {/* Inline Filters Row */}
          {showInlineFilters && (
            <div className="flex flex-wrap items-center gap-4 mb-4 p-4 bg-neutral-50 rounded-lg border border-neutral-200">
              <div className="flex items-center gap-2 w-full md:w-auto md:min-w-[260px]">
                <label className="text-sm font-medium text-neutral-600 whitespace-nowrap">Search:</label>
                <div className="relative flex-1 min-w-[200px]">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                  <input
                    type="text"
                    value={inlineSearchTerm}
                    onChange={(e) => setInlineSearchTerm(e.target.value)}
                    placeholder="Title or assigned to..."
                    className="w-full border border-neutral-300 rounded-lg pl-9 pr-3 py-1.5 text-sm bg-white text-neutral-800 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-neutral-600">
                  Status:
                </label>
                <select
                  value={inlineStatusFilter}
                  onChange={(e) => setInlineStatusFilter(e.target.value)}
                  className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm bg-white text-neutral-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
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
              </div>
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-neutral-600">
                  Priority:
                </label>
                <select
                  value={inlinePriorityFilter}
                  onChange={(e) => setInlinePriorityFilter(e.target.value)}
                  className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm bg-white text-neutral-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="all">All</option>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-neutral-600 whitespace-nowrap">Due 
                  Date:
                </label>
                <input
                  type="date"
                  value={inlineDateFrom}
                  onChange={(e) => setInlineDateFrom(e.target.value)}
                  className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm bg-white text-neutral-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <span className="text-sm text-neutral-500">to</span>
                <input
                  type="date"
                  value={inlineDateTo}
                  onChange={(e) => setInlineDateTo(e.target.value)}
                  min={inlineDateFrom || undefined}
                  className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm bg-white text-neutral-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          )}

          {/* Tasks Table */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900">Tasks</h2>
              <div className="flex items-center gap-3">
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
                >
                  <option value={5}>Show: 5</option>
                  <option value={10}>Show: 10</option>
                  <option value={20}>Show: 20</option>
                  <option value={50}>Show: 50</option>
                </select>
                <span className="text-sm text-neutral-600">
                  {inlineFilteredTasks.length} task
                  {inlineFilteredTasks.length !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-neutral-200">
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">
                      Title
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">
                      Assigned To
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">
                      Priority
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">
                      Status
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">
                      Due Date
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">
                      Performance
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTasks.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center">
                        <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                          <i className="fas fa-tasks text-neutral-400 text-2xl"></i>
                        </div>
                        <p className="text-neutral-600 text-lg mb-2">
                          No tasks found
                        </p>
                        <p className="text-neutral-400 text-sm">
                          {searchTerm ||
                          activeFilterCount > 0 ||
                          hasActiveInlineFilters
                            ? "Try adjusting your search or filters"
                            : canCreateTask
                              ? "Create your first task to get started"
                              : "No tasks have been assigned to you yet"}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginatedTasks.map((task) => {
                      const isOverdue = isTaskOverdue(task);
                      const isNotUpdated = isTaskNotUpdated(task);
                      const hasPerformanceImpact =
                        task.performance_impacted || isOverdue || isNotUpdated;

                      return (
                        <tr
                          key={task.id}
                          className={`border-b border-neutral-200 hover:bg-neutral-50 transition-colors ${
                            hasPerformanceImpact ? "bg-error/5" : ""
                          }`}
                        >
                          <td className="py-3 px-4 max-w-xs">
                            <div className="flex items-center">
                              <div className="flex-1 min-w-0">
                                <div
                                  className="font-medium text-neutral-900 truncate "
                                  title={task.title}
                                  style={{
                                    maxWidth: "300px",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {task.title}
                                </div>
                                {task.description && (
                                  <div
                                    className="text-sm text-neutral-500 truncate mt-1 "
                                    title={task.description}
                                    style={{
                                      maxWidth: "300px",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {task.description}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {task.assigned_to_user ? (
                              <div className="flex flex-col min-w-[180px]">
                                <span className="text-sm font-medium text-neutral-900 truncate">
                                  {task.assigned_to_user.name}
                                </span>
                                <span className="text-xs text-neutral-500 capitalize">
                                  {task.assigned_to_user.designation ||
                                    task.assigned_to_user.department ||
                                    "Unknown"}
                                </span>
                              </div>
                            ) : (
                              <span className="text-sm text-neutral-400">
                                Unknown
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-1 rounded text-sm capitalize ${getPriorityColor(task.priority)}`}
                            >
                              {task.priority}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-1 rounded text-sm capitalize ${getStatusColor(task.status)}`}
                            >
                              {task.status.replace("_", " ")}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-sm text-neutral-700">
                              {format(parseISO(task.due_date), "dd/MM/yyyy")}
                            </div>
                            {isOverdue && (
                              <div className="text-xs text-error mt-1">
                                <i className="fas fa-exclamation-circle mr-1"></i>
                                Overdue
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {hasPerformanceImpact ? (
                              <div className="flex items-center text-error">
                                <i className="fas fa-exclamation-triangle mr-1"></i>
                                <span className="text-sm font-medium">
                                  Impacted
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center text-success">
                                <i className="fas fa-check-circle mr-1"></i>
                                <span className="text-sm">Good</span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  setSelectedTask(task);
                                  setShowTaskModal(true);
                                }}
                                className="px-3 py-1.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm flex items-center justify-center whitespace-nowrap"
                              >
                                <i className="fas fa-eye mr-1.5"></i>
                                View
                              </button>
                              {(profile?.role === "agent" ||
                                profile?.role === "manager" ||
                                profile?.role === "other") &&
                                task.assigned_to === profile.id &&
                                task.status !== "completed" && (
                                  <button
                                    onClick={() =>
                                      handleUpdateTaskStatus(
                                        task.id,
                                        "completed",
                                      )
                                    }
                                    className="px-3 py-1.5 bg-success text-white rounded-lg hover:bg-success/90 transition-colors text-sm flex items-center justify-center whitespace-nowrap"
                                  >
                                    <i className="fas fa-check mr-1.5"></i>
                                    Complete
                                  </button>
                                )}
                              {canDeleteTask && (
                                <button
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="px-3 py-1.5 bg-error text-white rounded-lg hover:bg-error/90 transition-colors text-sm flex items-center justify-center"
                                >
                                  <i className="fas fa-trash"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {inlineFilteredTasks.length > 0 && (
              <div className="mt-6 flex items-center justify-between border-t border-neutral-200 pt-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <i className="fas fa-angle-double-left mr-1"></i> First
                  </button>
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <i className="fas fa-angle-left mr-1"></i> Previous
                  </button>
                </div>
                <span className="text-sm text-neutral-600">
                  Page {currentPage} of {totalPages || 1}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Next <i className="fas fa-angle-right ml-1"></i>
                  </button>
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Last <i className="fas fa-angle-double-right ml-1"></i>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold text-neutral-900 mb-4">
              Create Task
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Title <span className="text-error">*</span>
                  <span className="text-xs text-neutral-500 ml-1">
                    (max {Math.min(100, MAX_GENERAL_TEXT_LENGTH)} characters)
                  </span>
                </label>
                <input
                  type="text"
                  value={createForm.title}
                  onChange={(e) => {
                    const value = e.target.value;
                    setCreateForm({ ...createForm, title: value });
                    const error = validateInputLength(
                      value,
                      "text",
                      Math.min(100, MAX_GENERAL_TEXT_LENGTH),
                    );
                    setCreateFormErrors((prev) => ({
                      ...prev,
                      title: error || undefined,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="Enter task title"
                  maxLength={Math.min(100, MAX_GENERAL_TEXT_LENGTH)}
                  required
                />
                {createFormErrors.title && (
                  <p className="mt-1 text-xs text-error">
                    {createFormErrors.title}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Description <span className="text-error">*</span>
                  <span className="text-xs text-neutral-500 ml-1">
                    (max {Math.min(200, MAX_GENERAL_TEXT_LENGTH)} characters)
                  </span>
                </label>
                <textarea
                  value={createForm.description}
                  onChange={(e) => {
                    const value = e.target.value;
                    setCreateForm({ ...createForm, description: value });
                    const error = validateInputLength(
                      value,
                      "text",
                      Math.min(200, MAX_GENERAL_TEXT_LENGTH),
                    );
                    setCreateFormErrors((prev) => ({
                      ...prev,
                      description: error || undefined,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="Enter task description"
                  rows={4}
                  maxLength={Math.min(200, MAX_GENERAL_TEXT_LENGTH)}
                  required
                />
                {createFormErrors.description ? (
                  <p className="mt-1 text-xs text-error">
                    {createFormErrors.description}
                  </p>
                ) : (
                  <p className="text-xs text-neutral-500 mt-1">
                    Maximum {Math.min(200, MAX_GENERAL_TEXT_LENGTH)} characters.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Assign To <span className="text-error">*</span>
                </label>
                <CustomSelect
                  value={createForm.assigned_to}
                  onChange={(val) =>
                    setCreateForm({ ...createForm, assigned_to: String(val) })
                  }
                  options={employeeOptions}
                  placeholder="Select employee"
                  searchable
                  fullWidth
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Priority
                  </label>
                  <select
                    value={createForm.priority}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        priority: e.target.value as HrmsTaskPriority,
                      })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Due Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={createForm.due_date}
                    onChange={(e) => {
                      // datetime-local input returns value in 24-hour format: YYYY-MM-DDTHH:mm
                      // Store the value directly - it's already in the correct format
                      const value = e.target.value;
                      setCreateForm({ ...createForm, due_date: value });
                    }}
                    min={(() => {
                      const now = new Date();
                      const year = now.getFullYear();
                      const month = String(now.getMonth() + 1).padStart(2, "0");
                      const day = String(now.getDate()).padStart(2, "0");
                      const hours = String(now.getHours()).padStart(2, "0");
                      const minutes = String(now.getMinutes()).padStart(2, "0");
                      return `${year}-${month}-${day}T${hours}:${minutes}`;
                    })()}
                    step="60"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                  <p className="text-xs text-neutral-500 mt-1">
                    Time is in 24-hour format (HH:mm)
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Update Reminder (hours)
                </label>
                <input
                  type="number"
                  value={createForm.update_reminder_hours}
                  disabled
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-neutral-100 text-neutral-500 cursor-not-allowed"
                  placeholder="24"
                />
                <p className="text-xs text-neutral-500 mt-1">
                  Task will be marked as not updated if employee doesn't update
                  within this time
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Attachments
                </label>
                <div
                  className="border-2 border-dashed border-neutral-300 rounded-lg p-4 hover:bg-neutral-50 transition-colors cursor-pointer text-center"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                  />
                  <div className="flex flex-col items-center justify-center">
                    <i className="fas fa-cloud-upload-alt text-3xl text-neutral-400 mb-2"></i>
                    <p className="text-sm font-medium text-neutral-600">
                      Click to upload documents
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      Supports PDF, Images, Excel, Word (Max 10MB)
                    </p>
                  </div>
                </div>

                {selectedFiles.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {selectedFiles.map((file, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-neutral-50 rounded-lg border border-neutral-200"
                      >
                        <div className="flex items-center min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-500 mr-3 shadow-sm">
                            <i className="fas fa-file"></i>
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-neutral-700 truncate">
                              {file.name}
                            </p>
                            <p className="text-xs text-neutral-500">
                              {(file.size / 1024).toFixed(1)} KB
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveFile(index);
                          }}
                          className="p-1 hover:bg-white rounded-full text-neutral-400 hover:text-error transition-all ml-2"
                        >
                          <i className="fas fa-times"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {uploadStatus && (
                  <div className="mt-2 text-sm text-primary flex items-center">
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    {uploadStatus}
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                <button
                  onClick={() => {
                    setShowCreateModal(false);
                    setSelectedFiles([]);
                    setUploadStatus("");
                    setCreateForm({
                      title: "",
                      description: "",
                      assigned_to: "",
                      priority: "normal",
                      due_date: "",
                      update_reminder_hours: 24,
                    });
                  }}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateTask}
                  disabled={
                    !createForm.title ||
                    !createForm.assigned_to ||
                    !createForm.due_date
                  }
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Create Task
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showTaskModal && selectedTask && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => {
            setShowTaskModal(false);
            setSelectedTask(null);
          }}
        >
          <div
            className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto overflow-x-hidden relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => {
                setShowTaskModal(false);
                setSelectedTask(null);
              }}
              className="absolute top-4 right-4 text-neutral-500 hover:text-neutral-700"
              aria-label="Close task details"
            >
              <i className="fas fa-times text-lg"></i>
            </button>
            <div className="mb-4 pr-8">
              <div className="flex items-center mb-2">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                  <i className="fas fa-tasks text-white text-xl"></i>
                </div>
                <h2 className="text-2xl font-bold text-neutral-900 break-words flex-1 min-w-0">
                  {selectedTask.title}
                </h2>
              </div>
              <p className="text-neutral-600 text-sm">Task details overview</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                  <i className="fas fa-align-left text-neutral-500"></i>
                  Description
                </label>
                <p className="text-neutral-600 break-words">
                  {selectedTask.description || "No description"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-user-check text-neutral-500"></i>
                    Assigned To
                  </label>
                  <p className="text-neutral-600">
                    {selectedTask.assigned_to_user?.name || "Unknown"} (
                    {selectedTask.assigned_to_user?.designation ||
                      selectedTask.assigned_to_user?.department ||
                      selectedTask.assigned_to_user?.role ||
                      "Unknown"}
                    )
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-user-tie text-neutral-500"></i>
                    Assigned By
                  </label>
                  <p className="text-neutral-600">
                    {selectedTask.assigned_by_user?.name || "Unknown"} (
                    {selectedTask.assigned_by_user?.designation ||
                      selectedTask.assigned_by_user?.department ||
                      selectedTask.assigned_by_user?.role ||
                      "Unknown"}
                    )
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-info-circle text-neutral-500"></i>
                    Status
                  </label>
                  <span
                    className={` py-1 rounded text-sm capitalize ${getStatusColor(selectedTask.status)}`}
                  >
                    {selectedTask.status.replace("_", " ")}
                  </span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-flag text-neutral-500"></i>
                    Priority
                  </label>
                  <span
                    className={` py-1 rounded text-sm capitalize ${getPriorityColor(selectedTask.priority)}`}
                  >
                    {selectedTask.priority}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                  <i className="fas fa-calendar-alt text-neutral-500"></i>
                  Due Date
                </label>
                <p className="text-neutral-600">
                  {formatDateTime(selectedTask.due_date)}
                </p>
              </div>

              {selectedTask.completed_at && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Completed
                  </label>
                  <p className="text-neutral-600">
                    {formatDateTime(selectedTask.completed_at)} by{" "}
                    {selectedTask.completed_by_user?.name || "Unknown"}
                  </p>
                </div>
              )}

              {selectedTask.last_updated_at && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Last Updated
                  </label>
                  <p className="text-neutral-600">
                    {formatDateTime(selectedTask.last_updated_at)} by{" "}
                    {selectedTask.last_updated_by_user?.name || "Unknown"}
                  </p>
                </div>
              )}

              {selectedTask.performance_impacted && (
                <div className="bg-error/10 border border-error/20 rounded-lg p-4">
                  <div className="flex items-center text-error">
                    <i className="fas fa-exclamation-triangle mr-2"></i>
                    <span className="font-medium">
                      This task has impacted employee performance rating
                    </span>
                  </div>
                </div>
              )}

              {selectedTask.notes && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Notes
                  </label>
                  <p className="text-neutral-600">{selectedTask.notes}</p>
                </div>
              )}

              {selectedTask.status_update_note && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Latest Status Note
                  </label>
                  <p className="text-neutral-600">
                    {selectedTask.status_update_note}
                  </p>
                </div>
              )}

              {selectedTask.attachments &&
                selectedTask.attachments.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2 flex items-center gap-2">
                      <i className="fas fa-paperclip text-neutral-500"></i>
                      Attachments
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selectedTask.attachments.map((attachment, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-3 bg-neutral-50 rounded-lg border border-neutral-200"
                        >
                          <div className="flex items-center min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-primary mr-3 shadow-sm">
                              <i className="fas fa-file-alt"></i>
                            </div>
                            <div className="min-w-0">
                              <p
                                className="text-sm font-medium text-neutral-700 truncate"
                                title={attachment.file_name}
                              >
                                {attachment.file_name}
                              </p>
                              <p className="text-xs text-neutral-500 uppercase">
                                {attachment.file_type.split("/")[1] || "FILE"}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => handleViewAttachment(attachment)}
                            className="p-1.5 hover:bg-white rounded-lg text-primary hover:text-primary-dark transition-all ml-2 border border-transparent hover:border-neutral-200 shadow-sm"
                            title="View/Download"
                          >
                            <i className="fas fa-download"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                <button
                  onClick={() => {
                    setShowTaskModal(false);
                    setSelectedTask(null);
                  }}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                >
                  Close
                </button>
                {(profile?.role === "agent" || profile?.role === "manager") &&
                  selectedTask.assigned_to === profile.id &&
                  selectedTask.status !== "completed" && (
                    <button
                      onClick={() => {
                        handleUpdateTaskStatus(selectedTask.id, "completed");
                        setShowTaskModal(false);
                        setSelectedTask(null);
                      }}
                      className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success/90"
                    >
                      <i className="fas fa-check mr-2"></i>
                      Mark as Completed
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
