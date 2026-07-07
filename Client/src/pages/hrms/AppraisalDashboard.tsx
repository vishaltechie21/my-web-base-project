import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmployeeService } from "../../services/employeeService";
import { PerformanceService } from "../../services/performanceService";
import { useProfile } from "../../hooks/useProfile";
import type { CrmUserProfile } from "../../types/user";
import type { Appraisal } from "../../types/hrms";
import { StatCard } from "./dashboard/components/StatCard";

export default function AppraisalDashboard() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const [employees, setEmployees] = useState<CrmUserProfile[]>([]);
  const [appraisals, setAppraisals] = useState<Record<string, Appraisal>>({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDept, setSelectedDept] = useState("All");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("all");
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>([
    "total",
    "pending",
    "completed",
  ]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(
        `hrms_appraisal_metrics_order_${profile.role}`,
      );
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder);
          const defaultOrder = ["total", "pending", "completed"];
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every((key) =>
              defaultOrder.includes(key),
            );
            if (hasSameKeys) {
              setCardOrder(parsed);
              return;
            }
          }
        } catch (e) {
          console.error("Error loading appraisal metrics card order:", e);
        }
      }
      setCardOrder(["total", "pending", "completed"]);
    }
  }, [profile?.role]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null) return;

    const newOrder = [...cardOrder];
    const draggedKey = newOrder[draggedIndex];

    newOrder.splice(draggedIndex, 1);
    newOrder.splice(index, 0, draggedKey);

    setCardOrder(newOrder);
    if (profile?.role) {
      localStorage.setItem(
        `hrms_appraisal_metrics_order_${profile.role}`,
        JSON.stringify(newOrder),
      );
    }

    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  useEffect(() => {
    const fetchEmployees = async () => {
      if (!profile) return;
      try {
        setLoading(true);
        const orgId = profile.organization_id || profile.id;
        const employeeService = new EmployeeService(profile);
        const performanceService = new PerformanceService(profile);

        // Fetch employees under this organization (or all if admin)
        const empData = await employeeService.getEmployeesByOrganization(
          profile.role === "administrator" ? "" : orgId,
          { roles: ["agent", "manager", "other", "hr"] },
        );
        setEmployees(empData || []);

        // Fetch latest appraisal for each employee via performance service
        const appraisalData = await performanceService.getAppraisals({
          organizationId: profile.role === "administrator" ? undefined : orgId,
        });

        if (appraisalData) {
          const latestAppraisals: Record<string, Appraisal> = {};
          appraisalData.forEach((app) => {
            if (!latestAppraisals[app.user_id]) {
              latestAppraisals[app.user_id] = app;
            }
          });
          setAppraisals(latestAppraisals);
        }
      } catch (_err) {
        console.error("Error fetching appraisal data:", _err);
      } finally {
        setLoading(false);
      }
    };

    fetchEmployees();
  }, [profile]);

  const departments = [
    "All",
    ...Array.from(new Set(employees.map((e) => e.department || "Other"))),
  ];

  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept =
      selectedDept === "All" || emp.department === selectedDept;
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "pending" && !appraisals[emp.id]) ||
      (statusFilter === "completed" &&
        appraisals[emp.id]?.status === "completed");
    return matchesSearch && matchesDept && matchesStatus;
  });

  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage);
  const currentEmployees = filteredEmployees.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedDept, statusFilter]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-award text-white text-2xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">
              Appraisal Center
            </h1>
            <p className="text-neutral-600 text-lg">
              Manage employee performance evaluations and salary increments.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="relative w-64 lg:w-80">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <i className="fas fa-search text-neutral-400"></i>
            </div>
            <input
              type="text"
              placeholder="Search employee..."
              className="w-full pl-10 pr-4 py-2 border border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
              >
                <i className="fas fa-times-circle"></i>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {cardOrder.map((key, index) => {
          switch (key) {
            case "total":
              return (
                <StatCard
                  key={key}
                  title="Total Employees"
                  value={employees.length}
                  icon="fas fa-users"
                  onClick={() => setStatusFilter("all")}
                  isActive={statusFilter === "all"}
                  variant="primary"
                  subtext={statusFilter === "all" ? "Active Filter" : "-"}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              );
            case "pending":
              return (
                <StatCard
                  key={key}
                  title="Pending Appraisals"
                  value={employees.length - Object.keys(appraisals).length}
                  icon="fas fa-clock"
                  onClick={() => setStatusFilter("pending")}
                  isActive={statusFilter === "pending"}
                  variant="warning"
                  subtext={statusFilter === "pending" ? "Active Filter" : "-"}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              );
            case "completed":
              return (
                <StatCard
                  key={key}
                  title="Completed (This Quarter)"
                  value={
                    Object.values(appraisals).filter(
                      (a) => a.status === "completed",
                    ).length
                  }
                  icon="fas fa-check-circle"
                  onClick={() => setStatusFilter("completed")}
                  isActive={statusFilter === "completed"}
                  variant="success"
                  subtext={statusFilter === "completed" ? "Active Filter" : "-"}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              );
            default:
              return null;
          }
        })}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-background-secondary p-4 rounded-lg shadow-md border mb-6 flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <i className="fas fa-filter text-neutral-400"></i>
          <span className="text-sm font-medium text-neutral-700">
            Filter by Department:
          </span>
        </div>
        <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
          {departments.map((dept) => (
            <button
              key={dept}
              onClick={() => setSelectedDept(dept)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                selectedDept === dept
                  ? "bg-primary text-white shadow-md"
                  : "bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              {dept}
            </button>
          ))}
        </div>
      </div>

      {/* Employee List Section */}
      <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
        <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
          <div className="flex items-center">
            <i className="fas fa-users w-5 h-5 mr-2 text-neutral-600"></i>
            <h2 className="text-lg font-semibold text-neutral-900">
              Workforce Overview
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-neutral-600">Show</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
            >
              <option value={5}>5 items</option>
              <option value={10}>10 items</option>
              <option value={20}>20 items</option>
              <option value={50}>50 items</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-neutral-50 text-neutral-600 text-xs uppercase tracking-wider font-semibold">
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
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-neutral-500"
                  >
                    <i className="fas fa-circle-notch fa-spin text-2xl mb-2"></i>
                    <p>Loading workforce data...</p>
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-neutral-500"
                  >
                    No employees found matching your criteria.
                  </td>
                </tr>
              ) : (
                currentEmployees.map((emp) => {
                  const lastApp = appraisals[emp.id];
                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-neutral-50 transition-colors cursor-pointer"
                      onClick={() => navigate(`/hrms/appraisal/${emp.id}`)}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center">
                          <div className="w-10 h-10 rounded-full bg-neutral-100 flex items-center justify-center mr-3 border border-neutral-200">
                            {emp.profile_image ? (
                              <img
                                src={emp.profile_image}
                                alt=""
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              <i className="fas fa-user text-neutral-400"></i>
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-neutral-900">
                              {emp.name}
                            </div>
                            <div className="text-xs text-neutral-500">
                              {emp.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-neutral-900">
                          {emp.department || "N/A"}
                        </div>
                        <div className="text-xs text-neutral-500 capitalize">
                          {emp.role}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-medium text-neutral-800">
                        ₹{emp.salary?.toLocaleString() || "0"}
                      </td>
                      <td className="px-6 py-4">
                        {lastApp?.hr_rating ? (
                          <div className="flex items-center text-warning-500">
                            {[...Array(5)].map((_, i) => (
                              <i
                                key={i}
                                className={`fas fa-star text-xs ${i < lastApp.hr_rating! ? "text-warning-500" : "text-neutral-200"}`}
                              ></i>
                            ))}
                            <span className="ml-2 text-xs font-bold text-neutral-700">
                              {lastApp.hr_rating}/5
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-neutral-400 italic">
                            No rating
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-neutral-700">
                          {lastApp
                            ? new Date(lastApp.created_at).toLocaleDateString()
                            : "Never"}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => navigate(`/hrms/appraisal/${emp.id}`)}
                          className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-dark transition shadow-sm"
                        >
                          Start Appraisal
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {!loading && filteredEmployees.length > 0 && (
          <div className="px-6 py-4 border-t border-neutral-100 bg-background-secondary flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-double-left mr-1"></i>
                  First
                </button>
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-left mr-1"></i>
                  Previous
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-sm text-neutral-600">
                  Page {currentPage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                  <i className="fas fa-angle-right ml-1"></i>
                </button>
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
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
  );
}
