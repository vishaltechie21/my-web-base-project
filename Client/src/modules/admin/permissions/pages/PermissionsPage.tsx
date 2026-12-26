import { useState, useEffect, useRef, useCallback } from "react";
import { useProfile } from "@shared/hooks/useProfile";
import {
  HRMS_PERMISSIONS,
  PERMISSION_DESCRIPTIONS,
} from "@shared/utils/permissions";
import type { OrganizationPermission } from "@shared/types/user";
import type { CrmRole, CrmUserProfile } from "@shared/types/user";
import Loader from "@shared/components/Loader";
import HierarchyVisibilityGrantsPanel from "@admin/organizations/components/HierarchyVisibilityGrantsPanel";
import Swal from "sweetalert2";
import { usePermissions } from "@core/auth/permissions-context";
import { useAuthorizationAccess, useAuthorization } from "@core/auth/authorization-context";
import { readStoredSessionRaw } from "@core/http/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

const ROLE_OPTIONS: { value: CrmRole; label: string }[] = [
  { value: "organization", label: "Organization" },
  { value: "manager", label: "Manager" },
  { value: "agent", label: "Agent" },
  { value: "hr", label: "HR" },
  { value: "other", label: "Other" },
];

const getAuthToken = () => {
  const session = readStoredSessionRaw();
  if (!session) return null;
  try {
    const parsed = JSON.parse(session);
    return parsed.token || null;
  } catch (_e) {
    return null;
  }
};

