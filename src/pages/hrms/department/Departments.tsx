import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";
import Loader from "../../../components/Loader";

type DepartmentType = "calling" | "non_calling";

export default function Departments() {
  const [departments, setDepartments] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  // =========================
  // FETCH DATA
  // =========================
  const fetchDepartments = async () => {
    const { data, error } = await supabase
      .from("departments")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setDepartments(data);
    }
    setLoading(false);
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
    alert("Department created successfully");

    setShowAddModal(false);

    // refresh list
    fetchDepartments();

  } catch (err: any) {
    console.error(err);
    alert(err.message);
  }
};

  // =========================
  // DELETE
  // =========================
  const handleDelete = async (id) => {
    await supabase.from("departments").delete().eq("id", id);
    fetchDepartments();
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
                    <div className="flex justify-between mb-4">
                      <div>
                        <h3 className="font-semibold text-neutral-800">
                          {dept.name}
                        </h3>
                        <p className="text-sm text-neutral-500">
                          {dept.description}
                        </p>
                      </div>

                      <span
                        className={`px-2 py-1 text-xs rounded-full ${
                          dept.is_active
                            ? "bg-success-light text-success"
                            : "bg-error-light text-error"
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
                      <button className="flex-1 px-3 py-2 text-xs bg-primary-100 text-primary rounded">
                        <i className="fas fa-eye mr-1"></i> View
                      </button>

                      <button
                        onClick={() => handleDelete(dept.id)}
                        className="px-3 py-2 text-error hover:bg-error-light rounded"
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
            <select
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full px-3 py-2 border rounded-md"
              required
            >
              <option value="">Select Department</option>
              <option value="Sales">Sales</option>
              <option value="HR">HR</option>
              <option value="IT">IT</option>
              <option value="Marketing">Marketing</option>
              <option value="Operations">Operations</option>
              <option value="Customer Support">Customer Support</option>
              <option value="Finance">Finance</option>
            </select>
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
