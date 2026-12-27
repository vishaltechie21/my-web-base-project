import { useEffect, useState, useCallback } from 'react'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { supabase } from '@core/supabase/client'
import { useProfile } from '@shared/hooks/useProfile'
import type { CrmUserProfile, OrganizationPermission, CRMFeature } from '@shared/types/user'
import Swal from 'sweetalert2'
import EditOrganizationModal from '@admin/organizations/components/EditOrganizationModal'
import OrganizationFeaturesModal from '@admin/organizations/components/OrganizationFeaturesModal'
import OrganizationPermissionsModal from '@admin/organizations/components/OrganizationPermissionsModal'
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
  const [showEditModal, setShowEditModal] = useState(false)
  const [selectedOrganization, setSelectedOrganization] = useState<string | null>(null)
  const [selectedOrganizationForFeatures, setSelectedOrganizationForFeatures] = useState<string | null>(null)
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
                    </>
                  )
                }}
              </Menu>
            </div>
          )}
        />
      )}

      {showPermissionModal && selectedOrganization && (
        <OrganizationPermissionsModal
          organization={byId(selectedOrganization)}
          onClose={() => {
            setShowPermissionModal(false)
            setSelectedOrganization(null)
          }}
          onUpdatePermissions={handleUpdatePermissions}
        />
      )}

      {showFeatureModal && selectedOrganizationForFeatures && (
        <OrganizationFeaturesModal
          organization={byId(selectedOrganizationForFeatures)}
          onClose={() => {
            setShowFeatureModal(false)
            setSelectedOrganizationForFeatures(null)
          }}
          onUpdateFeatures={handleUpdateFeatures}
          onUpdatePermissions={handleUpdatePermissions}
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
