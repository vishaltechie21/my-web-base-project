import { useEffect, useState, useMemo, useCallback, useRef } from "react";

import {
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useProfile } from "../../hooks/useProfile";
import { usePermissions } from "../../components/layout/permissions-context";
import { TaskService } from "../../services/taskService";
import type {
  TaskTypeCounts,
} from "../../services/taskService";
import TaskDetailsModal from "../../components/TaskDetailsModal";
import CreateTaskModal from "../../components/CreateTaskModal";
import { useDebounce } from "../../hooks/useDebounce";
import { useFilterClearGuard } from "../../hooks/useUnsavedChangesPrompt";
import Swal from "sweetalert2";
import ZohoStyleFilterPanel from "../../components/filters/FilterSlidebar";
import { pageAgentsFromTaskRows } from "../../utils/pageAgentOptions";
import { StatCard } from "../../components/StatCards";
import type {
  TaskWithDetails,
  TaskType,
  TaskStatus,
} from "../../types/timeline";
import type {
  ZohoFilterData,
  FieldFilter,
} from "../../components/filters/FilterSlidebar";

import { formatDate } from "../../utils/dateFormat";
import { removeSingleZohoFilterValue } from "../../utils/zohoFilters";
import { FieldSelectionModal } from "../../components/modals/FieldSelectionModal";
import { CustomSelect } from "../../components/ui/CustomSelect";
import {
  DEFAULT_ITEMS_PER_PAGE,
  getItemsPerPageFromSearchParams,
  withItemsPerPageInSearchParams,
} from "../../utils/pagination";

import { ACTIVITY_EXPORT_FIELDS, ExportUtils } from "../../utils/exportUtils";
import { useActivityLog } from '../../hooks/useActivityLog';

const ACTIVITIES_ITEMS_PER_PAGE_STORAGE_KEY = "activities-items-per-page";

const DEFAULT_TASK_SORT = {
  sortBy: "created_at" as const,
  sortOrder: "desc" as const,
};

const sortTasksByNewest = (tasks: TaskWithDetails[]): TaskWithDetails[] =>
  [...tasks].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

const filterTabToTaskType = (tab: string): TaskType | undefined => {
  if (tab === "calls") return "call";
  if (tab === "emails") return "email";
  if (tab === "meetings") return "meeting";
  return undefined;
};

