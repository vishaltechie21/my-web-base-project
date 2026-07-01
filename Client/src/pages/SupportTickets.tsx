import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { useNavigate } from "react-router-dom";
import CreateSupportTicketModal from "../components/CreateSupportTicketModal";
import StatCard from "../components/StatCards";
import { SupportTicketService } from "../services/supportTicketService";
import { usePermissions } from "../components/layout/permissions-context";
import type {
  SupportTicket,
  TicketCounts,
  TicketStatus,
} from "../types/supportTicket";

type TicketFilterFieldId =
  | "priority"
  | "assigned_to"
  | "created_by"
  | "created_at"
  | "updated_at";

type TicketDateRange = {
  from: string;
  to: string;
};

type TicketFilters = {
  priority: string[];
  assigned_to: string[];
  created_by: string[];
  created_at: TicketDateRange;
  updated_at: TicketDateRange;
};

const createDefaultTicketFilters = (): TicketFilters => ({
  priority: [],
  assigned_to: [],
  created_by: [],
  created_at: { from: "", to: "" },
  updated_at: { from: "", to: "" },
});

const createDefaultFilterEnabled = (): Record<
  TicketFilterFieldId,
  boolean
> => ({
  priority: false,
  assigned_to: false,
  created_by: false,
  created_at: false,
  updated_at: false,
});

const cloneTicketFilters = (filters: TicketFilters): TicketFilters => ({
  priority: [...filters.priority],
  assigned_to: [...filters.assigned_to],
  created_by: [...filters.created_by],
  created_at: { ...filters.created_at },
  updated_at: { ...filters.updated_at },
});

