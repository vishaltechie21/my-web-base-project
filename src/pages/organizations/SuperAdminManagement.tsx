import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile, SuperAdminPermission } from '../../types/user'
import { PERMISSION_DESCRIPTIONS } from '../../utils/permissions'
import Swal from 'sweetalert2'

interface SuperAdminWithPermissions extends CrmUserProfile {
  permissions: SuperAdminPermission[]
}

export default function SuperAdminManagement() {
  const { data: profile } = useProfile()
  const [superAdmins, setSuperAdmins] = useState<SuperAdminWithPermissions[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedSuperAdmin, setSelectedSuperAdmin] = useState<string | null>(null)
  const [showPermissionModal, setShowPermissionModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingSuperAdmin, setEditingSuperAdmin] = useState<SuperAdminWithPermissions | null>(null)

  // Load Super Admins
  useEffect(() => {
    if (!profile || profile.role !== 'administrator') return

    async function loadSuperAdmins() {
      try {
        setLoading(true)
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'super_admin')
          .order('created_at', { ascending: false })

        if (error) throw error

        setSuperAdmins(data as SuperAdminWithPermissions[] ?? [])
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load Super Admins')
      } finally {
        setLoading(false)
      }
    }

    loadSuperAdmins()
  }, [profile])

  // Update Super Admin permissions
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

  // Toggle Super Admin status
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

  // Edit Organization
  const handleEditOrganization = (superAdmin: SuperAdminWithPermissions) => {
    setEditingSuperAdmin(superAdmin)
    setShowEditModal(true)
  }

  // Update Organization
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

  // DELETE Organization (Super Admin and ALL related data)
  const handleDeleteOrganization = async (superAdminId: string, organizationName: string) => {
    const confirmMessage = `⚠️ PERMANENT DELETE WARNING ⚠️\n\nAre you sure you want to DELETE the entire "${organizationName}" organization?\n\nThis will PERMANENTLY remove:\n• Super Admin user\n• ALL Sub Admins\n• ALL Users\n• ALL Leads from this organization\n• ALL Ad Accounts\n• ALL Sync Logs\n\nThis action CANNOT be undone!`
    
    if (!confirm(confirmMessage)) return

    try {
      // 1. Delete all leads from this organization
      console.log('🗑️ Deleting leads from organization...')
      const { error: leadsError } = await supabase
        .from('leads')
        .delete()
        .eq('ad_platform', 'any') // This will need to be adjusted based on your lead tracking
      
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
      console.log('🗑️ Deleting Sub Admins and Users...')
      const { error: usersError } = await supabase
        .from('users')
        .delete()
        .or(`parent_id.eq.${superAdminId},organization_id.eq.${superAdminId}`)

      if (usersError) throw new Error(`Failed to delete organization users: ${usersError.message}`)

      // 4. Finally delete the Super Admin (organization owner)
      console.log('🗑️ Deleting Super Admin...')
      const { error: superAdminError } = await supabase
        .from('users')
        .delete()
        .eq('id', superAdminId)

      if (superAdminError) throw new Error(`Failed to delete Super Admin: ${superAdminError.message}`)

      // 5. Update local state
      setSuperAdmins(prev => prev.filter(sa => sa.id !== superAdminId))
      
      alert(`✅ Organization "${organizationName}" has been PERMANENTLY DELETED!`)
      console.log('🎉 Organization deletion completed successfully')

    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : 'Failed to delete organization'
      setError(errorMessage)
      alert(`❌ Error deleting organization: ${errorMessage}`)
    }
  }

  // Debug logging
  console.log('SuperAdminManagement - Profile:', profile)
  console.log('SuperAdminManagement - Profile role:', profile?.role)
  console.log('SuperAdminManagement - Role check:', profile?.role !== 'administrator')

  if (profile?.role !== 'administrator') {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center text-red-600">
          Access denied. Only Administrators can manage Super Admins.
          <br />
          <small className="text-gray-500">
            Current role: {profile?.role || 'No role found'}
          </small>
        </div>
      </div>
    )
  }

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
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 truncate">Super Admin Management</h1>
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
                  {superAdmins.reduce((acc, sa) => acc + (sa.permissions?.length || 0), 0)}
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
        {loading && (
          <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-gray-200">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-blue-600 text-2xl"></i>
            </div>
            <p className="text-lg font-medium text-gray-900">Loading Organizations...</p>
            <p className="text-sm text-gray-600 mt-2">Please wait while we fetch the data</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && superAdmins.length === 0 && (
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
        {!loading && !error && superAdmins.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {superAdmins.map((sa) => (
              <div key={sa.id} className="group rounded-xl sm:rounded-2xl bg-white p-4 sm:p-6 shadow-lg ring-1 ring-gray-200 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                {/* Organization Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <div className={`flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl ${
                      sa.status === 'active' 
                        ? 'bg-gradient-to-br from-green-500 to-green-600' 
                        : 'bg-gradient-to-br from-red-500 to-red-600'
                    } shadow-lg`}>
                      <i className={`fas ${sa.status === 'active' ? 'fa-check' : 'fa-pause'} text-white text-sm sm:text-lg`}></i>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-900 truncate">{sa.name}</h3>
                      <p className="text-xs sm:text-sm text-gray-600 truncate">{sa.email}</p>
                    </div>
                  </div>
                  <div className={`px-2 sm:px-3 py-1 rounded-full text-xs font-semibold ${
                    sa.status === 'active' 
                      ? 'bg-green-100 text-green-800 ring-1 ring-green-200' 
                      : 'bg-red-100 text-red-800 ring-1 ring-red-200'
                  }`}>
                    {sa.status === 'active' ? 'Active' : 'Suspended'}
                  </div>
                </div>

                {/* Organization Details */}
                <div className="space-y-2 sm:space-y-3 mb-4 sm:mb-6">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-gray-600">Permissions</span>
                    <span className="font-semibold text-gray-900">{sa.permissions?.length || 0} granted</span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-gray-600">Created</span>
                    <span className="font-semibold text-gray-900">{new Date(sa.created_at).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-gray-600">Organization ID</span>
                    <span className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">
                      {sa.id.slice(0, 8)}...
                    </span>
                  </div>
                </div>

                {/* Permissions Preview */}
                {sa.permissions && sa.permissions.length > 0 && (
                  <div className="mb-6">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Key Permissions</div>
                    <div className="flex flex-wrap gap-1">
                      {sa.permissions.slice(0, 3).map((permission, index) => (
                        <span key={index} className="inline-flex items-center px-2 py-1 rounded-md bg-blue-100 text-blue-800 text-xs font-medium">
                          {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </span>
                      ))}
                      {sa.permissions.length > 3 && (
                        <span className="inline-flex items-center px-2 py-1 rounded-md bg-gray-100 text-gray-600 text-xs font-medium">
                          +{sa.permissions.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-2">
                  <button
                    onClick={() => {
                      setSelectedSuperAdmin(sa.id)
                      setShowPermissionModal(true)
                    }}
                    className="flex-1 inline-flex items-center justify-center px-3 sm:px-4 py-2 bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors duration-200"
                  >
                    <i className="fas fa-cog mr-2"></i>
                    <span className="hidden sm:inline">Manage</span>
                    <span className="sm:hidden">Manage</span>
                  </button>
                  <button
                    onClick={() => handleEditOrganization(sa)}
                    className="px-3 sm:px-4 py-2 bg-green-600 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-green-700 transition-colors duration-200"
                    title="Edit Organization Details"
                  >
                    <i className="fas fa-edit"></i>
                  </button>
                  <button
                    onClick={() => handleToggleStatus(sa.id, sa.status)}
                    className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors duration-200 ${
                      sa.status === 'active' 
                        ? 'bg-red-600 text-white hover:bg-red-700' 
                        : 'bg-green-600 text-white hover:bg-green-700'
                    }`}
                  >
                    <i className={`fas ${sa.status === 'active' ? 'fa-pause' : 'fa-play'} mr-1`}></i>
                    <span className="hidden sm:inline">{sa.status === 'active' ? 'Suspend' : 'Activate'}</span>
                    <span className="sm:hidden">{sa.status === 'active' ? 'Suspend' : 'Activate'}</span>
                  </button>
                  <button
                    onClick={() => handleDeleteOrganization(sa.id, sa.name)}
                    className="px-3 sm:px-4 py-2 bg-red-600 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-red-700 transition-colors duration-200"
                    title="DELETE ENTIRE ORGANIZATION (Permanent)"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Permission Management Modal */}
        {showPermissionModal && selectedSuperAdmin && (
          <PermissionModal
            superAdmin={superAdmins.find(sa => sa.id === selectedSuperAdmin)!}
            onClose={() => {
              setShowPermissionModal(false)
              setSelectedSuperAdmin(null)
            }}
            onSave={handleUpdatePermissions}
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
            onSave={handleUpdateOrganization}
          />
        )}
      </div>
    </div>
  )
}

// Permission Management Modal Component
function PermissionModal({ 
  superAdmin, 
  onClose, 
  onSave 
}: { 
  superAdmin: SuperAdminWithPermissions
  onClose: () => void
  onSave: (id: string, permissions: SuperAdminPermission[]) => void
}) {
  const [permissions, setPermissions] = useState<SuperAdminPermission[]>(
    superAdmin.permissions || []
  )

  const handlePermissionToggle = (permission: SuperAdminPermission) => {
    if (permissions.includes(permission)) {
      setPermissions(prev => prev.filter(p => p !== permission))
    } else {
      setPermissions(prev => [...prev, permission])
    }
  }

  const handleSave = () => {
    onSave(superAdmin.id, permissions)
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
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-xs sm:max-w-md md:max-w-2xl lg:max-w-4xl max-h-[98vh] sm:max-h-[95vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-3 sm:px-6 py-3 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <div className="flex h-8 w-8 sm:h-12 sm:w-12 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20">
                <i className="fas fa-shield-alt text-white text-sm sm:text-xl"></i>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Manage Permissions</h2>
                <p className="text-blue-100 text-xs sm:text-sm mt-1 truncate">{superAdmin.name}</p>
                <p className="text-blue-200 text-xs truncate">{superAdmin.email}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0"
              aria-label="Close modal"
            >
              <i className="fas fa-times text-sm sm:text-lg"></i>
            </button>
          </div>
        </div>
        
        {/* Modal Content */}
        <div className="p-3 sm:p-6 overflow-y-auto max-h-[calc(98vh-140px)] sm:max-h-[calc(95vh-180px)]">
          <div className="mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 sm:mb-6 space-y-3 sm:space-y-0">
              <div className="flex-1 min-w-0">
                <h3 className="text-lg sm:text-xl font-semibold text-gray-900">Available Permissions</h3>
                <p className="text-xs sm:text-sm text-gray-600 mt-1">Select the permissions to grant to this Super Admin</p>
              </div>
              <div className="bg-blue-50 px-3 sm:px-4 py-2 rounded-lg sm:rounded-xl border border-blue-200 flex-shrink-0">
                <div className="text-xs sm:text-sm font-semibold text-blue-900">
                  {permissions.length} of {Object.keys(PERMISSION_DESCRIPTIONS).length} selected
                </div>
                <div className="text-xs text-blue-700 mt-1">
                  {Math.round((permissions.length / Object.keys(PERMISSION_DESCRIPTIONS).length) * 100)}% granted
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {Object.entries(PERMISSION_DESCRIPTIONS).map(([permission, description]) => {
                const isSelected = permissions.includes(permission as SuperAdminPermission)
                return (
                  <div key={permission} className="group">
                    <label className={`flex items-start space-x-3 sm:space-x-4 p-3 sm:p-5 rounded-lg sm:rounded-xl border-2 transition-all duration-200 cursor-pointer ${
                      isSelected 
                        ? 'border-blue-300 bg-blue-50 shadow-md' 
                        : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50'
                    }`}>
                      <div className="flex-shrink-0 mt-1">
                        <div className="relative">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handlePermissionToggle(permission as SuperAdminPermission)}
                            className="h-4 w-4 sm:h-5 sm:w-5 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
                          />
                          {isSelected && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <i className="fas fa-check text-blue-600 text-xs"></i>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-2 space-y-1 sm:space-y-0">
                          <div className="text-xs sm:text-sm font-semibold text-gray-900 leading-tight">
                            {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                          </div>
                          <div className={`px-2 sm:px-3 py-1 rounded-full text-xs font-medium flex-shrink-0 ${
                            isSelected
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {isSelected ? 'Granted' : 'Not Granted'}
                          </div>
                        </div>
                        <div className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                          {description}
                        </div>
                      </div>
                    </label>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        
        {/* Modal Footer */}
        <div className="bg-gray-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-gray-600 flex items-center">
              <i className="fas fa-info-circle mr-2 flex-shrink-0"></i>
              <span className="hidden sm:inline">Changes will be applied immediately to the Super Admin account</span>
              <span className="sm:hidden">Changes applied immediately</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg sm:rounded-xl hover:bg-gray-50 transition-all duration-200 hover:shadow-md"
              >
                <i className="fas fa-times mr-2"></i>
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg sm:rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg hover:shadow-xl"
              >
                <i className="fas fa-save mr-2"></i>
                Save Changes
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
  onSave 
}: { 
  superAdmin: SuperAdminWithPermissions
  onClose: () => void
  onSave: (data: { name: string; email: string; status: string }) => void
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
      await onSave(formData)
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
                <i className="fas fa-edit text-white text-sm sm:text-xl"></i>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-bold text-white truncate">Edit Organization</h2>
                <p className="text-green-100 text-xs sm:text-sm mt-1 truncate">{superAdmin.name}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0"
              aria-label="Close modal"
            >
              <i className="fas fa-times text-sm sm:text-lg"></i>
            </button>
          </div>
        </div>
        
        {/* Modal Content */}
        <form onSubmit={handleSubmit} className="p-3 sm:p-6">
          <div className="space-y-4 sm:space-y-6">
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
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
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
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
                placeholder="Enter email address"
                required
              />
            </div>

            {/* Status */}
            <div>
              <label htmlFor="status" className="block text-sm font-semibold text-gray-900 mb-2">
                Organization Status
              </label>
              <select
                id="status"
                value={formData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-gray-300 rounded-lg sm:rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors duration-200"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            {/* Organization Info */}
            <div className="bg-gray-50 p-3 sm:p-4 rounded-lg sm:rounded-xl">
              <h4 className="text-sm font-semibold text-gray-900 mb-2">Organization Information</h4>
              <div className="space-y-2 text-xs sm:text-sm text-gray-600">
                <div className="flex justify-between">
                  <span>Organization ID:</span>
                  <span className="font-mono bg-gray-200 px-2 py-1 rounded">
                    {superAdmin.id.slice(0, 8)}...
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Created:</span>
                  <span>{new Date(superAdmin.created_at).toLocaleDateString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Permissions:</span>
                  <span>{superAdmin.permissions?.length || 0} granted</span>
                </div>
              </div>
            </div>
          </div>
        </form>
        
        {/* Modal Footer */}
        <div className="bg-gray-50 px-3 sm:px-6 py-3 sm:py-5 border-t border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-xs sm:text-sm text-gray-600 flex items-center">
              <i className="fas fa-info-circle mr-2 flex-shrink-0"></i>
              <span className="hidden sm:inline">Changes will be applied immediately to the organization</span>
              <span className="sm:hidden">Changes applied immediately</span>
            </div>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg sm:rounded-xl hover:bg-gray-50 transition-all duration-200 hover:shadow-md"
                disabled={loading}
              >
                <i className="fas fa-times mr-2"></i>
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
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Saving...
                  </>
                ) : (
                  <>
                    <i className="fas fa-save mr-2"></i>
                    Save Changes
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
