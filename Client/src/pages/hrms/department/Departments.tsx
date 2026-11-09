import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { UserService } from "../../../services/userService";
import { DepartmentService, type Department } from "../../../services/departmentService";
import Loader from "../../../components/Loader";
import Swal from "sweetalert2";
import type { CrmUserProfile } from "../../../types/user";
import { mapToCrmUserProfile } from "../../../types/user";
import { StatCard } from "../dashboard/components/StatCard";
import { supabase } from "../../../lib/supabase";
import { useProfile } from "../../../hooks/useProfile";

type DepartmentType = "calling" | "non_calling";
type UserRoleFilter = "administrator" | "organization" | "manager" | "hr" | "agent" | "other";

export default function Departments() {
  const { data: profile } = useProfile();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [showViewMembersModal, setShowViewMembersModal] = useState(false);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'members']);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_departments_metrics_order_${profile.role}`);
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder);
          const defaultOrder = ['total', 'members'];
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key));
            if (hasSameKeys) {
              setCardOrder(parsed);
              return;
            }
          }
        } catch (e) {
          console.error('Error loading department metrics card order:', e);
        }
      }
      setCardOrder(['total', 'members']);
    }
  }, [profile?.role]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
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
      localStorage.setItem(`hrms_departments_metrics_order_${profile.role}`, JSON.stringify(newOrder));
    }

    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };
  // =========================
  // FETCH DATA
  // =========================
  const handleUpdateDepartment = async (id: string, data: {
    name: string;
    description: string;
    department_type: "calling" | "non_calling";
    capacity: number;
  }) => {
    try {
      await DepartmentService.updateDepartment(id, {
        name: data.name,
        description: data.description,
        department_type: data.department_type,
        capacity: data.capacity,
      });

      await Swal.fire({
        title: "Updated!",
        text: "Department updated successfully",
        icon: "success",
        confirmButtonColor: "#10b981",
      });

      setShowEditModal(false);
      fetchDepartments();

    } catch (err: unknown) {
      console.error(err);
      Swal.fire({
        title: "Error",
        text: (err as Error).message || "An unknown error occurred",
        icon: "error",
      });
    }
  };

  const fetchDepartments = async () => {
    try {
      const depts = await DepartmentService.listDepartments();

      // Fetch all active users with department assignments to calculate real-time strength
      const users = await UserService.listUsers();

      // Group counts by department
      const counts: Record<string, number> = {};
      (users || []).forEach(u => {
        if (u.department) {
          counts[u.department] = (counts[u.department] || 0) + 1;
        }
      });

      // Map dynamic counts to departments
      const updatedDepts = (depts || []).map(dept => ({
        ...dept,
        current_strength: counts[dept.name] || 0
      }));

      setDepartments(updatedDepts as Department[]);
    } catch (err) {
      console.error("Error fetching departments:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, []);

  // =========================
  // FILTER
  // =========================
  const filteredDepartments = departments.filter((d) =>
    d.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const totalMembers = departments.reduce(
    (acc, d) => acc + (d.current_strength || 0),
    0,
  );


  //handle create department 
  const handleCreateDepartment = async (data: {
    name: string;
    description: string;
    department_type: "calling" | "non_calling";
    capacity: number;
  }) => {
    try {
      await DepartmentService.createDepartment({
        name: data.name,
        description: data.description,
        department_type: data.department_type,
        capacity: data.capacity,
        is_active: true,
      });

      // success
      await Swal.fire({
        title: "Success!",
        text: "Department created successfully",
        icon: "success",
        confirmButtonColor: "#10b981",
      });

      setShowAddModal(false);

      // refresh list
      fetchDepartments();

    } catch (err: unknown) {
      console.error(err);
      Swal.fire({
        title: "Error",
        text: (err as Error).message || "An unknown error occurred",
        icon: "error",
      });
    }
  };

  // =========================
  // DELETE
  // =========================
  const handleDelete = async (id: string) => {
    const result = await Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, delete it!"
    });

    if (result.isConfirmed) {
      try {
        await DepartmentService.deleteDepartment(id);
        await Swal.fire("Deleted!", "Department has been deleted.", "success");
        fetchDepartments();
      } catch (_err) {
        Swal.fire("Error", "Could not delete department", "error");
      }
    }
  };

  if (loading) return <Loader label="Loading Departments..." fullScreen />;

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
      <div className="flex-1 min-w-0">
        <div className="mx-auto w-full max-w-7xl">
          {/* ================= HEADER ================= */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                  <i className="fas fa-sitemap text-white text-xl"></i>
                </div>
                <h1 className="text-4xl font-bold text-neutral-800">
                  Department Management
                </h1>
              </div>

              {/* SEARCH & ACTIONS */}
              <div className="flex items-center gap-4">
                <h2 className="text-lg font-semibold text-neutral-800 hidden md:block">
                  Departments ({departments.length})
                </h2>

                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search departments..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-700 rounded-lg focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                <button
                  onClick={() => setShowAddModal(true)}
                  className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary-dark"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Department
                </button>
              </div>
            </div>
            <p className="text-neutral-600 text-lg">
              Manage departments, members & capacity
            </p>
          </div>

          {/* ================= STATS ================= */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 mb-4">
            {cardOrder.map((key, index) => {
              if (key === 'total') {
                return (
                  <StatCard
                    key="total"
                    title="Total Departments"
                    value={departments.length.toString()}
                    icon="fas fa-building"
                    variant="primary"
                    minimal={true}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDrop={(e) => handleDrop(e, index)}
                    onDragEnd={handleDragEnd}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                );
              }
              if (key === 'members') {
                return (
                  <StatCard
                    key="members"
                    title="Total Members"
                    value={totalMembers.toString()}
                    icon="fas fa-users"
                    variant="info"
                    minimal={true}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDrop={(e) => handleDrop(e, index)}
                    onDragEnd={handleDragEnd}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                );
              }
              return null;
            })}
          </div>

          {/* ================= LIST ================= */}
          {filteredDepartments.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg shadow-lg border">
              <i className="fas fa-building text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No departments found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredDepartments.map((dept) => (
                <div
                  key={dept.id}
                  className="bg-white rounded-lg shadow-lg border hover:shadow-xl transition"
                >
                  <div className="p-6">
                    {/* HEADER */}
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center shadow-sm ${dept.department_type === 'calling' ? 'bg-primary/20 text-primary' : 'bg-success/20 text-success'
                          }`}>
                          <i className={`fas ${dept.department_type === 'calling' ? 'fa-phone-alt' : 'fa-briefcase'} text-lg`}></i>
                        </div>
                        <div>
                          <h3 className="font-bold text-neutral-800 text-lg">
                            {dept.name}
                          </h3>
                          <p className="text-xs text-neutral-500 line-clamp-1">
                            {dept.description}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-1 text-[10px] uppercase font-bold tracking-wider rounded-full ${dept.is_active
                          ? "bg-success/10 text-success"
                          : "bg-error/10 text-error"
                          }`}
                      >
                        {dept.is_active ? "active" : "inactive"}
                      </span>
                    </div>

                    {/* STATS */}
                    <div className="mb-4 text-center bg-neutral-100 p-3 rounded">
                      <div className="font-bold text-lg">
                        {dept.current_strength || 0} / {dept.capacity || 0}
                      </div>
                      <div className="text-sm text-neutral-500">
                        Members Capacity
                      </div>
                    </div>

                    {/* TYPE */}
                    <div className="text-sm text-neutral-600 mb-4">
                      Type:{" "}
                      <span className="font-medium">
                        {dept.department_type}
                      </span>
                    </div>

                    {/* ACTIONS */}
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setSelectedDept(dept);
                          setShowViewMembersModal(true);
                        }}
                        className="flex-1 px-3 py-2 text-xs bg-primary/10 text-primary rounded hover:bg-primary/20 transition-all font-medium"
                      >
                        <i className="fas fa-eye mr-1"></i> View
                      </button>

                      <button
                        onClick={() => {
                          setSelectedDept(dept);
                          setShowAddMemberModal(true);
                        }}
                        className="flex-1 px-3 py-2 text-xs bg-success/10 text-success rounded hover:bg-success/20 transition-colors"
                      >
                        <i className="fas fa-user-plus mr-1"></i> Add Member
                      </button>

                      <button
                        onClick={() => {
                          setSelectedDept(dept);
                          setShowEditModal(true);
                        }}
                        className="px-3 py-2 text-primary hover:bg-primary/10 rounded"
                        title="Edit Department"
                      >
                        <i className="fas fa-edit"></i>
                      </button>

                      <button
                        onClick={() => handleDelete(dept.id)}
                        className="px-3 py-2 text-error hover:bg-error-light rounded"
                        title="Delete Department"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ================= MODAL ================= */}
          {showAddModal && (
            <AddDepartmentModal
              onClose={() => setShowAddModal(false)}
              onCreateDepartment={handleCreateDepartment}
            />
          )}

          {showAddMemberModal && selectedDept && (
            <AddMemberModal
              department={selectedDept}
              onClose={() => setShowAddMemberModal(false)}
              onSuccess={() => {
                setShowAddMemberModal(false);
                fetchDepartments();
              }}
            />
          )}

          {showEditModal && selectedDept && (
            <EditDepartmentModal
              department={selectedDept}
              onClose={() => setShowEditModal(false)}
              onUpdate={handleUpdateDepartment}
            />
          )}

          {showEditModal && selectedDept && (
            <EditDepartmentModal
              department={selectedDept}
              onClose={() => setShowEditModal(false)}
              onUpdate={handleUpdateDepartment}
            />
          )}

          {showViewMembersModal && selectedDept && (
            <ViewMembersModal
              department={selectedDept}
              onClose={() => setShowViewMembersModal(false)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

//add department modal

function AddDepartmentModal({
  onClose,
  onCreateDepartment,
}: {
  onClose: () => void;
  onCreateDepartment: (data: {
    name: string;
    description: string;
    department_type: DepartmentType;
    capacity: number;
  }) => Promise<void>;
}) {

  const [formData, setFormData] = useState<{
    name: string;
    description: string;
    department_type: DepartmentType;
    capacity: number;
  }>({
    name: "",
    description: "",
    department_type: "non_calling",
    capacity: 0, // backend ke liye
  });

  const [capacityInput, setCapacityInput] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      setError("Department name is required");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await onCreateDepartment({
        name: formData.name.trim(),
        description: formData.description.trim(),
        department_type: formData.department_type,
        capacity: capacityInput === "" ? 0 : Number(capacityInput), // ✅ final number
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm"
        style={{ backgroundColor: "var(--color-background-overlay)" }}
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-primary-50 border border-primary-100 rounded-lg shadow-xl max-w-md w-full">
        {/* Header */}
        <div className="bg-gradient-success px-6 py-4 text-white flex justify-between items-center">
          <h2 className="text-xl font-bold">Add Department</h2>
          <button onClick={onClose}>
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">

          {/* Name */}
          <div>
            <label className="text-sm font-medium">Department Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full px-3 py-2 border rounded-md"
              placeholder="e.g. Sales, Marketing, IT"
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-sm font-medium">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="w-full px-3 py-2 border rounded-md"
            />
          </div>

          {/* Type */}
          <div>
            <label className="text-sm font-medium">Department Type</label>
            <select
              value={formData.department_type}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  department_type: e.target.value as DepartmentType,
                })
              }
              className="w-full px-3 py-2 border rounded-md"
            >
              <option value="calling">Calling</option>
              <option value="non_calling">Non Calling</option>
            </select>
          </div>

          {/* Capacity */}
          <div>
            <label className="text-sm font-medium">Capacity</label>
            <input
              type="number"
              value={capacityInput} // ✅ UI controlled
              onChange={(e) => {
                setCapacityInput(e.target.value); // UI update
                setFormData({
                  ...formData,
                  capacity: e.target.value === "" ? 0 : Number(e.target.value),
                });
              }}
              className="w-full px-3 py-2 border rounded-md"
              min={0}
            />
          </div>

          {error && <p className="text-error text-sm">{error}</p>}

          {/* Footer */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-400 text-white rounded-md"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-success text-white rounded-md"
            >
              {loading ? "Creating..." : "Create Department"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
//add member modal
function AddMemberModal({
  department,
  onClose,
  onSuccess,
}: {
  department: Department;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [users, setUsers] = useState<CrmUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  // Filters
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [profileTypeFilter, setProfileTypeFilter] = useState<string>("");
  const [availableProfileTypes, setAvailableProfileTypes] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("active");

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch users based on status filter
      let query = supabase
        .from("users")
        .select("*");

      if (roleFilter) {
        query = query.eq("role", roleFilter as UserRoleFilter);
      }
      if (profileTypeFilter) {
        query = query.eq("profile_type", profileTypeFilter);
      }
      // Apply status filter - only show active users when statusFilter is "active"
      if (statusFilter === "active") {
        query = query.eq("status", "active");
      } else if (statusFilter === "inactive") {
        query = query.neq("status", "active");
      }
      // If statusFilter is "all", don't filter by status

      const { data, error } = await query.order("name");

      if (error) throw error;
      // Map raw user data to CrmUserProfile format
      const mappedUsers = (data || []).map(mapToCrmUserProfile).filter((u: CrmUserProfile | null): u is CrmUserProfile => u !== null);
      setUsers(mappedUsers);

      // If we don't have available profile types yet, fetch all for filter
      if (availableProfileTypes.length === 0) {
        const { data: allTypes } = await supabase
          .from("users")
          .select("profile_type")
          .not("profile_type", "is", null);

        if (allTypes) {
          const uniqueTypes = Array.from(new Set(allTypes.map((u: { profile_type: string | null }) => u.profile_type).filter(Boolean))) as string[];
          setAvailableProfileTypes(uniqueTypes);
        }
      }
    } catch (err: unknown) {
      console.error("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  }, [roleFilter, profileTypeFilter, statusFilter, availableProfileTypes.length]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleToggleUser = (userId: string, isActive: boolean) => {
    if (!isActive) {
      Swal.fire({
        title: "Cannot Add User",
        text: "This user is not active. Please activate them first before adding to the department.",
        icon: "warning",
        confirmButtonColor: "#f59e0b",
      });
      return;
    }
    setSelectedUsers(prev =>
      prev.includes(userId)
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
  };

  const handleActivateUser = async (userId: string) => {
    setActivatingId(userId);
    try {
      const { error } = await supabase
        .from("users")
        .update({ status: "active" })
        .eq("id", userId);

      if (error) throw error;

      await Swal.fire({
        title: "Activated!",
        text: "User has been activated successfully",
        icon: "success",
        confirmButtonColor: "#10b981",
      });

      fetchUsers();
    } catch (err: unknown) {
      console.error("Error activating user:", err);
      Swal.fire({
        title: "Error",
        text: (err as Error).message || "Failed to activate user",
        icon: "error",
      });
    } finally {
      setActivatingId(null);
    }
  };

  const handleAddMembers = async () => {
    if (selectedUsers.length === 0) return;

    setSubmitting(true);
    try {
      // 1. Update users table
      const { error: userError } = await supabase
        .from("users")
        .update({ department: department.name })
        .in("id", selectedUsers);

      if (userError) throw userError;

      // 2. Update departments table count
      const { error: deptError } = await supabase
        .from("departments")
        .update({
          current_strength: (department.current_strength || 0) + selectedUsers.length
        })
        .eq("id", department.id);

      if (deptError) throw deptError;

      await Swal.fire({
        title: "Success!",
        text: `${selectedUsers.length} members added to ${department.name} successfully`,
        icon: "success",
        confirmButtonColor: "#10b981",
      });
      onSuccess();
    } catch (err: unknown) {
      console.error("Error adding members:", err);
      Swal.fire({
        title: "Error",
        text: (err as Error).message || "An unknown error occurred",
        icon: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm bg-black/40"
        onClick={onClose}
      />

      <div className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh] overflow-hidden border border-neutral-200">
        {/* Header */}
        <div className="bg-success px-6 py-4 text-white flex justify-between items-center shrink-0">
          <div>
            <h2 className="text-xl font-bold">Add Members to {department.name}</h2>
            <p className="text-xs opacity-90">Select employees to assign to this department</p>
          </div>
          <button onClick={onClose} className="hover:bg-white/20 p-2 rounded-full transition-colors">
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Filters */}
        <div className="p-4 bg-neutral-50 border-b flex gap-4 shrink-0">
          <div className="flex-1">
            <label className="text-[10px] uppercase font-bold text-neutral-500 mb-1 block">Role</label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full px-3 py-1.5 border rounded-lg text-sm bg-white"
            >
              <option value="">All Roles</option>
              <option value="administrator">Administrator</option>
              <option value="organization">Organization</option>
              <option value="manager">Manager</option>
              <option value="hr">HR</option>
              <option value="agent">Agent</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="text-[10px] uppercase font-bold text-neutral-500 mb-1 block">Designation</label>
            <select
              value={profileTypeFilter}
              onChange={(e) => setProfileTypeFilter(e.target.value)}
              className="w-full px-3 py-1.5 border rounded-lg text-sm bg-white"
            >
              <option value="">All Designations</option>
              {availableProfileTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="text-[10px] uppercase font-bold text-neutral-500 mb-1 block">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
              className="w-full px-3 py-1.5 border rounded-lg text-sm bg-white"
            >
              <option value="all">All Users</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="py-20">
              <Loader embedded label="Loading members..." />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-10">
              <i className="fas fa-users-slash text-neutral-300 text-3xl mb-3"></i>
              <p className="text-neutral-500 italic">No eligible members found matching filters</p>
            </div>
          ) : (
            users.map(user => {
              // Check status from user data - status is 'active' | 'inactive' | 'suspended'
              const userStatus = (user as unknown as { status?: string }).status;
              const isActive = userStatus === 'active';
              const isAlreadyInThisDept = user.department === department.name;
              const isInactive = !isActive;

              return (
                <div
                  key={user.id}
                  className={`p-3 border rounded-lg flex items-center gap-3 transition-all ${isInactive
                    ? "bg-error/5 border-error/20 opacity-75"
                    : isAlreadyInThisDept
                      ? "bg-neutral-50 border-neutral-100 opacity-60 cursor-not-allowed"
                      : selectedUsers.includes(user.id)
                        ? "bg-primary-50 border-primary shadow-sm"
                        : "bg-white border-neutral-200 cursor-pointer hover:border-primary"
                    }`}
                >
                  {!isInactive && !isAlreadyInThisDept && (
                    <div
                      onClick={() => handleToggleUser(user.id, isActive)}
                      className={`w-4 h-4 rounded border flex items-center justify-center transition-colors cursor-pointer ${selectedUsers.includes(user.id)
                        ? "bg-primary border-primary"
                        : "border-neutral-300"
                        }`}
                    >
                      {selectedUsers.includes(user.id) && (
                        <i className="fas fa-check text-[10px] text-white"></i>
                      )}
                    </div>
                  )}
                  {isInactive && (
                    <div className="w-4 h-4 rounded border bg-error/20 border-error/30 flex items-center justify-center">
                      <i className="fas fa-times text-[8px] text-error"></i>
                    </div>
                  )}
                  {isAlreadyInThisDept && !isInactive && (
                    <div className="w-4 h-4 rounded border bg-neutral-200 border-neutral-300 flex items-center justify-center">
                      <i className="fas fa-link text-[8px] text-neutral-500"></i>
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start">
                      <p className="font-semibold text-neutral-800 truncate">{user.name}</p>
                      <span className="text-[10px] bg-neutral-100 text-neutral-500 px-1.5 py-0.5 rounded uppercase font-bold tracking-wider">{user.role}</span>
                    </div>
                    <p className="text-xs text-neutral-500 truncate">{user.email}</p>
                    <div className="flex gap-2 mt-1 flex-wrap">
                      {isInactive ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-error bg-error/10 px-1.5 py-0.5 rounded font-medium">
                            <i className="fas fa-ban mr-1"></i>Inactive
                          </span>
                          <button
                            onClick={() => handleActivateUser(user.id)}
                            disabled={activatingId === user.id}
                            className="text-[10px] text-primary hover:underline disabled:opacity-50"
                          >
                            {activatingId === user.id ? (
                              <><i className="fas fa-spinner fa-spin mr-1"></i>Activating...</>
                            ) : (
                              <><i className="fas fa-check mr-1"></i>Activate</>
                            )}
                          </button>
                        </div>
                      ) : (
                        <>
                          {user.profile_type && (
                            <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded italic">
                              {user.profile_type}
                            </span>
                          )}
                          {isAlreadyInThisDept && (
                            <span className="text-[10px] text-success bg-success/10 px-1.5 py-0.5 rounded font-bold">
                              <i className="fas fa-link mr-1"></i>Current Member
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-neutral-50 border-t flex justify-between items-center shrink-0">
          <div className="text-sm font-medium text-neutral-600">
            {selectedUsers.length} selected
          </div>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-neutral-600 hover:bg-neutral-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleAddMembers}
              disabled={selectedUsers.length === 0 || submitting}
              className="px-6 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-all shadow-md disabled:opacity-50 disabled:bg-neutral-400 disabled:shadow-none"
            >
              {submitting ? (
                <span className="flex items-center">
                  <i className="fas fa-spinner fa-spin mr-2"></i> Adding...
                </span>
              ) : (
                "Add Selected Members"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================
// MODAL: EDIT DEPARTMENT
// ============================================
function EditDepartmentModal({
  department,
  onClose,
  onUpdate,
}: {
  department: Department;
  onClose: () => void;
  onUpdate: (id: string, data: {
    name: string;
    description: string;
    department_type: DepartmentType;
    capacity: number;
  }) => Promise<void>;
}) {
  const [formData, setFormData] = useState({
    name: department.name,
    description: department.description || "",
    department_type: department.department_type as DepartmentType,
    capacity: department.capacity || 10,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdate(department.id, formData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm bg-black/40"
        onClick={onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-neutral-200"
      >
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold">Edit Department</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-600"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="space-y-4">
          {/* Name */}
          <div>
            <label className="text-sm font-medium">Department Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full px-3 py-2 border rounded-md"
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-sm font-medium">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="w-full px-3 py-2 border rounded-md"
              rows={3}
            />
          </div>

          {/* Type */}
          <div>
            <label className="text-sm font-medium">Department Type</label>
            <select
              value={formData.department_type}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  department_type: e.target.value as DepartmentType,
                })
              }
              className="w-full px-3 py-2 border rounded-md"
            >
              <option value="calling">Calling</option>
              <option value="non_calling">Non Calling</option>
            </select>
          </div>

          {/* Capacity */}
          <div>
            <label className="text-sm font-medium">Capacity</label>
            <input
              type="number"
              value={formData.capacity}
              onChange={(e) =>
                setFormData({ ...formData, capacity: parseInt(e.target.value) })
              }
              className="w-full px-3 py-2 border rounded-md"
              required
              min={1}
            />
          </div>
        </div>

        <div className="flex gap-3 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2 border rounded-md hover:bg-neutral-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 px-4 py-2 bg-primary text-white rounded-md hover:bg-primary-600"
          >
            Update
          </button>
        </div>
      </form>
    </div>
  );
}

// view members modal
function ViewMembersModal({
  department,
  onClose,
}: {
  department: Department;
  onClose: () => void;
}) {
  const [members, setMembers] = useState<CrmUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const activeMembers = members.filter(m => m.status === 'active');
  const inactiveMembers = members.filter(m => m.status !== 'active');

  useEffect(() => {
    const fetchMembers = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from("users")
          .select("*")
          .eq("department", department.name)
          .order("name");

        if (error) throw error;
        // Map raw user data to CrmUserProfile format
        const mappedMembers = (data || []).map(mapToCrmUserProfile).filter((u: CrmUserProfile | null): u is CrmUserProfile => u !== null);
        setMembers(mappedMembers);
      } catch (err) {
        console.error("Error fetching members:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchMembers();
  }, [department]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm bg-black/40"
        onClick={onClose}
      />

      <div className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[80vh] overflow-hidden border border-neutral-200">
        {/* Header */}
        <div className="bg-primary px-6 py-4 text-white flex justify-between items-center shrink-0">
          <div>
            <h2 className="text-xl font-bold">{department.name} Members</h2>
            <p className="text-xs opacity-90">Total: {members.length} members ({activeMembers.length} active, {inactiveMembers.length} inactive)</p>
          </div>
          <button onClick={onClose} className="hover:bg-white/20 p-2 rounded-full transition-colors">
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-20">
              <Loader embedded label="Loading members..." />
            </div>
          ) : members.length === 0 ? (
            <div className="text-center py-12">
              <i className="fas fa-users-slash text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No members found in this department</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {members.map(member => (
                <div
                  key={member.id}
                  onClick={() => {
                    onClose();
                    navigate(`/hrms/employees/${member.id}`);
                  }}
                  className={`p-4 border rounded-lg flex items-center gap-4 cursor-pointer hover:shadow-sm transition-all group ${member.status === 'active' ? 'bg-neutral-50 border-neutral-100 hover:bg-neutral-100' : 'bg-error/5 border-error/20 hover:bg-error/10'}`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${member.status === 'active' ? 'bg-primary group-hover:bg-primary/80' : 'bg-error group-hover:bg-error/80'}`}>
                    {member.name?.[0]?.toUpperCase() || 'U'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`font-semibold truncate group-hover:text-primary transition-colors ${member.status === 'active' ? 'text-neutral-900' : 'text-error'}`}>{member.name}</p>
                      {member.status !== 'active' && (
                        <span className="px-1.5 py-0.5 bg-error/10 text-error text-[10px] rounded font-medium">
                          <i className="fas fa-ban mr-1"></i>Inactive
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-neutral-500 truncate">{member.email}</p>
                  </div>
                  <div className="text-right">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider mb-1 ${member.status === 'active' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                      {member.status === 'active' ? 'Active' : member.status}
                    </span>
                    <p className="text-[10px] text-neutral-500 uppercase font-bold tracking-wider">
                      {member.role === 'other' ? (member.profile_type || 'Other') : member.role}
                    </p>
                    {member.profile_type && (
                      <p className="text-[10px] text-primary italic font-medium">{member.profile_type}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-neutral-50 border-t flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-neutral-200 text-neutral-700 rounded-lg hover:bg-neutral-300 transition-colors font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
