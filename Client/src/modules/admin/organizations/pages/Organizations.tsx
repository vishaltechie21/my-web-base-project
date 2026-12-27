import React, { useEffect, useState, useCallback } from 'react'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { supabase } from '@core/supabase/client'
import { useProfile } from '@shared/hooks/useProfile'
import type { CrmUserProfile, OrganizationPermission, CRMFeature } from '@shared/types/user'
import { PERMISSION_DESCRIPTIONS } from '@shared/utils/permissions'
import { FEATURE_DESCRIPTIONS } from '@shared/utils/features'

import { OrganizationLeadStatusService } from '@shared/api/organizationLeadStatusService'
import Swal from 'sweetalert2'
import OrganizationPasswordReset from '@admin/organizations/components/OrganizationPasswordReset'
import LeadStatusManagement from '@admin/organizations/components/LeadStatusManagement'
import Loader from '@shared/components/Loader'
import {
  Alert,
  Button,
  DataTable,
  EmptyState,
  Menu,
  MenuItem,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
} from '@shared/components/ui'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import { ModuleChips } from '@admin/subscriptions/components/SubscriptionPickers'

export default function Organizations() {
  const { data: me, loading } = useProfile()
  const { attemptNavigation } = useNavigationGuard()
  const [organizations, setOrganizations] = useState<CrmUserProfile[]>([])
  const [subsByOrg, setSubsByOrg] = useState<Record<string, CrmUserProfile[]>>({})
  const [userCountBySub, setUserCountBySub] = useState<Record<string, number>>({})
  const [leadsCountByOrg, setLeadsCountByOrg] = useState<Record<string, number>>({})
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPermissionModal, setShowPermissionModal] = useState(false)
  const [showFeatureModal, setShowFeatureModal] = useState(false)
  const [showStatusModal, setShowStatusModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [selectedOrganization, setSelectedOrganization] = useState<string | null>(null)
  const [selectedOrganizationForFeatures, setSelectedOrganizationForFeatures] = useState<string | null>(null)
  const [selectedOrganizationForStatus, setSelectedOrganizationForStatus] = useState<string | null>(null)
  const [editingOrganization, setEditingOrganization] = useState<CrmUserProfile | null>(null)

  useEffect(() => {
    const active = showEditModal || editingOrganization !== null
    const detail = active
      ? { disabled: true, message: 'Please save or cancel the organization edit before navigating away.' }
      : { disabled: false }

    window.dispatchEvent(
      new CustomEvent('lead-profile-edit-state-change', {
        detail
      })
    )

    return () => {
      window.dispatchEvent(
        new CustomEvent('lead-profile-edit-state-change', {
          detail: { disabled: false }
        })
      )
    }
  }, [showEditModal, editingOrganization])

  // Fetch organizations data
  const fetchOrganizations = useCallback(async () => {
    if (!me || me.role !== 'administrator') return

    setFetching(true)
    setError(null)
    try {
      const { data: sa, error: e1 } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'organization')
        .order('created_at', { ascending: false })
      if (e1) throw e1
      const list = (sa as unknown as CrmUserProfile[]) ?? []
      setOrganizations(list)

      const byOrg: Record<string, CrmUserProfile[]> = {}
      if (list.length) {
        const orgIds = list.map((o) => o.id)
        const { data: subs, error: e2 } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'manager')
          .in('organization_id', orgIds)
        if (e2) throw e2
        const rows = (subs as unknown as CrmUserProfile[]) ?? []
        for (const o of list) byOrg[o.id] = []
        for (const r of rows) {
          const key = r.organization_id ?? ''
          if (!byOrg[key]) byOrg[key] = []
          byOrg[key].push(r)
        }
      }
      setSubsByOrg(byOrg)

      const allSubIds = Object.values(byOrg).flat().map((s) => s.id)
      if (allSubIds.length) {
        const { data: usersRows, error: e3 } = await supabase
          .from('users')
          .select('id,parent_id,role')
          .eq('role', 'agent')
          .in('parent_id', allSubIds)
        if (e3) throw e3
        const counts: Record<string, number> = {}
        for (const r of (usersRows as unknown as Array<{ parent_id: string | null }>) ?? []) {
          const k = r.parent_id ?? ''
          counts[k] = (counts[k] ?? 0) + 1
        }
        setUserCountBySub(counts)
      } else {
        setUserCountBySub({})
      }

      // Fetch leads count for each organization in a single batched query
      if (list.length) {
        const orgIds = list.map((o) => o.id)
        const leadsCounts: Record<string, number> = {}
        orgIds.forEach(id => { leadsCounts[id] = 0; });

        const { data: leadRows, error } = await supabase
          .from('leads')
          .select('organization_id')
          .in('organization_id', orgIds);

        if (error) {
          console.error('Error fetching batched leads count:', error);
        } else if (leadRows) {
          leadRows.forEach((row) => {
            if (row.organization_id) {
              leadsCounts[row.organization_id] = (leadsCounts[row.organization_id] || 0) + 1;
            }
          });
        }

        setLeadsCountByOrg(leadsCounts)
      } else {
        setLeadsCountByOrg({})
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load organizations')
    } finally {
      setFetching(false)
    }
  }, [me])

  useEffect(() => {
    void fetchOrganizations()
  }, [fetchOrganizations])

  const handleUpdatePermissions = async (organizationId: string, permissions: OrganizationPermission[], silent = false) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({ permissions })
        .eq('id', organizationId)

      if (error) throw error

      // Update local state
      setOrganizations(prev =>
        prev.map(org =>
          org.id === organizationId
            ? { ...org, permissions }
            : org
        )
      )

      if (!silent) {
        await Swal.fire({
          title: 'Success!',
          text: 'Permissions have been updated successfully.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        })

        setShowPermissionModal(false)
        setSelectedOrganization(null)
      }
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to update permissions',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleUpdateFeatures = async (organizationId: string, features: CRMFeature[]) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({ features })
        .eq('id', organizationId)

      if (error) throw error

      // Update local state
      setOrganizations(prev =>
        prev.map(org =>
          org.id === organizationId
            ? { ...org, features }
            : org
        )
      )

      await Swal.fire({
        title: 'Success!',
        text: 'Features have been updated successfully.',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      setShowFeatureModal(false)
      setSelectedOrganizationForFeatures(null)
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to update features',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleUpdateStatuses = async (organizationId: string, statuses: string[]) => {
    try {
      await OrganizationLeadStatusService.saveOrganizationStatuses(organizationId, statuses)

      // Refresh organizations list to get updated data
      await fetchOrganizations()

      await Swal.fire({
        title: 'Success!',
        text: 'Lead statuses have been updated successfully.',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      setShowStatusModal(false)
      setSelectedOrganizationForStatus(null)
    } catch (e) {
      console.error('Error updating statuses:', e)
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to update statuses',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleEditOrganization = (organization: CrmUserProfile) => {
    setEditingOrganization(organization)
    setShowEditModal(true)
  }

  const handleUpdateOrganization = async (updatedData: { name: string; email: string; status: CrmUserProfile['status'] }) => {
    if (!editingOrganization) return

    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: updatedData.name,
          email: updatedData.email,
          status: updatedData.status,
          updated_at: new Date().toISOString()
        })
        .eq('id', editingOrganization.id)

      if (error) throw error

      // Update local state
      setOrganizations(prev =>
        prev.map(sa =>
          sa.id === editingOrganization.id
            ? {
              ...sa,
              name: updatedData.name,
              email: updatedData.email,
              status: updatedData.status as 'active' | 'inactive' | 'suspended'
            }
            : sa
        )
      )

      await Swal.fire({
        title: 'Success!',
        text: `Organization "${updatedData.name}" has been updated successfully.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      setShowEditModal(false)
      setEditingOrganization(null)
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to update organization',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  if (loading) return <Loader embedded label="Loading organizations..." />

  const isAdministrator = me?.role === 'administrator'
  const addOrganization = () => void attemptNavigation(getRoleBasedRoute('/organizations/create', me?.role))
  const byId = (id: string) => organizations.find((org) => org.id === id)!

  const columns: DataTableColumn<CrmUserProfile>[] = [
    {
      key: 'name',
      header: 'Organization',
      render: (_, org) => (
        <div className="min-w-0">
          <div className="font-semibold text-neutral-900">{org.name}</div>
          <div className="truncate text-xs text-neutral-500">{org.email}</div>
        </div>
      ),
    },
    {
      key: 'features',
      header: 'Modules',
      render: (_, org) =>
        org.features?.length ? (
          <ModuleChips modules={org.features as CRMFeature[]} limit={4} />
        ) : (
          <span className="text-xs text-neutral-400">None</span>
        ),
    },
    { key: 'managers', header: 'Managers', align: 'right', render: (_, org) => subsByOrg[org.id]?.length ?? 0 },
    {
      key: 'agents',
      header: 'Agents',
      align: 'right',
      render: (_, org) => (subsByOrg[org.id] ?? []).reduce((sum, manager) => sum + (userCountBySub[manager.id] ?? 0), 0),
    },
    { key: 'leads', header: 'Leads', align: 'right', render: (_, org) => leadsCountByOrg[org.id] ?? 0 },
    {
      key: 'status',
      header: 'Status',
      render: (_, org) => (
        <StatusBadge status={org.status === 'active' ? 'active' : 'inactive'} label={org.status === 'active' ? 'Active' : 'Suspended'} />
      ),
    },
  ]

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="Organizations"
        subtitle="Every customer organization, its modules and its team."
        icon="fas fa-building"
        actions={
          isAdministrator && (
            <Button size="sm" icon="fas fa-plus" onClick={addOrganization}>
              Add Organization
            </Button>
          )
        }
      />

      {error ? (
        <Alert
          action={
            <Button size="xs" variant="secondary" onClick={() => void fetchOrganizations()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      ) : (
        <DataTable
          data={organizations}
          columns={columns}
          loading={fetching}
          searchKeys={['name', 'email']}
          searchPlaceholder="Search name or email"
          onRowClick={(org) => void attemptNavigation(`/organizations/${org.id}`)}
          emptyState={
            organizations.length === 0 ? (
              <EmptyState
                icon="fa-building"
                title="No organizations yet"
                description="Add the first customer organization to give it modules and a login."
                actionLabel={isAdministrator ? 'Add Organization' : undefined}
                onAction={isAdministrator ? addOrganization : undefined}
              />
            ) : undefined
          }
          rowActions={(org) => (
            <div className="flex items-center justify-end gap-1">
              <Button size="xs" variant="secondary" icon="fas fa-pen" onClick={() => handleEditOrganization(org)}>
                Edit
              </Button>
              <Menu icon="fas fa-ellipsis-vertical" size="xs" variant="ghost" ariaLabel={`More actions for ${org.name}`}>
                {(close) => {
                  const pick = (action: () => void) => () => {
                    close()
                    action()
                  }
                  const go = (path: string) => pick(() => void attemptNavigation(path))
                  return (
                    <>
                      <MenuItem icon="fas fa-eye" label="Details" onClick={go(`/organizations/${org.id}`)} />
                      <MenuItem icon="fas fa-users" label="Team" onClick={go(`/organizations/${org.id}/team`)} />
                      <MenuItem icon="fas fa-list" label="Leads" onClick={go(`/leads?organization=${org.id}`)} />
                      <MenuItem icon="fas fa-warehouse" label="Inventory" onClick={go(`/projects?organization=${org.id}`)} />
                      <MenuItem
                        icon="fas fa-shield-halved"
                        label="Permissions"
                        onClick={pick(() => {
                          setSelectedOrganization(org.id)
                          setShowPermissionModal(true)
                        })}
                      />
                      <MenuItem
                        icon="fas fa-puzzle-piece"
                        label="Features"
                        onClick={pick(() => {
                          setSelectedOrganizationForFeatures(org.id)
                          setShowFeatureModal(true)
                        })}
                      />
                      <MenuItem
                        icon="fas fa-tags"
                        label="Lead Status"
                        onClick={pick(() => {
                          setSelectedOrganizationForStatus(org.id)
                          setShowStatusModal(true)
                        })}
                      />
                    </>
                  )
                }}
              </Menu>
            </div>
          )}
        />
      )}

      {showPermissionModal && selectedOrganization && (
        <PermissionManagementModal
          organization={byId(selectedOrganization)}
          onClose={() => {
            setShowPermissionModal(false)
            setSelectedOrganization(null)
          }}
          onUpdatePermissions={handleUpdatePermissions}
        />
      )}

      {showFeatureModal && selectedOrganizationForFeatures && (
        <FeatureManagementModal
          organization={byId(selectedOrganizationForFeatures)}
          me={me}
          onClose={() => {
            setShowFeatureModal(false)
            setSelectedOrganizationForFeatures(null)
          }}
          onUpdateFeatures={handleUpdateFeatures}
          onUpdatePermissions={handleUpdatePermissions}
        />
      )}

      {showStatusModal && selectedOrganizationForStatus && (
        <LeadStatusManagement
          organization={byId(selectedOrganizationForStatus)}
          onClose={() => {
            setShowStatusModal(false)
            setSelectedOrganizationForStatus(null)
          }}
          onUpdateStatuses={handleUpdateStatuses}
        />
      )}

      {showEditModal && editingOrganization && (
        <EditOrganizationModal
          organization={editingOrganization}
          onClose={() => {
            setShowEditModal(false)
            setEditingOrganization(null)
          }}
          onUpdate={handleUpdateOrganization}
        />
      )}
    </div>
  )
}

// Permission Management Modal Component
function PermissionManagementModal({
  organization,
  onClose,
  onUpdatePermissions
}: {
  organization: CrmUserProfile
  onClose: () => void
  onUpdatePermissions: (organizationId: string, permissions: OrganizationPermission[]) => void
}) {
  const [selectedPermissions, setSelectedPermissions] = useState<OrganizationPermission[]>(
    (organization.permissions as OrganizationPermission[]) || []
  )

  const CORE_PERMISSIONS: OrganizationPermission[] = [
    'delete_managers',
    'delete_agents',
    'transfer_agents'
  ]

  const CRM_PERMISSIONS: OrganizationPermission[] = [
    'access_leads',
    'access_leads_readonly',
    'access_lead_profile',
    'access_open_tasks',
    'access_closed_tasks',
    'access_task_performance',
    'access_call_history',
    'access_caller_desk',
    'access_live_calls',
    'export_leads',
    'export_calls',
    'export_tasks',
    'export_deals'
  ]

  const HRMS_PERMISSIONS: OrganizationPermission[] = [
    'create_employees',
    'view_employees',
    'edit_employees',
    'delete_employees',
    'manage_attendance',
    'manage_manual_attendance',
    'approve_leaves',
    'manage_performance',
    'manage_documents',
    'manage_onboarding',
    'manage_offboarding',
    'configure_payroll',
    'manage_payroll_management',
    'view_payroll',
    'generate_payroll',
    'approve_payroll_admin',
    'approve_payroll_org',
    'configure_biometric',
    'manage_hr_tasks',
    'manage_departments',
    'view_previous_month_attendance',
    'change_team_password'
  ]

  const handlePermissionToggle = (permission: OrganizationPermission) => {
    setSelectedPermissions(prev =>
      prev.includes(permission)
        ? prev.filter(p => p !== permission)
        : [...prev, permission]
    )
  }

  const handleSave = async () => {
    await onUpdatePermissions(organization.id, selectedPermissions)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[95vh] overflow-hidden transform transition-all flex flex-col">
        
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-4 text-white flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Manage Permissions</h2>
              <p className="text-gray-50 text-base font-semibold mt-1">{organization.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-200 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        {/* Permission Sections */}
        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          <div className="space-y-6">
            <PermissionSection
              title="Core Permissions"
              icon="fas fa-key"
              permissions={CORE_PERMISSIONS}
              selectedPermissions={selectedPermissions}
              onToggle={handlePermissionToggle}
            />
            <PermissionSection
              title="CRM Permissions"
              icon="fas fa-chart-line"
              permissions={CRM_PERMISSIONS}
              selectedPermissions={selectedPermissions}
              onToggle={handlePermissionToggle}
            />
            <PermissionSection
              title="HRMS Permissions"
              icon="fas fa-user-shield"
              permissions={HRMS_PERMISSIONS}
              selectedPermissions={selectedPermissions}
              onToggle={handlePermissionToggle}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-600 text-white text-sm font-medium rounded-md hover:bg-neutral-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors cursor-pointer"
          >
            Save Permissions
          </button>
        </div>
      </div>
    </div>
  )
}

// Permission Section Component
function PermissionSection({
  title,
  icon,
  permissions,
  selectedPermissions,
  onToggle
}: {
  title: string
  icon: string
  permissions: OrganizationPermission[]
  selectedPermissions: OrganizationPermission[]
  onToggle: (p: OrganizationPermission) => void
}) {
  const [isOpen, setIsOpen] = useState(true)

  const selectedCount = permissions.filter(p => selectedPermissions.includes(p)).length

  return (
    <div className="border border-neutral-200 rounded-xl overflow-hidden shadow-sm">
      <div
        className="flex items-center justify-between p-4 bg-neutral-50 cursor-pointer hover:bg-neutral-100 transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center mr-3 ${isOpen ? 'bg-primary text-white' : 'bg-neutral-200 text-neutral-500'}`}>
            <i className={icon}></i>
          </div>
          <div>
            <h3 className="font-bold text-neutral-800">{title}</h3>
            <p className="text-xs text-neutral-500">{selectedCount} of {permissions.length} selected</p>
          </div>
        </div>
        <button
          type="button"
          className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-neutral-200 transition-all text-neutral-600"
        >
          <i className={`fas fa-chevron-${isOpen ? 'up' : 'down'} transition-transform duration-300`}></i>
        </button>
      </div>

      {isOpen && (
        <div className="p-4 bg-white border-t border-neutral-200 grid grid-cols-1 md:grid-cols-2 gap-4">
          {permissions.map((permission) => (
            <div
              key={permission}
              className={`flex items-start space-x-3 p-3 rounded-lg border transition-all ${selectedPermissions.includes(permission)
                ? 'border-primary/30 bg-primary/5'
                : 'border-neutral-100 hover:border-neutral-200'
                }`}
            >
              <input
                type="checkbox"
                id={`perm-${permission}`}
                checked={selectedPermissions.includes(permission)}
                onChange={() => onToggle(permission)}
                className="mt-1 h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
              />
              <div className="flex-1">
                <label htmlFor={`perm-${permission}`} className="text-sm font-semibold text-neutral-900 cursor-pointer block">
                  {permission.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                </label>
                <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                  {PERMISSION_DESCRIPTIONS[permission] || 'No description available'}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Feature Management Modal Component
function FeatureManagementModal({
  organization,
  onClose,
  onUpdateFeatures,
  onUpdatePermissions
}: {
  organization: CrmUserProfile
  me: CrmUserProfile | null
  onClose: () => void
  onUpdateFeatures: (organizationId: string, features: CRMFeature[]) => void
  onUpdatePermissions: (organizationId: string, permissions: OrganizationPermission[], silent?: boolean) => void
}) {
  const [selectedFeatures, setSelectedFeatures] = useState<CRMFeature[]>(
    (organization.features as CRMFeature[]) || []
  )
  const [canExportUnits, setCanExportUnits] = useState(
    (organization.permissions as OrganizationPermission[] || []).includes('can_export_units')
  )

  const handleFeatureToggle = (feature: CRMFeature) => {
    setSelectedFeatures(prev =>
      prev.includes(feature)
        ? prev.filter(f => f !== feature)
        : [...prev, feature]
    )
  }

  const handleSave = async () => {
    const currentPerms = (organization.permissions as OrganizationPermission[]) || []
    let newPerms = [...currentPerms]
    if (canExportUnits && !newPerms.includes('can_export_units')) {
      newPerms.push('can_export_units')
    } else if (!canExportUnits && newPerms.includes('can_export_units')) {
      newPerms = newPerms.filter(p => p !== 'can_export_units')
    }
    
    // Call permissions update silently so we only show the features success modal once
    await onUpdatePermissions(organization.id, newPerms, true)
    await onUpdateFeatures(organization.id, selectedFeatures)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[95vh] overflow-hidden transform transition-all flex flex-col">
        
        <div className="bg-gradient-to-r from-success to-success-light px-6 py-4 text-white flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Manage Features</h2>
              <p className="text-success-lighter">{organization.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-200 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          <div className="space-y-4">
            {Object.entries(FEATURE_DESCRIPTIONS).map(([feature, description]) => (
              <div key={feature} className="flex items-start space-x-3 p-4 border border-neutral-200 rounded-lg">
                <input
                  type="checkbox"
                  id={feature}
                  checked={selectedFeatures.includes(feature as CRMFeature)}
                  onChange={() => handleFeatureToggle(feature as CRMFeature)}
                  className="mt-1 h-4 w-4 text-success focus:ring-success border-neutral-300 rounded"
                />
                <div className="flex-1">
                  <label htmlFor={feature} className="text-sm font-medium text-neutral-900 cursor-pointer">
                    {feature.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                  </label>
                  <p className="text-sm text-neutral-500 mt-1">{description}</p>
                </div>
              </div>
            ))}
            
            <div className="flex items-start space-x-3 p-4 border border-neutral-200 rounded-lg border-primary-200">
              <input
                type="checkbox"
                id="can_export_units"
                checked={canExportUnits}
                onChange={(e) => setCanExportUnits(e.target.checked)}
                className="mt-1 h-4 w-4 text-primary focus:ring-primary border-primary-300 rounded"
              />
              <div className="flex-1">
                <label htmlFor="can_export_units" className="text-sm font-medium text-primary-900 cursor-pointer">
                  Export Units
                </label>
                <p className="text-sm text-neutral-500 mt-1">Exports Unit details to Excel Sheet</p>
              </div>
            </div>
          </div>
        </div>

        
        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-600 text-white text-sm font-medium rounded-md hover:bg-neutral-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors cursor-pointer"
          >
            Save Features
          </button>
        </div>
      </div>
    </div>
  )
}

// Status Management Modal Component

// Edit Organization Modal Component
function EditOrganizationModal({
  organization,
  onClose,
  onUpdate
}: {
  organization: CrmUserProfile
  onClose: () => void
  onUpdate: (data: { name: string; email: string; status: CrmUserProfile['status'] }) => void
}) {
  const [formData, setFormData] = useState({
    name: organization.name,
    email: organization.email,
    status: organization.status
  })
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await onUpdate(formData)
      onClose()
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value as CrmUserProfile['status'] }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full transform transition-all">
        
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit Organization</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-200 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1">
              Organization Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1">
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => handleInputChange("status", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <OrganizationPasswordReset organization={organization} />

          
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-600 text-white text-sm font-medium rounded-md hover:bg-neutral-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

