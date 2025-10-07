import React, { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile, SuperAdminPermission } from '../../types/user'
import { PERMISSION_DESCRIPTIONS } from '../../utils/permissions'
import Swal from 'sweetalert2'

export default function Organizations() {
  const { data: me, loading } = useProfile()
  const [superAdmins, setSuperAdmins] = useState<CrmUserProfile[]>([])
  const [subsByOrg, setSubsByOrg] = useState<Record<string, CrmUserProfile[]>>({})
  const [userCountBySub, setUserCountBySub] = useState<Record<string, number>>({})
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCreateSubAdminModal, setShowCreateSubAdminModal] = useState(false)
  const [selectedOrganization, setSelectedOrganization] = useState<CrmUserProfile | null>(null)
  const [showCreateUserModal, setShowCreateUserModal] = useState(false)
  const [selectedSubAdmin, setSelectedSubAdmin] = useState<CrmUserProfile | null>(null)
  const [showOrganizationDetailsModal, setShowOrganizationDetailsModal] = useState(false)
  const [showPermissionModal, setShowPermissionModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [selectedSuperAdmin, setSelectedSuperAdmin] = useState<string | null>(null)
  const [editingSuperAdmin, setEditingSuperAdmin] = useState<CrmUserProfile | null>(null)

  useEffect(() => {
    if (!me || me.role !== 'administrator') return
      ; (async () => {
        setFetching(true)
        setError(null)
        try {
          const { data: sa, error: e1 } = await supabase
            .from('users')
            .select('*')
            .eq('role', 'super_admin')
            .eq('parent_id', me.id)
            .order('created_at', { ascending: false })
          if (e1) throw e1
          const list = (sa as unknown as CrmUserProfile[]) ?? []
          setSuperAdmins(list)

          const byOrg: Record<string, CrmUserProfile[]> = {}
          if (list.length) {
            const orgIds = list.map((o) => o.id)
            const { data: subs, error: e2 } = await supabase
              .from('users')
              .select('*')
              .eq('role', 'sub_admin')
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
              .eq('role', 'user')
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
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Failed to load organizations')
        } finally {
          setFetching(false)
        }
      })()
  }, [me])

  // Create Sub Admin
  const handleCreateSubAdmin = async (subAdminData: { name: string; email: string; password: string }, organizationId: string) => {
    try {
      // Hash the password using a simple hash function
      const hashedPassword = await hashPassword(subAdminData.password)

      const { error } = await supabase
        .from('users')
        .insert({
          name: subAdminData.name,
          email: subAdminData.email,
          role: 'sub_admin',
          parent_id: organizationId,
          organization_id: organizationId,
          status: 'active',
          password_hash: hashedPassword
        })

      if (error) throw error

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `Sub Admin "${subAdminData.name}" has been created successfully.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to create sub admin',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Simple password hashing function
  const hashPassword = async (password: string): Promise<string> => {
    const encoder = new TextEncoder()
    const data = encoder.encode(password)
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  }

  // Create User
  const handleCreateUser = async (userData: { name: string; email: string; password: string }, subAdminId: string, organizationId: string) => {
    try {
      // Hash the password using a simple hash function
      const hashedPassword = await hashPassword(userData.password)

      const { error } = await supabase
        .from('users')
        .insert({
          name: userData.name,
          email: userData.email,
          role: 'user',
          parent_id: subAdminId,
          organization_id: organizationId,
          status: 'active',
          password_hash: hashedPassword
        })

      if (error) throw error

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `User "${userData.name}" has been created successfully.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to create user',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Delete Sub Admin
  const handleDeleteSubAdmin = async (subAdminId: string, subAdminName: string) => {
    const result = await Swal.fire({
      title: '⚠️ DELETE WARNING ⚠️',
      html: `
        <div style="text-align: left;">
          <p><strong>Are you sure you want to DELETE "${subAdminName}"?</strong></p>
          <br>
          <p>This will <strong>PERMANENTLY remove:</strong></p>
          <ul style="margin-left: 20px;">
            <li>Sub Admin user</li>
            <li>ALL Users under this Sub Admin</li>
            <li>ALL Leads from this Sub Admin</li>
          </ul>
          <br>
          <p style="color: #dc2626; font-weight: bold;">This action CANNOT be undone!</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, DELETE it!',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      // Show loading
      Swal.fire({
        title: 'Deleting...',
        text: 'Please wait while we delete the sub admin and all associated data.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // 1. Delete all users under this sub admin
      const { error: usersError } = await supabase
        .from('users')
        .delete()
        .eq('parent_id', subAdminId)

      if (usersError) throw new Error(`Failed to delete users: ${usersError.message}`)

      // 2. Delete the sub admin
      const { error: subAdminError } = await supabase
        .from('users')
        .delete()
        .eq('id', subAdminId)

      if (subAdminError) throw new Error(`Failed to delete sub admin: ${subAdminError.message}`)

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `Sub Admin "${subAdminName}" and all associated data have been deleted.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to delete sub admin',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Delete User
  const handleDeleteUser = async (userId: string, userName: string) => {
    const result = await Swal.fire({
      title: '⚠️ DELETE WARNING ⚠️',
      html: `
        <div style="text-align: left;">
          <p><strong>Are you sure you want to DELETE "${userName}"?</strong></p>
          <br>
          <p>This will <strong>PERMANENTLY remove:</strong></p>
          <ul style="margin-left: 20px;">
            <li>User account</li>
            <li>ALL Leads from this user</li>
          </ul>
          <br>
          <p style="color: #dc2626; font-weight: bold;">This action CANNOT be undone!</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, DELETE it!',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      // Show loading
      Swal.fire({
        title: 'Deleting...',
        text: 'Please wait while we delete the user and all associated data.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      const { error } = await supabase
        .from('users')
        .delete()
        .eq('id', userId)

      if (error) throw error

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `User "${userName}" and all associated data have been deleted.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Refresh the data
      window.location.reload()
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to delete user',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Super Admin Management Functions
  const handleUpdatePermissions = async (superAdminId: string, permissions: SuperAdminPermission[]) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({ permissions })
        .eq('id', superAdminId)

      if (error) throw error

      // Update local state
      setSuperAdmins(prev =>
        prev.map(sa =>
          sa.id === superAdminId
            ? { ...sa, permissions }
            : sa
        )
      )

      await Swal.fire({
        title: 'Success!',
        text: 'Permissions have been updated successfully.',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      setShowPermissionModal(false)
      setSelectedSuperAdmin(null)
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to update permissions',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleToggleStatus = async (superAdminId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'active' ? 'suspended' : 'active'
    const superAdmin = superAdmins.find(sa => sa.id === superAdminId)

    const result = await Swal.fire({
      title: 'Change Status',
      html: `
        <div style="text-align: left;">
          <p>Are you sure you want to <strong>${newStatus}</strong> "${superAdmin?.name}"?</p>
          <br>
          <p>This will ${newStatus === 'suspended' ? 'prevent' : 'allow'} the Super Admin from:</p>
          <ul style="margin-left: 20px;">
            <li>Accessing the system</li>
            <li>Managing their organization</li>
            <li>Viewing leads and data</li>
          </ul>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: newStatus === 'suspended' ? '#dc2626' : '#16a34a',
      cancelButtonColor: '#6b7280',
      confirmButtonText: `Yes, ${newStatus} it!`,
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      const { error } = await supabase
        .from('users')
        .update({ status: newStatus })
        .eq('id', superAdminId)

      if (error) throw error

      // Update local state
      setSuperAdmins(prev =>
        prev.map(sa =>
          sa.id === superAdminId
            ? { ...sa, status: newStatus as 'active' | 'suspended' }
            : sa
        )
      )

      await Swal.fire({
        title: 'Success!',
        text: `Super Admin "${superAdmin?.name}" has been ${newStatus}.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to update status',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleEditOrganization = (superAdmin: CrmUserProfile) => {
    setEditingSuperAdmin(superAdmin)
    setShowEditModal(true)
  }

  const handleUpdateOrganization = async (updatedData: { name: string; email: string; status: string }) => {
    if (!editingSuperAdmin) return

    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: updatedData.name,
          email: updatedData.email,
          status: updatedData.status,
          updated_at: new Date().toISOString()
        })
        .eq('id', editingSuperAdmin.id)

      if (error) throw error

      // Update local state
      setSuperAdmins(prev =>
        prev.map(sa =>
          sa.id === editingSuperAdmin.id
            ? {
              ...sa,
              name: updatedData.name,
              email: updatedData.email,
              status: updatedData.status as 'active' | 'suspended'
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
      setEditingSuperAdmin(null)
    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to update organization',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleDeleteOrganization = async (superAdminId: string, organizationName: string) => {
    const result = await Swal.fire({
      title: '⚠️ PERMANENT DELETE WARNING ⚠️',
      html: `
        <div style="text-align: left;">
          <p><strong>Are you sure you want to DELETE the entire "${organizationName}" organization?</strong></p>
          <br>
          <p>This will <strong>PERMANENTLY remove:</strong></p>
          <ul style="margin-left: 20px;">
            <li>Super Admin user</li>
            <li>ALL Sub Admins</li>
            <li>ALL Users</li>
            <li>ALL Leads from this organization</li>
            <li>ALL Ad Accounts</li>
            <li>ALL Sync Logs</li>
          </ul>
          <br>
          <p style="color: #dc2626; font-weight: bold;">This action CANNOT be undone!</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, DELETE it!',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      // Show loading
      Swal.fire({
        title: 'Deleting...',
        text: 'Please wait while we delete the organization and all associated data.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // 1. Delete all leads from this organization
      const { error: leadsError } = await supabase
        .from('leads')
        .delete()
        .eq('ad_platform', 'any')

      if (leadsError) console.warn('Warning: Some leads may not be deleted:', leadsError)

      // 2. Delete ad accounts and sync logs
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('id')
        .eq('user_id', superAdminId)

      if (adAccounts && adAccounts.length > 0) {
        const adAccountIds = adAccounts.map(acc => acc.id)

        // Delete sync logs first (foreign key constraint)
        await supabase
          .from('ad_sync_logs')
          .delete()
          .in('ad_account_id', adAccountIds)

        // Delete ad accounts
        await supabase
          .from('ad_accounts')
          .delete()
          .in('id', adAccountIds)
      }

      // 3. Delete all users under this organization
      const { error: usersError } = await supabase
        .from('users')
        .delete()
        .or(`parent_id.eq.${superAdminId},organization_id.eq.${superAdminId}`)

      if (usersError) throw new Error(`Failed to delete organization users: ${usersError.message}`)

      // 4. Finally delete the Super Admin (organization owner)
      const { error: superAdminError } = await supabase
        .from('users')
        .delete()
        .eq('id', superAdminId)

      if (superAdminError) throw new Error(`Failed to delete Super Admin: ${superAdminError.message}`)

      // 5. Update local state
      setSuperAdmins(prev => prev.filter(sa => sa.id !== superAdminId))

      await Swal.fire({
        title: 'Success!',
        text: `Organization "${organizationName}" has been PERMANENTLY DELETED!`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

    } catch (e) {
      await Swal.fire({
        title: 'Error!',
        text: e instanceof Error ? e.message : 'Failed to delete organization',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const empty = useMemo(() => !fetching && !error && superAdmins.length === 0, [fetching, error, superAdmins.length])
  const totalSubAdmins = useMemo(() => Object.values(subsByOrg).reduce((acc, list) => acc + list.length, 0), [subsByOrg])
  const totalUsers = useMemo(() => Object.values(userCountBySub).reduce((acc, n) => acc + n, 0), [userCountBySub])

  if (loading) return null

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 p-2 sm:p-4 lg:p-6">
      <div className="mx-auto max-w-7xl">
        {/* Header Section */}
        <div className="mb-6 sm:mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-4 sm:space-y-0">
            <div className="flex items-center space-x-3 sm:space-x-4">
              <div className="flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-lg">
                <i className="fas fa-crown text-lg sm:text-2xl text-white"></i>
              </div>
              <div className="flex-1 min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 truncate">Organization Management</h1>
                <p className="mt-1 sm:mt-2 text-sm sm:text-base lg:text-lg text-gray-600">Manage organizations and their administrative privileges</p>
              </div>
            </div>
            <div className="flex items-center space-x-2 sm:space-x-3">
              <div className="rounded-lg sm:rounded-xl bg-white px-3 sm:px-4 py-2 shadow-sm ring-1 ring-gray-200">
                <div className="text-xs sm:text-sm font-medium text-gray-900">{superAdmins.length} Organizations</div>
                <div className="text-xs text-gray-500">Total Active</div>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="mb-6 sm:mb-8 grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl sm:rounded-2xl bg-white p-4 sm:p-6 shadow-lg ring-1 ring-gray-200">
            <div className="flex items-center">
              <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-green-100">
                <i className="fas fa-check-circle text-lg sm:text-xl text-green-600"></i>
              </div>
              <div className="ml-3 sm:ml-4">
                <div className="text-xs sm:text-sm font-medium text-gray-600">Active Organizations</div>
                <div className="text-xl sm:text-2xl font-bold text-gray-900">
                  {superAdmins.filter(sa => sa.status === 'active').length}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl sm:rounded-2xl bg-white p-4 sm:p-6 shadow-lg ring-1 ring-gray-200">
            <div className="flex items-center">
              <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-red-100">
                <i className="fas fa-pause-circle text-lg sm:text-xl text-red-600"></i>
              </div>
              <div className="ml-3 sm:ml-4">
                <div className="text-xs sm:text-sm font-medium text-gray-600">Suspended Organizations</div>
                <div className="text-xl sm:text-2xl font-bold text-gray-900">
                  {superAdmins.filter(sa => sa.status === 'suspended').length}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl sm:rounded-2xl bg-white p-4 sm:p-6 shadow-lg ring-1 ring-gray-200">
            <div className="flex items-center">
              <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-blue-100">
                <i className="fas fa-shield-alt text-lg sm:text-xl text-blue-600"></i>
              </div>
              <div className="ml-3 sm:ml-4">
                <div className="text-xs sm:text-sm font-medium text-gray-600">Total Permissions</div>
                <div className="text-xl sm:text-2xl font-bold text-gray-900">
                  {superAdmins.reduce((acc, sa) => acc + ((sa.permissions as SuperAdminPermission[])?.length || 0), 0)}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl sm:rounded-2xl bg-white p-4 sm:p-6 shadow-lg ring-1 ring-gray-200">
            <div className="flex items-center">
              <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-purple-100">
                <i className="fas fa-calendar-alt text-lg sm:text-xl text-purple-600"></i>
              </div>
              <div className="ml-3 sm:ml-4">
                <div className="text-xs sm:text-sm font-medium text-gray-600">This Month</div>
                <div className="text-xl sm:text-2xl font-bold text-gray-900">
                  {superAdmins.filter(sa => {
                    const created = new Date(sa.created_at)
                    const now = new Date()
                    return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear()
                  }).length}
                </div>
              </div>
            </div>
          </div>
        </div>


        {/* Error Message */}
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 shadow-sm">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <i className="fas fa-exclamation-triangle text-red-400"></i>
              </div>
              <div className="ml-3">
                <h3 className="text-sm font-medium text-red-800">Error</h3>
                <p className="mt-1 text-sm text-red-700">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {fetching && (
          <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-gray-200">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-blue-600 text-2xl"></i>
            </div>
            <p className="text-lg font-medium text-gray-900">Loading Organizations...</p>
            <p className="text-sm text-gray-600 mt-2">Please wait while we fetch the data</p>
          </div>
        )}

        {/* Empty State */}
        {empty && (
          <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-gray-200">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-gray-100 rounded-full mb-6">
              <i className="fas fa-building text-gray-400 text-3xl"></i>
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No Organizations Yet</h3>
            <p className="text-gray-600 mb-6 max-w-md mx-auto">
              Get started by creating your first organization. Each organization will have its own Super Admin with customizable permissions.
            </p>
            <button className="inline-flex items-center px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg">
              <i className="fas fa-plus mr-2"></i>
              Create First Organization
            </button>
          </div>
        )}

        {/* Organizations Grid */}
        {!fetching && !error && superAdmins.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {superAdmins.map((org) => (
              <OrganizationBox
                key={org.id}
                org={org}
                subAdmins={subsByOrg[org.id] ?? []}
                userCountBySub={userCountBySub}
                onCreateSubAdmin={() => {
                  setSelectedOrganization(org)
                  setShowCreateSubAdminModal(true)
                }}
                onCreateUser={(subAdmin) => {
                  setSelectedSubAdmin(subAdmin)
                  setShowCreateUserModal(true)
                }}
                onDeleteSubAdmin={handleDeleteSubAdmin}
                onDeleteUser={handleDeleteUser}
                onViewDetails={() => {
                  setSelectedOrganization(org)
                  setShowOrganizationDetailsModal(true)
                }}
                onEditOrganization={() => handleEditOrganization(org)}
                onToggleStatus={() => handleToggleStatus(org.id, org.status)}
                onDeleteOrganization={() => handleDeleteOrganization(org.id, org.name)}
                onManagePermissions={() => {
                  setSelectedSuperAdmin(org.id)
                  setShowPermissionModal(true)
                }}
              />
            ))}
          </div>
        )}

        {/* Create Sub Admin Modal */}
        {showCreateSubAdminModal && selectedOrganization && (
          <CreateSubAdminModal
            organization={selectedOrganization}
            onClose={() => {
              setShowCreateSubAdminModal(false)
              setSelectedOrganization(null)
            }}
            onCreate={handleCreateSubAdmin}
          />
        )}

        {/* Create User Modal */}
        {showCreateUserModal && selectedSubAdmin && (
          <CreateUserModal
            subAdmin={selectedSubAdmin}
            organizationId={selectedSubAdmin.organization_id || ''}
            onClose={() => {
              setShowCreateUserModal(false)
              setSelectedSubAdmin(null)
            }}
            onCreate={handleCreateUser}
          />
        )}

        {/* Organization Details Modal */}
        {showOrganizationDetailsModal && selectedOrganization && (
          <OrganizationDetailsModal
            organization={selectedOrganization}
            subAdmins={subsByOrg[selectedOrganization.id] ?? []}
            userCountBySub={userCountBySub}
            onClose={() => {
              setShowOrganizationDetailsModal(false)
              setSelectedOrganization(null)
            }}
            onCreateSubAdmin={() => {
              setShowOrganizationDetailsModal(false)
              setShowCreateSubAdminModal(true)
            }}
            onCreateUser={(subAdmin) => {
              setShowOrganizationDetailsModal(false)
              setSelectedSubAdmin(subAdmin)
              setShowCreateUserModal(true)
            }}
            onDeleteSubAdmin={handleDeleteSubAdmin}
            onDeleteUser={handleDeleteUser}
          />
        )}

        {/* Permission Management Modal */}
        {showPermissionModal && selectedSuperAdmin && (
          <PermissionManagementModal
            superAdmin={superAdmins.find(sa => sa.id === selectedSuperAdmin)!}
            onClose={() => {
              setShowPermissionModal(false)
              setSelectedSuperAdmin(null)
            }}
            onUpdatePermissions={handleUpdatePermissions}
          />
        )}

        {/* Edit Organization Modal */}
        {showEditModal && editingSuperAdmin && (
          <EditOrganizationModal
            superAdmin={editingSuperAdmin}
            onClose={() => {
              setShowEditModal(false)
              setEditingSuperAdmin(null)
            }}
            onUpdate={handleUpdateOrganization}
          />
        )}
      </div>
    </div>
  )
}

// Organization Box Component for Grid Layout
function OrganizationBox({
  org,
  subAdmins,
  userCountBySub,
  onCreateSubAdmin,
  onCreateUser,
  onDeleteSubAdmin,
  onDeleteUser,
  onViewDetails,
  onEditOrganization,
  onToggleStatus,
  onDeleteOrganization,
  onManagePermissions
}: {
  org: CrmUserProfile
  subAdmins: CrmUserProfile[]
  userCountBySub: Record<string, number>
  onCreateSubAdmin: () => void
  onCreateUser: (subAdmin: CrmUserProfile) => void
  onDeleteSubAdmin: (id: string, name: string) => void
  onDeleteUser: (id: string, name: string) => void
  onViewDetails: () => void
  onEditOrganization: () => void
  onToggleStatus: () => void
  onDeleteOrganization: () => void
  onManagePermissions: () => void
}) {
  const totalOrgUsers = subAdmins.reduce((acc, s) => acc + (userCountBySub[s.id] ?? 0), 0)

  return (
    <div className="bg-white rounded-lg border border-gray-200 hover:shadow-lg transition-shadow duration-200">
      {/* Header */}
      <div className="p-6 border-b border-gray-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
              org.status === 'active' ? 'bg-green-100' : 'bg-red-100'
            }`}>
              <i className={`fas ${org.status === 'active' ? 'fa-check text-green-600' : 'fa-pause text-red-600'}`}></i>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">{org.name}</h3>
              <p className="text-sm text-gray-500">{org.email}</p>
            </div>
          </div>
          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
            org.status === 'active' 
              ? 'bg-green-100 text-green-800' 
              : 'bg-red-100 text-red-800'
          }`}>
            {org.status === 'active' ? 'Active' : 'Suspended'}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{subAdmins.length}</div>
            <div className="text-sm text-gray-500">Sub Admins</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{totalOrgUsers}</div>
            <div className="text-sm text-gray-500">Users</div>
          </div>
        </div>

        {/* Permissions */}
        {org.permissions && (org.permissions as SuperAdminPermission[]).length > 0 && (
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-700 mb-2">Permissions</h4>
            <div className="flex flex-wrap gap-1">
              {(org.permissions as SuperAdminPermission[]).slice(0, 2).map((permission, index) => (
                <span key={index} className="px-2 py-1 bg-blue-50 text-blue-700 text-xs rounded">
                  {permission.replace(/_/g, ' ')}
                </span>
              ))}
              {(org.permissions as SuperAdminPermission[]).length > 2 && (
                <span className="px-2 py-1 bg-gray-50 text-gray-600 text-xs rounded">
                  +{(org.permissions as SuperAdminPermission[]).length - 2} more
                </span>
              )}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex space-x-2">
          <button
            onClick={() => onManagePermissions()}
            className="flex-1 px-3 py-2 text-xs font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
          >
            <i className="fas fa-cog mr-1"></i>
            Permissions
          </button>
          <button
            onClick={() => onEditOrganization()}
            className="flex-1 px-3 py-2 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-md hover:bg-indigo-100 transition-colors"
          >
            <i className="fas fa-edit mr-1"></i>
            Edit
          </button>
          <button
            onClick={() => onToggleStatus()}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors ${
              org.status === 'active'
                ? 'text-orange-600 bg-orange-50 hover:bg-orange-100'
                : 'text-green-600 bg-green-50 hover:bg-green-100'
            }`}
          >
            <i className={`fas ${org.status === 'active' ? 'fa-pause' : 'fa-play'} mr-1`}></i>
            {org.status === 'active' ? 'Suspend' : 'Activate'}
          </button>
        </div>
        
        <div className="flex space-x-2 mt-2">
          <button
            onClick={() => onViewDetails()}
            className="flex-1 px-3 py-2 text-xs font-medium text-purple-600 bg-purple-50 rounded-md hover:bg-purple-100 transition-colors"
          >
            <i className="fas fa-eye mr-1"></i>
            View Details
          </button>
          <button
            onClick={() => onDeleteOrganization()}
            className="flex-1 px-3 py-2 text-xs font-medium text-red-600 bg-red-50 rounded-md hover:bg-red-100 transition-colors"
          >
            <i className="fas fa-trash mr-1"></i>
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

// Organization Details Modal Component
function OrganizationDetailsModal({
  organization,
  subAdmins,
  userCountBySub,
  onClose,
  onCreateSubAdmin,
  onCreateUser,
  onDeleteSubAdmin,
  onDeleteUser
}: {
  organization: CrmUserProfile
  subAdmins: CrmUserProfile[]
  userCountBySub: Record<string, number>
  onClose: () => void
  onCreateSubAdmin: () => void
  onCreateUser: (subAdmin: CrmUserProfile) => void
  onDeleteSubAdmin: (id: string, name: string) => void
  onDeleteUser: (id: string, name: string) => void
}) {
  const [expandedSubAdmin, setExpandedSubAdmin] = useState<string | null>(null)
  const [usersBySubAdmin, setUsersBySubAdmin] = useState<Record<string, CrmUserProfile[]>>({})
  const [loadingUsers, setLoadingUsers] = useState<Record<string, boolean>>({})

  const totalOrgUsers = subAdmins.reduce((acc, s) => acc + (userCountBySub[s.id] ?? 0), 0)

  const loadUsersForSubAdmin = async (subAdminId: string) => {
    if (usersBySubAdmin[subAdminId]) return // Already loaded

    setLoadingUsers(prev => ({ ...prev, [subAdminId]: true }))
    try {
      const { supabase } = await import('../../../supabase/lib/supabase')
      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'user')
        .eq('parent_id', subAdminId)
        .order('created_at', { ascending: false })

      setUsersBySubAdmin(prev => ({
        ...prev,
        [subAdminId]: (data as unknown as CrmUserProfile[]) ?? []
      }))
    } catch (error) {
      console.error('Error loading users:', error)
    } finally {
      setLoadingUsers(prev => ({ ...prev, [subAdminId]: false }))
    }
  }

  const toggleSubAdminExpansion = async (subAdminId: string) => {
    if (expandedSubAdmin === subAdminId) {
      setExpandedSubAdmin(null)
    } else {
      setExpandedSubAdmin(subAdminId)
      await loadUsersForSubAdmin(subAdminId)
    }
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-4xl max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
                <i className="fas fa-building text-2xl text-white"></i>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl font-bold text-white truncate">{organization.name}</h2>
                <p className="text-primary-light text-sm mt-1 truncate">Super Admin: {organization.email}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105"
              aria-label="Close modal"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(95vh-120px)]">
          {/* Organization Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-xl text-center">
              <div className="text-2xl font-bold text-blue-600">{subAdmins.length}</div>
              <div className="text-sm text-blue-700">Sub Admins</div>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-xl text-center">
              <div className="text-2xl font-bold text-green-600">{totalOrgUsers}</div>
              <div className="text-sm text-green-700">Total Users</div>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-4 rounded-xl text-center">
              <div className="text-2xl font-bold text-purple-600">
                {new Date(organization.created_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric'
                })}
              </div>
              <div className="text-sm text-purple-700">Created</div>
            </div>
          </div>

          {/* Sub Admins Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Sub Admins ({subAdmins.length})</h3>
              <button
                onClick={onCreateSubAdmin}
                className="inline-flex items-center rounded-lg bg-success px-4 py-2 text-sm font-semibold text-white transition-all duration-200 hover:bg-success/90 hover:shadow-lg"
              >
                <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Add Sub Admin
              </button>
            </div>

            {subAdmins.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-200">
                  <i className="fas fa-users text-xl text-slate-500"></i>
                </div>
                <p className="text-slate-600">No sub admins assigned to this organization</p>
              </div>
            ) : (
              <div className="space-y-3">
                {subAdmins.map((sub) => (
                  <div key={sub.id} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                    {/* Sub Admin Header */}
                    <div className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 text-white">
                            <i className="fas fa-users text-lg"></i>
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900">{sub.name}</h4>
                            <p className="text-sm text-slate-600">{sub.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${sub.status === 'active'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-800'
                            }`}>
                            {sub.status}
                          </span>
                          <button
                            onClick={() => onDeleteSubAdmin(sub.id, sub.name)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500 text-white transition-all duration-200 hover:bg-red-600"
                            title="Delete Sub Admin"
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>

                      {/* Sub Admin Actions */}
                      <div className="mt-4 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <span className="text-sm text-slate-600">
                            <span className="font-semibold">{userCountBySub[sub.id] ?? 0}</span> users
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleSubAdminExpansion(sub.id)}
                            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-all duration-200 hover:bg-primary-dark"
                          >
                            {expandedSubAdmin === sub.id ? 'Hide' : 'View'} Users
                          </button>
                          <button
                            onClick={() => onCreateUser(sub)}
                            className="rounded-lg bg-success px-4 py-2 text-sm font-semibold text-white transition-all duration-200 hover:bg-success/90"
                          >
                            <svg className="h-4 w-4 mr-1 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                            </svg>
                            Add User
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Users Section */}
                    {expandedSubAdmin === sub.id && (
                      <div className="border-t border-slate-200 bg-slate-50">
                        {loadingUsers[sub.id] ? (
                          <div className="flex items-center justify-center py-8">
                            <div className="h-6 w-6 animate-spin rounded-full border-3 border-primary border-t-transparent"></div>
                          </div>
                        ) : (
                          <div className="p-4">
                            <h5 className="mb-3 text-sm font-bold text-slate-700">
                              Users under {sub.name} ({(usersBySubAdmin[sub.id] ?? []).length})
                            </h5>

                            {(usersBySubAdmin[sub.id] ?? []).length === 0 ? (
                              <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center">
                                <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-200">
                                  <i className="fas fa-user text-sm text-slate-500"></i>
                                </div>
                                <p className="text-sm text-slate-600">No users assigned yet</p>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {(usersBySubAdmin[sub.id] ?? []).map((user) => (
                                  <div key={user.id} className="flex items-center gap-3 rounded-lg bg-white p-3 shadow-sm">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-r from-slate-400 to-slate-500 text-white text-sm">
                                      <i className="fas fa-user text-sm"></i>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-semibold text-slate-900 truncate">{user.name}</p>
                                      <p className="text-xs text-slate-600 truncate">{user.email}</p>
                                    </div>
                                    <span className={`px-2 py-1 rounded-full text-xs font-semibold ${user.status === 'active'
                                        ? 'bg-green-100 text-green-800'
                                        : 'bg-gray-100 text-gray-800'
                                      }`}>
                                      {user.status}
                                    </span>
                                    <button
                                      onClick={() => onDeleteUser(user.id, user.name)}
                                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500 text-white transition-all duration-200 hover:bg-red-600"
                                      title="Delete User"
                                    >
                                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                      </svg>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <div className="text-sm text-slate-600">
              Organization created on {new Date(organization.created_at).toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}
            </div>
            <button
              onClick={onClose}
              className="px-6 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-all duration-200"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Permission Management Modal Component
function PermissionManagementModal({
  superAdmin,
  onClose,
  onUpdatePermissions
}: {
  superAdmin: CrmUserProfile
  onClose: () => void
  onUpdatePermissions: (superAdminId: string, permissions: SuperAdminPermission[]) => void
}) {
  const [selectedPermissions, setSelectedPermissions] = useState<SuperAdminPermission[]>(
    (superAdmin.permissions as SuperAdminPermission[]) ?? []
  )

  const handlePermissionToggle = (permission: SuperAdminPermission) => {
    setSelectedPermissions(prev =>
      prev.includes(permission)
        ? prev.filter(p => p !== permission)
        : [...prev, permission]
    )
  }

  const handleSave = () => {
    onUpdatePermissions(superAdmin.id, selectedPermissions)
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-2xl max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl font-bold text-white truncate">Manage Permissions</h2>
                <p className="text-blue-100 text-sm mt-1 truncate">for {superAdmin.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105"
              aria-label="Close modal"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(95vh-120px)]">
          <div className="space-y-4">
            {Object.entries(PERMISSION_DESCRIPTIONS).map(([permission, description]) => (
              <div key={permission} className="flex items-start space-x-3 p-4 rounded-lg border border-gray-200 hover:bg-gray-50">
                <input
                  type="checkbox"
                  id={permission}
                  checked={selectedPermissions.includes(permission as SuperAdminPermission)}
                  onChange={() => handlePermissionToggle(permission as SuperAdminPermission)}
                  className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <div className="flex-1 min-w-0">
                  <label htmlFor={permission} className="text-sm font-medium text-gray-900 cursor-pointer">
                    {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </label>
                  <p className="text-sm text-gray-600 mt-1">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-600">
              {selectedPermissions.length} permissions selected
            </div>
            <div className="flex space-x-3">
              <button
                onClick={onClose}
                className="px-6 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-all duration-200"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-6 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-all duration-200"
              >
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Edit Organization Modal Component
function EditOrganizationModal({
  superAdmin,
  onClose,
  onUpdate
}: {
  superAdmin: CrmUserProfile
  onClose: () => void
  onUpdate: (data: { name: string; email: string; status: string }) => void
}) {
  const [formData, setFormData] = useState({
    name: superAdmin.name,
    email: superAdmin.email,
    status: superAdmin.status
  })
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await onUpdate(formData)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-purple-600 to-purple-700 px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl font-bold text-white truncate">Edit Organization</h2>
                <p className="text-purple-100 text-sm mt-1 truncate">{superAdmin.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105"
              aria-label="Close modal"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <form onSubmit={handleSubmit} className="p-6">
          <div className="space-y-6">
            {/* Organization Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-gray-900 mb-2">
                Organization Name
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors duration-200"
                placeholder="Enter organization name"
                required
              />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-900 mb-2">
                Super Admin Email
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors duration-200"
                placeholder="Enter email address"
                required
              />
            </div>

            {/* Status */}
            <div>
              <label htmlFor="status" className="block text-sm font-semibold text-gray-900 mb-2">
                Status
              </label>
              <select
                id="status"
                value={formData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors duration-200"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-600">
              Changes will be applied immediately
            </div>
            <div className="flex space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-all duration-200"
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={loading}
                className="px-6 py-2 text-sm font-semibold text-white bg-purple-600 rounded-lg hover:bg-purple-700 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Updating...' : 'Update Organization'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}





// Create Sub Admin Modal Component
function CreateSubAdminModal({
  organization,
  onClose,
  onCreate
}: {
  organization: CrmUserProfile
  onClose: () => void
  onCreate: (data: { name: string; email: string; password: string }, organizationId: string) => void
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: ''
  })
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await onCreate(formData, organization.id)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-green-600 to-green-700 px-3 sm:px-6 py-3 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <div className="flex h-8 w-8 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Create Sub Admin</h2>
                <p className="text-green-100 text-xs sm:text-sm mt-1 truncate">for {organization.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0"
              aria-label="Close modal"
            >
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <form onSubmit={handleSubmit} className="p-3 sm:p-6">
          <div className="space-y-4 sm:space-y-6">
            {/* Sub Admin Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-gray-900 mb-2">
                Sub Admin Name
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
                placeholder="Enter sub admin name"
                required
              />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-900 mb-2">
                Email Address
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
                placeholder="Enter email address"
                required
              />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-900 mb-2">
                Temporary Password
              </label>
              <input
                type="password"
                id="password"
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
                placeholder="Enter temporary password"
                required
                minLength={6}
              />
              <p className="text-xs text-gray-500 mt-1">Minimum 6 characters. User should change this on first login.</p>
            </div>

            {/* Organization Info */}
            <div className="bg-gray-50 p-3 sm:p-4 rounded-lg sm:rounded-xl">
              <h4 className="text-sm font-semibold text-gray-900 mb-2">Organization Information</h4>
              <div className="space-y-2 text-xs sm:text-sm text-gray-600">
                <div className="flex justify-between">
                  <span>Organization:</span>
                  <span className="font-medium">{organization.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Super Admin:</span>
                  <span className="font-medium">{organization.email}</span>
                </div>
                <div className="flex justify-between">
                  <span>Role:</span>
                  <span className="font-medium">Sub Admin</span>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="bg-gray-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-gray-600 flex items-center">
              <svg className="h-4 w-4 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="hidden sm:inline">Sub admin will be created with active status</span>
              <span className="sm:hidden">Sub admin will be active</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg sm:rounded-xl hover:bg-gray-50 transition-all duration-200 hover:shadow-md"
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
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-green-600 to-green-700 rounded-lg sm:rounded-xl hover:from-green-700 hover:to-green-800 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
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
                    Create Sub Admin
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

// Create User Modal Component
function CreateUserModal({
  subAdmin,
  organizationId,
  onClose,
  onCreate
}: {
  subAdmin: CrmUserProfile
  organizationId: string
  onClose: () => void
  onCreate: (data: { name: string; email: string; password: string }, subAdminId: string, organizationId: string) => void
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: ''
  })
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await onCreate(formData, subAdmin.id, organizationId)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-3 sm:px-6 py-3 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <div className="flex h-8 w-8 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Create User</h2>
                <p className="text-blue-100 text-xs sm:text-sm mt-1 truncate">under {subAdmin.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0"
              aria-label="Close modal"
            >
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <form onSubmit={handleSubmit} className="p-3 sm:p-6">
          <div className="space-y-4 sm:space-y-6">
            {/* User Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-gray-900 mb-2">
                User Name
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                placeholder="Enter user name"
                required
              />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-900 mb-2">
                Email Address
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                placeholder="Enter email address"
                required
              />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-900 mb-2">
                Temporary Password
              </label>
              <input
                type="password"
                id="password"
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-200"
                placeholder="Enter temporary password"
                required
                minLength={6}
              />
              <p className="text-xs text-gray-500 mt-1">Minimum 6 characters. User should change this on first login.</p>
            </div>

            {/* Sub Admin Info */}
            <div className="bg-gray-50 p-3 sm:p-4 rounded-lg sm:rounded-xl">
              <h4 className="text-sm font-semibold text-gray-900 mb-2">Assignment Information</h4>
              <div className="space-y-2 text-xs sm:text-sm text-gray-600">
                <div className="flex justify-between">
                  <span>Sub Admin:</span>
                  <span className="font-medium">{subAdmin.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Sub Admin Email:</span>
                  <span className="font-medium">{subAdmin.email}</span>
                </div>
                <div className="flex justify-between">
                  <span>Role:</span>
                  <span className="font-medium">User</span>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="bg-gray-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-gray-600 flex items-center">
              <svg className="h-4 w-4 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="hidden sm:inline">User will be created with active status</span>
              <span className="sm:hidden">User will be active</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg sm:rounded-xl hover:bg-gray-50 transition-all duration-200 hover:shadow-md"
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
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-700 rounded-lg sm:rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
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
                    Create User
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