export default function PermissionsPage() {
  const { data: profile, loading: profileLoading } = useProfile();
  const { refreshPermissions } = usePermissions();
  const { bundle, isAuthEnforced } = useAuthorizationAccess();
  const { refreshAuthorization } = useAuthorization();
  const [rolePermissions, setRolePermissions] = useState<
    OrganizationPermission[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [selectedRole, setSelectedRole] = useState<CrmRole>("other");
  const [otherUsers, setOtherUsers] = useState<CrmUserProfile[]>([]);
  const [selectedUser, setSelectedUser] = useState<CrmUserProfile | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [searchTimeout, setSearchTimeout] = useState<ReturnType<
    typeof setTimeout
  > | null>(null);
  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >({
    leads: true,
    tasks: true,
    calls: true,
    deals: true
  });

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const [expandedStatus, setExpandedStatus] = useState<Record<string, boolean>>({});
  const toggleStatusExpand = (statusKey: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedStatus((prev) => ({ ...prev, [statusKey]: !prev[statusKey] }));
  };

  const userDropdownRef = useRef<HTMLDivElement>(null);

  // Handle click outside to close user dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        userDropdownRef.current &&
        !userDropdownRef.current.contains(event.target as Node)
      ) {
        setShowUserDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const userRole = profile?.role;

  useEffect(() => {
    if (
      userRole === "other" ||
      userRole === "manager" ||
      userRole === "agent"
    ) {
      setSelectedRole(userRole);
    }
  }, [userRole]);



  const fetchOtherUsers = useCallback(async (search?: string) => {
    setLoadingUsers(true);
    try {
      // NOTE: We MUST use the backend API here. Using `supabase.from('users')` natively
      // gets blocked by Supabase Row Level Security (RLS) because the frontend uses the 'anon' key.
      const token = getAuthToken();
      let url = `${API_BASE}/api/users?role=${selectedRole}`;
      if (search && search.length > 0) {
        url += `&search=${encodeURIComponent(search)}`;
      }
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setOtherUsers(data.data || []);
      }
    } catch (_err) {
      console.error("Failed to fetch other users:", _err);
    } finally {
      setLoadingUsers(false);
    }
  }, [selectedRole]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setSelectedUser(null);
    if (searchTimeout) {
      clearTimeout(searchTimeout);
    }
    if (value.length > 0) {
      const timeout = setTimeout(() => {
        fetchOtherUsers(value);
      }, 300);
      setSearchTimeout(timeout);
    } else {
      fetchOtherUsers();
    }
  };

  const fetchPermissions = useCallback(async (role: CrmRole, userId?: string) => {
    setLoading(true);
    try {
      const token = getAuthToken();
      let url = `${API_BASE}/api/users/permissions/${role}`;
      if (userId) {
        url += `?userId=${userId}`;
      }
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        let perms = data.data.permissions || [];
        
        if (role === "manager") {
          const modulePerms = [
            "module_access_leads",
            "module_access_deals",
            "module_access_calls",
            "module_access_tasks",
            "module_access_inventory",
            "module_access_team"
          ] as const;
          
          const hasAnyModulePerm = modulePerms.some(p => perms.includes(p as OrganizationPermission));
          if (!hasAnyModulePerm) {
            perms = [...perms, ...modulePerms];
          }
        }
        
        setRolePermissions(perms);
      }
    } catch (_err) {
      console.error("Failed to fetch permissions:", _err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPermissions(selectedRole, selectedUser?.id);
  }, [selectedRole, selectedUser, fetchPermissions]);

  useEffect(() => {
    fetchOtherUsers();
  }, [selectedRole, fetchOtherUsers]);

  const togglePermission = (permission: OrganizationPermission) => {
    setRolePermissions((prev) => {
      // Logic for mutually exclusive Full vs Read-Only for CRM
      if (permission === "access_leads") {
        if (prev.includes("access_leads")) {
          return prev.filter((p) => p !== "access_leads");
        } else {
          // If turning on Full, turn off Read-Only
          return [
            ...prev.filter((p) => p !== "access_leads_readonly"),
            "access_leads",
          ];
        }
      }
      if (permission === "access_leads_readonly") {
        if (prev.includes("access_leads_readonly")) {
          return prev.filter((p) => p !== "access_leads_readonly");
        } else {
          // If turning on Read-Only, turn off Full
          return [
            ...prev.filter((p) => p !== "access_leads"),
            "access_leads_readonly",
          ];
        }
      }

      if (permission === "access_lead_profile") {
        const hasLeadsAccess =
          prev.includes("access_leads") ||
          prev.includes("access_leads_readonly");
        if (!hasLeadsAccess) return prev; // Cannot enable if leads access is off
      }

      if (permission === "can_add_projects" || permission === "can_edit_projects") {
        if (!prev.includes("access_units_grid_view")) return prev;
      }

      const next = prev.includes(permission)
        ? prev.filter((p) => p !== permission)
        : [...prev, permission];

      // Auto-disable profile access if both leads access are gone
      if (
        !next.includes("access_leads") &&
        !next.includes("access_leads_readonly")
      ) {
        return next.filter((p) => p !== "access_lead_profile");
      }

      if (!next.includes("access_units_grid_view")) {
        return next.filter((p) => p !== "can_add_projects" && p !== "can_edit_projects");
      }

      return next;
    });
  };

  const savePermissions = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const token = getAuthToken();
      let url = `${API_BASE}/api/users/permissions/${selectedRole}`;
      if (selectedUser) {
        url += `?userId=${selectedUser.id}`;
      }
      const res = await fetch(url, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ permissions: rolePermissions }),
      });
      const data = await res.json();
      if (data.success) {
        await refreshPermissions();
        await refreshAuthorization();
        window.dispatchEvent(new Event('sessionUpdated'));

        Swal.fire({
          title: "Success!",
          text: "Permissions updated successfully",
          icon: "success",
          timer: 2000,
          showConfirmButton: false,
        });
      } else {
        Swal.fire({
          title: "Error!",
          text: data.error || "Failed to update permissions",
          icon: "error",
        });
      }
    } catch (_err) {
      Swal.fire({
        title: "Error!",
        text: "Failed to save permissions",
        icon: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const canManageRole = (role: CrmRole) => {
    if (profile?.role === "administrator" || profile?.role === "organization")
      return true;
    if (profile?.role === "other" && role === "other") return true;
    return false;
  };

  const canManageVisibilityGrants =
    profile?.role === "administrator" || profile?.role === "organization";

  const filteredUsers = otherUsers.filter(
    (user) =>
      user.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  if (loading || profileLoading) {
    return <Loader />;
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <div className="flex items-center mb-2">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-shield-alt text-white text-xl"></i>
          </div>
          <div className="flex-1">
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">
              Role Permissions
            </h1>
            <p className="text-neutral-600 text-lg">
              Manage CRM and HRMS permissions for each role
            </p>
            {bundle && (
              <p className="text-sm text-neutral-500 mt-2">
                Auth mode: <span className="font-medium">{bundle.auth_mode}</span>
                {bundle.designation_id && (
                  <>
                    {" "}
                    · Designation linked
                  </>
                )}
                {isAuthEnforced && (
                  <span className="ml-2 text-primary">
                    (permission changes dual-write to legacy + new engine)
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
      </div>

      {message && (
        <div
          className={`mb-4 p-3 rounded-lg text-sm ${message.type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}
        >
          {message.text}
        </div>
      )}

      {/* Designation & auth engine (Phase 3) */}
      {bundle && (profile?.role === 'organization' || profile?.role === 'administrator') && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
            <i className="fas fa-id-badge w-5 h-5 mr-2 text-neutral-600" aria-hidden />
            Authorization engine
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-neutral-500">Auth mode</dt>
              <dd className="font-medium text-neutral-900">{bundle.auth_mode}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Account class</dt>
              <dd className="font-medium text-neutral-900">{bundle.account_class}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">System role</dt>
              <dd className="font-medium text-neutral-900">{bundle.system_role ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Designation</dt>
              <dd className="font-medium text-neutral-900">
                {bundle.designation_id ? `Linked (${bundle.designation_id.slice(0, 8)}…)` : 'Not linked'}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-neutral-600">
            Role permissions below update <code className="text-xs">users.permissions[]</code> for all
            users with the selected role (or a single user when selected). The authorization shim
            reads these values for {isAuthEnforced ? 'dual/new_only' : 'legacy'} orgs.
          </p>
          <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
            <p className="font-medium text-neutral-900 mb-2">Legacy role → designation mapping</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>manager</strong> → Manager designation template</li>
              <li><strong>agent</strong> → Agent designation template</li>
              <li><strong>other</strong> → Custom / Other designation template</li>
              <li><strong>hr</strong> → HR designation template</li>
            </ul>
            <p className="mt-2 text-neutral-500">
              Per-user overrides use Create/Edit User. This page applies role-wide permission templates.
            </p>
          </div>
        </div>
      )}

      {canManageVisibilityGrants && (
        <div className="mb-8">
          <HierarchyVisibilityGrantsPanel canManage={canManageVisibilityGrants} />
        </div>
      )}

      {/* Role and User Selector */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-users-cog w-5 h-5 mr-2 text-neutral-600"></i>
            Role Configuration
          </h2>
        </div>
        <div className="flex flex-col md:flex-row gap-4">
          {/* Role Selector */}
          <div className="flex-1">
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Select Role
            </label>
            <select
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value as CrmRole);
                setSelectedUser(null);
                setSearchQuery("");
              }}
              disabled={!canManageRole(selectedRole)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:bg-neutral-100 disabled:cursor-not-allowed"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* User Selector */}
          <div className="flex-1 relative" ref={userDropdownRef}>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Select User (Optional)
            </label>
            <div className="relative">
              <input
                type="text"
                value={
                  selectedUser
                    ? selectedUser.name || selectedUser.email
                    : searchQuery
                }
                onChange={(e) => {
                  handleSearchChange(e.target.value);
                }}
                onFocus={() => {
                  setShowUserDropdown(true);
                  if (otherUsers.length === 0) fetchOtherUsers();
                }}
                placeholder={`Search users with role '${ROLE_OPTIONS.find((r) => r.value === selectedRole)?.label}'...`}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
              {loadingUsers && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <i className="fas fa-spinner fa-spin text-neutral-400"></i>
                </div>
              )}
            </div>

            {/* User Dropdown */}
            {showUserDropdown && (
              <div className="absolute z-10 w-full mt-1 bg-white border border-neutral-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                {filteredUsers.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-neutral-500">
                    No users found
                  </div>
                ) : (
                  filteredUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => {
                        setSelectedUser(user);
                        setSearchQuery(user.name || user.email || "");
                        setShowUserDropdown(false);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-neutral-50 flex flex-col"
                    >
                      <span className="text-sm font-medium text-neutral-700">
                        {user.name || "Unnamed"}
                      </span>
                      <span className="text-xs text-neutral-500">
                        {user.email}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Clear selection button */}
            {selectedUser && (
              <button
                type="button"
                onClick={() => {
                  setSelectedUser(null);
                  setSearchQuery("");
                }}
                className="mt-2 text-xs text-primary hover:underline"
              >
                Clear selection (save role-level permissions)
              </button>
            )}
          </div>
        </div>

        {!canManageRole(selectedRole) && (
          <p className="mt-3 text-xs text-amber-600">
            You can only manage permissions for your own role.
          </p>
        )}

        {selectedUser && (
          <p className="mt-3 text-xs text-green-600">
            Managing permissions for:{" "}
            <span className="font-medium">
              {selectedUser.name || selectedUser.email}
            </span>
          </p>
        )}
      </div>

      <div className="space-y-6">
        {/* Module Access - Manager only */}
        {selectedRole === "manager" && (
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-1">
              <i className="fas fa-cubes w-5 h-5 mr-2 text-neutral-600"></i>
              Module Access
            </h2>
            <p className="text-sm text-neutral-500 mb-6">
              Control which modules are visible to this manager
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <PermissionToggle
                permission="module_access_leads"
                description="Allow access to Leads module"
                enabled={rolePermissions.includes("module_access_leads")}
                onToggle={() => togglePermission("module_access_leads")}
                disabled={!canManageRole(selectedRole)}
              />
              <PermissionToggle
                permission="module_access_deals"
                description="Allow access to Deal Management module"
                enabled={rolePermissions.includes("module_access_deals")}
                onToggle={() => togglePermission("module_access_deals")}
                disabled={!canManageRole(selectedRole)}
              />
              <PermissionToggle
                permission="module_access_calls"
                description="Allow access to Call Management module"
                enabled={rolePermissions.includes("module_access_calls")}
                onToggle={() => togglePermission("module_access_calls")}
                disabled={!canManageRole(selectedRole)}
              />
              <PermissionToggle
                permission="module_access_tasks"
                description="Allow access to Task Management module"
                enabled={rolePermissions.includes("module_access_tasks")}
                onToggle={() => togglePermission("module_access_tasks")}
                disabled={!canManageRole(selectedRole)}
              />
              <PermissionToggle
                permission="module_access_inventory"
                description="Allow access to Inventory module"
                enabled={rolePermissions.includes("module_access_inventory")}
                onToggle={() => togglePermission("module_access_inventory")}
                disabled={!canManageRole(selectedRole)}
              />
              <PermissionToggle
                permission="module_access_team"
                description="Allow access to Team Management module"
                enabled={rolePermissions.includes("module_access_team")}
                onToggle={() => togglePermission("module_access_team")}
                disabled={!canManageRole(selectedRole)}
              />
              <PermissionToggle
                permission="module_access_hrms"
                description="Allow access to HRMS module"
                enabled={!rolePermissions.includes("module_access_hrms")}
                onToggle={() => togglePermission("module_access_hrms")}
                disabled={!canManageRole(selectedRole)}
              />
            </div>
          </div>
        )}

        {/* CRM Permissions */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-1">
            <i className="fas fa-chart-bar w-5 h-5 mr-2 text-neutral-600"></i>
            CRM Permissions
          </h2>
          <p className="text-sm text-neutral-500 mb-6">
            Control access to Leads and Performance pages
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Leads Module Permission */}
            <div className={`p-4 rounded-lg border border-neutral-200 bg-neutral-50/50 ${selectedRole === "manager" && !rolePermissions.includes("module_access_leads") ? "opacity-50 pointer-events-none" : ""}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-neutral-800 flex items-center">
                  <i className="fas fa-users mr-2 text-primary"></i>
                  Leads Module Access
                </h3>
                <button
                  onClick={() => toggleSection("leads")}
                  className="p-1 hover:bg-neutral-200 rounded transition-colors text-neutral-500"
                >
                  <i
                    className={`fas fa-chevron-${expandedSections.leads ? "up" : "down"} text-xs`}
                  ></i>
                </button>
              </div>

              {expandedSections.leads && (
                <div className="space-y-3">
                  <PermissionToggle
                    permission="access_leads"
                    description="Full access to view, create, edit and delete leads"
                    enabled={rolePermissions.includes("access_leads")}
                    onToggle={() => togglePermission("access_leads")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_leads_readonly"
                    description="Read-only access: View leads only, no actions allowed"
                    enabled={rolePermissions.includes("access_leads_readonly")}
                    onToggle={() => togglePermission("access_leads_readonly")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="assign_lead"
                    description="Allow lead to be assigned to this user and allow them to view their assigned leads"
                    enabled={rolePermissions.includes("assign_lead")}
                    onToggle={() => togglePermission("assign_lead")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="access_lead_profile"
                      description="Allow viewing detailed lead profile, timeline, and history"
                      enabled={rolePermissions.includes("access_lead_profile")}
                      onToggle={() => togglePermission("access_lead_profile")}
                      disabled={
                        !canManageRole(selectedRole) ||
                        (!rolePermissions.includes("access_leads") &&
                          !rolePermissions.includes("access_leads_readonly"))
                      }
                    />
                    {!rolePermissions.includes("access_leads") &&
                      !rolePermissions.includes("access_leads_readonly") && (
                        <p className="text-[10px] text-amber-600 mt-1 italic">
                          Requires Leads Module Access
                        </p>
                      )}
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="export_leads"
                      description="Allow exporting filtered lead results to CSV/Excel"
                      enabled={rolePermissions.includes("export_leads")}
                      onToggle={() => togglePermission("export_leads")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="access_agent_filter_leads"
                      description="Allow to view agents with CallerDesk availability active"
                      enabled={rolePermissions.includes("access_agent_filter_leads")}
                      onToggle={() => togglePermission("access_agent_filter_leads")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="available_for_calls"
                      description="Available for calls (Show/hide the call button on lead profiles)"
                      enabled={rolePermissions.includes("available_for_calls")}
                      onToggle={() => togglePermission("available_for_calls")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="edit_lead_status"
                      description="Edit lead status (Allow updating the lead status dropdown)"
                      enabled={rolePermissions.includes("edit_lead_status")}
                      onToggle={() => togglePermission("edit_lead_status")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Task Management Permission */}
            <div className={`p-4 rounded-lg border border-neutral-200 bg-neutral-50/50 ${selectedRole === "manager" && !rolePermissions.includes("module_access_tasks") ? "opacity-50 pointer-events-none" : ""}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-neutral-800 flex items-center">
                  <i className="fas fa-list-check mr-2 text-primary"></i>
                  Task Management Access
                </h3>
                <button
                  onClick={() => toggleSection("tasks")}
                  className="p-1 hover:bg-neutral-200 rounded transition-colors text-neutral-500"
                >
                  <i
                    className={`fas fa-chevron-${expandedSections.tasks ? "up" : "down"} text-xs`}
                  ></i>
                </button>
              </div>

              {expandedSections.tasks && (
                <div className="space-y-3">
                  <PermissionToggle
                    permission="access_open_tasks"
                    description="Access to view and manage open tasks"
                    enabled={rolePermissions.includes("access_open_tasks")}
                    onToggle={() => togglePermission("access_open_tasks")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_closed_tasks"
                    description="Access to view closed task history"
                    enabled={rolePermissions.includes("access_closed_tasks")}
                    onToggle={() => togglePermission("access_closed_tasks")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_task_performance"
                    description="Access to view task performance analytics"
                    enabled={rolePermissions.includes(
                      "access_task_performance",
                    )}
                    onToggle={() => togglePermission("access_task_performance")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="create_task"
                    description="Allow creating new tasks on leads and deals"
                    enabled={rolePermissions.includes("create_task")}
                    onToggle={() => togglePermission("create_task")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="export_tasks"
                      description="Allow exporting task and performance data"
                      enabled={rolePermissions.includes("export_tasks")}
                      onToggle={() => togglePermission("export_tasks")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="access_agent_filter_tasks"
                      description="Allow to view agents with CallerDesk availability active"
                      enabled={rolePermissions.includes("access_agent_filter_tasks")}
                      onToggle={() => togglePermission("access_agent_filter_tasks")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Call Management Permission */}
            <div className={`p-4 rounded-lg border border-neutral-200 bg-neutral-50/50 ${selectedRole === "manager" && !rolePermissions.includes("module_access_calls") ? "opacity-50 pointer-events-none" : ""}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-neutral-800 flex items-center">
                  <i className="fas fa-phone mr-2 text-primary"></i>
                  Call Management Access
                </h3>
                <button
                  onClick={() => toggleSection("calls")}
                  className="p-1 hover:bg-neutral-200 rounded transition-colors text-neutral-500"
                >
                  <i
                    className={`fas fa-chevron-${expandedSections.calls ? "up" : "down"} text-xs`}
                  ></i>
                </button>
              </div>

              {expandedSections.calls && (
                <div className="space-y-3">
                  <PermissionToggle
                    permission="access_call_history"
                    description="Access to view call logs and history"
                    enabled={rolePermissions.includes("access_call_history")}
                    onToggle={() => togglePermission("access_call_history")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_caller_desk"
                    description="Access to Caller Desk for making and receiving calls"
                    enabled={rolePermissions.includes("access_caller_desk")}
                    onToggle={() => togglePermission("access_caller_desk")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_live_calls"
                    description="Access to View Live Calls page"
                    enabled={rolePermissions.includes("access_live_calls")}
                    onToggle={() => togglePermission("access_live_calls")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="export_calls"
                      description="Allow exporting call history data"
                      enabled={rolePermissions.includes("export_calls")}
                      onToggle={() => togglePermission("export_calls")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="access_agent_filter_calls"
                      description="Allow to view agents with CallerDesk availability active"
                      enabled={rolePermissions.includes("access_agent_filter_calls")}
                      onToggle={() => togglePermission("access_agent_filter_calls")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Deals Module Permission */}
            <div className={`p-4 rounded-lg border border-neutral-200 bg-neutral-50/50 ${selectedRole === "manager" && !rolePermissions.includes("module_access_deals") ? "opacity-50 pointer-events-none" : ""}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-neutral-800 flex items-center">
                  <i className="fas fa-handshake mr-2 text-primary"></i>
                  Deals Module Access
                </h3>
                <button
                  onClick={() => toggleSection("deals")}
                  className="p-1 hover:bg-neutral-200 rounded transition-colors text-neutral-500"
                >
                  <i
                    className={`fas fa-chevron-${expandedSections.deals ? "up" : "down"} text-xs`}
                  ></i>
                </button>
              </div>

              {expandedSections.deals && (
                <div className="space-y-3">
                  <PermissionToggle
                    permission="access_deals"
                    description="Access to view and manage active deals"
                    enabled={rolePermissions.includes("access_deals")}
                    onToggle={() => togglePermission("access_deals")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_won_deals"
                    description="Access to view won deals history"
                    enabled={rolePermissions.includes("access_won_deals")}
                    onToggle={() => togglePermission("access_won_deals")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_lost_deals"
                    description="Access to view lost deals history"
                    enabled={rolePermissions.includes("access_lost_deals")}
                    onToggle={() => togglePermission("access_lost_deals")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="access_reopen_requests"
                    description="Access to view and manage deal reopen requests"
                    enabled={rolePermissions.includes("access_reopen_requests")}
                    onToggle={() => togglePermission("access_reopen_requests")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <PermissionToggle
                    permission="create_task"
                    description="Allow creating new tasks on deals"
                    enabled={rolePermissions.includes("create_task")}
                    onToggle={() => togglePermission("create_task")}
                    disabled={!canManageRole(selectedRole)}
                  />
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="export_deals"
                      description="Allow exporting deal data"
                      enabled={rolePermissions.includes("export_deals")}
                      onToggle={() => togglePermission("export_deals")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="access_agent_filter_deals"
                      description="Allow to view agents with CallerDesk availability active"
                      enabled={rolePermissions.includes("access_agent_filter_deals")}
                      onToggle={() => togglePermission("access_agent_filter_deals")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                  <div className="pt-2 border-t border-neutral-200 mt-2">
                    <PermissionToggle
                      permission="edit_deal_stages"
                      description="Edit deal stages (Allow progressing deal stages)"
                      enabled={rolePermissions.includes("edit_deal_stages")}
                      onToggle={() => togglePermission("edit_deal_stages")}
                      disabled={!canManageRole(selectedRole)}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Inventory Permissions */}
        {(selectedRole === "manager" || selectedRole === "agent" || selectedRole === "other") && (
          <div className={`bg-background-secondary p-6 rounded-lg shadow-lg border ${!rolePermissions.includes("module_access_inventory") ? "opacity-50 pointer-events-none" : ""}`}>
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-1">
              <i className="fas fa-warehouse w-5 h-5 mr-2 text-neutral-600"></i>
              Inventory Permissions
            </h2>
            <p className="text-sm text-neutral-500 mb-6">
              Control granular access to unit statuses and inventory options
            </p>

            <div className="space-y-4">
              {/* Standard checkbox for export units */}
              <PermissionToggle
                permission="can_export_units"
                description="Allow exporting unit details to Excel"
                enabled={rolePermissions.includes("can_export_units")}
                onToggle={() => togglePermission("can_export_units")}
                disabled={!canManageRole(selectedRole)}
              />

              {/* Standard checkbox for view only added units */}
              <PermissionToggle
                permission="view_only_added_units"
                description="Only view added unit boxes (hides empty slots and compacts layout)"
                enabled={rolePermissions.includes("view_only_added_units")}
                onToggle={() => togglePermission("view_only_added_units")}
                disabled={!canManageRole(selectedRole)}
              />

              {/* Standard checkbox for view unit timeline */}
              <PermissionToggle
                permission="view_unit_timeline"
                description="Allow viewing unit history and timeline events"
                enabled={rolePermissions.includes("view_unit_timeline")}
                onToggle={() => togglePermission("view_unit_timeline")}
                disabled={!canManageRole(selectedRole)}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <PermissionToggle
                  permission="access_units_grid_view"
                  description="Allow grid/full-page view access to projects/units"
                  enabled={rolePermissions.includes("access_units_grid_view")}
                  onToggle={() => togglePermission("access_units_grid_view")}
                  disabled={!canManageRole(selectedRole)}
                />
                <PermissionToggle
                  permission="change_unit_status_via_deal_stages"
                  description="Allow changing unit status via deal stages"
                  enabled={rolePermissions.includes("change_unit_status_via_deal_stages")}
                  onToggle={() => togglePermission("change_unit_status_via_deal_stages")}
                  disabled={!canManageRole(selectedRole)}
                />
                <PermissionToggle
                  permission="access_all_org_agents_booked_by"
                  description="Show all assign users in Units and Projects"
                  enabled={rolePermissions.includes("access_all_org_agents_booked_by")}
                  onToggle={() => togglePermission("access_all_org_agents_booked_by")}
                  disabled={!canManageRole(selectedRole)}
                />
                <PermissionToggle
                  permission="view_own_held_units"
                  description="Only view units held by oneself"
                  enabled={rolePermissions.includes("view_own_held_units")}
                  onToggle={() => togglePermission("view_own_held_units")}
                  disabled={!canManageRole(selectedRole)}
                />
                <PermissionToggle
                  permission="view_own_strong_held_units"
                  description="Only view units strong-held by oneself"
                  enabled={rolePermissions.includes("view_own_strong_held_units")}
                  onToggle={() => togglePermission("view_own_strong_held_units")}
                  disabled={!canManageRole(selectedRole)}
                />
                <PermissionToggle
                  permission="view_own_booked_units"
                  description="Only view units booked (sold) by oneself"
                  enabled={rolePermissions.includes("view_own_booked_units")}
                  onToggle={() => togglePermission("view_own_booked_units")}
                  disabled={!canManageRole(selectedRole)}
                />
              </div>

              <PermissionToggle
                permission="can_add_projects"
                description="Allow creating projects"
                enabled={rolePermissions.includes("can_add_projects") && rolePermissions.includes("access_units_grid_view")}
                onToggle={() => togglePermission("can_add_projects")}
                disabled={!canManageRole(selectedRole) || !rolePermissions.includes("access_units_grid_view")}
              />

              <PermissionToggle
                permission="can_edit_projects"
                description="Allow editing projects"
                enabled={rolePermissions.includes("can_edit_projects") && rolePermissions.includes("access_units_grid_view")}
                onToggle={() => togglePermission("can_edit_projects")}
                disabled={!canManageRole(selectedRole) || !rolePermissions.includes("access_units_grid_view")}
              />

              {/* Collapsible dropdowns per status */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { key: 'available', label: 'Available Status', colorClass: 'text-success' },
                  { key: 'hold', label: 'On Hold Status', colorClass: 'text-warning' },
                  { key: 'strong_hold', label: 'Strong Hold Status', colorClass: 'text-error' },
                  { key: 'sold', label: 'Booked (Sold) Status', colorClass: 'text-primary' },
                  { key: 'registry', label: 'Registered (Registry) Status', colorClass: 'text-neutral-500' },
                  { key: 'resell', label: 'Resell Status', colorClass: 'text-info' }
                ].map((status) => {
                  const statusExpanded = !!expandedStatus[status.key];
                  const statusPerms = [
                    `view_plot_${status.key}`,
                    `view_tooltip_${status.key}`,
                    `edit_unit_${status.key}`,
                    `edit_timeline_${status.key}`
                  ] as OrganizationPermission[];

                  const checkedCount = statusPerms.filter((p) => rolePermissions.includes(p)).length;

                  return (
                    <div key={status.key} className="border border-neutral-200 rounded-lg bg-white overflow-hidden shadow-sm">
                      <div
                        onClick={(e) => toggleStatusExpand(status.key, e)}
                        className="flex items-center justify-between cursor-pointer py-2 px-3 hover:bg-neutral-50 transition-colors border-b border-neutral-100"
                      >
                        <div className="flex items-center gap-2">
                          <i className={`fas fa-circle text-[10px] ${status.colorClass}`}></i>
                          <span className="text-xs font-bold text-neutral-700">
                            {status.label}
                          </span>
                          <span className="text-[10px] text-neutral-400 font-normal">
                            ({checkedCount}/4 selected)
                          </span>
                        </div>
                        <i className={`fas fa-chevron-${statusExpanded ? 'up' : 'down'} text-xs text-neutral-400`}></i>
                      </div>

                      {statusExpanded && (
                        <div className="p-3 bg-neutral-50/30 space-y-2 border-t border-neutral-100">
                          {statusPerms.map((perm) => {
                            const isChecked = rolePermissions.includes(perm);
                            const desc = PERMISSION_DESCRIPTIONS[perm] || perm;
                            
                            const permLabel = perm.startsWith('view_plot_')
                              ? 'View Unit Block Only'
                              : perm.startsWith('view_tooltip_')
                                ? 'View Tooltip / Details'
                                : perm.startsWith('edit_unit_')
                                  ? 'Edit Unit Details'
                                  : perm.startsWith('edit_timeline_')
                                    ? 'Edit Timeline'
                                    : '';

                            return (
                              <PermissionToggle
                                key={perm}
                                permission={perm}
                                description={permLabel || desc}
                                enabled={isChecked}
                                onToggle={() => togglePermission(perm)}
                                disabled={!canManageRole(selectedRole)}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* HRMS Permissions */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-1">
            <i className="fas fa-user-shield w-5 h-5 mr-2 text-neutral-600"></i>
            HRMS Permissions
          </h2>
          <p className="text-sm text-neutral-500 mb-6">
            Control access to HRMS features
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {HRMS_PERMISSIONS.filter((permission) => {
              if (selectedRole === "other") {
                return (
                  permission === "manage_performance" ||
                  permission === "view_previous_month_attendance"
                );
              }
              return true;
            }).map((permission) => (
              <PermissionToggle
                key={permission}
                permission={permission}
                description={PERMISSION_DESCRIPTIONS[permission]}
                enabled={rolePermissions.includes(permission)}
                onToggle={() => togglePermission(permission)}
                disabled={!canManageRole(selectedRole)}
              />
            ))}
          </div>
        </div>
      </div>

      {canManageRole(selectedRole) && (
        <div className="mt-6 flex justify-end">
          <button
            onClick={savePermissions}
            disabled={saving}
            className="px-5 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
          >
            {saving ? "Saving..." : "Save Permissions"}
          </button>
        </div>
      )}
    </div>
  );
}

function PermissionToggle({
  permission,
  description,
  enabled,
  onToggle,
  disabled,
}: {
  permission: OrganizationPermission;
  description: string;
  enabled: boolean;
  onToggle: () => void;
  disabled: boolean;
}) {
  return (
    <label
      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${enabled ? "border-primary/30 bg-primary/5" : "border-neutral-200 hover:border-neutral-300"} ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
    >
      <input
        type="checkbox"
        checked={enabled}
        onChange={onToggle}
        disabled={disabled}
        className="mt-0.5 w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer"
      />
      <div className="flex-1">
        <span className="text-sm font-medium text-neutral-700 block">
          {permission.replace(/_/g, " ")}
        </span>
        <span className="text-xs text-neutral-500">{description}</span>
      </div>
    </label>
  );
}
