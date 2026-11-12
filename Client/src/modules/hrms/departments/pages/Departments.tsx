import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { UserService } from "@shared/api/userService";
import { DepartmentService, type Department } from "@hrms/departments/api/departmentService";
import Loader from "@shared/components/Loader";
import Swal from "sweetalert2";
import type { CrmUserProfile } from "@shared/types/user";
import { mapToCrmUserProfile } from "@shared/types/user";
import { StatCard } from "@shared/components/StatCards";
import { supabase } from "@core/supabase/client";
import { useProfile } from "@shared/hooks/useProfile";

type DepartmentType = "calling" | "non_calling";
type UserRoleFilter = "administrator" | "organization" | "manager" | "hr" | "agent" | "other";
type StatVariant = React.ComponentProps<typeof StatCard>["variant"];

type DepartmentFormValues = {
  name: string;
  description: string;
  department_type: DepartmentType;
  capacity: number;
};

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

const DEFAULT_CARD_ORDER = ["total", "members"];

const DEPT_STAT_CARDS: Record<string, { title: string; icon: string; variant: StatVariant }> = {
  total: { title: "Total Departments", icon: "fas fa-building", variant: "primary" },
  members: { title: "Total Members", icon: "fas fa-users", variant: "info" },
};

const TYPE_LABEL: Record<DepartmentType, string> = {
  calling: "Calling",
  non_calling: "Non Calling",
};

const inputClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50";

/* ============================================================================
 * Hook: draggable stat card order (persisted per role)
 * ========================================================================== */

function useStatCardOrder(storagePrefix: string, role?: string) {
  const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_CARD_ORDER);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!role) return;
    const saved = localStorage.getItem(`${storagePrefix}_${role}`);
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
        console.error("Error loading department metrics card order:", e);
      }
    }
    setCardOrder(DEFAULT_CARD_ORDER);
  }, [role, storagePrefix]);

  const getDragProps = (index: number) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      setDraggedIndex(index);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", index.toString());
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      if (draggedIndex === null || draggedIndex === index) return;
      if (dragOverIndex !== index) setDragOverIndex(index);
    },
    onDragEnd: () => {
      setDraggedIndex(null);
      setDragOverIndex(null);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (draggedIndex === null) return;
      const next = [...cardOrder];
      const [moved] = next.splice(draggedIndex, 1);
      next.splice(index, 0, moved);
      setCardOrder(next);
      if (role) localStorage.setItem(`${storagePrefix}_${role}`, JSON.stringify(next));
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

const MODAL_SIZES = {
  md: "sm:max-w-md",
  lg: "sm:max-w-2xl",
} as const;

/** Bottom sheet on mobile, centered dialog on desktop. */
function ModalShell({
  title,
  subtitle,
  onClose,
  headerClass = "bg-primary",
  size = "md",
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  headerClass?: string;
  size?: keyof typeof MODAL_SIZES;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  // Lock background scroll + close on Escape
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
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-h-[85vh] sm:rounded-xl ${MODAL_SIZES[size]}`}
      >
        <div className={`flex flex-shrink-0 items-start justify-between gap-3 px-4 py-4 text-white sm:px-6 ${headerClass}`}>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold sm:text-xl">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-white/90">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/20 cursor-pointer"
            aria-label="Close"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>

        {footer && (
          <div className="flex-shrink-0 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-6 sm:py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-neutral-500">
        {label}
      </span>
      {children}
    </label>
  );
}

function Badge({
  tone,
  children,
}: {
  tone: "success" | "error" | "primary" | "neutral";
  children: React.ReactNode;
}) {
  const cls = {
    success: "bg-success/10 text-success",
    error: "bg-error/10 text-error",
    primary: "bg-primary/10 text-primary",
    neutral: "bg-neutral-100 text-neutral-600",
  }[tone];
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cls}`}
    >
      {children}
    </span>
  );
}

