import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../../lib/supabase";
import Loader from "../../../components/Loader";
import Swal from "sweetalert2";
import type { CrmUserProfile, CrmRole } from "../../../types/user";

export interface Department {
  id: string;
  name: string;
  description: string;
  department_type: "calling" | "non_calling";
  capacity: number;
  current_strength: number;
  is_active: boolean;
  created_at: string;
}

type DepartmentType = "calling" | "non_calling";

export default function Departments() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [showViewMembersModal, setShowViewMembersModal] = useState(false);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);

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
      const { error } = await supabase.from("departments").update(
        {
          name: data.name,
          description: data.description,
          department_type: data.department_type,
          capacity: data.capacity,
        }
      ).eq("id", id);

      if (error) throw error;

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
      const { data: depts, error: deptsError } = await supabase
        .from("departments")
        .select("*")
        .order("created_at", { ascending: false });

      if (deptsError) throw deptsError;

      // Fetch all active users with department assignments to calculate real-time strength
      const { data: users, error: usersError } = await supabase
        .from("users")
        .select("department");

      if (usersError) throw usersError;

      // Group counts by department
      const counts: Record<string, number> = {};
      users.forEach(u => {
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
      const { error } = await supabase.from("departments").insert([
        {
          name: data.name,
          description: data.description,
          department_type: data.department_type,
          capacity: data.capacity,
          current_strength: 0,
          is_active: true,
        },
      ]);

      if (error) throw error;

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
      const { error } = await supabase.from("departments").delete().eq("id", id);
      if (error) {
        Swal.fire("Error", "Could not delete department", "error");
      } else {
        await Swal.fire("Deleted!", "Department has been deleted.", "success");
        fetchDepartments();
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
            <div className="flex items-center mb-4">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-sitemap text-white text-xl"></i>
              </div>

              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                  Department Management
                </h1>
                <p className="text-neutral-600 text-lg">
                  Manage departments, members & capacity
                </p>
              </div>

              {/* SEARCH */}
              <div className="flex items-center justify-end w-full ml-10 gap-4">
                <h2 className="text-lg font-semibold text-neutral-800">
                  Departments ({departments.length})
                </h2>

                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search departments..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                <button
                  onClick={() => setShowAddModal(true)}
                  className="px-4 py-2 bg-success text-white rounded-md hover:bg-success-dark"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Department
                </button>
              </div>
            </div>
          </div>

          {/* ================= STATS ================= */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
            <StatCard
              title="Total Departments"
              value={departments.length.toString()}
              icon="fas fa-building"
            />
            <StatCard
              title="Active Departments"
              value={departments.filter((d) => d.is_active).length.toString()}
              icon="fas fa-check-circle"
            />
            <StatCard
              title="Total Members"
              value={totalMembers.toString()}
              icon="fas fa-users"
            />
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

//stat card modal
function StatCard({
  title,
  value,
  icon,
  isDate = false,
}: {
  title: string;
  value: string;
  icon: string;
  isDate?: boolean;
}) {
  return (
    <div className="bg-white p-6 rounded-lg shadow-lg border cursor-pointer hover:shadow-xl transition-shadow duration-200">
      <div className="flex items-center">
        <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
          <i className={`${icon} text-xl text-primary`}></i>
        </div>
        <div>
          <p className="text-sm font-medium text-neutral-600">{title}</p>
          <p
            className={`${isDate ? "text-sm font-medium text-neutral-700" : "text-2xl font-bold text-neutral-900"}`}
          >
            {value}
          </p>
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

  // Filters
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [profileTypeFilter, setProfileTypeFilter] = useState<string>("");
  const [availableProfileTypes, setAvailableProfileTypes] = useState<string[]>([]);

  const fetchEligibleUsers = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch all active users to show "full crm member" list
      let query = supabase
        .from("users")
        .select("*")
        .eq("status", "active");

      if (roleFilter) {

        query = query.eq("role", roleFilter as CrmRole);
      }
      if (profileTypeFilter) {
        query = query.eq("profile_type", profileTypeFilter);
      }

      const { data, error } = await query.order("name");

      if (error) throw error;
      setUsers((data as CrmUserProfile[]) || []);

      // If we don't have available profile types yet, fetch all for filter
      if (availableProfileTypes.length === 0) {
        const { data: allTypes } = await supabase
          .from("users")
          .select("profile_type")
          .not("profile_type", "is", null);

        if (allTypes) {
          const uniqueTypes = Array.from(new Set(allTypes.map(u => u.profile_type).filter(Boolean))) as string[];
          setAvailableProfileTypes(uniqueTypes);
        }
      }
    } catch (err: unknown) {
      console.error("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  }, [roleFilter, profileTypeFilter, availableProfileTypes.length]);

  useEffect(() => {
    fetchEligibleUsers();
  }, [fetchEligibleUsers]);

  const handleToggleUser = (userId: string) => {
    setSelectedUsers(prev =>
      prev.includes(userId)
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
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
          {availableProfileTypes.length > 0 && (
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
          )}
        </div>

        {/* User List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-10">
              <i className="fas fa-users-slash text-neutral-300 text-3xl mb-3"></i>
              <p className="text-neutral-500 italic">No eligible members found matching filters</p>
            </div>
          ) : (
            users.map(user => {
              const isAlreadyInThisDept = user.department === department.name;
              return (
                <div
                  key={user.id}
                  onClick={() => !isAlreadyInThisDept && handleToggleUser(user.id)}
                  className={`p-3 border rounded-lg flex items-center gap-3 transition-all ${isAlreadyInThisDept
                    ? "bg-neutral-50 border-neutral-100 opacity-60 cursor-not-allowed"
                    : selectedUsers.includes(user.id)
                      ? "bg-primary-50 border-primary shadow-sm cursor-pointer"
                      : "bg-white border-neutral-200 cursor-pointer hover:border-primary"
                    }`}
                >
                  <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isAlreadyInThisDept
                    ? "bg-neutral-200 border-neutral-300"
                    : selectedUsers.includes(user.id)
                      ? "bg-primary border-primary"
                      : "border-neutral-300"
                    }`}>
                    {isAlreadyInThisDept ? (
                      <i className="fas fa-link text-[8px] text-neutral-500"></i>
                    ) : selectedUsers.includes(user.id) ? (
                      <i className="fas fa-check text-[10px] text-white"></i>
                    ) : null}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start">
                      <p className="font-semibold text-neutral-800 truncate">{user.name}</p>
                      <span className="text-[10px] bg-neutral-100 text-neutral-500 px-1.5 py-0.5 rounded uppercase font-bold tracking-wider">{user.role}</span>
                    </div>
                    <p className="text-xs text-neutral-500 truncate">{user.email}</p>
                    <div className="flex gap-2 mt-1">
                      {user.profile_type && (
                        <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded italic">
                          {user.profile_type}
                        </span>
                      )}
                      {isAlreadyInThisDept ? (
                        <span className="text-[10px] text-success bg-success/10 px-1.5 py-0.5 rounded font-bold">
                          Current Member
                        </span>
                      ) : user.department && (
                        <span className="text-[10px] text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded">
                          Dept: {user.department}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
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

  const activeMembers = members.filter(m => !m.status || m.status === 'active');
  const inactiveCount = members.length - activeMembers.length;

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
        setMembers((data as CrmUserProfile[]) || []);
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
            <p className="text-xs opacity-90">Total active members in this department</p>
          </div>
          <button onClick={onClose} className="hover:bg-white/20 p-2 rounded-full transition-colors">
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Warning Badge for Inactive members */}
        {inactiveCount > 0 && (
          <div className="bg-amber-50 text-amber-700 px-6 py-3 border-b border-amber-100 flex items-center text-sm font-medium shrink-0">
            <i className="fas fa-info-circle mr-2 text-amber-500"></i>
            This department currently has {inactiveCount} inactive/deleted member{inactiveCount !== 1 ? 's' : ''} not shown below.
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : activeMembers.length === 0 ? (
            <div className="text-center py-12">
              <i className="fas fa-users-slash text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No active members found in this department</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {activeMembers.map(member => (
                <div
                  key={member.id}
                  onClick={() => {
                    onClose();
                    navigate(`/hrms/employees/${member.id}`);
                  }}
                  className="p-4 border border-neutral-100 rounded-lg bg-neutral-50 flex items-center gap-4 cursor-pointer hover:bg-neutral-100 hover:shadow-sm transition-all group"
                >
                  <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center text-primary font-bold group-hover:bg-primary/20 transition-colors">
                    {member.name?.[0]?.toUpperCase() || 'U'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-neutral-900 truncate group-hover:text-primary transition-colors">{member.name}</p>
                    <p className="text-sm text-neutral-500 truncate">{member.email}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-2 py-0.5 bg-neutral-200 text-neutral-600 rounded text-[10px] uppercase font-bold tracking-wider mb-1">
                      {member.role === 'other' ? (member.profile_type || 'Other') : member.role}
                    </span>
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