export default function Activities() {
  const { data: user } = useProfile();
  const { hasPermission, permissions: userPermissions } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const { logActivity } = useActivityLog();
  const { taskId, taskType } = useParams<{
    taskId?: string;
    taskType?: string;
  }>();
  const [searchParams, setSearchParams] = useSearchParams();
  // Determine task status based on route (supports role-based prefixes like /agent, /manager, /organization, /superadmin)
  const isClosedTasksPage = useMemo(() => {
    const path = location.pathname;
    const normalizedPath = path.endsWith("/") ? path.slice(0, -1) : path;

    return (
      normalizedPath.endsWith("/activities/closed") ||
      normalizedPath.endsWith("/tasks/closed")
    );
  }, [location.pathname]);
  const taskStatus: TaskStatus = isClosedTasksPage ? "closed" : "open";

  // Check if we're viewing a single task
  const isTaskDetailPage = !!taskId;

  // Check if we're creating a new task
  const isCreateTaskPage =
    location.pathname === "/activities/new" ||
    location.pathname.startsWith("/activities/new/");

  // Use view-specific entity type for filter storage (open vs closed tasks)
  const entityTypeForFilters = useMemo(() => {
    if (isClosedTasksPage) return "activities-closed";
    return "activities";
  }, [isClosedTasksPage]);

  const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
  const [totalTasksCount, setTotalTasksCount] = useState(0);
  const [serverCounts, setServerCounts] = useState<TaskTypeCounts | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    try {
      const stored = localStorage.getItem(ACTIVITIES_ITEMS_PER_PAGE_STORAGE_KEY);
      if (stored) {
        const parsed = Number(stored);
        if ([5, 10, 20, 50, 100].includes(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_ITEMS_PER_PAGE;
  });
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [isPaginating, setIsPaginating] = useState(false);
  const initialLoadDone = useRef(false);
  const listQueryKeyRef = useRef("");

  // Initialize filter from sessionStorage
  const [filter, setFilter] = useState<string>(() => {
    try {
      return sessionStorage.getItem(`${entityTypeForFilters}-taskType`) || "all";
    } catch { return "all"; }
  });

  const [selectedTask, setSelectedTask] = useState<TaskWithDetails | null>(
    null
  );
  const [taskLoading, setTaskLoading] = useState(false);
  const [showZohoFilters, setShowZohoFilters] = useState(false);

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['all', 'calls', 'emails', 'meetings'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (user?.role) {
      const savedOrder = localStorage.getItem(`tasks_metrics_order_${user.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['all', 'calls', 'emails', 'meetings']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading tasks metrics card order:', e)
        }
      }
      setCardOrder(['all', 'calls', 'emails', 'meetings'])
    }
  }, [user?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (user?.role) {
      localStorage.setItem(`tasks_metrics_order_${user.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Initialize searchInput from sessionStorage
  const [searchInput, setSearchInput] = useState(() => {
    try {
      return sessionStorage.getItem(`${entityTypeForFilters}-searchInput`) || "";
    } catch { return ""; }
  });

  // Initialize zohoFilters from sessionStorage
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(() => {
    try {
      const saved = sessionStorage.getItem(`${entityTypeForFilters}-zohoFilters`)
      if (!saved) return null

      const parsed = JSON.parse(saved) as ZohoFilterData

      // Validate filters to prevent "showing IDs" issue from legacy data
      if (parsed.fieldFilters) {
        // Check for invalid manager filters (IDs without display names)
        const hasInvalidManagerFilter = parsed.fieldFilters.some(f =>
          f.id === 'manager_id' &&
          f.type === 'multiselect' &&
          Array.isArray(f.value) &&
          f.value.length > 0 &&
          (!f.displayValues || f.displayValues.length === 0) &&
          // Check if values are UUIDs (legacy data stored IDs but no displayValues)
          f.value.some(v => /^[0-9a-f]{8}-[0-9a-f]{4}/.test(String(v)))
        )

        if (hasInvalidManagerFilter) {
          // Clear filters if we detect the broken state
          return null
        }
      }

      return parsed
    } catch { return null }
  });
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false);
  const [isFilterHovered, setIsFilterHovered] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<"csv" | "excel" | "json">("csv");

  const defaultNavigationGuardMessage =
    "Please save or cancel your changes before leaving.";
  const [navigationGuard, setNavigationGuard] = useState<{
    disabled: boolean;
    message: string;
  }>({
    disabled: false,
    message: defaultNavigationGuardMessage,
  });

  // Debounce search input
  const debouncedSearchTerm = useDebounce(searchInput, 300);

  const searchLeadId = searchParams.get("leadId") || "";
  const storedLeadId = useMemo(() => {
    if (searchLeadId) return "";
    try {
      return sessionStorage.getItem("activitiesLeadId") || "";
    } catch {
      return "";
    }
  }, [searchLeadId]);
  const leadId = searchLeadId || storedLeadId;

  // Unified back handler for task detail
  const handleBack = () => {
    // If we have history within the app (key != "default"), navigate back safely
    if (location.key !== "default") {
      navigate(-1);
      return;
    }

    // Fallback for direct-opened task detail URLs with no in-app history
    if (leadId) {
      navigate(`/leads/profile/${leadId}`);
      return;
    }

    navigate(isClosedTasksPage ? "/activities/closed" : "/activities");
  };

  const handleBackWithGuard = async () => {
    if (navigationGuard.disabled) {
      await Swal.fire({
        title: "Finish Editing",
        text: navigationGuard.message || defaultNavigationGuardMessage,
        icon: "info",
        confirmButtonText: "OK",
      });
      return;
    }
    handleBack();
  };

  // Persist leadId when present so sidebar navigation keeps filter
  useEffect(() => {
    if (searchLeadId) {
      try {
        sessionStorage.setItem("activitiesLeadId", searchLeadId);
      } catch (_error) {
        // Ignore storage errors
      }
    }
  }, [searchLeadId]);

  // Persist filters to sessionStorage
  useEffect(() => {
    sessionStorage.setItem(`${entityTypeForFilters}-taskType`, filter);
  }, [filter, entityTypeForFilters]);

  useEffect(() => {
    sessionStorage.setItem(`${entityTypeForFilters}-searchInput`, searchInput);
  }, [searchInput, entityTypeForFilters]);

  useEffect(() => {
    if (zohoFilters) {
      sessionStorage.setItem(`${entityTypeForFilters}-zohoFilters`, JSON.stringify(zohoFilters));
    } else {
      sessionStorage.removeItem(`${entityTypeForFilters}-zohoFilters`);
    }
  }, [zohoFilters, entityTypeForFilters]);

  // Load saved filters when switching stored views (open/closed)
  useEffect(() => {
    if (!isTaskDetailPage && !isCreateTaskPage) {
      setShowZohoFilters(false);
      setIsFilterCollapsed(false);

      const savedTaskType = sessionStorage.getItem(`${entityTypeForFilters}-taskType`) || "all";
      const savedSearch = sessionStorage.getItem(`${entityTypeForFilters}-searchInput`) || "";
      const savedZoho = sessionStorage.getItem(`${entityTypeForFilters}-zohoFilters`);

      setFilter(savedTaskType);
      setSearchInput(savedSearch);
      setZohoFilters(savedZoho ? JSON.parse(savedZoho) : null);
    }
  }, [isClosedTasksPage, isTaskDetailPage, isCreateTaskPage, entityTypeForFilters]);

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<{
        disabled?: boolean;
        message?: string;
      }>;
      const disabled = Boolean(customEvent.detail?.disabled);
      const messageFromDetail = customEvent.detail?.message?.trim();

      setNavigationGuard({
        disabled,
        message:
          messageFromDetail && messageFromDetail.length > 0
            ? messageFromDetail
            : defaultNavigationGuardMessage,
      });
    };

    window.addEventListener(
      "lead-profile-edit-state-change",
      handler as EventListener
    );
    return () => {
      window.removeEventListener(
        "lead-profile-edit-state-change",
        handler as EventListener
      );
    };
  }, [defaultNavigationGuardMessage]);

  // Load single task for detail view
  const loadTask = useCallback(async (id: string) => {
    if (!user) return;

    try {
      setTaskLoading(true);
      const allTasks = await TaskService.getTasksForUser(
        user.id,
        user.role,
        user.organization_id || user.id,
        undefined, // Get both open and closed
        undefined
      );

      const task = allTasks.find((t) => t.id === id);
      if (task) {
        setSelectedTask(task);
      } else {
        // Task not found, navigate back
        navigate(
          location.pathname.includes("/closed")
            ? "/activities/closed"
            : "/activities"
        );
      }
    } catch (error) {
      console.error("Error loading task:", error);
      navigate(
        location.pathname.includes("/closed")
          ? "/activities/closed"
          : "/activities"
      );
    } finally {
      setTaskLoading(false);
    }
  }, [user, navigate, location.pathname]);

  const loadTasks = useCallback(async () => {
    if (!user) return;

    const hasZohoFilters = Boolean(
      zohoFilters?.fieldFilters?.some((f: FieldFilter) => {
        if (f.type === "multiselect") {
          return Array.isArray(f.value) && f.value.length > 0;
        }
        if (
          f.type === "daterange" &&
          f.value &&
          typeof f.value === "object" &&
          "from" in f.value &&
          "to" in f.value
        ) {
          return Boolean(f.value.from || f.value.to);
        }
        if (f.type === "number") {
          return typeof f.value === "number" && f.value > 0;
        }
        return Boolean(f.value);
      })
    );

    const taskTypeParam = filterTabToTaskType(filter);
    const { sortBy, sortOrder } = DEFAULT_TASK_SORT;
    const useServerPagination = !hasZohoFilters;
    const listQueryKey = `${debouncedSearchTerm}|${filter}|${taskStatus}|${itemsPerPage}|${hasZohoFilters}`;
    let pageToFetch = currentPage;

    if (listQueryKeyRef.current !== listQueryKey) {
      listQueryKeyRef.current = listQueryKey;
      pageToFetch = 1;
      if (currentPage !== 1) {
        setCurrentPage(1);
        return;
      }
    }

    try {
      if (!initialLoadDone.current) {
        setLoading(true);
      } else {
        setTableLoading(true);
        setIsPaginating(true);
      }

      if (leadId) {
        if (useServerPagination) {
          const result = await TaskService.getTasksForLeadPaginated(leadId, {
            status: taskStatus,
            taskType: taskTypeParam,
            page: pageToFetch,
            limit: itemsPerPage,
            sortBy,
            sortOrder,
            search: debouncedSearchTerm,
          });
          setTasks(result.data);
          setTotalTasksCount(result.total);
          setServerCounts(result.counts);
        } else {
          const result = await TaskService.getTasksForLead(leadId, taskStatus);
          setTasks(result);
          setTotalTasksCount(result.length);
          setServerCounts(null);
        }
        return;
      }

      if (useServerPagination) {
        const result = await TaskService.getTasksForUserPaginated(
          user.id,
          user.role,
          user.organization_id || user.id,
          {
            status: taskStatus,
            taskType: taskTypeParam,
            page: pageToFetch,
            limit: itemsPerPage,
            sortBy,
            sortOrder,
            search: debouncedSearchTerm,
          }
        );
        setTasks(result.data);
        setTotalTasksCount(result.total);
        setServerCounts(result.counts);
      } else {
        const result = await TaskService.getTasksForUser(
          user.id,
          user.role,
          user.organization_id || user.id,
          taskStatus
        );
        setTasks(result);
        setTotalTasksCount(result.length);
        setServerCounts(null);
      }
    } catch (error) {
      console.error("Error loading tasks:", error);
    } finally {
      setLoading(false);
      setTableLoading(false);
      setIsPaginating(false);
      initialLoadDone.current = true;
    }
  }, [
    user,
    leadId,
    taskStatus,
    filter,
    currentPage,
    itemsPerPage,
    debouncedSearchTerm,
    zohoFilters,
  ]);

  useEffect(() => {
    if (user) {
      if (taskId) {
        loadTask(taskId);
      } else if (!isCreateTaskPage) {
        loadTasks();
      }
    }
  }, [
    user,
    filter,
    taskStatus,
    taskId,
    isCreateTaskPage,
    leadId,
    loadTask,
    loadTasks,
    currentPage,
    itemsPerPage,
    debouncedSearchTerm,
    zohoFilters,
  ]);

  useEffect(() => {
    const perPageFromUrl = getItemsPerPageFromSearchParams(searchParams);
    if (perPageFromUrl !== itemsPerPage) {
      setItemsPerPage(perPageFromUrl);
    }
  }, [searchParams, itemsPerPage]);

  const handlePageChange = (page: number) => {
    if (page === currentPage) return;
    setCurrentPage(page);
  };

  const handleTaskClick = (task: TaskWithDetails) => {
    logActivity('task_viewed', 'action', { taskId: task.id, taskType: task.task_metadata?.task_type, subject: task.task_metadata?.task_subject });
    if (leadId) {
      navigate(`/activities/${task.id}?leadId=${leadId}`);
    } else {
      navigate(`/activities/${task.id}`);
    }
  };

  const handleTaskUpdated = () => {
    logActivity('task_updated', 'action', { taskId });
    if (taskId) {
      // Reload the task
      loadTask(taskId);
      // Also reload the list in case we need to navigate back
      loadTasks();
    } else {
      loadTasks();
    }
  };

  const handleBackClick = () => {
    handleBack();
  };

  const handleTaskCreated = () => {
    logActivity('task_created', 'action', { leadId });
    if (leadId) {
      navigate(`/leads/profile/${leadId}`);
    } else {
      navigate("/activities");
      loadTasks();
    }
  };

  // Filter tasks based on search and Zoho filters (client-side when Zoho filters are active)
  const activeZohoFiltersCount =
    zohoFilters && zohoFilters.fieldFilters
      ? zohoFilters.fieldFilters.filter((f: FieldFilter) => {
        if (f.type === "multiselect") {
          return Array.isArray(f.value) && f.value.length > 0;
        }
        if (
          f.type === "daterange" &&
          f.value &&
          typeof f.value === "object" &&
          "from" in f.value &&
          "to" in f.value
        ) {
          return f.value.from || f.value.to;
        }
        if (f.type === "number") {
          return typeof f.value === "number" && f.value > 0;
        }
        return f.value;
      }).length
      : 0;
  const useClientFiltering = activeZohoFiltersCount > 0;

  const filteredTasks = useMemo(() => {
    if (!useClientFiltering) {
      return tasks;
    }

    let result = [...tasks];

    // Filter by task type tab
    if (filter !== "all") {
      const targetType = filter === "calls" ? "call" : filter === "emails" ? "email" : "meeting";
      result = result.filter(t => t.task_metadata.task_type === targetType);
    }

    // Filter by search term
    if (debouncedSearchTerm.trim()) {
      const searchLower = debouncedSearchTerm.toLowerCase().trim();
      result = result.filter((task) => {
        const subjectMatch = task.task_metadata.task_subject
          ?.toLowerCase()
          .includes(searchLower);
        const descriptionMatch = task.description
          ?.toLowerCase()
          .includes(searchLower);
        const leadNameMatch = task.lead_name
          ?.toLowerCase()
          .includes(searchLower);
        const creatorNameMatch = task.creator_name
          ?.toLowerCase()
          .includes(searchLower);

        return (
          subjectMatch || descriptionMatch || leadNameMatch || creatorNameMatch
        );
      });
    }

    // Apply Zoho-style filters if active
    if (zohoFilters && zohoFilters.fieldFilters?.length > 0) {
      result = result.filter((task) => {
        let zohoMatch = true;

        zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
          if (!filter.active) return;

          const taskRow = {
            task_subject: task.task_metadata.task_subject || "",
            task_type: task.task_metadata.task_type,
            task_status: task.task_metadata.task_status,
            task_priority: task.task_metadata.task_priority,
            lead_name: task.lead_name || "",
            creator_name: task.creator_name || "",
            created_at: task.created_at,
            due_date: task.task_metadata.due_date || "",
            meeting_date: task.task_metadata.meeting_date || "",
            organization_id: task.organization_id,
            agent_id: task.agent_id || "",
            manager_id: task.agent?.id
              ? (task.agent as { manager_id?: string }).manager_id || ""
              : "",
          };

          let fieldValue = (taskRow as Record<string, unknown>)[filter.field];

          // Handle organization_id filter - filter.value contains organization IDs (mapped from names)
          if (
            filter.field === "organization_id" &&
            Array.isArray(filter.value)
          ) {
            fieldValue = task.organization_id;
          }

          // Handle agent_id filter - filter.value contains agent IDs (mapped from names)
          if (filter.field === "agent_id" && Array.isArray(filter.value)) {
            fieldValue = task.agent_id;
          }

          // Handle manager_id filter - FilterSlidebar converts this to 'assigned_to' field with agent IDs
          // So we check for assigned_to field which contains agent IDs
          if (
            filter.field === "assigned_to" &&
            filter.id === "manager_id" &&
            Array.isArray(filter.value)
          ) {
            fieldValue = task.agent_id || "";
          }

          let filterMatch = false;

          // Text filters
          if (
            filter.type === "text" &&
            typeof filter.value === "string" &&
            filter.value
          ) {
            filterMatch = Boolean(
              fieldValue
                ?.toString()
                .toLowerCase()
                .includes(filter.value.toLowerCase())
            );
          }

          // Multi-select filters
          else if (
            filter.type === "multiselect" &&
            Array.isArray(filter.value) &&
            filter.value.length > 0
          ) {
            filterMatch = filter.value.includes(String(fieldValue));
          }

          // Date range filters
          else if (
            filter.type === "daterange" &&
            filter.value &&
            typeof filter.value === "object" &&
            "from" in filter.value &&
            "to" in filter.value
          ) {
            const fieldDate = fieldValue ? new Date(String(fieldValue)) : null;
            if (!fieldDate || isNaN(fieldDate.getTime())) {
              filterMatch = false;
            } else {
              filterMatch = true;

              if (typeof filter.value.from === "string" && filter.value.from) {
                const fromDate = new Date(filter.value.from);
                filterMatch = filterMatch && fieldDate >= fromDate;
              }

              if (typeof filter.value.to === "string" && filter.value.to) {
                const toDate = new Date(filter.value.to);
                toDate.setHours(23, 59, 59, 999);
                filterMatch = filterMatch && fieldDate <= toDate;
              }
            }
          }

          // Apply include/exclude logic
          if (filter.operator === "exclude") {
            zohoMatch = zohoMatch && !filterMatch;
          } else {
            zohoMatch = zohoMatch && filterMatch;
          }
        });

        return zohoMatch;
      });
    }

    return result;
  }, [tasks, filter, debouncedSearchTerm, zohoFilters, useClientFiltering]);

  const totalItems = useClientFiltering ? filteredTasks.length : totalTasksCount;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;

  const displayTasks = useMemo(() => {
    if (!useClientFiltering) {
      return filteredTasks;
    }
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredTasks.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredTasks, useClientFiltering, currentPage, itemsPerPage]);

  const pageAgentOptions = useMemo(
    () => pageAgentsFromTaskRows(displayTasks),
    [displayTasks]
  );

  // Task volume counts for cards
  const counts = useMemo(() => {
    if (serverCounts) {
      return serverCounts;
    }
    return {
      all: tasks.length,
      calls: tasks.filter((t) => t.task_metadata.task_type === "call").length,
      emails: tasks.filter((t) => t.task_metadata.task_type === "email").length,
      meetings: tasks.filter((t) => t.task_metadata.task_type === "meeting").length,
    };
  }, [serverCounts, tasks]);
  const hasActiveFilters =
    Boolean(debouncedSearchTerm && debouncedSearchTerm.trim()) ||
    filter !== "all" ||
    activeZohoFiltersCount > 0;

  // Get detailed active filter information for display
  type FilterKind = "search" | "task_type" | "zoho";
  interface FilterDetail {
    key: string;
    kind: FilterKind;
    name: string;
    subFilters?: string[];
    rawSubFilters?: string[];
    operator?: "include" | "exclude";
    zohoFilterId?: string;
    zohoFilterType?: FieldFilter["type"];
  }

  const activeFilterDetails = useMemo(() => {
    const filterDetails: FilterDetail[] = [];

    // Add search term if active
    if (debouncedSearchTerm && debouncedSearchTerm.trim()) {
      filterDetails.push({
        key: "search",
        kind: "search",
        name: "Search",
        subFilters: [debouncedSearchTerm.trim()],
        rawSubFilters: [debouncedSearchTerm.trim()],
      });
    }

    // Add task type filter if not 'all'
    if (filter !== "all") {
      const taskTypeLabels: Record<string, string> = {
        calls: "Calls",
        emails: "Emails",
        meetings: "Meetings",
      };
      filterDetails.push({
        key: "task_type",
        kind: "task_type",
        name: "Task Type",
        subFilters: [taskTypeLabels[filter] || filter],
        rawSubFilters: [filter],
      });
    }

    // Add Zoho filter details with sub-filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((f: FieldFilter) => {
        let isActive = false;
        let subFilters: string[] = [];
        let rawSubFilters: string[] = [];

        if (f.type === "multiselect") {
          isActive = Array.isArray(f.value) && f.value.length > 0;
          if (isActive) {
            // Use displayValues if available (for mapped IDs like managers/agents)
            if (f.displayValues && f.displayValues.length > 0) {
              rawSubFilters = f.displayValues;
            } else {
              rawSubFilters = (f.value as string[]).map((v) => String(v));
            }
            subFilters = rawSubFilters;
          }
        } else if (
          f.type === "daterange" &&
          f.value &&
          typeof f.value === "object" &&
          "from" in f.value &&
          "to" in f.value
        ) {
          isActive = Boolean(f.value.from || f.value.to);
          if (isActive) {
            const dateParts: string[] = [];
            if (f.value.from) {
              dateParts.push(`From: ${f.value.from}`);
              rawSubFilters.push("from");
            }
            if (f.value.to) {
              dateParts.push(`To: ${f.value.to}`);
              rawSubFilters.push("to");
            }
            subFilters = dateParts;
          }
        } else if (f.type === "number") {
          isActive = typeof f.value === "number" && f.value > 0;
          if (isActive && f.value !== null) {
            subFilters = [f.value.toString()];
            rawSubFilters = [f.value.toString()];
          }
        } else if (f.type === "date") {
          isActive = Boolean(f.value);
          if (isActive && typeof f.value === "string") {
            subFilters = [f.value];
            rawSubFilters = [f.value];
          }
        } else {
          isActive = Boolean(f.value);
          if (isActive && typeof f.value === "string") {
            subFilters = [f.value];
            rawSubFilters = [f.value];
          }
        }

        if (isActive) {
          filterDetails.push({
            key: `zoho:${f.id}:${f.operator}:${f.type}`,
            kind: "zoho",
            name: f.label,
            subFilters: subFilters.length > 0 ? subFilters : undefined,
            rawSubFilters:
              rawSubFilters.length > 0 ? rawSubFilters : undefined,
            operator: f.operator,
            zohoFilterId: f.id,
            zohoFilterType: f.type,
          });
        }
      });
    }

    return filterDetails;
  }, [debouncedSearchTerm, filter, zohoFilters]);

  // Get active filter names for backward compatibility
  const activeFilterNames = useMemo(() => {
    return activeFilterDetails.map((f) => f.name);
  }, [activeFilterDetails]);

  const handleRemoveSingleFilter = (filterDetail: FilterDetail, rawValue?: string) => {
    if (filterDetail.kind === "search") {
      setSearchInput("");
      return;
    }

    if (filterDetail.kind === "task_type") {
      setFilter("all");
      return;
    }

    if (
      filterDetail.kind !== "zoho" ||
      !filterDetail.zohoFilterId ||
      !filterDetail.zohoFilterType
    ) {
      return;
    }

    setZohoFilters((prev) => {
      const next = removeSingleZohoFilterValue(prev, {
        zohoFilterId: filterDetail.zohoFilterId!,
        zohoFilterType: filterDetail.zohoFilterType!,
        operator: filterDetail.operator,
        rawValue,
      });

      // Sync to Zoho filter storage so sidebar also stays updated
      if (next) {
        localStorage.setItem(`filters-${entityTypeForFilters}`, JSON.stringify({ fieldFilters: next.fieldFilters }));
      } else {
        localStorage.removeItem(`filters-${entityTypeForFilters}`);
      }

      return next;
    });
  };

  // Zoho filter handlers
  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters);
    setShowZohoFilters(false); // Hide filter sidebar after applying
  };

  const handleClearZohoFilters = () => {
    setZohoFilters(null);
    setSearchInput("");
    // Clear Zoho filters from localStorage
    localStorage.removeItem(`filters-${entityTypeForFilters}`);
    // Zoho filters are cleared from sessionStorage via the useEffect when state becomes null
  };

  const handleClearAllFilters = () => {
    handleClearZohoFilters();
    setFilter("all");
  };

  useFilterClearGuard({
    active: hasActiveFilters,
    onClear: handleClearAllFilters,
    beforeUnload: false,
  });

  const handleExportFilteredResults = async (
    format: "csv" | "excel" | "json"
  ) => {
    setExportFormat(format);
    setShowExportModal(true);
  };

  const handlePerformExport = async (selectedFields: string[]) => {
    try {
      let exportRows = filteredTasks;

      if (!useClientFiltering && user) {
        const taskTypeParam = filterTabToTaskType(filter);
        exportRows = leadId
          ? await TaskService.getTasksForLead(leadId, taskStatus, taskTypeParam)
          : await TaskService.getTasksForUser(
              user.id,
              user.role,
              user.organization_id || user.id,
              taskStatus,
              taskTypeParam
            );

        if (debouncedSearchTerm.trim()) {
          const searchLower = debouncedSearchTerm.toLowerCase().trim();
          exportRows = exportRows.filter((task) => {
            const subjectMatch = task.task_metadata.task_subject
              ?.toLowerCase()
              .includes(searchLower);
            const descriptionMatch = task.description
              ?.toLowerCase()
              .includes(searchLower);
            const leadNameMatch = task.lead_name
              ?.toLowerCase()
              .includes(searchLower);
            const creatorNameMatch = task.creator_name
              ?.toLowerCase()
              .includes(searchLower);

            return (
              subjectMatch || descriptionMatch || leadNameMatch || creatorNameMatch
            );
          });
        }
      }

      exportRows = sortTasksByNewest(exportRows);

      if (exportRows.length === 0) {
        await Swal.fire({
          title: "No Results",
          text: "There are no activities matching the current filters to export.",
          icon: "info",
          confirmButtonText: "OK",
        });
        return;
      }

      const filename = `activities_${new Date().toISOString().split("T")[0]}`;
      await ExportUtils.exportData(exportRows, ACTIVITY_EXPORT_FIELDS, selectedFields, exportFormat, filename);

      await Swal.fire({
        title: "Export Successful",
        text: "Your document has been exported successfully.",
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error("Export failed:", error);
      await Swal.fire({
        title: "Export Failed",
        text: "Failed to export filtered results. Please try again.",
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  };

  const getTaskTypeIcon = (taskType: string) => {
    switch (taskType) {
      case "call":
        return "fas fa-phone";
      case "meeting":
        return "fas fa-calendar-alt";
      case "email":
        return "fas fa-envelope";
      default:
        return "fas fa-tasks";
    }
  };

  const getTaskTypeColor = (taskType: string) => {
    switch (taskType) {
      case "call":
        return "text-blue-600 bg-blue-100 border-l-blue-500";
      case "meeting":
        return "text-green-600 bg-green-100 border-l-green-500";
      case "email":
        return "text-purple-600 bg-purple-100 border-l-purple-500";
      default:
        return "text-gray-600 bg-gray-100 border-l-gray-500";
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "urgent":
        return "text-red-600 bg-red-100";
      case "high":
        return "text-orange-600 bg-orange-100";
      case "normal":
        return "text-blue-600 bg-blue-100";
      case "low":
        return "text-gray-600 bg-gray-100";
      default:
        return "text-gray-600 bg-gray-100";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "open":
        return "text-yellow-700 bg-yellow-100";
      case "closed":
        return "text-green-700 bg-green-100";
      default:
        return "text-gray-600 bg-gray-100";
    }
  };

  // Render task creation page if on /activities/new route
  if (isCreateTaskPage) {
    // Block organization users from creating tasks
    if (user?.role === "organization") {
      return (
        <div className="mx-auto w-full max-w-7xl p-6">
          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 p-6">
            <div className="text-center">
              <i className="fas fa-ban text-error text-4xl mb-4"></i>
              <h2 className="text-xl font-semibold text-neutral-900 mb-2">
                Access Denied
              </h2>
              <p className="text-neutral-600 mb-4">
                Organization users do not have permission to create tasks.
              </p>
              <button
                onClick={handleBackClick}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
              >
                Go Back
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!leadId) {
      // If no leadId, show error or redirect
      return (
        <div className="mx-auto w-full max-w-7xl p-6">
          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 p-6">
            <p className="text-error">Lead ID is required to create a task.</p>
            <button
              onClick={handleBackClick}
              className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark"
            >
              Go Back
            </button>
          </div>
        </div>
      );
    }

    return (
      <CreateTaskModal
        isOpen={true}
        onClose={handleBackClick}
        onTaskCreated={handleTaskCreated}
        leadId={leadId}
        asPage={true}
        initialTaskType={taskType as TaskType | undefined}
      />
    );
  }

  // Render task detail page if taskId exists
  if (isTaskDetailPage) {
    if (taskLoading || !selectedTask) {
      return (
        <div className="mx-auto w-full max-w-7xl">
          <div className="animate-pulse">
            <div className="mb-8">
              <div className="bg-neutral-200 rounded-lg p-6 h-24"></div>
            </div>
            <div className="space-y-4">
              <div className="h-24 bg-neutral-200 rounded"></div>
            </div>
          </div>
        </div>
      );
    }

    // Get task type display info
    const taskTypeDisplay =
      selectedTask.task_metadata.task_type.charAt(0).toUpperCase() +
      selectedTask.task_metadata.task_type.slice(1);
    const taskTypeIcon = getTaskTypeIcon(selectedTask.task_metadata.task_type);

    // Render TaskDetailsModal as page with proper header (with modified onClose to navigate)
    return (
      <div className="mx-auto w-full max-w-7xl">
        
        <div className="mb-8">
          <div className="flex items-center mb-2">
            <button
              onClick={() => {
                void handleBackWithGuard();
              }}
              className={`mr-3 p-2 rounded-lg transition-colors duration-200 ${navigationGuard.disabled
                ? "text-neutral-400 cursor-not-allowed"
                : "text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100"
                }`}
              title="Go back"
              aria-disabled={navigationGuard.disabled}
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className={`${taskTypeIcon} text-white text-xl`}></i>
            </div>
            <h1 className="text-4xl font-bold text-neutral-800">
              {selectedTask.task_metadata.task_subject}
            </h1>
          </div>
          <p className="text-neutral-600 text-lg">{taskTypeDisplay} Task</p>
        </div>

        
        <TaskDetailsModal
          isOpen={true}
          onClose={() => {
            void handleBackWithGuard();
          }}
          onTaskUpdated={handleTaskUpdated}
          task={selectedTask}
          asPage={true}
          showBackButton={false}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-24 bg-neutral-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      
      <div
        className={`flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-2xl rounded-lg transition-all duration-500 ease-in-out relative z-[60] ${showZohoFilters ? (isFilterCollapsed && !isFilterHovered ? "w-20 mr-5 opacity-100" : "w-80 mr-5 opacity-100") : "w-0 mr-0 opacity-0"}`}
        onMouseEnter={() => setIsFilterHovered(true)}
        onMouseLeave={() => setIsFilterHovered(false)}
      >
        <ZohoStyleFilterPanel
          entityType={
            entityTypeForFilters as
            | "activities"
            | "activities-closed"
            | "leads"
            | "calls"
            | "deals"
          }
          userRole={user?.role || "agent"}
          userId={user?.id || ""}
          organizationId={user?.organization_id || undefined}
          onApplyFilters={handleApplyZohoFilters}
          onClearFilters={handleClearZohoFilters}
          activeFilterCount={activeZohoFiltersCount}
          isCollapsed={isFilterCollapsed && !isFilterHovered}
          onClose={() => setShowZohoFilters(false)}
          userPermissions={userPermissions}
          pageAgentOptions={pageAgentOptions}
        />
      </div>

      
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl p-6">
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200">
            <div className="p-6 border-b border-neutral-200">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    {leadId && (
                      <button
                        onClick={handleBackClick}
                        className="mr-1 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
                      >
                        <i className="fas fa-arrow-left text-xl"></i>
                      </button>
                    )}
                    <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                      <i className="fas fa-tasks text-white text-xl"></i>
                    </div>
                    <h1 className="text-2xl font-bold text-neutral-900">
                      {isClosedTasksPage ? "Closed Tasks" : "Open Tasks"}
                    </h1>
                  </div>
                  <p className="text-neutral-600">
                    {isClosedTasksPage
                      ? "View and manage completed tasks"
                      : "View and manage open task activities"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  
                  <div className="relative flex-1 max-w-md">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <i className="fas fa-search text-neutral-400"></i>
                    </div>
                    <input
                      type="text"
                      placeholder="Search tasks by subject, description, lead, or creator..."
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-200 text-sm"
                    />
                    {searchInput && (
                      <button
                        onClick={() => setSearchInput("")}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                      >
                        <i className="fas fa-times"></i>
                      </button>
                    )}
                  </div>

                  <div className="relative group">
                    <button
                      data-filter-toggle="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowZohoFilters(!showZohoFilters);
                      }}
                      className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${showZohoFilters
                        ? 'bg-white text-primary border-2 border-primary shadow-md'
                        : 'bg-primary text-white border-2 border-primary hover:bg-primary-50 hover:text-primary shadow-sm hover:shadow'
                        } relative`}
                    >
                      <i className={`fas fa-filter mr-2 ${showZohoFilters ? 'text-primary' : 'text-white'}`} data-filter-toggle="true"></i>
                      <span data-filter-toggle="true">
                        {showZohoFilters ? 'Hide Filters' : 'Show Filters'}
                      </span>
                      {activeZohoFiltersCount > 0 && (
                        <span
                          data-filter-toggle="true"
                          className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${showZohoFilters ? 'bg-primary/10 text-primary' : 'bg-white/20 text-white'}`}>
                          {activeZohoFiltersCount}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {}
            {hasActiveFilters && (
              <div className="bg-primary-100 border-l-8 border-primary shadow-lg rounded-lg p-4 mb-6 mx-6 animate-in fade-in-0 slide-in-from-top-2 duration-300 ring-2 ring-primary/20 hover:ring-primary/40 transition-all duration-300">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center mb-2">
                      <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3 shadow-md animate-pulse">
                        <i className="fas fa-filter text-white text-base"></i>
                      </div>
                      <div className="flex-1">
                        <span className="text-primary font-bold text-base block mb-0.5">
                          Filters Active
                          {activeFilterNames.length > 0 &&
                            `: ${activeFilterNames.join(", ")}`}
                        </span>
                        <span className="text-primary font-semibold text-sm">
                          Showing {displayTasks.length} of {totalItems.toLocaleString()}{" "}
                          {filter !== "all" ? activeFilterNames.join(", ") : "matching"} tasks
                        </span>
                      </div>
                    </div>

                    {/* Detailed Filter Information */}
                    {activeFilterDetails.length > 0 && (
                      <div className="ml-11 mt-2 space-y-2">
                        {activeFilterDetails.map((filter, index) => (
                          <div key={index} className="bg-white/60 rounded-md p-2 border border-primary/20">
                            <div className="flex items-start gap-2">
                              <span className="text-primary font-semibold text-xs flex-shrink-0">
                                {filter.name}
                                {filter.operator && (
                                  <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] ${filter.operator === "include"
                                    ? "bg-success/20 text-success-dark"
                                    : "bg-error/20 text-error-dark"
                                    }`}>
                                    {filter.operator === "include" ? "Include" : "Exclude"}
                                  </span>
                                )}
                              </span>
                              {filter.subFilters && filter.subFilters.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 flex-1">
                                  {filter.subFilters.map((subFilter, subIndex) => (
                                    <span
                                      key={subIndex}
                                      className="inline-flex items-center px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-medium border border-primary/20"
                                    >
                                      {subFilter}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          const raw =
                                            filter.rawSubFilters?.[subIndex];
                                          handleRemoveSingleFilter(
                                            filter,
                                            raw
                                          );
                                        }}
                                        className="ml-1.5 text-primary/70 hover:text-primary transition-colors duration-200"
                                      >
                                        <i className="fas fa-times text-[10px]"></i>
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center space-x-2 sm:ml-4">
                    {(user?.role === "administrator" || user?.role === "organization" || hasPermission("export_tasks")) && (
                      <button
                        onClick={() => handleExportFilteredResults("csv")}
                        className="text-sm text-info hover:text-info-dark font-medium transition-colors duration-200 cursor-pointer"
                      >
                        <i className="fas fa-download mr-1"></i>
                        Export Results
                      </button>
                    )}
                    <button
                      data-filter-toggle="true"
                      onMouseDown={(e) => e.stopPropagation()}
                      onMouseUp={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowZohoFilters(true);
                      }}
                      className="text-sm text-primary hover:text-primary-dark font-semibold transition-colors duration-200 cursor-pointer bg-primary/10 px-3 py-1.5 rounded-md hover:bg-primary/20"
                    >
                      <i className="fas fa-edit mr-1" data-filter-toggle="true"></i>
                      <span data-filter-toggle="true">Edit Filters</span>
                    </button>
                    <button
                      onClick={handleClearAllFilters}
                      className="text-sm text-error hover:text-error-dark font-semibold transition-colors duration-200 cursor-pointer bg-error-light px-3 py-1.5 rounded-md hover:bg-error/10"
                    >
                      <i className="fas fa-times mr-1"></i>
                      Clear Filters
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Filter Cards */}
            <div className="px-6 py-6 border-b border-neutral-100 bg-neutral-50/30">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {cardOrder.map((key, index) => {
                  const getTabConfig = () => {
                    switch (key) {
                      case "all":
                        return { label: "All Tasks", icon: "fas fa-tasks", variant: "primary" as const }
                      case "calls":
                        return { label: "Calls", icon: "fas fa-phone", variant: "info" as const }
                      case "emails":
                        return { label: "Emails", icon: "fas fa-envelope", variant: "warning" as const }
                      case "meetings":
                        return { label: "Meetings", icon: "fas fa-calendar-alt", variant: "success" as const }
                      default:
                        return null
                    }
                  }

                  const tab = getTabConfig()
                  if (!tab) return null

                  return (
                    <StatCard
                      key={key}
                      title={tab.label}
                      value={counts[key as keyof typeof counts].toLocaleString()}
                      icon={tab.icon}
                      variant={tab.variant}
                      onClick={() => setFilter(key)}
                      isActive={filter === key}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
                    />
                  )
                })}
              </div>
            </div>

            <div className="px-6 py-4 border-b border-neutral-100 bg-white">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <p className="text-sm text-neutral-600">
                  {totalItems > 0 ? (
                    <>
                      Showing{" "}
                      <span className="font-semibold text-neutral-900">
                        {((currentPage - 1) * itemsPerPage + 1).toLocaleString()}
                        –
                        {Math.min(currentPage * itemsPerPage, totalItems).toLocaleString()}
                      </span>{" "}
                      of{" "}
                      <span className="font-semibold text-neutral-900">
                        {totalItems.toLocaleString()}
                      </span>{" "}
                      tasks
                    </>
                  ) : (
                    "No tasks to display"
                  )}
                </p>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-semibold text-neutral-700 whitespace-nowrap">
                      <i className="fas fa-layer-group text-neutral-500 mr-1"></i>
                      Show:
                    </label>
                    <CustomSelect
                      value={itemsPerPage}
                      onChange={(val) => {
                        const nextValue = Number(val);
                        setItemsPerPage(nextValue);
                        try {
                          localStorage.setItem(
                            ACTIVITIES_ITEMS_PER_PAGE_STORAGE_KEY,
                            String(nextValue)
                          );
                        } catch {
                          // ignore
                        }
                        const nextSearchParams = withItemsPerPageInSearchParams(
                          searchParams,
                          nextValue
                        );
                        if (nextSearchParams.toString() !== searchParams.toString()) {
                          setSearchParams(nextSearchParams, { replace: true });
                        }
                      }}
                      disabled={tableLoading || isPaginating}
                      options={[
                        { value: 5, label: "5 items" },
                        { value: 10, label: "10 items" },
                        { value: 20, label: "20 items" },
                        { value: 50, label: "50 items" },
                        { value: 100, label: "100 items" },
                      ]}
                      className="w-32"
                    />
                  </div>
                </div>
              </div>
            </div>

            
            <div className="p-6 relative">
              {tableLoading && (
                <div className="absolute inset-0 bg-white/60 z-10 flex items-center justify-center rounded-lg">
                  <div className="flex items-center gap-2 text-primary font-medium">
                    <i className="fas fa-spinner fa-spin"></i>
                    Loading tasks...
                  </div>
                </div>
              )}
              {displayTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                    <i className="fas fa-tasks text-neutral-400 text-2xl"></i>
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-900 mb-2">
                    No tasks found
                  </h3>
                  <p className="text-neutral-600">
                    {totalItems === 0 && !hasActiveFilters
                      ? "Tasks will appear here once they are created."
                      : debouncedSearchTerm.trim() || activeZohoFiltersCount > 0
                        ? "No tasks match your search or filter criteria. Try adjusting your search terms or filters."
                        : filter === "all"
                          ? "Tasks will appear here once they are created."
                          : `No ${filter} tasks found. Try selecting a different filter.`}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {displayTasks.map((task) => (
                    <div
                      key={task.id}
                      className={`p-4 border-l-4 bg-neutral-50 rounded-r-lg hover:bg-neutral-100 transition-colors cursor-pointer ${getTaskTypeColor(
                        task.task_metadata.task_type
                      )
                        .split(" ")
                        .pop()}`}
                      onClick={() => handleTaskClick(task)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-3 flex-1">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center ${getTaskTypeColor(
                              task.task_metadata.task_type
                            )}`}
                          >
                            <i
                              className={`${getTaskTypeIcon(
                                task.task_metadata.task_type
                              )} text-sm`}
                            ></i>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-semibold text-neutral-900 truncate">
                                {task.task_metadata.task_subject}
                              </h4>
                              <span
                                className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(
                                  task.task_metadata.task_priority
                                )}`}
                              >
                                {task.task_metadata.task_priority.toUpperCase()}
                              </span>
                              <span
                                className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                  task.task_metadata.task_status
                                )}`}
                              >
                                {task.task_metadata.task_status.toUpperCase()}
                              </span>
                            </div>

                            {task.description && (
                              <p className="text-sm text-neutral-600 mb-2 line-clamp-2 break-words whitespace-normal">
                                {task.description}
                              </p>
                            )}

                            
                            {task.task_metadata.task_type === "meeting" &&
                              task.task_metadata.meeting_date && (
                                <div className="flex items-center gap-2 text-sm text-green-600 mb-2">
                                  <i className="fas fa-calendar text-xs"></i>
                                  <span>
                                    {formatDate(
                                      task.task_metadata.meeting_date
                                    )}
                                    {task.task_metadata.meeting_time &&
                                      ` at ${task.task_metadata.meeting_time}`}
                                  </span>
                                </div>
                              )}

                            
                            {task.task_metadata.due_date && (
                              <div className="flex items-center gap-2 text-sm text-orange-600 mb-2">
                                <i className="fas fa-clock text-xs"></i>
                                <span>
                                  Due: {formatDate(task.task_metadata.due_date)}
                                  {task.task_metadata.due_time &&
                                    ` at ${task.task_metadata.due_time}`}
                                </span>
                              </div>
                            )}

                            <div className="flex items-center gap-4 text-xs text-neutral-500">
                              {task.lead_name && (
                                <span className="flex items-center gap-1">
                                  <i className="fas fa-user"></i>
                                  {task.lead_name}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <i className="fas fa-user-tie"></i>
                                {task.creator_name} (
                                {task.creator_role.charAt(0).toUpperCase() +
                                  task.creator_role.slice(1)}
                                )
                              </span>
                              <span className="flex items-center gap-1">
                                <i className="fas fa-clock"></i>
                                {formatDate(task.created_at)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="ml-4">
                          <i className="fas fa-chevron-right text-neutral-400"></i>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {totalItems > 0 && (
                <div className="mt-6 pt-4 border-t border-neutral-200">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handlePageChange(1)}
                        disabled={currentPage === 1 || tableLoading || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <i className="fas fa-angle-double-left mr-1"></i>
                        First
                      </button>
                      <button
                        onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                        disabled={currentPage === 1 || tableLoading || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <i className="fas fa-angle-left mr-1"></i>
                        Previous
                      </button>
                    </div>

                    <span className="text-sm text-neutral-600 text-center">
                      Page {currentPage} of {totalPages}
                    </span>

                    <div className="flex items-center space-x-2 sm:justify-end">
                      <button
                        onClick={() => handlePageChange(Math.min(currentPage + 1, totalPages))}
                        disabled={currentPage === totalPages || tableLoading || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Next
                        <i className="fas fa-angle-right ml-1"></i>
                      </button>
                      <button
                        onClick={() => handlePageChange(totalPages)}
                        disabled={currentPage === totalPages || tableLoading || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Last
                        <i className="fas fa-angle-double-right ml-1"></i>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <FieldSelectionModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handlePerformExport}
        availableFields={ACTIVITY_EXPORT_FIELDS}
        title="Export Activities"
      />
    </div>
  );
}

