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
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="bg-gradient-primary-header p-8 relative">
            {/* Background Pattern */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white rounded-full -translate-y-32 translate-x-32"></div>
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-white rounded-full translate-y-24 -translate-x-24"></div>
              <div className="absolute top-1/2 left-1/2 w-32 h-32 bg-white rounded-full -translate-x-16 -translate-y-16"></div>
            </div>
            
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white mb-2">Super Admin Management</h1>
                <p className="text-purple-100 text-lg">Manage Super Admin permissions and access</p>
              </div>
              
              <div className="hidden sm:flex items-center space-x-4">
                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-12 text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-purple-100 to-purple-200 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-purple-600 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </div>
          <div className="text-lg font-semibold text-slate-900 mb-2">Loading Super Admins...</div>
          <div className="text-sm text-slate-600">Please wait while we fetch the data</div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          <table className="min-w-full divide-y divide-purple-200">
            <thead className="bg-gradient-to-r from-purple-100 to-purple-50">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-purple-900 uppercase tracking-wider">
                  Super Admin
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-purple-900 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-purple-900 uppercase tracking-wider">
                  Permissions
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-purple-900 uppercase tracking-wider">
                  Created
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-purple-900 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-purple-200/60">
              {superAdmins.map((sa) => (
                <tr key={sa.id} className="hover:bg-purple-50/50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-purple-600 rounded-full flex items-center justify-center mr-4">
                        <span className="text-white font-bold text-sm">
                          {sa.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-slate-900">{sa.name}</div>
                        <div className="text-sm text-slate-500">{sa.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                      sa.status === 'active' 
                        ? 'bg-emerald-100 text-emerald-800 ring-1 ring-inset ring-emerald-500/20' 
                        : 'bg-slate-100 text-slate-800 ring-1 ring-inset ring-slate-500/20'
                    }`}>
                      {sa.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-slate-900">
                      <div className="font-medium">{sa.permissions?.length || 0} permissions</div>
                      <div className="text-slate-500 text-xs mt-1">
                        {sa.permissions?.slice(0, 2).map(p => p.replace(/_/g, ' ')).join(', ')}
                        {sa.permissions && sa.permissions.length > 2 && '...'}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                    {new Date(sa.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex space-x-3">
                      <button
                        onClick={() => {
                          setSelectedSuperAdmin(sa.id)
                          setShowPermissionModal(true)
                        }}
                        className="text-purple-600 hover:text-purple-900 font-medium transition-colors"
                      >
                        Manage Permissions
                      </button>
                      <button
                        onClick={() => handleToggleStatus(sa.id, sa.status)}
                        className={`font-medium transition-colors ${
                          sa.status === 'active' 
                            ? 'text-red-600 hover:text-red-900' 
                            : 'text-emerald-600 hover:text-emerald-900'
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
