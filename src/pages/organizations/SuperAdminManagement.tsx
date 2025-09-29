import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile, SuperAdminPermission } from '../../types/user'
import { PERMISSION_DESCRIPTIONS } from '../../utils/permissions'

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

      setShowPermissionModal(false)
      setSelectedSuperAdmin(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update permissions')
    }
  }

  // Toggle Super Admin status
  const handleToggleStatus = async (superAdminId: string, currentStatus: string) => {
    try {
      const newStatus = currentStatus === 'active' ? 'suspended' : 'active'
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
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update status')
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
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Super Admin Management</h1>
          <p className="text-sm text-slate-600">Manage Super Admin permissions and access</p>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8">Loading Super Admins...</div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Super Admin
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Permissions
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Created
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {superAdmins.map((sa) => (
                <tr key={sa.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{sa.name}</div>
                      <div className="text-sm text-slate-500">{sa.email}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      sa.status === 'active' 
                        ? 'bg-green-100 text-green-800'
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {sa.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-slate-900">
                      {sa.permissions?.length || 0} permissions
                    </div>
                    <div className="text-xs text-slate-500">
                      {sa.permissions?.slice(0, 2).map(p => p.replace(/_/g, ' ')).join(', ')}
                      {sa.permissions && sa.permissions.length > 2 && '...'}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                    {new Date(sa.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex space-x-2">
                      <button
                        onClick={() => {
                          setSelectedSuperAdmin(sa.id)
                          setShowPermissionModal(true)
                        }}
                        className="text-blue-600 hover:text-blue-900"
                      >
                        Manage Permissions
                      </button>
                      <button
                        onClick={() => handleToggleStatus(sa.id, sa.status)}
                        className={`${
                          sa.status === 'active' 
                            ? 'text-red-600 hover:text-red-900' 
                            : 'text-green-600 hover:text-green-900'
                        }`}
                      >
                        {sa.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Manage Permissions</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
          >
            ✕
          </button>
        </div>
        
        <div className="mb-4">
          <div className="text-sm font-medium text-slate-900">{superAdmin.name}</div>
          <div className="text-sm text-slate-500">{superAdmin.email}</div>
        </div>
        
        <div className="space-y-3">
          {Object.entries(PERMISSION_DESCRIPTIONS).map(([permission, description]) => (
            <label key={permission} className="flex items-start space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={permissions.includes(permission as SuperAdminPermission)}
                onChange={() => handlePermissionToggle(permission as SuperAdminPermission)}
                className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-slate-300 rounded"
              />
              <div className="flex-1">
                <div className="text-sm font-medium text-slate-900">
                  {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                </div>
                <div className="text-xs text-slate-500">
                  {description}
                </div>
              </div>
            </label>
          ))}
        </div>
        
        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            Save Permissions
          </button>
        </div>
      </div>
    </div>
  )
}
