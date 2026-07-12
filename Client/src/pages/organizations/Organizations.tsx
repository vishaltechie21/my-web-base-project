import React, { useEffect, useMemo, useState, useCallback } from 'react'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { supabase } from '../../lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile, OrganizationPermission, CRMFeature } from '../../types/user'
import { PERMISSION_DESCRIPTIONS } from '../../utils/permissions'
import { FEATURE_DESCRIPTIONS } from '../../utils/features'
import { sendUserCreationNotification } from '../../utils/notifications'

import { UserService } from '../../services/userService'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import { UploadService } from '../../services/uploadService'
import { hasPermission } from '../../utils/permissions'
import Swal from 'sweetalert2'
import PasswordInput from '../../components/PasswordInput'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/inputSanitizers'
import OrganizationPasswordReset from '../../components/organizations/OrganizationPasswordReset'
import LeadStatusManagement from '../../components/organizations/LeadStatusManagement'
import PageBanner from '../../components/ui/PageBanner'

const readFileAsDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Invalid file result'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'))
    reader.readAsDataURL(file)
  })
}

export default function Organizations() {
  const { data: me, loading } = useProfile()
  const { attemptNavigation } = useNavigationGuard()
  const [organizations, setOrganizations] = useState<CrmUserProfile[]>([])
  const [subsByOrg, setSubsByOrg] = useState<Record<string, CrmUserProfile[]>>({})
  const [userCountBySub, setUserCountBySub] = useState<Record<string, number>>({})
  const [leadsCountByOrg, setLeadsCountByOrg] = useState<Record<string, number>>({})
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCreateManagerModal, setShowCreateManagerModal] = useState(false)
  const [showCreateAgentModal, setShowCreateAgentModal] = useState(false)
  const [selectedManager, setSelectedManager] = useState<CrmUserProfile | null>(null)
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

      // Fetch leads count for each organization
      if (list.length) {
        const orgIds = list.map((o) => o.id)
        const leadsCounts: Record<string, number> = {}

        // Use count queries for each organization to bypass 1000 limit
        const countPromises = orgIds.map(async (orgId) => {
          const { count, error } = await supabase
            .from('leads')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', orgId)

          if (error) {
            console.error(`Error fetching leads count for organization ${orgId}:`, error)
            return { orgId, count: 0 }
          }

          return { orgId, count: count || 0 }
        })

        const results = await Promise.all(countPromises)
        for (const result of results) {
          leadsCounts[result.orgId] = result.count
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

  // Create Manager - Using Backend API (secure password hashing on backend)
  const handleCreateManager = async (
    managerData: {
      name: string
      email: string
      password: string
      phone?: string
      profileImage?: string | null
      agents: Array<{ name: string; email: string; password: string; phone?: string; profileImage?: string | null }>
    },
    organizationId: string
  ) => {
    try {
      const sanitizedAgents = managerData.agents
        .map(agent => ({
          name: agent.name.trim(),
          email: agent.email.trim(),
          password: agent.password.trim(),
          phone: agent.phone || '',
          profileImage: agent.profileImage ?? undefined
        }))
        .filter(agent => agent.name && agent.email)

      if (sanitizedAgents.length === 0) {
        await Swal.fire({
          title: 'Add Agents',
          text: 'Please add at least one agent when creating a manager.',
          icon: 'warning',
          confirmButtonText: 'OK'
        })
        return
      }

      const invalidPassword = sanitizedAgents.find(agent => validatePasswordLength(agent.password) !== null)
      if (invalidPassword) {
        await Swal.fire({
          title: 'Add Agent Password',
          text: validatePasswordLength(invalidPassword.password) ?? 'Agent passwords must be between 8 and 16 characters.',
          icon: 'warning',
          confirmButtonText: 'OK'
        })
        return
      }

      // Check if user has permission to add managers
      if (me && me.role !== 'administrator') {
        const org = organizations.find(o => o.id === organizationId)
        if (org) {
          const hasAddManagerPermission = await hasPermission(org, 'add_managers')
          if (!hasAddManagerPermission) {
            await Swal.fire({
              title: 'Permission Denied',
              text: 'You do not have permission to add managers to this organization.',
              icon: 'error',
              confirmButtonText: 'OK'
            })
            return
          }
        }
      }

      // Use backend API - password hashing happens on backend
      const result = await UserService.createManager({
        name: managerData.name,
        email: managerData.email,
        password: managerData.password,
        phone: managerData.phone || '',
        organizationId,
        profileImage: managerData.profileImage ?? undefined,
        initialAgents: sanitizedAgents.map(agent => ({
          name: agent.name,
          email: agent.email,
          password: agent.password,
          phone: agent.phone || '',
          profileImage: agent.profileImage ?? undefined
        }))
      })

      if (!result.success || !result.manager) {
        throw new Error(result.error || 'Failed to create manager')
      }

      // Success message (show temp password if auto-generated)
      const managerMessage = result.tempPassword
        ? `Manager "${managerData.name}" created! Temporary password: ${result.tempPassword}`
        : `Manager "${managerData.name}" has been created successfully.`

      const agentMessages = (result.agents ?? []).map(createdAgent => {
        if (createdAgent.tempPassword) {
          return `Agent "${createdAgent.name}" created with temporary password: ${createdAgent.tempPassword}`
        }
        return `Agent "${createdAgent.name}" has been created successfully.`
      })

      const successMessage = agentMessages.length > 0
        ? [managerMessage, ...agentMessages].join('\n')
        : managerMessage

      await Swal.fire({
        title: 'Success!',
        text: successMessage,
        icon: 'success',
        timer: 3000,
        showConfirmButton: true
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to create manager',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Create Agent - Using Backend API (secure password hashing on backend)
  const handleCreateUser = async (
    userData: { name: string; email: string; password: string; phone?: string; profileImage?: string | null; agent_type?: 'human' | 'ai' },
    managerId: string,
    organizationId: string
  ) => {
    try {
      // Check if user has permission to add agents
      if (me && me.role !== 'administrator') {
        const org = organizations.find(o => o.id === organizationId)
        if (org) {
          const hasAddAgentPermission = await hasPermission(org, 'add_agents')
          if (!hasAddAgentPermission) {
            await Swal.fire({
              title: 'Permission Denied',
              text: 'You do not have permission to add agents to this organization.',
              icon: 'error',
              confirmButtonText: 'OK'
            })
            return
          }
        }
      }

      // Use backend API - password hashing happens on backend
      const result = await UserService.createAgent({
        name: userData.name,
        email: userData.email,
        password: userData.password,
        phone: userData.phone || '',
        managerId,
        organizationId,
        profileImage: userData.profileImage ?? undefined,
        agent_type: userData.agent_type || 'human'
      })

      if (!result.success || !result.agent) {
        throw new Error(result.error || 'Failed to create agent')
      }

      const insertedUser = result.agent

      // Send notification for user creation
      if (insertedUser && me) {
        try {
          // Get manager and organization details for notification
          const { data: managerData } = await supabase
            .from('users')
            .select('name')
            .eq('id', managerId)
            .single()

          const { data: orgData } = await supabase
            .from('users')
            .select('name')
            .eq('id', organizationId)
            .single()

          await sendUserCreationNotification({
            userId: insertedUser.id,
            userName: userData.name,
            userEmail: userData.email,
            userRole: 'agent',
            organizationId: organizationId,
            organizationName: orgData?.name,
            createdByUserId: me.id,
            createdByUserName: me.name,
            parentId: managerId,
            parentName: managerData?.name
          })
        } catch (notificationError) {
          console.error('❌ Notification failed but user creation succeeded:', notificationError)
          // Don't throw - user creation was successful
        }
      }

      // Success message (show temp password if auto-generated)
      const successMessage = result.tempPassword
        ? `Agent "${userData.name}" created! Temporary password: ${result.tempPassword}`
        : `Agent "${userData.name}" has been created successfully.`

      await Swal.fire({
        title: 'Success!',
        text: successMessage,
        icon: 'success',
        timer: 3000,
        showConfirmButton: true
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to create agent',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Organization Management Functions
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

  const empty = useMemo(() => !fetching && !error && organizations.length === 0, [fetching, error, organizations.length])

  if (loading) return null

  return (
    <div className="mx-auto w-full max-w-7xl">
      
      <PageBanner
        title="My Organization"
        subtitle="Manage organization and administrative privileges"
        icon={<i className="fas fa-crown"></i>}
        actions={
          me?.role === 'administrator' ? (
            <button
              onClick={() => void attemptNavigation('/organizations/updateAdmin')}
              className="flex items-center gap-2 border border-white/20 bg-white/10 hover:bg-white/20 active:bg-white/30 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer animate-in fade-in-0 duration-200"
            >
              <i className="fas fa-plus text-xs"></i>
              <span>Add Organization</span>
            </button>
          ) : undefined
        }
      />

      
      {error && (
        <div className="mb-6 rounded-xl border border-error-light bg-error-light p-4 shadow-sm">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error-dark">Error</h3>
              <p className="mt-1 text-sm text-error">{error}</p>
            </div>
          </div>
        </div>
      )}

      
      {fetching && (
        <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-neutral-200">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-lg font-medium text-neutral-900">Loading Organizations...</p>
          <p className="text-sm text-neutral-600 mt-2">Please wait while we fetch the data</p>
        </div>
      )}

      
      {empty && (
        <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-neutral-200">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-neutral-100 rounded-full mb-6">
            <i className="fas fa-building text-neutral-400 text-3xl"></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 mb-2">No Organizations Yet</h3>
          <p className="text-neutral-600 mb-6 max-w-md mx-auto">
            Get started by creating your first organization. Each organization will have its own Organization with customizable permissions.
          </p>
          <button
            onClick={() => void attemptNavigation('/organizations/updateAdmin')}
            className="inline-flex items-center px-6 py-3 bg-primary hover:bg-primary-dark text-white font-semibold rounded-xl transition-all duration-200 shadow-lg cursor-pointer"
          >
            <i className="fas fa-plus mr-2"></i>
            Create First Organization
          </button>
        </div>
      )}

      
      {!fetching && !error && organizations.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {organizations.map((org) => (
            <OrganizationBox
              key={org.id}
              org={org}
              managers={subsByOrg[org.id] ?? []}
              userCountBySub={userCountBySub}
              leadsCount={leadsCountByOrg[org.id] ?? 0}
              attemptNavigation={attemptNavigation}
              onViewDetails={() => {
                void attemptNavigation(`/organizations/${org.id}`)
              }}
              onEditOrganization={() => handleEditOrganization(org)}
              onManagePermissions={() => {
                setSelectedOrganization(org.id)
                setShowPermissionModal(true)
              }}
              onManageFeatures={() => {
                setSelectedOrganizationForFeatures(org.id)
                setShowFeatureModal(true)
              }}
              onManageStatuses={() => {
                setSelectedOrganizationForStatus(org.id)
                setShowStatusModal(true)
              }}
            />
          ))}
        </div>
      )}

      
      {showCreateManagerModal && (
        <CreateManagerModal
          organization={organizations[0]} // Use first organization as default
          onClose={() => {
            setShowCreateManagerModal(false)
          }}
          onCreate={handleCreateManager}
        />
      )}

      
      {showCreateAgentModal && selectedManager && (
        <CreateAgentModal
          manager={selectedManager}
          organizationId={selectedManager.organization_id || ''}
          onClose={() => {
            setShowCreateAgentModal(false)
            setSelectedManager(null)
          }}
          onCreate={handleCreateUser}
        />
      )}

      
      {showPermissionModal && selectedOrganization && (
        <PermissionManagementModal
          organization={organizations.find(org => org.id === selectedOrganization)!}
          onClose={() => {
            setShowPermissionModal(false)
            setSelectedOrganization(null)
          }}
          onUpdatePermissions={handleUpdatePermissions}
        />
      )}

      
      {showFeatureModal && selectedOrganizationForFeatures && (
        <FeatureManagementModal
          organization={organizations.find(org => org.id === selectedOrganizationForFeatures)!}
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
          organization={organizations.find(org => org.id === selectedOrganizationForStatus)!}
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

      
      {showCreateAgentModal && selectedManager && selectedManager.organization_id && (
        <CreateAgentModal
          manager={selectedManager}
          organizationId={selectedManager.organization_id}
          onClose={() => {
            setShowCreateAgentModal(false)
            setSelectedManager(null)
          }}
          onCreate={handleCreateUser}
        />
      )}
    </div>
  )
}

// Organization Box Component for Grid Layout
function OrganizationBox({
  org,
  managers,
  userCountBySub,
  leadsCount,
  attemptNavigation,
  onViewDetails,
  onEditOrganization,
  onManagePermissions,
  onManageFeatures,
  onManageStatuses
}: {
  org: CrmUserProfile
  managers: CrmUserProfile[]
  userCountBySub: Record<string, number>
  leadsCount: number
  attemptNavigation: (path: string) => Promise<boolean>
  onViewDetails: () => void
  onEditOrganization: () => void
  onManagePermissions: () => void
  onManageFeatures: () => void
  onManageStatuses: () => void
}) {
  const [showAllPermissions, setShowAllPermissions] = useState(false)
  const [showAllFeatures, setShowAllFeatures] = useState(false)
  const totalOrgUsers = managers.reduce((acc, m) => acc + (userCountBySub[m.id] ?? 0), 0)

  return (
    <div className="bg-white rounded-lg border border-neutral-200 hover:shadow-lg transition-shadow duration-200">
      
      <div className="p-6 border-b border-neutral-100">
        <div className="flex items-center justify-between">
          <div 
            onClick={() => { void attemptNavigation(`/organizations/${org.id}/team`) }}
            className="flex items-center space-x-3 cursor-pointer group"
            title="View organization team"
          >
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
              org.status === 'active' 
                ? 'bg-success-light group-hover:bg-success-200' 
                : 'bg-error-light group-hover:bg-error-200'
            }`}>
              <i className={`fas ${org.status === 'active' ? 'fa-check text-success' : 'fa-pause text-error'}`}></i>
            </div>
            <div>
              <h3 className="font-semibold text-neutral-900 group-hover:text-primary transition-colors">{org.name}</h3>
              <p className="text-sm text-neutral-500">{org.email}</p>
            </div>
          </div>

        </div>
      </div>

      
      <div className="p-6">
        
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center">
            <button
              onClick={() => { void attemptNavigation(`/organizations/${org.id}`) }}
              className="text-2xl font-bold text-neutral-900 hover:text-primary transition-colors cursor-pointer"
              title="View managers for this organization"
            >
              {managers.length}
            </button>
            <div className="text-sm text-neutral-500">Managers</div>
          </div>
          <div className="text-center">
            <button
              onClick={() => { void attemptNavigation(`/organizations/${org.id}`) }}
              className="text-2xl font-bold text-neutral-900 hover:text-primary transition-colors cursor-pointer"
              title="View agents for this organization"
            >
              {totalOrgUsers}
            </button>
            <div className="text-sm text-neutral-500">Agents</div>
          </div>
          <div className="text-center">
            <button
              onClick={() => { void attemptNavigation(`/leads?organization=${org.id}`) }}
              className="text-2xl font-bold text-neutral-900 hover:text-primary transition-colors cursor-pointer"
              title="View leads for this organization"
            >
              {leadsCount}
            </button>
            <div className="text-sm text-neutral-500">Total Leads</div>
          </div>
        </div>

        
        {org.permissions && (org.permissions as OrganizationPermission[]).length > 0 && (
          <div className="mb-6">
            <h4 className="text-sm font-medium text-neutral-700 mb-2">Permissions</h4>
            <div className="flex flex-wrap gap-1">
              {(org.permissions as OrganizationPermission[])
                .slice(0, showAllPermissions ? undefined : 2)
                .map((permission, index) => (
                  <span key={index} className="px-2 py-1 bg-primary-100 text-primary-700 text-xs rounded">
                    {permission.replace(/_/g, ' ')}
                  </span>
                ))}
              {(org.permissions as OrganizationPermission[]).length > 2 && !showAllPermissions && (
                <button
                  onClick={() => setShowAllPermissions(true)}
                  className="px-2 py-1 bg-neutral-50 text-neutral-600 text-xs rounded hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  +{(org.permissions as OrganizationPermission[]).length - 2} more
                </button>
              )}
              {showAllPermissions && (org.permissions as OrganizationPermission[]).length > 2 && (
                <button
                  onClick={() => setShowAllPermissions(false)}
                  className="px-2 py-1 bg-neutral-50 text-neutral-600 text-xs rounded hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  Show less
                </button>
              )}
            </div>
          </div>
        )}

        
        {org.features && (org.features as CRMFeature[]).length > 0 && (
          <div className="mb-6">
            <h4 className="text-sm font-medium text-neutral-700 mb-2">Features</h4>
            <div className="flex flex-wrap gap-1">
              {(org.features as CRMFeature[])
                .slice(0, showAllFeatures ? undefined : 2)
                .map((feature, index) => (
                  <span key={index} className="px-2 py-1 bg-success-light text-success-dark text-xs rounded">
                    {feature.replace(/_/g, ' ')}
                  </span>
                ))}
              {(org.features as CRMFeature[]).length > 2 && !showAllFeatures && (
                <button
                  onClick={() => setShowAllFeatures(true)}
                  className="px-2 py-1 bg-neutral-50 text-neutral-600 text-xs rounded hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  +{(org.features as CRMFeature[]).length - 2} more
                </button>
              )}
              {showAllFeatures && (org.features as CRMFeature[]).length > 2 && (
                <button
                  onClick={() => setShowAllFeatures(false)}
                  className="px-2 py-1 bg-neutral-50 text-neutral-600 text-xs rounded hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  Show less
                </button>
              )}
            </div>
          </div>
        )}

        
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onManagePermissions()}
            className="flex-1 min-w-[100px] px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
          >
            <i className="fas fa-cog mr-1"></i>
            Permissions
          </button>
          <button
            onClick={() => onManageFeatures()}
            className="flex-1 min-w-[100px] px-3 py-2 text-xs font-medium text-success bg-success-light rounded-md hover:bg-success transition-colors cursor-pointer"
          >
            <i className="fas fa-check-square mr-1"></i>
            Features
          </button>
          <button
            onClick={() => onEditOrganization()}
            className="flex-1 min-w-[100px] px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
          >
            <i className="fas fa-edit mr-1"></i>
            Edit
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mt-2">
          <button
            onClick={() => onViewDetails()}
            className="flex-1 min-w-[100px] px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
          >
            <i className="fas fa-eye mr-1"></i>
            View Details
          </button>
          <button
            onClick={() => { void attemptNavigation(`/organizations/${org.id}/team`) }}
            className="flex-1 min-w-[100px] px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
          >
            <i className="fas fa-users mr-1"></i>
            View Team
          </button>
          <button
            onClick={() => { void attemptNavigation(`/projects?organization=${org.id}`) }}
            className="flex-1 min-w-[100px] px-3 py-2 text-xs font-medium text-success bg-success-light rounded-md hover:bg-success transition-colors cursor-pointer"
          >
            <i className="fas fa-warehouse mr-1"></i>
            Inventory
          </button>
          <button
            onClick={() => onManageStatuses()}
            className="flex-1 min-w-[100px] px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
          >
            <i className="fas fa-tags mr-1"></i>
            Lead Status
          </button>
        </div>
      </div>
    </div>
  )
}

type AgentFormState = {
  name: string
  email: string
  password: string
  phone?: string
  profileImage: string | null
  _pendingFile?: File | null
}

// Create Manager Modal Component
function CreateManagerModal({
  organization,
  onClose,
  onCreate
}: {
  organization: CrmUserProfile
  onClose: () => void
  onCreate: (
    data: {
      name: string
      email: string
      password: string
      phone?: string
      profileImage?: string | null
      agents: Array<{ name: string; email: string; password: string; phone?: string; profileImage?: string | null }>
    },
    organizationId: string
  ) => void
}) {
  const [formData, setFormData] = useState<{
    name: string
    email: string
    password: string
    profileImage: string | null
    _pendingFile?: File | null
  }>({
    name: '',
    email: '',
    password: '',
    profileImage: null,
    _pendingFile: null
  })
  const [agents, setAgents] = useState<AgentFormState[]>([
    { name: '', email: '', password: '', phone: '', profileImage: null, _pendingFile: null }
  ])
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [managerNameError, setManagerNameError] = useState<string | null>(null)
  const [agentNameErrors, setAgentNameErrors] = useState<Record<number, string | null>>({})
  const [managerPasswordError, setManagerPasswordError] = useState<string | null>(null)
  const [managerEmailError, setManagerEmailError] = useState<string | null>(null)
  const [agentPasswordErrors, setAgentPasswordErrors] = useState<Record<number, string | null>>({})
  const [agentEmailErrors, setAgentEmailErrors] = useState<Record<number, string | null>>({})

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const sanitizedAgents = agents
      .map(agent => ({
        name: agent.name.trim(),
        email: agent.email.trim(),
        password: agent.password.trim(),
        phone: agent.phone || '',
        profileImage: agent.profileImage ?? undefined
      }))
      .filter(agent => agent.name && agent.email)

    if (sanitizedAgents.length === 0) {
      setFormError('Please add at least one agent before creating a manager.')
      return
    }

    const invalidAgent = sanitizedAgents.find(agent => validatePasswordLength(agent.password) !== null)
    if (invalidAgent) {
      setFormError(validatePasswordLength(invalidAgent.password) ?? 'Agent passwords must be between 8 and 16 characters.')
      return
    }

    setFormError(null)
    setLoading(true)

    try {
      // 1. Upload Manager Profile Image if pending
      let managerImageUrl = formData.profileImage
      if (formData._pendingFile) {
        try {
          managerImageUrl = await UploadService.uploadFile(formData._pendingFile, 'profile-photos')
        } catch (error) {
          console.error('Error uploading manager profile image:', error)
          setFormError('Failed to upload manager profile image. Please try again.')
          setLoading(false)
          return
        }
      }

      // 2. Upload Agent Profile Images if pending
      const agentsWithUrls = await Promise.all(
        agents.map(async (agent) => {
          let agentImageUrl = agent.profileImage
          if (agent._pendingFile) {
            try {
              agentImageUrl = await UploadService.uploadFile(agent._pendingFile, 'profile-photos')
            } catch (error) {
              console.error(`Error uploading agent image for ${agent.name}:`, error)
              // We'll continue without the image for this agent if it fails, or we could fail the whole thing
              // For now, let's keep the existing URL if any
            }
          }
          
          const { _pendingFile, ...restAgent } = agent
          return {
            ...restAgent,
            name: restAgent.name.trim(),
            email: restAgent.email.trim(),
            password: restAgent.password.trim(),
            phone: restAgent.phone || '',
            profileImage: agentImageUrl ?? undefined
          }
        })
      )

      const finalAgents = agentsWithUrls.filter(agent => agent.name && agent.email)

      await onCreate(
        {
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: formData.password,
          profileImage: managerImageUrl ?? undefined,
          agents: finalAgents
        },
        organization.id
      )
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string, originalValue?: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setManagerNameError(error)
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setManagerEmailError(error)
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setManagerPasswordError(error)
    }
  }

  const handleProfileImageChange = async (file?: File) => {
    if (!file) {
      setFormData(prev => ({ ...prev, profileImage: null, _pendingFile: null }))
      setImageError(null)
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setFormData(prev => ({ ...prev, profileImage: dataUrl, _pendingFile: file }))
      setImageError(null)
    } catch (error) {
      console.error('Error reading manager profile image:', error)
      setImageError('Unable to read profile image. Please try a different file.')
    }
  }

  const handleAgentChange = (index: number, field: 'name' | 'email' | 'password', value: string, originalValue?: string) => {
    setAgents(prevAgents =>
      prevAgents.map((agent, agentIndex) => {
        if (agentIndex !== index) {
          return agent
        }
        return { ...agent, [field]: value }
      })
    )
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setAgentNameErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setAgentEmailErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setAgentPasswordErrors(prev => ({ ...prev, [index]: error }))
    }
  }

  const handleAgentProfileImageChange = async (index: number, file?: File) => {
    if (!file) {
      setAgents(prevAgents =>
        prevAgents.map((agent, agentIndex) =>
          agentIndex === index ? { ...agent, profileImage: null, _pendingFile: null } : agent
        )
      )
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setAgents(prevAgents =>
        prevAgents.map((agent, agentIndex) =>
          agentIndex === index ? { ...agent, profileImage: dataUrl, _pendingFile: file } : agent
        )
      )
      setFormError(null)
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      setFormError('Unable to read profile image. Please try a different file.')
    }
  }

  const handleAddAgent = () => {
    setAgents(prevAgents => [...prevAgents, { name: '', email: '', password: '', profileImage: null, _pendingFile: null }])
  }

  const handleRemoveAgent = (index: number) => {
    setAgents(prevAgents => {
      if (prevAgents.length === 1) {
        return prevAgents
      }
      return prevAgents.filter((_, agentIndex) => agentIndex !== index)
    })
  }

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md max-h-[98vh] sm:max-h-[95vh] overflow-hidden transform transition-all">
        <div className="bg-gradient-to-r from-success to-success-light px-3 sm:px-6 py-3 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <div className="flex h-8 w-8 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Create Manager</h2>
                <p className="text-success-light text-xs sm:text-sm mt-1 truncate">for {organization.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0 cursor-pointer"
              aria-label="Close modal"
            >
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col max-h-[80vh]">
          <div className="flex-1 overflow-y-auto p-3 sm:p-6">
            <div className="space-y-4 sm:space-y-6">
              <div>
                <label htmlFor="name" className="block text-sm font-semibold text-neutral-900 mb-2">
                  Manager Name
                </label>
                <input
                  type="text"
                  id="name"
                  value={formData.name}
                  onChange={(e) => {
                    const originalValue = e.target.value
                    const sanitized = sanitizeAlphabeticInput(originalValue)
                    handleInputChange('name', sanitized, originalValue)
                  }}
                  maxLength={MAX_NAME_LENGTH}
                  className={`w-full px-3 sm:px-4 py-2 sm:py-3 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${managerNameError
                    ? 'border-error focus:ring-error focus:border-error'
                    : 'border-neutral-300 focus:ring-success focus:border-success'
                    }`}
                  placeholder="Enter manager name"
                  required
                />
                {managerNameError && (
                  <p className="mt-1 text-xs text-error" role="alert">
                    {managerNameError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-neutral-900 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  id="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  maxLength={MAX_EMAIL_LENGTH}
                  className={`w-full px-3 sm:px-4 py-2 sm:py-3 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${managerEmailError
                    ? 'border-error focus:ring-error focus:border-error'
                    : 'border-neutral-300 focus:ring-success focus:border-success'
                    }`}
                  placeholder="Enter email address"
                  required
                />
                {managerEmailError && (
                  <p className="mt-1 text-xs text-error" role="alert">
                    {managerEmailError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-semibold text-neutral-900 mb-2">
                  Password
                </label>
                <PasswordInput
                  id="password"
                  value={formData.password}
                  onChange={(e) => handleInputChange('password', e.target.value)}
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  className={`w-full px-3 sm:px-4 py-2 sm:py-3 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${managerPasswordError
                    ? 'border-error focus:ring-error focus:border-error'
                    : 'border-neutral-300 focus:ring-success focus:border-success'
                    }`}
                  placeholder="Enter Password"
                  required
                />
                {managerPasswordError && (
                  <p className="mt-1 text-xs text-error" role="alert">
                    {managerPasswordError}
                  </p>
                )}
                <p className="text-xs text-neutral-500 mt-1">
                  Password must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-neutral-900 mb-2">
                  Profile Image (Optional)
                </label>
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                    {formData.profileImage ? (
                      <img src={formData.profileImage} alt="Manager profile preview" className="h-full w-full object-cover" />
                    ) : (
                      <i className="fas fa-user-circle text-neutral-300 text-2xl"></i>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs sm:text-sm font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                      <i className="fas fa-upload mr-2"></i>
                      Upload
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        className="hidden"
                        onChange={(event) => handleProfileImageChange(event.target.files?.[0])}
                      />
                    </label>
                    {formData.profileImage && (
                      <button
                        type="button"
                        onClick={() => handleProfileImageChange(undefined)}
                        className="px-3 py-2 rounded-lg border border-neutral-300 text-xs sm:text-sm font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                      >
                        <i className="fas fa-times mr-2"></i>
                        Remove
                      </button>
                    )}
                    <p className="text-xs text-neutral-500 w-full">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                    {imageError && <p className="text-xs text-error w-full">{imageError}</p>}
                  </div>
                </div>
              </div>

              <div className="bg-neutral-50 p-3 sm:p-4 rounded-lg sm:rounded-xl">
                <h4 className="text-sm font-semibold text-neutral-900 mb-2">Organization Information</h4>
                <div className="space-y-2 text-xs sm:text-sm text-neutral-600">
                  <div className="flex justify-between">
                    <span>Organization:</span>
                    <span className="font-medium">{organization.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Email:</span>
                    <span className="font-medium">{organization.email}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Role:</span>
                    <span className="font-medium">Manager</span>
                  </div>
                </div>
              </div>

              <div className="bg-background-secondary p-3 sm:p-4 rounded-lg sm:rounded-xl border border-neutral-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h4 className="text-sm font-semibold text-neutral-900">Agents</h4>
                    <p className="text-xs text-neutral-500 mt-1">Add at least one agent to assign under this manager.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddAgent}
                    className="inline-flex items-center justify-center px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-white bg-primary rounded-lg sm:rounded-xl hover:bg-primary-dark transition-colors duration-200 shadow-sm"
                  >
                    <i className="fas fa-plus mr-2"></i>
                    Add Agent
                  </button>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  {agents.map((agent, index) => (
                    <div
                      key={`agent-${index}`}
                      className="bg-white border border-neutral-200 rounded-lg sm:rounded-xl p-3 sm:p-4 space-y-3 sm:space-y-4 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <h5 className="text-sm font-semibold text-neutral-800">Agent {index + 1}</h5>
                        {agents.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAgent(index)}
                            className="text-xs sm:text-sm font-semibold text-error hover:text-error-dark transition-colors duration-200"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                        <div className="sm:col-span-1">
                          <label className="block text-xs sm:text-sm font-medium text-neutral-700 mb-1">
                            Agent Name
                          </label>
                          <input
                            type="text"
                            value={agent.name}
                            onChange={(event) => {
                              const originalValue = event.target.value
                              const sanitized = sanitizeAlphabeticInput(originalValue)
                              handleAgentChange(index, 'name', sanitized, originalValue)
                            }}
                            maxLength={MAX_NAME_LENGTH}
                            className={`w-full px-3 sm:px-4 py-2 sm:py-2.5 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${agentNameErrors[index]
                              ? 'border-error focus:ring-error focus:border-error'
                              : 'border-neutral-300 focus:ring-primary focus:border-primary'
                              }`}
                            placeholder="Enter agent name"
                            required
                          />
                          {agentNameErrors[index] && (
                            <p className="mt-1 text-xs text-error" role="alert">
                              {agentNameErrors[index]}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-1">
                          <label className="block text-xs sm:text-sm font-medium text-neutral-700 mb-1">
                            Agent Email
                          </label>
                          <input
                            type="email"
                            value={agent.email}
                            onChange={(event) => handleAgentChange(index, 'email', event.target.value)}
                            maxLength={MAX_EMAIL_LENGTH}
                            className={`w-full px-3 sm:px-4 py-2 sm:py-2.5 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${agentEmailErrors[index]
                              ? 'border-error focus:ring-error focus:border-error'
                              : 'border-neutral-300 focus:ring-primary focus:border-primary'
                              }`}
                            placeholder="agent@example.com"
                            required
                          />
                          {agentEmailErrors[index] && (
                            <p className="mt-1 text-xs text-error" role="alert">
                              {agentEmailErrors[index]}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs sm:text-sm font-medium text-neutral-700 mb-1">
                            Password
                          </label>
                          <PasswordInput
                            value={agent.password}
                            onChange={(event) => handleAgentChange(index, 'password', event.target.value)}
                            minLength={MIN_PASSWORD_LENGTH}
                            maxLength={MAX_PASSWORD_LENGTH}
                            className={`w-full px-3 sm:px-4 py-2 sm:py-2.5 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${agentPasswordErrors[index]
                              ? 'border-error focus:ring-error focus:border-error'
                              : 'border-neutral-300 focus:ring-primary focus:border-primary'
                              }`}
                            placeholder={`Between ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`}
                            required
                          />
                          {agentPasswordErrors[index] && (
                            <p className="mt-1 text-xs text-error" role="alert">
                              {agentPasswordErrors[index]}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs sm:text-sm font-medium text-neutral-700 mb-1">
                            Profile Image (Optional)
                          </label>
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                              {agent.profileImage ? (
                                <img src={agent.profileImage} alt={`Agent ${index + 1} profile preview`} className="h-full w-full object-cover" />
                              ) : (
                                <i className="fas fa-user-circle text-neutral-300 text-xl"></i>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs sm:text-sm font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                                <i className="fas fa-upload mr-2"></i>
                                Upload
                                <input
                                  type="file"
                                  accept="image/jpeg,image/jpg,image/png,image/webp"
                                  className="hidden"
                                  onChange={(event) => handleAgentProfileImageChange(index, event.target.files?.[0])}
                                />
                              </label>
                              {agent.profileImage && (
                                <button
                                  type="button"
                                  onClick={() => handleAgentProfileImageChange(index, undefined)}
                                  className="px-3 py-2 rounded-lg border border-neutral-300 text-xs sm:text-sm font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                                >
                                  <i className="fas fa-times mr-2"></i>
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {formError && (
                  <p className="text-xs sm:text-sm text-error font-medium mt-3">{formError}</p>
                )}
              </div>
            </div>
          </div>
        </form>

        <div className="bg-neutral-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-neutral-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-neutral-600 flex items-center">
              <svg className="h-4 w-4 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="hidden sm:inline">Manager will be created with active status</span>
              <span className="sm:hidden">Manager will be active</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-neutral-700 bg-white border border-neutral-300 rounded-lg sm:rounded-xl hover:bg-neutral-50 transition-all duration-200 hover:shadow-md"
                disabled={loading}
              >
                <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={loading}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-success to-success-light rounded-lg sm:rounded-xl hover:from-success-light hover:to-success transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <svg className="h-4 w-4 mr-2 inline animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Creating...
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                    Create Manager
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Create Agent Modal Component
function CreateAgentModal({
  manager,
  organizationId,
  onClose,
  onCreate
}: {
  manager: CrmUserProfile
  organizationId: string
  onClose: () => void
  onCreate: (data: { name: string; email: string; password: string; phone?: string; profileImage?: string | null; agent_type?: 'human' | 'ai' }, managerId: string, organizationId: string) => void
}) {
  const [formData, setFormData] = useState<{
    name: string;
    email: string;
    password: string;
    phone: string;
    agent_type: 'human' | 'ai';
    profileImage: string | null;
    _pendingFile?: File | null;
  }>({
    name: '',
    email: '',
    password: '',
    phone: '',
    agent_type: 'human',
    profileImage: null,
    _pendingFile: null
  })
  const [loading, setLoading] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [agentNameError, setAgentNameError] = useState<string | null>(null)
  const [agentEmailError, setAgentEmailError] = useState<string | null>(null)
  const [agentPasswordError, setAgentPasswordError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      // Upload Profil Image if pending
      let profileImageUrl = formData.profileImage
      if (formData._pendingFile) {
        try {
          profileImageUrl = await UploadService.uploadFile(formData._pendingFile, 'profile-photos')
        } catch (error) {
          console.error('Error uploading agent profile image:', error)
          // Continue with original image or null
        }
      }

      await onCreate(
        {
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: formData.password,
          phone: formData.agent_type === 'human' ? formData.phone.trim() : '',
          agent_type: formData.agent_type,
          profileImage: profileImageUrl ?? undefined
        },
        manager.id,
        organizationId
      )
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string, originalValue?: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setAgentNameError(error)
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setAgentEmailError(error)
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setAgentPasswordError(error)
    }
  }

  const handleProfileImageChange = async (file?: File) => {
    if (!file) {
      setFormData(prev => ({ ...prev, profileImage: null, _pendingFile: null }))
      setImageError(null)
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setFormData(prev => ({ ...prev, profileImage: dataUrl, _pendingFile: file }))
      setImageError(null)
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      setImageError('Unable to read profile image. Please try a different file.')
    }
  }

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md max-h-[98vh] sm:max-h-[95vh] overflow-hidden transform transition-all">
        <div className="bg-gradient-primary px-3 sm:px-6 py-3 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <div className="flex h-8 w-8 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Create Agent</h2>
                <p className="text-primary-light text-xs sm:text-sm mt-1 truncate">under {manager.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0 cursor-pointer"
              aria-label="Close modal"
            >
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-3 sm:p-6">
          <div className="space-y-4 sm:space-y-6">
            <div>
              <label className="block text-sm font-semibold text-neutral-900 mb-2">
                Agent Type
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, agent_type: 'human' }))}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors ${formData.agent_type === 'human'
                    ? 'border-primary bg-primary/5 text-primary'
                    : 'border-neutral-300 text-neutral-600 hover:border-primary/40'
                    }`}
                >
                  <div className="font-semibold">Human Agent</div>
                  <div className="text-xs mt-1">Normal login and manual calling.</div>
                </button>
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, agent_type: 'ai', phone: '' }))}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors ${formData.agent_type === 'ai'
                    ? 'border-primary bg-primary/5 text-primary'
                    : 'border-neutral-300 text-neutral-600 hover:border-primary/40'
                    }`}
                >
                  <div className="font-semibold">AI Agent</div>
                  <div className="text-xs mt-1">AI outbound calls use this agent name.</div>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="agent-name" className="block text-sm font-semibold text-neutral-900 mb-2">
                Agent Name
              </label>
              <input
                type="text"
                id="agent-name"
                value={formData.name}
                onChange={(e) => {
                  const originalValue = e.target.value
                  const sanitized = sanitizeAlphabeticInput(originalValue)
                  handleInputChange('name', sanitized, originalValue)
                }}
                maxLength={MAX_NAME_LENGTH}
                className={`w-full px-3 sm:px-4 py-2 sm:py-3 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${agentNameError
                  ? 'border-error focus:ring-error focus:border-error'
                  : 'border-neutral-300 focus:ring-primary focus:border-primary'
                  }`}
                placeholder="Enter agent name"
                required
              />
              {agentNameError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {agentNameError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="agent-email" className="block text-sm font-semibold text-neutral-900 mb-2">
                Email Address
              </label>
              <input
                type="email"
                id="agent-email"
                value={formData.email}
                onChange={(e) => {
                  const originalValue = e.target.value
                  handleInputChange('email', originalValue, originalValue)
                }}
                maxLength={MAX_EMAIL_LENGTH}
                className={`w-full px-3 sm:px-4 py-2 sm:py-3 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${agentEmailError
                  ? 'border-error focus:ring-error focus:border-error'
                  : 'border-neutral-300 focus:ring-primary focus:border-primary'
                  }`}
                placeholder="Enter email address"
                required
              />
              {agentEmailError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {agentEmailError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="agent-password" className="block text-sm font-semibold text-neutral-900 mb-2">
                Password
              </label>
              <PasswordInput
                id="agent-password"
                value={formData.password}
                onChange={(e) => {
                  const originalValue = e.target.value
                  handleInputChange('password', originalValue, originalValue)
                }}
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={MAX_PASSWORD_LENGTH}
                className={`w-full px-3 sm:px-4 py-2 sm:py-3 border rounded-lg sm:rounded-xl focus:ring-2 transition-colors duration-200 ${agentPasswordError
                  ? 'border-error focus:ring-error focus:border-error'
                  : 'border-neutral-300 focus:ring-primary focus:border-primary'
                  }`}
                placeholder="Enter Password"
                required
              />
              {agentPasswordError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {agentPasswordError}
                </p>
              )}
              <p className="text-xs text-neutral-500 mt-1">
                Password must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
              </p>
            </div>

            {formData.agent_type === 'human' && (
              <div>
                <label htmlFor="agent-phone" className="block text-sm font-semibold text-neutral-900 mb-2">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  id="agent-phone"
                  value={formData.phone}
                  onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-neutral-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-primary focus:border-primary"
                  placeholder="+91XXXXXXXXXX"
                  required={formData.agent_type === 'human'}
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-neutral-900 mb-2">
                Profile Image (Optional)
              </label>
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                  {formData.profileImage ? (
                    <img src={formData.profileImage} alt="Agent profile preview" className="h-full w-full object-cover" />
                  ) : (
                    <i className="fas fa-user-circle text-neutral-300 text-2xl"></i>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs sm:text-sm font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                    <i className="fas fa-upload mr-2"></i>
                    Upload
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => handleProfileImageChange(event.target.files?.[0])}
                    />
                  </label>
                  {formData.profileImage && (
                    <button
                      type="button"
                      onClick={() => handleProfileImageChange(undefined)}
                      className="px-3 py-2 rounded-lg border border-neutral-300 text-xs sm:text-sm font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                    >
                      <i className="fas fa-times mr-2"></i>
                      Remove
                    </button>
                  )}
                  <p className="text-xs text-neutral-500 w-full">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                  {imageError && <p className="text-xs text-error w-full">{imageError}</p>}
                </div>
              </div>
            </div>

            <div className="bg-neutral-50 p-3 sm:p-4 rounded-lg sm:rounded-xl">
              <h4 className="text-sm font-semibold text-neutral-900 mb-2">Assignment Information</h4>
              <div className="space-y-2 text-xs sm:text-sm text-neutral-600">
                <div className="flex justify-between">
                  <span>Manager:</span>
                  <span className="font-medium">{manager.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Manager Email:</span>
                  <span className="font-medium">{manager.email}</span>
                </div>
                <div className="flex justify-between">
                  <span>Role:</span>
                  <span className="font-medium">Agent</span>
                </div>
              </div>
            </div>
          </div>
        </form>

        <div className="bg-neutral-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-neutral-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-neutral-600 flex items-center">
              <svg className="h-4 w-4 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="hidden sm:inline">Agent will be created with active status</span>
              <span className="sm:hidden">Agent will be active</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-neutral-700 bg-white border border-neutral-300 rounded-lg sm:rounded-xl hover:bg-neutral-50 transition-all duration-200 hover:shadow-md"
                disabled={loading}
              >
                <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={loading}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-gradient-primary rounded-lg sm:rounded-xl hover:bg-primary-dark transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <svg className="h-4 w-4 mr-2 inline animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Creating...
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4 mr-2 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    Create Agent
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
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