export default function SupportTickets() {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canCreateTicket = hasPermission('create_support_ticket');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [counts, setCounts] = useState<TicketCounts>({
    total: 0,
    pending: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<TicketStatus | "all">(
    "all",
  );
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [filterSearchTerm, setFilterSearchTerm] = useState("");
  const [draftFilters, setDraftFilters] = useState<TicketFilters>(() =>
    createDefaultTicketFilters(),
  );
  const [appliedFilters, setAppliedFilters] = useState<TicketFilters>(() =>
    createDefaultTicketFilters(),
  );
  const [draftFilterEnabled, setDraftFilterEnabled] = useState<
    Record<TicketFilterFieldId, boolean>
  >(() => createDefaultFilterEnabled());
  const [appliedFilterEnabled, setAppliedFilterEnabled] = useState<
    Record<TicketFilterFieldId, boolean>
  >(() => createDefaultFilterEnabled());

  const getCurrentUserRole = (): string | null => {
    if (typeof window === "undefined") {
      return null;
    }

    const savedSession = localStorage.getItem("user_session");
    if (!savedSession) {
      return null;
    }

    try {
      const parsed = JSON.parse(savedSession);
      return parsed.role || null;
    } catch {
      return null;
    }
  };

  const currentUserRole = getCurrentUserRole();

  const statusCardConfig: Array<{
    key: TicketStatus | "all";
    label: string;
    value: number;
    icon: string;
    variant: "primary" | "warning" | "info" | "success";
  }> = [
      {
        key: "all",
        label: "Total Tickets",
        value: counts.total,
        icon: "fas fa-ticket-alt",
        variant: "primary",
      },
      {
        key: "pending",
        label: "Pending",
        value: counts.pending,
        icon: "fas fa-hourglass-half",
        variant: "warning",
      },
      {
        key: "in_progress",
        label: "In Progress",
        value: counts.in_progress,
        icon: "fas fa-spinner",
        variant: "info",
      },
      {
        key: "resolved",
        label: "Resolved",
        value: counts.resolved,
        icon: "fas fa-check-circle",
        variant: "success",
      },
      {
        key: "closed",
        label: "Closed",
        value: counts.closed,
        icon: "fas fa-times-circle",
        variant: "primary",
      },
    ];

  const loadTickets = useCallback(async () => {
    setIsLoading(true);
    try {
      const status = selectedStatus === "all" ? undefined : selectedStatus;
      const data = await SupportTicketService.getMyTickets(status);
      setTickets(data);
    } catch (error) {
      console.error("Failed to load tickets:", error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedStatus]);

  const loadCounts = useCallback(async () => {
    try {
      const data = await SupportTicketService.getTicketCounts();
      setCounts(data);
    } catch (error) {
      console.error("Failed to load counts:", error);
    }
  }, []);

  useEffect(() => {
    loadTickets();
    loadCounts();
  }, [loadTickets, loadCounts]);

  const handleTicketCreated = () => {
    loadTickets();
    loadCounts();
  };

  const handleTicketClick = (ticketId: string) => {
    navigate(`/support-tickets/view/${ticketId}`);
  };

  const getStatusBadge = (status: TicketStatus) => {
    const styles = {
      pending: "bg-warning/10 text-warning border border-warning/20",
      read: "bg-blue-100 text-blue-700 border border-blue-200",
      in_progress: "bg-info/10 text-info border border-info/20",
      resolved: "bg-success/10 text-success border border-success/20",
      closed: "bg-neutral-100 text-neutral-700 border border-neutral-200",
      cancelled: "bg-error/10 text-error border border-error/20",
    };

    const labels = {
      pending: "Pending",
      read: "Read",
      in_progress: "In Progress",
      resolved: "Resolved",
      closed: "Closed",
      cancelled: "Cancelled",
    };

    return (
      <span
        className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold tracking-wide ${styles[status]}`}
      >
        {labels[status]}
      </span>
    );
  };

  const getPriorityBadge = (priority: string) => {
    const styles = {
      low: "bg-success/10 text-success border border-success/20",
      medium: "bg-info/10 text-info border border-info/20",
      high: "bg-warning/10 text-warning border border-warning/20",
      urgent: "bg-error/10 text-error border border-error/20",
    };

    return (
      <span
        className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide ${styles[priority as keyof typeof styles]}`}
      >
        {priority.toUpperCase()}
      </span>
    );
  };

  const getTicketAccent = (status: TicketStatus) => {
    const styles = {
      pending: "border-warning",
      read: "border-blue-400",
      in_progress: "border-info",
      resolved: "border-success",
      closed: "border-neutral-300",
      cancelled: "border-error",
    };

    return styles[status];
  };

  const ticketFilterFields = useMemo(() => {
    const uniquePriorities = Array.from(
      new Set(tickets.map((ticket) => ticket.priority)),
    ).sort((a, b) => a.localeCompare(b));
    const uniqueAssignees = Array.from(
      new Set(
        tickets
          .map((ticket) => ticket.assignee?.name)
          .filter((value): value is string => Boolean(value)),
      ),
    ).sort((a, b) => a.localeCompare(b));
    const uniqueCreators = Array.from(
      new Set(
        tickets
          .map((ticket) => ticket.creator?.name)
          .filter((value): value is string => Boolean(value)),
      ),
    ).sort((a, b) => a.localeCompare(b));

    return [
      {
        id: "priority" as const,
        label: "Priority",
        type: "multiselect" as const,
        options: uniquePriorities,
      },
      {
        id: "assigned_to" as const,
        label: "Assigned To",
        type: "multiselect" as const,
        options: uniqueAssignees,
      },
      {
        id: "created_by" as const,
        label: "Created By",
        type: "multiselect" as const,
        options: uniqueCreators,
      },
      {
        id: "created_at" as const,
        label: "Created Date",
        type: "daterange" as const,
      },
      {
        id: "updated_at" as const,
        label: "Updated Date",
        type: "daterange" as const,
      },
    ];
  }, [tickets]);

  const visibleFilterFields = useMemo(() => {
    const normalizedSearch = filterSearchTerm.trim().toLowerCase();
    if (!normalizedSearch) {
      return ticketFilterFields;
    }

    return ticketFilterFields.filter((field) =>
      field.label.toLowerCase().includes(normalizedSearch),
    );
  }, [filterSearchTerm, ticketFilterFields]);

  const hasMultiSelectValue = (values: string[]) => values.length > 0;
  const hasDateRangeValue = (range: TicketDateRange) =>
    Boolean(range.from || range.to);

  const countActiveFilters = (
    filters: TicketFilters,
    enabledFilters: Record<TicketFilterFieldId, boolean>,
  ) => {
    return (Object.keys(enabledFilters) as TicketFilterFieldId[]).filter(
      (fieldId) => {
        if (!enabledFilters[fieldId]) {
          return false;
        }

        if (fieldId === "created_at" || fieldId === "updated_at") {
          return hasDateRangeValue(filters[fieldId]);
        }

        return hasMultiSelectValue(filters[fieldId]);
      },
    ).length;
  };

  const appliedFilterCount = countActiveFilters(
    appliedFilters,
    appliedFilterEnabled,
  );
  const draftFilterCount = countActiveFilters(draftFilters, draftFilterEnabled);

  const matchesDateRange = (value: string, range: TicketDateRange) => {
    const date = new Date(value);
    if (range.from) {
      const fromDate = new Date(range.from);
      fromDate.setHours(0, 0, 0, 0);
      if (date < fromDate) {
        return false;
      }
    }

    if (range.to) {
      const toDate = new Date(range.to);
      toDate.setHours(23, 59, 59, 999);
      if (date > toDate) {
        return false;
      }
    }

    return true;
  };

  const filteredTickets = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return tickets.filter((ticket) => {
      const description = ticket.description?.toLowerCase() ?? "";
      const matchesSearch =
        !normalizedSearch ||
        ticket.subject.toLowerCase().includes(normalizedSearch) ||
        ticket.ticket_number.toLowerCase().includes(normalizedSearch) ||
        description.includes(normalizedSearch);

      if (!matchesSearch) {
        return false;
      }

      if (
        appliedFilterEnabled.priority &&
        appliedFilters.priority.length > 0 &&
        !appliedFilters.priority.includes(ticket.priority)
      ) {
        return false;
      }

      if (
        appliedFilterEnabled.assigned_to &&
        appliedFilters.assigned_to.length > 0 &&
        !appliedFilters.assigned_to.includes(ticket.assignee?.name || "")
      ) {
        return false;
      }

      if (
        appliedFilterEnabled.created_by &&
        appliedFilters.created_by.length > 0 &&
        !appliedFilters.created_by.includes(ticket.creator?.name || "")
      ) {
        return false;
      }

      if (
        appliedFilterEnabled.created_at &&
        hasDateRangeValue(appliedFilters.created_at) &&
        !matchesDateRange(ticket.created_at, appliedFilters.created_at)
      ) {
        return false;
      }

      if (
        appliedFilterEnabled.updated_at &&
        hasDateRangeValue(appliedFilters.updated_at) &&
        !matchesDateRange(ticket.updated_at, appliedFilters.updated_at)
      ) {
        return false;
      }

      return true;
    });
  }, [tickets, searchQuery, appliedFilters, appliedFilterEnabled]);

  const updateDraftDateRange = (
    field: "created_at" | "updated_at",
    key: keyof TicketDateRange,
    value: string,
  ) => {
    setDraftFilters((prev) => ({
      ...prev,
      [field]: {
        ...prev[field],
        [key]: value,
      },
    }));
  };

  const handleToggleDraftFilter = (
    fieldId: TicketFilterFieldId,
    isActive: boolean,
  ) => {
    setDraftFilterEnabled((prev) => ({
      ...prev,
      [fieldId]: !isActive,
    }));

    if (isActive) {
      setDraftFilters((prev) => ({
        ...prev,
        [fieldId]:
          fieldId === "created_at" || fieldId === "updated_at"
            ? { from: "", to: "" }
            : [],
      }));
    }
  };

  const handleDraftMultiSelectToggle = (
    fieldId: "priority" | "assigned_to" | "created_by",
    option: string,
  ) => {
    setDraftFilters((prev) => {
      const currentValues = prev[fieldId];
      const nextValues = currentValues.includes(option)
        ? currentValues.filter((item) => item !== option)
        : [...currentValues, option];

      return {
        ...prev,
        [fieldId]: nextValues,
      };
    });
  };

  const handleOpenFilters = () => {
    setDraftFilters(cloneTicketFilters(appliedFilters));
    setDraftFilterEnabled({ ...appliedFilterEnabled });
    setFilterSearchTerm("");
    setIsFilterPanelOpen(true);
  };

  const handleApplyFilters = () => {
    setAppliedFilters(cloneTicketFilters(draftFilters));
    setAppliedFilterEnabled({ ...draftFilterEnabled });
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
  };

  const handleResetFilters = () => {
    const defaultFilters = createDefaultTicketFilters();
    const defaultEnabled = createDefaultFilterEnabled();

    setDraftFilters(defaultFilters);
    setAppliedFilters(defaultFilters);
    setDraftFilterEnabled(defaultEnabled);
    setAppliedFilterEnabled(defaultEnabled);
    setFilterSearchTerm("");
    setCurrentPage(1);
  };

  const sortedTickets = useMemo(() => {
    const priorityWeight: Record<string, number> = {
      urgent: 4,
      high: 3,
      medium: 2,
      low: 1,
    };

    const sorted = [...filteredTickets];

    sorted.sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
        case "updated":
          return (
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          );
        case "priority_high":
          return (
            (priorityWeight[b.priority] ?? 0) -
            (priorityWeight[a.priority] ?? 0)
          );
        case "priority_low":
          return (
            (priorityWeight[a.priority] ?? 0) -
            (priorityWeight[b.priority] ?? 0)
          );
        case "subject_az":
          return a.subject.localeCompare(b.subject);
        case "subject_za":
          return b.subject.localeCompare(a.subject);
        case "newest":
        default:
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
      }
    });

    return sorted;
  }, [filteredTickets, sortBy]);

  const totalPages = Math.max(
    1,
    Math.ceil(sortedTickets.length / itemsPerPage),
  );
  const startIndex =
    sortedTickets.length === 0 ? 0 : (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, sortedTickets.length);

  const paginatedTickets = useMemo(() => {
    return sortedTickets.slice(startIndex, startIndex + itemsPerPage);
  }, [sortedTickets, startIndex, itemsPerPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    selectedStatus,
    sortBy,
    itemsPerPage,
    appliedFilters,
    appliedFilterEnabled,
  ]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center mb-2">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-ticket-alt text-white text-xl"></i>
              </div>
              <div>
                <h1 className="text-4xl font-bold text-neutral-800">
                  Support Tickets
                </h1>
                <p className="text-neutral-600 text-lg">
                  Track conversations, filter ticket status, and manage support
                  requests.
                </p>
              </div>
            </div>
          </div>
          {currentUserRole !== "organization" && canCreateTicket && (
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-white shadow-lg transition-colors duration-200 hover:bg-primary-dark"
            >
              <i className="fas fa-plus"></i>
              <span>New Ticket</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5 mb-6">
        {statusCardConfig.map((card) => (
          <StatCard
            key={card.key}
            title={card.label}
            value={card.value.toLocaleString()}
            icon={card.icon}
            variant={card.variant}
            isActive={selectedStatus === card.key}
            onClick={() => setSelectedStatus(card.key)}
          />
        ))}
      </div>

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <i className="fas fa-search pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400"></i>
            <input
              type="text"
              placeholder="Search tickets by subject, number, or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white py-3 pl-11 pr-4 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={handleOpenFilters}
              data-filter-toggle="true"
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${appliedFilterCount > 0
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
                }`}
            >
              <i className="fas fa-filter" data-filter-toggle="true"></i>
              <span data-filter-toggle="true">Filters</span>
              {appliedFilterCount > 0 && (
                <span
                  data-filter-toggle="true"
                  className="inline-flex min-w-5.5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-xs text-white"
                >
                  {appliedFilterCount}
                </span>
              )}
            </button>
            <div className="flex items-center gap-3">
              <label
                htmlFor="support-ticket-sort"
                className="flex items-center gap-2 text-sm font-semibold text-neutral-700"
              >
                <i className="fas fa-arrow-down-wide-short text-neutral-500"></i>
                Sort:
              </label>
            </div>
            <div className="relative">
              <select
                id="support-ticket-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="min-w-47.5 appearance-none rounded-2xl border-2 border-neutral-700 bg-white px-4 py-2.5 pr-10 text-sm font-medium text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="updated">Recently Updated</option>
                <option value="priority_high">Priority: High to Low</option>
                <option value="priority_low">Priority: Low to High</option>
                <option value="subject_az">Subject: A to Z</option>
                <option value="subject_za">Subject: Z to A</option>
              </select>
              <i className="fas fa-chevron-down pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-neutral-500"></i>
            </div>
            <div className="flex items-center gap-3">
              <label
                htmlFor="support-ticket-page-size"
                className="flex items-center gap-2 text-sm font-semibold text-neutral-700"
              >
                <i className="fas fa-layer-group text-neutral-500"></i>
                Show:
              </label>
            </div>
            <div className="relative">
              <select
                id="support-ticket-page-size"
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="min-w-29.5 appearance-none rounded-2xl border-2 border-neutral-700 bg-white px-4 py-2.5 pr-10 text-sm font-medium text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value={5}>5 items</option>
                <option value={10}>10 items</option>
                <option value={20}>20 items</option>
                <option value={50}>50 items</option>
              </select>
              <i className="fas fa-chevron-down pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-neutral-500"></i>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-6 py-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-neutral-900">
              Ticket List
            </h2>
            <p className="text-sm text-neutral-500">
              {sortedTickets.length === 0
                ? "No tickets to display."
                : `Viewing ${startIndex + 1}-${endIndex} of ${sortedTickets.length} tickets.`}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center px-6 py-16">
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <i className="fas fa-spinner fa-spin text-2xl"></i>
              </div>
              <p className="text-base font-medium text-neutral-700">
                Loading tickets...
              </p>
              <p className="mt-1 text-sm text-neutral-500">
                Fetching the latest support activity.
              </p>
            </div>
          </div>
        ) : sortedTickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
              <i className="fas fa-inbox text-2xl"></i>
            </div>
            <p className="text-lg font-semibold text-neutral-800">
              {searchQuery
                ? "No tickets matched your search"
                : "No tickets yet"}
            </p>
            <p className="mt-2 max-w-md text-sm text-neutral-500">
              {searchQuery
                ? "Try a different keyword, subject, or ticket number to find the conversation you need."
                : "Create your first support ticket to start tracking issues and internal follow-ups."}
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-gray-200">
              {paginatedTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => handleTicketClick(ticket.id)}
                  className={`group cursor-pointer border-l-4 p-5 transition-colors duration-200 hover:bg-primary/5 sm:p-6 ${getTicketAccent(ticket.status)}`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-neutral-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-neutral-600">
                          {ticket.ticket_number}
                        </span>
                        {getStatusBadge(ticket.status)}
                        {getPriorityBadge(ticket.priority)}
                      </div>

                      <h3 className="mb-2 text-lg font-semibold text-neutral-900 transition-colors group-hover:text-primary-dark">
                        {ticket.subject}
                      </h3>

                      {ticket.description && (
                        <p className="mb-4 line-clamp-2 text-sm leading-6 text-neutral-600">
                          {ticket.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-neutral-500">
                        <div className="flex items-center gap-2">
                          <i className="fas fa-user text-neutral-400"></i>
                          <span>From: {ticket.creator?.name || "Unknown"}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <i className="fas fa-arrow-right text-neutral-400"></i>
                          <span>To: {ticket.assignee?.name || "Unknown"}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <i className="far fa-clock text-neutral-400"></i>
                          <span>
                            {formatDistanceToNow(new Date(ticket.created_at), {
                              addSuffix: true,
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center text-neutral-300 transition-colors group-hover:text-primary">
                      <i className="fas fa-chevron-right text-sm"></i>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {sortedTickets.length > 0 && (
              <div className="border-t border-neutral-200 bg-white px-6 py-4">
                <div className="grid gap-3 lg:grid-cols-3 lg:items-center">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-600 transition hover:bg-neutral-50 disabled:bg-neutral-100 disabled:text-neutral-400 disabled:cursor-not-allowed"
                    >
                      <i
                        className="fas fa-angle-double-left mr-1"
                        aria-hidden="true"
                      ></i>
                      First
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage(Math.max(currentPage - 1, 1))
                      }
                      disabled={currentPage === 1}
                      className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-600 transition hover:bg-neutral-50 disabled:bg-neutral-100 disabled:text-neutral-400 disabled:cursor-not-allowed"
                    >
                      <i
                        className="fas fa-angle-left mr-1"
                        aria-hidden="true"
                      ></i>
                      Previous
                    </button>
                  </div>

                  <div className="text-center text-sm font-medium text-neutral-700">
                    Page {currentPage} of {totalPages}
                  </div>

                  <div className="flex flex-wrap items-center justify-start gap-2 lg:justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage(Math.min(currentPage + 1, totalPages))
                      }
                      disabled={currentPage === totalPages}
                      className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-800 transition hover:bg-neutral-50 disabled:bg-neutral-100 disabled:text-neutral-400 disabled:cursor-not-allowed"
                    >
                      Next
                      <i
                        className="fas fa-angle-right ml-1"
                        aria-hidden="true"
                      ></i>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-800 transition hover:bg-neutral-50 disabled:bg-neutral-100 disabled:text-neutral-400 disabled:cursor-not-allowed"
                    >
                      Last
                      <i
                        className="fas fa-angle-double-right ml-1"
                        aria-hidden="true"
                      ></i>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create Ticket Modal */}
      <CreateSupportTicketModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onTicketCreated={handleTicketCreated}
      />

      {isFilterPanelOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-neutral-900/30 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-sm flex-col bg-white shadow-2xl">
            <div className="border-b border-neutral-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center text-lg font-bold text-neutral-800">
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  Filter Tickets
                </h2>
                <button
                  type="button"
                  onClick={() => setIsFilterPanelOpen(false)}
                  className="rounded-lg p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>

              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                  <i className="fas fa-search text-sm text-neutral-400"></i>
                </div>
                <input
                  type="text"
                  placeholder="Search filters..."
                  value={filterSearchTerm}
                  onChange={(e) => setFilterSearchTerm(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 py-2 pl-9 pr-4 text-sm outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div
              className="overflow-y-auto"
              style={{ maxHeight: "calc(100vh - 220px)" }}
            >
              {visibleFilterFields.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <i className="fas fa-search mb-3 text-3xl text-neutral-300"></i>
                  <p className="text-sm text-neutral-500">
                    No filters match your search
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {visibleFilterFields.map((field) => {
                    const isActive = draftFilterEnabled[field.id];

                    return (
                      <div
                        key={field.id}
                        className="border-b border-neutral-100 p-4 transition-colors duration-150 hover:bg-neutral-50"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <label className="flex flex-1 cursor-pointer items-center">
                            <input
                              type="checkbox"
                              checked={isActive}
                              onChange={() =>
                                handleToggleDraftFilter(field.id, isActive)
                              }
                              className="h-4 w-4 cursor-pointer rounded border-neutral-300 text-primary focus:ring-2 focus:ring-primary"
                            />
                            <span className="ml-3 text-sm font-semibold text-neutral-800">
                              {field.label}
                            </span>
                          </label>
                        </div>

                        {isActive && field.type === "multiselect" && (
                          <div className="ml-7 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                            <div className="max-h-48 space-y-2 overflow-y-auto">
                              {(field.options || []).length > 0 ? (
                                field.options?.map((option) => {
                                  const selectedValues = draftFilters[
                                    field.id
                                  ] as string[];
                                  const isChecked =
                                    selectedValues.includes(option);

                                  return (
                                    <label
                                      key={option}
                                      className="flex cursor-pointer items-center rounded-md p-2 transition-colors duration-150 hover:bg-white"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() =>
                                          handleDraftMultiSelectToggle(
                                            field.id,
                                            option,
                                          )
                                        }
                                        className="h-4 w-4 cursor-pointer rounded border-neutral-300 text-primary focus:ring-2 focus:ring-primary"
                                      />
                                      <span className="ml-3 text-sm text-neutral-700">
                                        {field.id === "priority"
                                          ? option.toUpperCase()
                                          : option}
                                      </span>
                                    </label>
                                  );
                                })
                              ) : (
                                <p className="px-2 py-1 text-xs italic text-neutral-500">
                                  No options available
                                </p>
                              )}
                            </div>
                            {Array.isArray(draftFilters[field.id]) &&
                              (draftFilters[field.id] as string[]).length >
                              0 && (
                                <div className="mt-2 border-t border-neutral-200 pt-2">
                                  <p className="text-xs text-neutral-600">
                                    <span className="font-medium">
                                      {
                                        (draftFilters[field.id] as string[])
                                          .length
                                      }
                                    </span>{" "}
                                    selected
                                  </p>
                                </div>
                              )}
                          </div>
                        )}

                        {isActive && field.type === "daterange" && (
                          <div className="ml-7 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                            <div className="grid grid-cols-1 gap-3">
                              <div>
                                <label className="mb-1 block text-xs font-medium text-neutral-600">
                                  From Date
                                </label>
                                <input
                                  type="date"
                                  value={draftFilters[field.id].from}
                                  onChange={(e) =>
                                    updateDraftDateRange(
                                      field.id,
                                      "from",
                                      e.target.value,
                                    )
                                  }
                                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-medium text-neutral-600">
                                  To Date
                                </label>
                                <input
                                  type="date"
                                  value={draftFilters[field.id].to}
                                  onChange={(e) =>
                                    updateDraftDateRange(
                                      field.id,
                                      "to",
                                      e.target.value,
                                    )
                                  }
                                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-neutral-200 bg-white p-4">
              {draftFilterCount > 0 && (
                <div className="mb-2 rounded-lg border border-info/20 bg-info/10 p-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-info">
                      <i className="fas fa-info-circle mr-1"></i>
                      {draftFilterCount} filter
                      {draftFilterCount !== 1 ? "s" : ""} active
                    </span>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="font-medium text-info underline hover:text-info"
                    >
                      Clear all
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleApplyFilters}
                disabled={draftFilterCount === 0}
                className="flex w-full items-center justify-center rounded-lg bg-primary py-2.5 font-semibold text-white transition-colors duration-200 hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                <i className="fas fa-check mr-2"></i>
                Apply Filters {draftFilterCount > 0 && `(${draftFilterCount})`}
              </button>

              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-1 flex w-full items-center justify-center rounded-lg bg-neutral-100 py-2 text-sm font-medium text-neutral-700 transition-colors duration-200 hover:bg-neutral-200"
              >
                <i className="fas fa-redo mr-2"></i>
                Reset All Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