function EmptyState({ icon, message }: { icon: string; message: string }) {
  return (
    <div className="px-4 py-12 text-center">
      <i className={`fas ${icon} mb-3 text-4xl text-neutral-300`}></i>
      <p className="text-sm text-neutral-500">{message}</p>
    </div>
  );
}

function DepartmentCard({
  dept,
  onView,
  onAddMember,
  onEdit,
  onDelete,
}: {
  dept: Department;
  onView: () => void;
  onAddMember: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const strength = dept.current_strength || 0;
  const capacity = dept.capacity || 0;
  const percent = capacity > 0 ? Math.min(100, Math.round((strength / capacity) * 100)) : 0;
  const isCalling = dept.department_type === "calling";
  const isFull = capacity > 0 && strength >= capacity;

  const actionBtn =
    "inline-flex items-center justify-center rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer";

  return (
    <div className="flex flex-col rounded-xl border border-neutral-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg ${
              isCalling ? "bg-primary/15 text-primary" : "bg-success/15 text-success"
            }`}
          >
            <i className={`fas ${isCalling ? "fa-phone-alt" : "fa-briefcase"}`}></i>
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-neutral-900" title={dept.name}>
              {dept.name}
            </h3>
            <p className="text-xs text-neutral-500">
              {TYPE_LABEL[dept.department_type as DepartmentType] ?? dept.department_type}
            </p>
          </div>
        </div>
        <Badge tone={dept.is_active ? "success" : "error"}>
          {dept.is_active ? "active" : "inactive"}
        </Badge>
      </div>

      {dept.description && (
        <p className="mt-3 line-clamp-2 text-sm text-neutral-600">{dept.description}</p>
      )}

      {/* Capacity */}
      <div className="mt-4 rounded-lg bg-neutral-50 p-3">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-neutral-500">Members / Capacity</span>
          <span className="font-bold text-neutral-900">
            {strength} / {capacity}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
          <div
            className={`h-full rounded-full ${isFull ? "bg-error" : "bg-primary"}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 grid grid-cols-[1fr_1fr_auto_auto] gap-2">
        <button onClick={onView} className={`${actionBtn} bg-primary/10 text-primary hover:bg-primary/20`}>
          <i className="fas fa-eye mr-1.5"></i>View
        </button>
        <button onClick={onAddMember} className={`${actionBtn} bg-success/10 text-success hover:bg-success/20`}>
          <i className="fas fa-user-plus mr-1.5"></i>
          <span className="truncate">Add</span>
        </button>
        <button
          onClick={onEdit}
          className={`${actionBtn} w-11 text-primary hover:bg-primary/10`}
          title="Edit Department"
          aria-label="Edit Department"
        >
          <i className="fas fa-edit"></i>
        </button>
        <button
          onClick={onDelete}
          className={`${actionBtn} w-11 text-error hover:bg-error-light`}
          title="Delete Department"
          aria-label="Delete Department"
        >
          <i className="fas fa-trash"></i>
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * Page
 * ========================================================================== */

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

  const { cardOrder, getDragProps } = useStatCardOrder("hrms_departments_metrics_order", profile?.role);

  /* ----------------------------- Data ----------------------------- */

  const fetchDepartments = useCallback(async () => {
    try {
      const depts = await DepartmentService.listDepartments();

      // Real-time strength = number of users assigned to each department
      const users = await UserService.listUsers();
      const counts: Record<string, number> = {};
      (users || []).forEach((u) => {
        if (u.department) counts[u.department] = (counts[u.department] || 0) + 1;
      });

      const updated = (depts || []).map((dept) => ({
        ...dept,
        current_strength: counts[dept.name] || 0,
      }));
      setDepartments(updated as Department[]);
    } catch (err) {
      console.error("Error fetching departments:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const filteredDepartments = departments.filter((d) =>
    d.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const totalMembers = departments.reduce((acc, d) => acc + (d.current_strength || 0), 0);

  const statValues: Record<string, string> = {
    total: departments.length.toString(),
    members: totalMembers.toString(),
  };

  /* ----------------------------- Handlers ----------------------------- */

  const handleCreateDepartment = async (data: DepartmentFormValues) => {
    try {
      await DepartmentService.createDepartment({ ...data, is_active: true });
      await Swal.fire({
        title: "Success!",
        text: "Department created successfully",
        icon: "success",
        confirmButtonColor: "#10b981",
      });
      setShowAddModal(false);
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

  const handleUpdateDepartment = async (id: string, data: DepartmentFormValues) => {
    try {
      await DepartmentService.updateDepartment(id, data);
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

  const handleDelete = async (id: string) => {
    const result = await Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, delete it!",
    });

    if (!result.isConfirmed) return;

    try {
      await DepartmentService.deleteDepartment(id);
      await Swal.fire("Deleted!", "Department has been deleted.", "success");
      fetchDepartments();
    } catch (_err) {
      Swal.fire("Error", "Could not delete department", "error");
    }
  };

  const openWith = (dept: Department, open: (v: boolean) => void) => {
    setSelectedDept(dept);
    open(true);
  };

  if (loading) return <Loader label="Loading Departments..." fullScreen />;

  return (
    <div className="flex min-h-0 w-full overflow-x-hidden">
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-7xl">
          {/* ================= HEADER ================= */}
          <div className="mb-5 sm:mb-8">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg sm:h-12 sm:w-12">
                  <i className="fas fa-sitemap text-lg text-white sm:text-xl"></i>
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
                    Department Management
                  </h1>
                  <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">
                    Manage departments, members &amp; capacity
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex flex-shrink-0 items-center justify-center rounded-lg bg-primary px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-dark cursor-pointer sm:px-4 lg:hidden"
              >
                <i className="fas fa-plus sm:mr-2"></i>
                <span className="hidden sm:inline">Add Department</span>
              </button>
            </div>

            {/* Search & desktop actions */}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="hidden text-lg font-semibold text-neutral-800 sm:block">
                Departments ({departments.length})
              </h2>

              <div className="flex w-full items-center gap-3 sm:w-auto">
                <div className="relative flex-1 sm:w-72 sm:flex-none">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search departments..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <button
                  onClick={() => setShowAddModal(true)}
                  className="hidden flex-shrink-0 items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-dark cursor-pointer lg:inline-flex"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Department
                </button>
              </div>
            </div>
          </div>

          {/* ================= STATS ================= */}
          <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4">
            {cardOrder.map((key, index) => {
              const card = DEPT_STAT_CARDS[key];
              if (!card) return null;
              return (
                <StatCard
                  key={key}
                  title={card.title}
                  value={statValues[key]}
                  icon={card.icon}
                  variant={card.variant}
                  minimal={true}
                  {...getDragProps(index)}
                />
              );
            })}
          </div>

          {/* ================= LIST ================= */}
          {filteredDepartments.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white shadow-sm">
              <EmptyState icon="fa-building" message="No departments found" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 pb-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              {filteredDepartments.map((dept) => (
                <DepartmentCard
                  key={dept.id}
                  dept={dept}
                  onView={() => openWith(dept, setShowViewMembersModal)}
                  onAddMember={() => openWith(dept, setShowAddMemberModal)}
                  onEdit={() => openWith(dept, setShowEditModal)}
                  onDelete={() => handleDelete(dept.id)}
                />
              ))}
            </div>
          )}

          {/* ================= MODALS ================= */}
          {showAddModal && (
            <DepartmentFormModal
              mode="create"
              onClose={() => setShowAddModal(false)}
              onSubmit={handleCreateDepartment}
            />
          )}

          {showEditModal && selectedDept && (
            <DepartmentFormModal
              mode="edit"
              department={selectedDept}
              onClose={() => setShowEditModal(false)}
              onSubmit={(data) => handleUpdateDepartment(selectedDept.id, data)}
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

/* ============================================================================
 * MODAL: ADD / EDIT DEPARTMENT (one reusable form)
 * ========================================================================== */

function DepartmentFormModal({
  mode,
  department,
  onClose,
  onSubmit,
}: {
  mode: "create" | "edit";
  department?: Department;
  onClose: () => void;
  onSubmit: (data: DepartmentFormValues) => Promise<void>;
}) {
  const isEdit = mode === "edit";

  const [name, setName] = useState(department?.name ?? "");
  const [description, setDescription] = useState(department?.description ?? "");
  const [type, setType] = useState<DepartmentType>(
    (department?.department_type as DepartmentType) ?? "non_calling",
  );
  // Kept as string so the field can be cleared without producing NaN
  const [capacity, setCapacity] = useState(
    isEdit ? String(department?.capacity ?? 10) : "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      setError("Department name is required");
      return;
    }

    const capacityNumber = capacity === "" ? 0 : Number(capacity);
    if (Number.isNaN(capacityNumber) || capacityNumber < (isEdit ? 1 : 0)) {
      setError(isEdit ? "Capacity must be at least 1" : "Capacity cannot be negative");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        department_type: type,
        capacity: capacityNumber,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={isEdit ? "Edit Department" : "Add Department"}
      onClose={onClose}
      headerClass={isEdit ? "bg-primary" : "bg-success"}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="department-form"
            disabled={submitting}
            className={`rounded-lg px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50 cursor-pointer ${
              isEdit ? "bg-primary hover:bg-primary-dark" : "bg-success hover:bg-success-dark"
            }`}
          >
            {submitting
              ? isEdit ? "Updating..." : "Creating..."
              : isEdit ? "Update" : "Create Department"}
          </button>
        </div>
      }
    >
      <form id="department-form" onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-6">
        <FormField label="Department Name">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            placeholder="e.g. Sales, Marketing, IT"
            required
          />
        </FormField>

        <FormField label="Description">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={inputClass}
            rows={3}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Department Type">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as DepartmentType)}
              className={inputClass}
            >
              <option value="calling">Calling</option>
              <option value="non_calling">Non Calling</option>
            </select>
          </FormField>

          <FormField label="Capacity">
            <input
              type="number"
              inputMode="numeric"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className={inputClass}
              min={isEdit ? 1 : 0}
              required={isEdit}
            />
          </FormField>
        </div>

        {error && <p className="text-sm text-error">{error}</p>}
      </form>
    </ModalShell>
  );
}

/* ============================================================================
 * MODAL: ADD MEMBERS
 * ========================================================================== */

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

  const [roleFilter, setRoleFilter] = useState<string>("");
  const [profileTypeFilter, setProfileTypeFilter] = useState<string>("");
  const [availableProfileTypes, setAvailableProfileTypes] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("active");

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from("users").select("*");

      if (roleFilter) query = query.eq("role", roleFilter as UserRoleFilter);
      if (profileTypeFilter) query = query.eq("profile_type", profileTypeFilter);
      if (statusFilter === "active") query = query.eq("status", "active");
      else if (statusFilter === "inactive") query = query.neq("status", "active");

      const { data, error } = await query.order("name");
      if (error) throw error;

      const mapped = (data || [])
        .map(mapToCrmUserProfile)
        .filter((u: CrmUserProfile | null): u is CrmUserProfile => u !== null);
      setUsers(mapped);

      if (availableProfileTypes.length === 0) {
        const { data: allTypes } = await supabase
          .from("users")
          .select("profile_type")
          .not("profile_type", "is", null);

        if (allTypes) {
          const unique = Array.from(
            new Set(
              allTypes
                .map((u: { profile_type: string | null }) => u.profile_type)
                .filter(Boolean),
            ),
          ) as string[];
          setAvailableProfileTypes(unique);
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

  const handleToggleUser = (userId: string) => {
    setSelectedUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleActivateUser = async (userId: string) => {
    setActivatingId(userId);
    try {
      const { error } = await supabase.from("users").update({ status: "active" }).eq("id", userId);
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
      const { error: userError } = await supabase
        .from("users")
        .update({ department: department.name })
        .in("id", selectedUsers);
      if (userError) throw userError;

      const { error: deptError } = await supabase
        .from("departments")
        .update({ current_strength: (department.current_strength || 0) + selectedUsers.length })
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

  const selectClass =
    "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <ModalShell
      title={`Add Members to ${department.name}`}
      subtitle="Select employees to assign to this department"
      onClose={onClose}
      headerClass="bg-success"
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-neutral-600">{selectedUsers.length} selected</span>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded-lg px-3 py-2.5 text-sm text-neutral-600 hover:bg-neutral-200 cursor-pointer sm:px-4"
            >
              Cancel
            </button>
            <button
              onClick={handleAddMembers}
              disabled={selectedUsers.length === 0 || submitting}
              className="rounded-lg bg-success px-4 py-2.5 text-sm font-medium text-white shadow-md transition-all hover:bg-success-dark disabled:cursor-not-allowed disabled:bg-neutral-400 disabled:shadow-none cursor-pointer sm:px-6"
            >
              {submitting ? (
                <span className="flex items-center">
                  <i className="fas fa-spinner fa-spin mr-2"></i>Adding...
                </span>
              ) : (
                <>
                  <span className="sm:hidden">Add Selected</span>
                  <span className="hidden sm:inline">Add Selected Members</span>
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 border-b bg-neutral-50 p-4 sm:grid-cols-3">
        <FormField label="Role">
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className={selectClass}>
            <option value="">All Roles</option>
            <option value="administrator">Administrator</option>
            <option value="organization">Organization</option>
            <option value="manager">Manager</option>
            <option value="hr">HR</option>
            <option value="agent">Agent</option>
            <option value="other">Other</option>
          </select>
        </FormField>
        <FormField label="Designation">
          <select
            value={profileTypeFilter}
            onChange={(e) => setProfileTypeFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">All Designations</option>
            {availableProfileTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Status">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
            className={selectClass}
          >
            <option value="all">All Users</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </FormField>
      </div>

      {/* Users */}
      <div className="space-y-2 p-3 sm:p-4">
        {loading ? (
          <div className="py-16">
            <Loader embedded label="Loading members..." />
          </div>
        ) : users.length === 0 ? (
          <EmptyState icon="fa-users-slash" message="No eligible members found matching filters" />
        ) : (
          users.map((user) => {
            const isActive = (user as unknown as { status?: string }).status === "active";
            const isInactive = !isActive;
            const isCurrent = user.department === department.name;
            const isSelected = selectedUsers.includes(user.id);
            const selectable = !isInactive && !isCurrent;

            return (
              <div
                key={user.id}
                onClick={selectable ? () => handleToggleUser(user.id) : undefined}
                className={`flex items-start gap-3 rounded-lg border p-3 transition-all ${
                  isInactive
                    ? "border-error/20 bg-error/5 opacity-80"
                    : isCurrent
                      ? "cursor-not-allowed border-neutral-100 bg-neutral-50 opacity-60"
                      : isSelected
                        ? "cursor-pointer border-primary bg-primary-50 shadow-sm"
                        : "cursor-pointer border-neutral-200 bg-white hover:border-primary"
                }`}
              >
                {/* Marker */}
                <div className="mt-0.5 flex-shrink-0">
                  {selectable ? (
                    <div
                      className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                        isSelected ? "border-primary bg-primary" : "border-neutral-300 bg-white"
                      }`}
                    >
                      {isSelected && <i className="fas fa-check text-[10px] text-white"></i>}
                    </div>
                  ) : isInactive ? (
                    <div className="flex h-5 w-5 items-center justify-center rounded border border-error/30 bg-error/20">
                      <i className="fas fa-times text-[9px] text-error"></i>
                    </div>
                  ) : (
                    <div className="flex h-5 w-5 items-center justify-center rounded border border-neutral-300 bg-neutral-200">
                      <i className="fas fa-link text-[9px] text-neutral-500"></i>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-neutral-800">{user.name}</p>
                    <Badge tone="neutral">{user.role}</Badge>
                  </div>
                  <p className="truncate text-xs text-neutral-500">{user.email}</p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {isInactive ? (
                      <>
                        <span className="rounded bg-error/10 px-1.5 py-0.5 text-[10px] font-medium text-error">
                          <i className="fas fa-ban mr-1"></i>Inactive
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActivateUser(user.id);
                          }}
                          disabled={activatingId === user.id}
                          className="text-xs font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {activatingId === user.id ? (
                            <><i className="fas fa-spinner fa-spin mr-1"></i>Activating...</>
                          ) : (
                            <><i className="fas fa-check mr-1"></i>Activate</>
                          )}
                        </button>
                      </>
                    ) : (
                      <>
                        {user.profile_type && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] italic text-primary">
                            {user.profile_type}
                          </span>
                        )}
                        {isCurrent && (
                          <span className="rounded bg-success/10 px-1.5 py-0.5 text-[10px] font-bold text-success">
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
    </ModalShell>
  );
}

/* ============================================================================
 * MODAL: VIEW MEMBERS
 * ========================================================================== */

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

  const activeCount = members.filter((m) => m.status === "active").length;
  const inactiveCount = members.length - activeCount;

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

        const mapped = (data || [])
          .map(mapToCrmUserProfile)
          .filter((u: CrmUserProfile | null): u is CrmUserProfile => u !== null);
        setMembers(mapped);
      } catch (err) {
        console.error("Error fetching members:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchMembers();
  }, [department]);

  return (
    <ModalShell
      title={`${department.name} Members`}
      subtitle={`Total: ${members.length} (${activeCount} active, ${inactiveCount} inactive)`}
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="w-full rounded-lg bg-neutral-200 px-6 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-300 cursor-pointer sm:w-auto"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="p-3 sm:p-6">
        {loading ? (
          <div className="py-16">
            <Loader embedded label="Loading members..." />
          </div>
        ) : members.length === 0 ? (
          <EmptyState icon="fa-users-slash" message="No members found in this department" />
        ) : (
          <div className="space-y-2 sm:space-y-3">
            {members.map((member) => {
              const isActive = member.status === "active";
              return (
                <div
                  key={member.id}
                  onClick={() => {
                    onClose();
                    navigate(`/hrms/employees/${member.id}`);
                  }}
                  className={`group flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-all hover:shadow-sm sm:p-4 ${
                    isActive
                      ? "border-neutral-100 bg-neutral-50 hover:bg-neutral-100"
                      : "border-error/20 bg-error/5 hover:bg-error/10"
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full font-bold text-white ${
                      isActive ? "bg-primary" : "bg-error"
                    }`}
                  >
                    {member.name?.[0]?.toUpperCase() || "U"}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-sm font-semibold transition-colors group-hover:text-primary ${
                        isActive ? "text-neutral-900" : "text-error"
                      }`}
                    >
                      {member.name}
                    </p>
                    <p className="truncate text-xs text-neutral-500">{member.email}</p>
                    {/* Role line sits under the email on mobile to save horizontal space */}
                    <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-wider text-neutral-500 sm:hidden">
                      {member.role === "other" ? member.profile_type || "Other" : member.role}
                    </p>
                  </div>

                  <div className="flex flex-shrink-0 flex-col items-end gap-1">
                    <Badge tone={isActive ? "success" : "error"}>
                      {isActive ? "Active" : member.status}
                    </Badge>
                    <p className="hidden text-[10px] font-bold uppercase tracking-wider text-neutral-500 sm:block">
                      {member.role === "other" ? member.profile_type || "Other" : member.role}
                    </p>
                    {member.profile_type && member.role !== "other" && (
                      <p className="hidden text-[10px] font-medium italic text-primary sm:block">
                        {member.profile_type}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
}