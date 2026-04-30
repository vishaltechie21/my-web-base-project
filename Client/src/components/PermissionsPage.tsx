import { useState, useEffect } from 'react'
import { useProfile } from '../hooks/useProfile'
import { usePermissions } from './layout/permissions-context'
import { CRM_PERMISSIONS, HRMS_PERMISSIONS, PERMISSION_DESCRIPTIONS } from '../utils/permissions'
import type { OrganizationPermission } from '../types/user'
import type { CrmRole, CrmUserProfile } from '../types/user'
import Loader from './Loader'

const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

const ROLE_OPTIONS: { value: CrmRole; label: string }[] = [
  { value: 'other', label: 'Other' },
  { value: 'manager', label: 'Manager' },
  { value: 'agent', label: 'Agent' }
]

export default function PermissionsPage() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { permissions: userPermissions, isLoading: permissionsLoading } = usePermissions()
  const [rolePermissions, setRolePermissions] = useState<OrganizationPermission[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [selectedRole, setSelectedRole] = useState<CrmRole>('other')
  const [otherUsers, setOtherUsers] = useState<CrmUserProfile[]>([])
  const [selectedUser, setSelectedUser] = useState<CrmUserProfile | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [showUserDropdown, setShowUserDropdown] = useState(false)
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [searchTimeout, setSearchTimeout] = useState<ReturnType<typeof setTimeout> | null>(null)

  const userRole = profile?.role

  useEffect(() => {
    if (userRole === 'other' || userRole === 'manager' || userRole === 'agent') {
      setSelectedRole(userRole)
    }
  }, [userRole])

  useEffect(() => {
    if (selectedUser) {
      fetchUserPermissions(selectedUser.id)
    } else {
      fetchPermissions(selectedRole)
    }
  }, [selectedUser])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element
      if (!target.closest('.user-dropdown')) {
        setShowUserDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const fetchUsers = async (search?: string) => {
    setLoadingUsers(true)
    try {
      const token = localStorage.getItem('auth_token')
      let url = `${API_BASE}/api/users?role=other`
      if (search && search.length > 0) {
        url += `&search=${encodeURIComponent(search)}`
      }
      console.log('Fetching users from:', url)
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      console.log('Users response:', data)
      if (data.success) {
        setOtherUsers(data.data || [])
      }
    } catch (err) {
      console.error('Failed to fetch users:', err)
    } finally {
      setLoadingUsers(false)
    }
  }

  const fetchUserPermissions = async (userId: string) => {
    setLoading(true)
    try {
      const token = localStorage.getItem('auth_token')
      const res = await fetch(`${API_BASE}/api/users/permissions/other?userId=${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.success) {
        setRolePermissions(data.data.permissions || [])
      }
    } catch (err) {
      console.error('Failed to fetch user permissions:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    setShowUserDropdown(true)
    if (searchTimeout) {
      clearTimeout(searchTimeout)
    }
    if (value.length > 0) {
      const timeout = setTimeout(() => {
        fetchUsers(value)
      }, 300)
      setSearchTimeout(timeout)
    } else {
      fetchUsers()
    }
  }

  const fetchPermissions = async (role: CrmRole, userId?: string) => {
    setLoading(true)
    try {
      const token = localStorage.getItem('auth_token')
      let url = `${API_BASE}/api/users/permissions/${role}`
      if (userId) {
        url += `?userId=${userId}`
      }
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.success) {
        setRolePermissions(data.data.permissions || [])
      }
    } catch (err) {
      console.error('Failed to fetch permissions:', err)
    } finally {
      setLoading(false)
    }
  }

  const togglePermission = (permission: OrganizationPermission) => {
    setRolePermissions(prev =>
      prev.includes(permission)
        ? prev.filter(p => p !== permission)
        : [...prev, permission]
    )
  }

  const savePermissions = async () => {
    setSaving(true)
    setMessage(null)
    try {
      const token = localStorage.getItem('auth_token')
      let url = `${API_BASE}/api/users/permissions/${selectedRole}`
      if (selectedUser) {
        url += `?userId=${selectedUser.id}`
      }
      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ permissions: rolePermissions })
      })
      const data = await res.json()
      if (data.success) {
        setMessage({ type: 'success', text: 'Permissions updated successfully' })
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to update permissions' })
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to save permissions' })
    } finally {
      setSaving(false)
    }
  }

  const canManageRole = (role: CrmRole) => {
    if (profile?.role === 'administrator' || profile?.role === 'organization') return true
    if (profile?.role === 'other' && role === 'other') return true
    return false
  }

  const filteredUsers = otherUsers.filter(user =>
    user.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  if (loading || permissionsLoading || profileLoading) {
    return <Loader />
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-neutral-800">Role Permissions</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Manage CRM and HRMS permissions for each role
        </p>
      </div>

      {message && (
        <div className={`mb-4 p-3 rounded-lg text-sm ${message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </div>
      )}

      {/* Role and User Selector */}
      <div className="mb-6 bg-white border border-neutral-200 rounded-xl p-5">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Role Selector */}
          <div className="flex-1">
            <label className="block text-sm font-medium text-neutral-700 mb-2">Select Role</label>
            <select
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value as CrmRole)
                setSelectedUser(null)
                setSearchQuery('')
              }}
              disabled={!canManageRole(selectedRole)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:bg-neutral-100 disabled:cursor-not-allowed"
            >
              {ROLE_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* User Selector (only for 'other' role) */}
          {selectedRole === 'other' && (
            <div className="flex-1 relative">
              <label className="block text-sm font-medium text-neutral-700 mb-2">Select User</label>
              <div className="relative">
                <input
                  type="text"
                  value={selectedUser ? selectedUser.name || selectedUser.email : searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onFocus={() => {
                    setShowUserDropdown(true)
                    fetchUsers()
                  }}
                  placeholder="Search users with role 'Other'..."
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
                <div className="user-dropdown absolute z-10 w-full mt-1 bg-white border border-neutral-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                  {loadingUsers ? (
                    <div className="px-3 py-2 text-sm text-neutral-500">Loading...</div>
                  ) : filteredUsers.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-neutral-500">No users found</div>
                  ) : (
                    filteredUsers.map(user => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => {
                          setSelectedUser(user)
                          setSearchQuery(user.name || user.email || '')
                          setShowUserDropdown(false)
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-neutral-50 flex flex-col"
                      >
                        <span className="text-sm font-medium text-neutral-700">{user.name || 'Unnamed'}</span>
                        <span className="text-xs text-neutral-500">{user.email} • {user.role}</span>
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
                    setSelectedUser(null)
                    setSearchQuery('')
                  }}
                  className="mt-2 text-xs text-primary hover:underline"
                >
                  Clear selection (save role-level permissions)
                </button>
              )}
            </div>
          )}
        </div>

        {!canManageRole(selectedRole) && (
          <p className="mt-3 text-xs text-amber-600">
            You can only manage permissions for your own role.
          </p>
        )}

        {selectedUser && (
          <p className="mt-3 text-xs text-green-600">
            Managing permissions for: <span className="font-medium">{selectedUser.name || selectedUser.email}</span>
          </p>
        )}
      </div>

      <div className="space-y-6">
        {/* CRM Permissions */}
        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <h2 className="text-lg font-medium text-neutral-700 mb-3">CRM Permissions</h2>
          <p className="text-sm text-neutral-500 mb-4">Control access to Leads and Performance pages</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CRM_PERMISSIONS.map(permission => (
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

        {/* HRMS Permissions */}
        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <h2 className="text-lg font-medium text-neutral-700 mb-3">HRMS Permissions</h2>
          <p className="text-sm text-neutral-500 mb-4">Control access to HRMS features</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {HRMS_PERMISSIONS
              .filter(permission => {
                if (selectedRole === 'other') {
                  return permission === 'manage_performance'
                }
                return true
              })
              .map(permission => (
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
            className="px-5 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
          >
            {saving ? 'Saving...' : 'Save Permissions'}
          </button>
        </div>
      )}
    </div>
  )
}

function PermissionToggle({
  permission,
  description,
  enabled,
  onToggle,
  disabled
}: {
  permission: OrganizationPermission
  description: string
  enabled: boolean
  onToggle: () => void
  disabled: boolean
}) {
  return (
    <label className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${enabled ? 'border-primary/30 bg-primary/5' : 'border-neutral-200 hover:border-neutral-300'} ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}>
      <input
        type="checkbox"
        checked={enabled}
        onChange={onToggle}
        disabled={disabled}
        className="mt-0.5 w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer"
      />
      <div className="flex-1">
        <span className="text-sm font-medium text-neutral-700 block">{permission.replace(/_/g, ' ')}</span>
        <span className="text-xs text-neutral-500">{description}</span>
      </div>
    </label>
  )
}
