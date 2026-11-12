import React, { useEffect, useMemo, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { EmployeeService } from "@shared/api/employeeService";
import { PerformanceService } from "@hrms/performance/api/performanceService";
import { useProfile } from "@shared/hooks/useProfile";
import type { CrmUserProfile } from "@shared/types/user";
import type { Appraisal } from "@hrms/types";
import { StatCard } from "@shared/components/StatCards";

type StatusFilter = "all" | "pending" | "completed";
type StatVariant = React.ComponentProps<typeof StatCard>["variant"];

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

const DEFAULT_CARD_ORDER = ["total", "pending", "completed"];
const STORAGE_PREFIX = "hrms_appraisal_metrics_order";

// Employees without a department are grouped under "Other" (chips AND filter use this)
const getDept = (emp: CrmUserProfile) => emp.department || "Other";

/* ============================================================================
 * Hook: draggable stat card order (persisted per role)
 * ========================================================================== */

function useStatCardOrder(role?: string) {
  const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_CARD_ORDER);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!role) return;
    const saved = localStorage.getItem(`${STORAGE_PREFIX}_${role}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (
          Array.isArray(parsed) &&
          parsed.length === DEFAULT_CARD_ORDER.length &&
          parsed.every((k) => DEFAULT_CARD_ORDER.includes(k))
        ) {
          setCardOrder(parsed);
          return;
        }
      } catch (e) {
        console.error("Error loading appraisal metrics card order:", e);
      }
    }
    setCardOrder(DEFAULT_CARD_ORDER);
  }, [role]);

  const getDragProps = (index: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      setDraggedIndex(index);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", index.toString());
    },
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      if (draggedIndex === null || draggedIndex === index) return;
      if (dragOverIndex !== index) setDragOverIndex(index);
    },
    onDragEnd: () => {
      setDraggedIndex(null);
      setDragOverIndex(null);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      if (draggedIndex === null) return;
      const next = [...cardOrder];
      const [moved] = next.splice(draggedIndex, 1);
      next.splice(index, 0, moved);
      setCardOrder(next);
      if (role) localStorage.setItem(`${STORAGE_PREFIX}_${role}`, JSON.stringify(next));
      setDraggedIndex(null);
      setDragOverIndex(null);
    },
    isDragging: draggedIndex === index,
    isDragOver: dragOverIndex === index,
  });

  return { cardOrder, getDragProps };
}

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function Avatar({ emp }: { emp: CrmUserProfile }) {
  return (
    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-full border border-neutral-200 bg-neutral-100">
      {emp.profile_image ? (
        <img src={emp.profile_image} alt="" className="h-full w-full object-cover" />
      ) : (
        <i className="fas fa-user text-neutral-400"></i>
      )}
    </div>
  );
}

function Stars({ rating }: { rating?: number | null }) {
  if (!rating) {
    return <span className="text-xs italic text-neutral-400">No rating</span>;
  }
  return (
    <div className="flex items-center">
      {[...Array(5)].map((_, i) => (
        <i
          key={i}
          className={`fas fa-star text-xs ${i < rating ? "text-warning" : "text-neutral-200"}`}
        ></i>
      ))}
      <span className="ml-2 text-xs font-bold text-neutral-700">{rating}/5</span>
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
      } cursor-pointer items-center justify-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50`}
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
          <i className="fas fa-angle-double-left"></i>
          First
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
          Next
          <i className="fas fa-angle-right"></i>
        </PagerButton>
        <PagerButton hideOnMobile onClick={() => onChange(totalPages)} disabled={atEnd}>
          Last
          <i className="fas fa-angle-double-right"></i>
        </PagerButton>
      </div>
    </div>
  );
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function AppraisalDashboard() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const [employees, setEmployees] = useState<CrmUserProfile[]>([]);
  const [appraisals, setAppraisals] = useState<Record<string, Appraisal>>({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDept, setSelectedDept] = useState("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const { cardOrder, getDragProps } = useStatCardOrder(profile?.role);

  /* ----------------------------- Data ----------------------------- */

  useEffect(() => {
    const fetchEmployees = async () => {
      if (!profile) return;
      try {
        setLoading(true);
        const orgId = profile.organization_id || profile.id;
        const employeeService = new EmployeeService(profile);
        const performanceService = new PerformanceService(profile);

        const empData = await employeeService.getEmployeesByOrganization(
          profile.role === "administrator" ? "" : orgId,
          { roles: ["agent", "manager", "other", "hr"] },
        );
        setEmployees(empData || []);

        const appraisalData = await performanceService.getAppraisals({
          organizationId: profile.role === "administrator" ? undefined : orgId,
        });

        if (appraisalData) {
          // First appraisal seen per user is treated as the latest
          const latest: Record<string, Appraisal> = {};
          appraisalData.forEach((app) => {
            if (!latest[app.user_id]) latest[app.user_id] = app;
          });
          setAppraisals(latest);
        }
      } catch (err) {
        console.error("Error fetching appraisal data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchEmployees();
  }, [profile]);

  /* ----------------------------- Derived ----------------------------- */

  const departments = useMemo(
    () => ["All", ...Array.from(new Set(employees.map(getDept)))],
    [employees],
  );

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return employees.filter((emp) => {
      const matchesSearch =
        emp.name.toLowerCase().includes(q) || emp.email.toLowerCase().includes(q);
      const matchesDept = selectedDept === "All" || getDept(emp) === selectedDept;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "pending" && !appraisals[emp.id]) ||
        (statusFilter === "completed" && appraisals[emp.id]?.status === "completed");
      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [employees, appraisals, searchTerm, selectedDept, statusFilter]);

  // Counts only cover employees shown on this page, so they always add up
  const counts = useMemo(
    () => ({
      total: employees.length,
      pending: employees.filter((e) => !appraisals[e.id]).length,
      completed: employees.filter((e) => appraisals[e.id]?.status === "completed").length,
    }),
    [employees, appraisals],
  );

  const statCards: Record<
    string,
    { title: string; value: number; icon: string; variant: StatVariant; filter: StatusFilter }
  > = {
    total: { title: "Total Employees", value: counts.total, icon: "fas fa-users", variant: "primary", filter: "all" },
    pending: { title: "Pending Appraisals", value: counts.pending, icon: "fas fa-clock", variant: "warning", filter: "pending" },
    completed: { title: "Completed", value: counts.completed, icon: "fas fa-check-circle", variant: "success", filter: "completed" },
  };

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const currentEmployees = filteredEmployees.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedDept, statusFilter]);

  const openAppraisal = (id: string) => navigate(`/hrms/appraisal/${id}`);

  /* ----------------------------- Render ----------------------------- */

  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-4 sm:py-8">
      {/* Header */}
      <div className="mb-5 flex flex-col gap-4 sm:mb-8 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg sm:h-12 sm:w-12">
            <i className="fas fa-award text-lg text-white sm:text-2xl"></i>
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
              Appraisal Center
            </h1>
            <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">
              Manage employee performance evaluations and salary increments.
            </p>
          </div>
        </div>

        <div className="relative w-full md:w-72 lg:w-80">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <i className="fas fa-search text-neutral-400"></i>
          </div>
          <input
            type="text"
            placeholder="Search employee..."
            className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-10 pr-10 text-base shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute inset-y-0 right-0 flex cursor-pointer items-center pr-3 text-neutral-400 hover:text-neutral-600"
              aria-label="Clear search"
            >
              <i className="fas fa-times-circle"></i>
            </button>
          )}
        </div>
      </div>

      {/* Stat cards */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:mb-8 sm:grid-cols-3 md:gap-6">
        {cardOrder.map((key, index) => {
          const card = statCards[key];
          if (!card) return null;
          return (
            <StatCard
              key={key}
              title={card.title}
              value={card.value}
              icon={card.icon}
              onClick={() => setStatusFilter(card.filter)}
              isActive={statusFilter === card.filter}
              variant={card.variant}
              minimal={true}
              {...getDragProps(index)}
            />
          );
        })}
      </div>

      {/* Department filter */}
      <div className="mb-5 rounded-xl border bg-background-secondary p-3 shadow-md sm:mb-6 sm:p-4">
        <div className="mb-2 flex items-center gap-2 sm:mb-3">
          <i className="fas fa-filter text-neutral-400"></i>
          <span className="text-sm font-medium text-neutral-700">Filter by Department</span>
        </div>
        <div className="-mx-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <div className="flex min-w-max gap-2 sm:min-w-0 sm:flex-wrap">
            {departments.map((dept) => (
              <button
                key={dept}
                onClick={() => setSelectedDept(dept)}
                className={`cursor-pointer whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  selectedDept === dept
                    ? "bg-primary text-white shadow-md"
                    : "border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                }`}
              >
                {dept}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Employee list */}
      <div className="overflow-hidden rounded-xl border bg-background-secondary shadow-lg">
        <div className="flex flex-col gap-3 border-b border-neutral-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center">
            <i className="fas fa-users mr-2 w-5 text-neutral-600"></i>
            <h2 className="text-lg font-semibold text-neutral-900">Workforce Overview</h2>
            {!loading && (
              <span className="ml-2 text-sm text-neutral-500">({filteredEmployees.length})</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-neutral-600">Show</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="cursor-pointer rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value={5}>5 items</option>
              <option value={10}>10 items</option>
              <option value={20}>20 items</option>
              <option value={50}>50 items</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="px-6 py-12 text-center text-neutral-500">
            <i className="fas fa-circle-notch fa-spin mb-2 text-2xl"></i>
            <p>Loading workforce data...</p>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="px-6 py-12 text-center text-neutral-500">
            No employees found matching your criteria.
          </div>
        ) : (
          <>
            {/* Mobile: cards */}
            <div className="divide-y divide-neutral-100 bg-white md:hidden">
              {currentEmployees.map((emp) => {
                const lastApp = appraisals[emp.id];
                return (
                  <div
                    key={emp.id}
                    onClick={() => openAppraisal(emp.id)}
                    className="cursor-pointer space-y-3 p-4 transition-colors active:bg-neutral-50"
                  >
                    <div className="flex items-start gap-3">
                      <Avatar emp={emp} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-neutral-900">{emp.name}</p>
                        <p className="truncate text-xs text-neutral-500">{emp.email}</p>
                      </div>
                      <span className="flex-shrink-0 rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-medium capitalize text-neutral-700">
                        {emp.role}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="text-xs text-neutral-500">Department</p>
                        <p className="truncate font-medium text-neutral-900">{emp.department || "N/A"}</p>
                      </div>
                      <div>
                        <p className="text-xs text-neutral-500">Current Salary</p>
                        <p className="font-medium text-neutral-800">
                          ₹{emp.salary?.toLocaleString("en-IN") || "0"}
                        </p>
                      </div>
                      <div>
                        <p className="mb-0.5 text-xs text-neutral-500">Last Rating</p>
                        <Stars rating={lastApp?.hr_rating} />
                      </div>
                      <div>
                        <p className="text-xs text-neutral-500">Last Appraisal</p>
                        <p className="text-neutral-700">
                          {lastApp ? new Date(lastApp.created_at).toLocaleDateString() : "Never"}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openAppraisal(emp.id);
                      }}
                      className="w-full cursor-pointer rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
                    >
                      Start Appraisal
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Tablet / desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] text-left">
                <thead className="bg-neutral-50 text-xs font-semibold uppercase tracking-wider text-neutral-600">
                  <tr>
                    <th className="px-6 py-4">Employee</th>
                    <th className="px-6 py-4">Department & Role</th>
                    <th className="px-6 py-4">Current Salary</th>
                    <th className="px-6 py-4">Last Rating</th>
                    <th className="px-6 py-4">Last Appraisal</th>
                    <th className="px-6 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 bg-white">
                  {currentEmployees.map((emp) => {
                    const lastApp = appraisals[emp.id];
                    return (
                      <tr
                        key={emp.id}
                        className="cursor-pointer transition-colors hover:bg-neutral-50"
                        onClick={() => openAppraisal(emp.id)}
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <Avatar emp={emp} />
                            <div className="min-w-0">
                              <div className="font-semibold text-neutral-900">{emp.name}</div>
                              <div className="text-xs text-neutral-500">{emp.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-neutral-900">{emp.department || "N/A"}</div>
                          <div className="text-xs capitalize text-neutral-500">{emp.role}</div>
                        </td>
                        <td className="px-6 py-4 font-medium text-neutral-800">
                          ₹{emp.salary?.toLocaleString("en-IN") || "0"}
                        </td>
                        <td className="px-6 py-4">
                          <Stars rating={lastApp?.hr_rating} />
                        </td>
                        <td className="px-6 py-4 text-sm text-neutral-700">
                          {lastApp ? new Date(lastApp.created_at).toLocaleDateString() : "Never"}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={(e) => {
                              // Row click already navigates; stop it from firing twice
                              e.stopPropagation();
                              openAppraisal(emp.id);
                            }}
                            className="cursor-pointer whitespace-nowrap rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
                          >
                            Start Appraisal
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="border-t border-neutral-100 bg-background-secondary px-4 py-3 sm:px-6 sm:py-4">
              <Pagination currentPage={safePage} totalPages={totalPages} onChange={setCurrentPage} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}