import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import type { CrmUserProfile, SuperAdminPermission } from '../../types/user'

export default function OrganizationDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [organization, setOrganization] = useState<CrmUserProfile | null>(null)
  const [subAdmins, setSubAdmins] = useState<CrmUserProfile[]>([])
  const [users, setUsers] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedSubAdmin, setSelectedSubAdmin] = useState<CrmUserProfile | null>(null)
  const [showUsers, setShowUsers] = useState(false)

  useEffect(() => {
    if (id) {
      fetchOrganizationDetails()
    }
  }, [id])

  const fetchOrganizationDetails = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch organization details
      const { data: orgData, error: orgError } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .eq('role', 'super_admin')
        .single()

      if (orgError) throw orgError
      if (!orgData) throw new Error('Organization not found')

      setOrganization(orgData)

      // Fetch sub-admins
      const { data: subAdminData, error: subAdminError } = await supabase
        .from('users')
        .select('*')
        .eq('organization_id', id)
        .eq('role', 'sub_admin')

      if (subAdminError) throw subAdminError
      setSubAdmins(subAdminData || [])

      // Don't fetch all users initially - fetch them on demand when viewing a sub-admin
      setUsers([])

    } catch (err) {
      console.error('Error fetching organization details:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch organization details')
    } finally {
      setLoading(false)
    }
  }

  const handleBack = () => {
    navigate('/organizations')
  }

  const handleViewUsers = async (subAdmin: CrmUserProfile) => {
    setSelectedSubAdmin(subAdmin)
    setShowUsers(true)
    
    try {
      // Fetch users for this specific sub-admin
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('parent_id', subAdmin.id)
        .eq('role', 'user')

      if (userError) throw userError
      setUsers(userData || [])
    } catch (err) {
      console.error('Error fetching users:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch users')
    }
  }

  const handleCloseUsers = () => {
    setShowUsers(false)
    setSelectedSubAdmin(null)
    setUsers([])
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading organization details...</p>
        </div>
      </div>
    )
  }

  if (error || !organization) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-6xl mb-4">
            <i className="fas fa-exclamation-triangle"></i>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Error</h2>
          <p className="text-gray-600 mb-6">{error || 'Organization not found'}</p>
          <button
            onClick={handleBack}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            Back to Organizations
          </button>
        </div>
      </div>
    )
  }

  const totalUsers = users.length
  const createdDate = new Date(organization.created_at).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <button
                onClick={handleBack}
                className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <i className="fas fa-arrow-left text-lg"></i>
              </button>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">{organization.name}</h1>
                <p className="text-sm text-gray-500">{organization.email}</p>
              </div>
            </div>
            <div className={`px-3 py-1 rounded-full text-sm font-medium ${organization.status === 'active'
                ? 'bg-green-100 text-green-800'
                : 'bg-red-100 text-red-800'
              }`}>
              {organization.status === 'active' ? 'Active' : 'Suspended'}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-blue-50 rounded-lg p-6">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 rounded-lg">
                <i className="fas fa-users text-blue-600"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-blue-600">Sub Admins</p>
                <p className="text-2xl font-bold text-blue-900">{subAdmins.length}</p>
              </div>
            </div>
          </div>

          <div className="bg-green-50 rounded-lg p-6">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-lg">
                <i className="fas fa-user text-green-600"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-green-600">Total Users</p>
                <p className="text-2xl font-bold text-green-900">{totalUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-purple-50 rounded-lg p-6">
            <div className="flex items-center">
              <div className="p-2 bg-purple-100 rounded-lg">
                <i className="fas fa-calendar text-purple-600"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-purple-600">Created</p>
                <p className="text-sm font-bold text-purple-900">{createdDate}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Sub Admins Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-gray-900">
              Sub Admins ({subAdmins.length})
            </h2>
            <button className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 transition-colors">
              <i className="fas fa-plus mr-2"></i>
              Add Sub Admin
            </button>
          </div>

          {subAdmins.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg shadow-sm border">
              <i className="fas fa-users text-gray-300 text-4xl mb-4"></i>
              <p className="text-gray-500">No sub-admins found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {subAdmins.map((subAdmin) => (
                <div key={subAdmin.id} className="bg-white rounded-lg shadow-sm border hover:shadow-md transition-shadow duration-200">
                  <div className="p-6">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="p-2 bg-blue-100 rounded-lg">
                          <i className="fas fa-users text-blue-600"></i>
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">{subAdmin.name}</h3>
                          <p className="text-sm text-gray-500">{subAdmin.email}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${subAdmin.status === 'active'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                        }`}>
                        {subAdmin.status}
                      </span>
                    </div>

                    {/* Stats */}
                    <div className="mb-4">
                      <div className="text-center p-3 bg-gray-50 rounded-lg">
                        <div className="text-lg font-bold text-gray-900">1</div>
                        <div className="text-sm text-gray-500">Users</div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex space-x-2">
                      <button 
                        onClick={() => handleViewUsers(subAdmin)}
                        className="flex-1 px-3 py-2 text-xs font-medium text-purple-600 bg-purple-50 rounded-md hover:bg-purple-100 transition-colors"
                      >
                        <i className="fas fa-eye mr-1"></i>
                        View Users
                      </button>
                      <button className="flex-1 px-3 py-2 text-xs font-medium text-green-600 bg-green-50 rounded-md hover:bg-green-100 transition-colors">
                        <i className="fas fa-plus mr-1"></i>
                        Add User
                      </button>
                      <button className="px-3 py-2 text-red-500 hover:bg-red-50 rounded-md transition-colors">
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Users Section - Only show when a sub-admin is selected */}
        {showUsers && selectedSubAdmin && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-4">
                <button
                  onClick={handleCloseUsers}
                  className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <i className="fas fa-arrow-left text-lg"></i>
                </button>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Users under {selectedSubAdmin.name} ({users.length})
                  </h2>
                  <p className="text-sm text-gray-500">{selectedSubAdmin.email}</p>
                </div>
              </div>
            </div>

          {users.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg shadow-sm border">
              <i className="fas fa-user text-gray-300 text-4xl mb-4"></i>
              <p className="text-gray-500">No users found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {users.map((user) => (
                <div key={user.id} className="bg-white rounded-lg shadow-sm border hover:shadow-md transition-shadow duration-200">
                  <div className="p-6">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="p-2 bg-green-100 rounded-lg">
                          <i className="fas fa-user text-green-600"></i>
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">{user.name}</h3>
                          <p className="text-sm text-gray-500">{user.email}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${user.status === 'active'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                        }`}>
                        {user.status}
                      </span>
                    </div>

                    {/* Stats */}
                    <div className="mb-4">
                      <div className="text-center p-3 bg-gray-50 rounded-lg">
                        <div className="text-lg font-bold text-gray-900">0</div>
                        <div className="text-sm text-gray-500">Leads</div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex space-x-2">
                      <button className="flex-1 px-3 py-2 text-xs font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors">
                        <i className="fas fa-edit mr-1"></i>
                        Edit
                      </button>
                      <button className="px-3 py-2 text-red-500 hover:bg-red-50 rounded-md transition-colors">
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
        )}

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          Organization created on {createdDate}
        </div>
      </div>
    </div>
  )
}
