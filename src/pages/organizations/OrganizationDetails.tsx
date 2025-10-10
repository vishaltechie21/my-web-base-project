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
  const [showAddSubAdminModal, setShowAddSubAdminModal] = useState(false)
  const [showAddUserModal, setShowAddUserModal] = useState(false)
  const [showEditSubAdminModal, setShowEditSubAdminModal] = useState(false)
  const [showEditUserModal, setShowEditUserModal] = useState(false)
  const [showLeadAssignmentModal, setShowLeadAssignmentModal] = useState(false)
  const [selectedUser, setSelectedUser] = useState<CrmUserProfile | null>(null)
  const [selectedSubAdminForUser, setSelectedSubAdminForUser] = useState<CrmUserProfile | null>(null)
  const [selectedSubAdminForEdit, setSelectedSubAdminForEdit] = useState<CrmUserProfile | null>(null)
  const [selectedUserForEdit, setSelectedUserForEdit] = useState<CrmUserProfile | null>(null)
  const [leads, setLeads] = useState<any[]>([])
  const [userLeadCounts, setUserLeadCounts] = useState<Record<string, number>>({})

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

      // Fetch lead counts for each user
      await fetchUserLeadCounts(userData || [])
    } catch (err) {
      console.error('Error fetching users:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch users')
    }
  }

  // Fetch lead counts for users
  const fetchUserLeadCounts = async (userList: CrmUserProfile[]) => {
    try {
      const userIds = userList.map(user => user.id)
      if (userIds.length === 0) return

      const { data: leadCounts, error } = await supabase
        .from('leads')
        .select('assigned_to')
        .in('assigned_to', userIds)

      if (error) throw error

      // Count leads per user
      const counts: Record<string, number> = {}
      userIds.forEach(userId => {
        counts[userId] = leadCounts?.filter(lead => lead.assigned_to === userId).length || 0
      })

      setUserLeadCounts(counts)
    } catch (err) {
      console.error('Error fetching lead counts:', err)
    }
  }

  const handleCloseUsers = () => {
    setShowUsers(false)
    setSelectedSubAdmin(null)
    setUsers([])
    setUserLeadCounts({})
  }

  // Create Sub Admin
  const handleCreateSubAdmin = async (subAdminData: { name: string; email: string; password: string }) => {
    if (!organization) return

    try {
      // Hash the password using a simple hash function
      const hashedPassword = await hashPassword(subAdminData.password)

      const { error } = await supabase
        .from('users')
        .insert({
          name: subAdminData.name,
          email: subAdminData.email,
          role: 'sub_admin',
          parent_id: organization.id,
          organization_id: organization.id,
          status: 'active',
          password_hash: hashedPassword
        })

      if (error) throw error

      // Refresh sub-admins list
      await fetchOrganizationDetails()

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: 'Sub Admin has been created successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowAddSubAdminModal(false)
    } catch (err) {
      console.error('Error creating sub-admin:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to create sub-admin',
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

  // Handle Lead Assignment
  const handleAssignLead = async (user: CrmUserProfile) => {
    setSelectedUser(user)
    setShowLeadAssignmentModal(true)
    
    try {
      console.log('Fetching leads for organization:', organization?.id)
      
      // First, let's try to fetch all leads to see what's available
      const { data: allLeads, error: allLeadsError } = await supabase
        .from('leads')
        .select('*')
        .limit(10) // Just get first 10 to see structure

      console.log('All leads:', allLeads)
      console.log('All leads error:', allLeadsError)

      // Fetch available leads (try without organization_id filter first)
      const { data: leadsData, error: leadsError } = await supabase
        .from('leads')
        .select('*')
        .is('assigned_to', null) // Only unassigned leads
        .limit(20)

      console.log('Unassigned leads:', leadsData)
      console.log('Leads error:', leadsError)

      if (leadsError) throw leadsError
      setLeads(leadsData || [])
    } catch (err) {
      console.error('Error fetching leads:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch leads')
    }
  }

  const handleAssignLeadToUser = async (leadId: string) => {
    if (!selectedUser) return

    try {
      console.log('Assigning lead:', leadId, 'to user:', selectedUser.id)
      
      const { error } = await supabase
        .from('leads')
        .update({ assigned_to: selectedUser.id })
        .eq('id', leadId)

      console.log('Assignment result:', error)

      if (error) throw error

      // Update the lead count for this user
      setUserLeadCounts(prev => ({
        ...prev,
        [selectedUser.id]: (prev[selectedUser.id] || 0) + 1
      }))

      await Swal.fire({
        title: 'Success!',
        text: 'Lead has been assigned successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowLeadAssignmentModal(false)
      setSelectedUser(null)
      setLeads([])
    } catch (err) {
      console.error('Error assigning lead:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to assign lead',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Create User
  const handleCreateUser = async (userData: { name: string; email: string; password: string }) => {
    if (!selectedSubAdminForUser) return

    try {
      // Hash the password using a simple hash function
      const hashedPassword = await hashPassword(userData.password)

      const { error } = await supabase
        .from('users')
        .insert({
          name: userData.name,
          email: userData.email,
          role: 'user',
          parent_id: selectedSubAdminForUser.id,
          organization_id: organization?.id,
          status: 'active',
          password_hash: hashedPassword
        })

      if (error) throw error

      // Refresh users list if we're currently viewing users
      if (showUsers && selectedSubAdmin) {
        await handleViewUsers(selectedSubAdmin)
      }

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: 'User has been created successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowAddUserModal(false)
      setSelectedSubAdminForUser(null)
    } catch (err) {
      console.error('Error creating user:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to create user',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Delete Sub Admin
  const handleDeleteSubAdmin = async (subAdmin: CrmUserProfile) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: `Do you want to delete ${subAdmin.name}? This will also delete all users under this sub-admin. This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    })

    if (result.isConfirmed) {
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

        // 1. First, delete all users under this sub admin
        const { error: usersError } = await supabase
          .from('users')
          .delete()
          .eq('parent_id', subAdmin.id)

        if (usersError) {
          console.error('Error deleting users:', usersError)
          throw new Error(`Failed to delete users: ${usersError.message}`)
        }

        // 2. Then delete the sub admin
        const { error: subAdminError } = await supabase
          .from('users')
          .delete()
          .eq('id', subAdmin.id)

        if (subAdminError) {
          console.error('Error deleting sub-admin:', subAdminError)
          throw new Error(`Failed to delete sub admin: ${subAdminError.message}`)
        }

        // Success message
        await Swal.fire({
          title: 'Success!',
          text: `Sub Admin "${subAdmin.name}" and all associated data have been deleted.`,
          icon: 'success',
          confirmButtonText: 'OK'
        })

        // Refresh the organization details
        await fetchOrganizationDetails()
      } catch (err) {
        console.error('Error deleting sub-admin:', err)
        await Swal.fire({
          title: 'Error!',
          text: err instanceof Error ? err.message : 'Failed to delete sub-admin',
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    }
  }

  // Delete User
  const handleDeleteUser = async (user: CrmUserProfile) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: `Do you want to delete ${user.name}? This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    })

    if (result.isConfirmed) {
      try {
        // Show loading
        Swal.fire({
          title: 'Deleting...',
          text: 'Please wait while we delete the user.',
          allowOutsideClick: false,
          didOpen: () => {
            Swal.showLoading()
          }
        })

        // Delete the user
        const { error } = await supabase
          .from('users')
          .delete()
          .eq('id', user.id)

        if (error) {
          console.error('Error deleting user:', error)
          throw new Error(`Failed to delete user: ${error.message}`)
        }

        await Swal.fire({
          title: 'Success!',
          text: `User "${user.name}" has been deleted successfully.`,
          icon: 'success',
          confirmButtonText: 'OK'
        })

        // Refresh users list if we're currently viewing users
        if (showUsers && selectedSubAdmin) {
          await handleViewUsers(selectedSubAdmin)
        }
      } catch (err) {
        console.error('Error deleting user:', err)
        await Swal.fire({
          title: 'Error!',
          text: err instanceof Error ? err.message : 'Failed to delete user',
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    }
  }

  // Edit Sub Admin
  const handleEditSubAdmin = (subAdmin: CrmUserProfile) => {
    setSelectedSubAdminForEdit(subAdmin)
    setShowEditSubAdminModal(true)
  }

  const handleUpdateSubAdmin = async (subAdminData: { name: string; email: string; status: string }) => {
    if (!selectedSubAdminForEdit) return

    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: subAdminData.name,
          email: subAdminData.email,
          status: subAdminData.status
        })
        .eq('id', selectedSubAdminForEdit.id)

      if (error) throw error

      await Swal.fire({
        title: 'Success!',
        text: 'Sub Admin has been updated successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Refresh the organization details
      await fetchOrganizationDetails()

      setShowEditSubAdminModal(false)
      setSelectedSubAdminForEdit(null)
    } catch (err) {
      console.error('Error updating sub-admin:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to update sub-admin',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Edit User
  const handleEditUser = (user: CrmUserProfile) => {
    setSelectedUserForEdit(user)
    setShowEditUserModal(true)
  }

  const handleUpdateUser = async (userData: { name: string; email: string; status: string }) => {
    if (!selectedUserForEdit) return

    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: userData.name,
          email: userData.email,
          status: userData.status
        })
        .eq('id', selectedUserForEdit.id)

      if (error) throw error

      await Swal.fire({
        title: 'Success!',
        text: 'User has been updated successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Refresh users list if we're currently viewing users
      if (showUsers && selectedSubAdmin) {
        await handleViewUsers(selectedSubAdmin)
      }

      setShowEditUserModal(false)
      setSelectedUserForEdit(null)
    } catch (err) {
      console.error('Error updating user:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to update user',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-neutral-600">Loading organization details...</p>
        </div>
      </div>
    )
  }

  if (error || !organization) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-error text-6xl mb-4">
            <i className="fas fa-exclamation-triangle"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-800 mb-2">Error</h2>
          <p className="text-neutral-600 mb-6">{error || 'Organization not found'}</p>
          <button
            onClick={handleBack}
            className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary-dark transition-colors"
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
    <div className="min-h-screen bg-neutral-100">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <button
                onClick={handleBack}
                className="p-2 text-neutral-400 hover:text-neutral-600 transition-colors"
              >
                <i className="fas fa-arrow-left text-lg"></i>
              </button>
              <div>
                <h1 className="text-xl font-semibold text-neutral-800">{organization.name}</h1>
                <p className="text-sm text-neutral-500">{organization.email}</p>
              </div>
            </div>
            <div className={`px-3 py-1 rounded-full text-sm font-medium ${organization.status === 'active'
                ? 'bg-success-light text-success-dark'
                : 'bg-error-light text-error-dark'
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
          <div className="bg-primary-100 rounded-lg p-6">
            <div className="flex items-center">
              <div className="p-2 bg-primary-100 rounded-lg">
                <i className="fas fa-users text-primary"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-primary">Sub Admins</p>
                <p className="text-2xl font-bold text-primary-dark">{subAdmins.length}</p>
              </div>
            </div>
          </div>

          <div className="bg-success-light rounded-lg p-6">
            <div className="flex items-center">
              <div className="p-2 bg-success-light rounded-lg">
                <i className="fas fa-user text-success"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-success">Total Users</p>
                <p className="text-2xl font-bold text-success-dark">{totalUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-primary-100 rounded-lg p-6">
            <div className="flex items-center">
              <div className="p-2 bg-primary-100 rounded-lg">
                <i className="fas fa-calendar text-primary"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-primary">Created</p>
                <p className="text-sm font-bold text-primary-dark">{createdDate}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Sub Admins Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-neutral-800">
              Sub Admins ({subAdmins.length})
            </h2>
            <button 
              onClick={() => setShowAddSubAdminModal(true)}
              className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors"
            >
              <i className="fas fa-plus mr-2"></i>
              Add Sub Admin
            </button>
          </div>

          {subAdmins.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg shadow-sm border">
              <i className="fas fa-users text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No sub-admins found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {subAdmins.map((subAdmin) => (
                <div key={subAdmin.id} className="bg-white rounded-lg shadow-sm border hover:shadow-md transition-shadow duration-200">
                  <div className="p-6">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="p-2 bg-primary-100 rounded-lg">
                          <i className="fas fa-users text-primary"></i>
                        </div>
                        <div>
                          <h3 className="font-semibold text-neutral-800">{subAdmin.name}</h3>
                          <p className="text-sm text-neutral-500">{subAdmin.email}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${subAdmin.status === 'active'
                          ? 'bg-success-light text-success-dark'
                          : 'bg-error-light text-error-dark'
                        }`}>
                        {subAdmin.status}
                      </span>
                    </div>

                    {/* Stats */}
                    <div className="mb-4">
                      <div className="text-center p-3 bg-neutral-100 rounded-lg">
                        <div className="text-lg font-bold text-neutral-800">1</div>
                        <div className="text-sm text-neutral-500">Users</div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap gap-2">
                      <button 
                        onClick={() => handleViewUsers(subAdmin)}
                        className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-100 transition-colors"
                      >
                        <i className="fas fa-eye mr-1"></i>
                        View Users
                      </button>
                      <button 
                        onClick={() => {
                          setSelectedSubAdminForUser(subAdmin)
                          setShowAddUserModal(true)
                        }}
                        className="flex-1 px-3 py-2 text-xs font-medium text-success bg-success-light rounded-md hover:bg-success-light transition-colors"
                      >
                        <i className="fas fa-plus mr-1"></i>
                        Add User
                      </button>
                      <button 
                        onClick={() => handleEditSubAdmin(subAdmin)}
                        className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-100 transition-colors"
                      >
                        <i className="fas fa-edit mr-1"></i>
                        Edit
                      </button>
                      <button 
                        onClick={() => handleDeleteSubAdmin(subAdmin)}
                        className="px-3 py-2 text-error hover:bg-error-light rounded-md transition-colors"
                      >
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
                  className="p-2 text-neutral-400 hover:text-neutral-600 transition-colors"
                >
                  <i className="fas fa-arrow-left text-lg"></i>
                </button>
                <div>
                  <h2 className="text-lg font-semibold text-neutral-800">
                    Users under {selectedSubAdmin.name} ({users.length})
                  </h2>
                  <p className="text-sm text-neutral-500">{selectedSubAdmin.email}</p>
                </div>
              </div>
            </div>

          {users.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg shadow-sm border">
              <i className="fas fa-user text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No users found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {users.map((user) => (
                <div key={user.id} className="bg-white rounded-lg shadow-sm border hover:shadow-md transition-shadow duration-200">
                  <div className="p-6">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="p-2 bg-success-light rounded-lg">
                          <i className="fas fa-user text-success"></i>
                        </div>
                        <div>
                          <h3 className="font-semibold text-neutral-800">{user.name}</h3>
                          <p className="text-sm text-neutral-500">{user.email}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${user.status === 'active'
                          ? 'bg-success-light text-success-dark'
                          : 'bg-error-light text-error-dark'
                        }`}>
                        {user.status}
                      </span>
                    </div>

                    {/* Stats */}
                    <div className="mb-4">
                      <div className="text-center p-3 bg-neutral-100 rounded-lg">
                        <div className="text-lg font-bold text-neutral-800">{userLeadCounts[user.id] || 0}</div>
                        <div className="text-sm text-neutral-500">Leads</div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap gap-2">
                      <button 
                        onClick={() => handleEditUser(user)}
                        className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-100 transition-colors"
                      >
                        <i className="fas fa-edit mr-1"></i>
                        Edit
                      </button>
                      <button 
                        onClick={() => handleAssignLead(user)}
                        className="flex-1 px-3 py-2 text-xs font-medium text-warning bg-warning-light rounded-md hover:bg-warning-light transition-colors"
                      >
                        <i className="fas fa-tasks mr-1"></i>
                        Assign Lead
                      </button>
                      <button 
                        onClick={() => handleDeleteUser(user)}
                        className="px-3 py-2 text-error hover:bg-error-light rounded-md transition-colors"
                      >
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
        <div className="mt-8 text-center text-sm text-neutral-500">
          Organization created on {createdDate}
        </div>
      </div>

      {/* Add Sub Admin Modal */}
      {showAddSubAdminModal && (
        <AddSubAdminModal
          onClose={() => setShowAddSubAdminModal(false)}
          onCreateSubAdmin={handleCreateSubAdmin}
        />
      )}

      {/* Add User Modal */}
      {showAddUserModal && selectedSubAdminForUser && (
        <AddUserModal
          subAdmin={selectedSubAdminForUser}
          onClose={() => {
            setShowAddUserModal(false)
            setSelectedSubAdminForUser(null)
          }}
          onCreateUser={handleCreateUser}
        />
      )}

      {/* Edit Sub Admin Modal */}
      {showEditSubAdminModal && selectedSubAdminForEdit && (
        <EditSubAdminModal
          subAdmin={selectedSubAdminForEdit}
          onClose={() => {
            setShowEditSubAdminModal(false)
            setSelectedSubAdminForEdit(null)
          }}
          onUpdate={handleUpdateSubAdmin}
        />
      )}

      {/* Edit User Modal */}
      {showEditUserModal && selectedUserForEdit && (
        <EditUserModal
          user={selectedUserForEdit}
          onClose={() => {
            setShowEditUserModal(false)
            setSelectedUserForEdit(null)
          }}
          onUpdate={handleUpdateUser}
        />
      )}

      {/* Lead Assignment Modal */}
      {showLeadAssignmentModal && selectedUser && (
        <LeadAssignmentModal
          user={selectedUser}
          leads={leads}
          onClose={() => {
            setShowLeadAssignmentModal(false)
            setSelectedUser(null)
            setLeads([])
          }}
          onAssignLead={handleAssignLeadToUser}
        />
      )}
    </div>
  )
}

// Edit Sub Admin Modal Component
function EditSubAdminModal({
  subAdmin,
  onClose,
  onUpdate
}: {
  subAdmin: CrmUserProfile
  onClose: () => void
  onUpdate: (data: { name: string; email: string; status: string }) => void
}) {
  const [formData, setFormData] = useState({
    name: subAdmin.name,
    email: subAdmin.email,
    status: subAdmin.status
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{ 
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full transform transition-all">
        {/* Header */}
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit Sub Admin</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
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
            <label className="block text-sm font-medium text-neutral-600 mb-1">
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
            <label className="block text-sm font-medium text-neutral-600 mb-1">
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

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update Sub Admin"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Edit User Modal Component
function EditUserModal({
  user,
  onClose,
  onUpdate
}: {
  user: CrmUserProfile
  onClose: () => void
  onUpdate: (data: { name: string; email: string; status: string }) => void
}) {
  const [formData, setFormData] = useState({
    name: user.name,
    email: user.email,
    status: user.status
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{ 
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full transform transition-all">
        {/* Header */}
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit User</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => handleInputChange("status", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update User"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Add User Modal Component
function AddUserModal({
  subAdmin,
  onClose,
  onCreateUser
}: {
  subAdmin: CrmUserProfile
  onClose: () => void
  onCreateUser: (data: { name: string; email: string; password: string }) => void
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
      await onCreateUser(formData)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{ 
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full transform transition-all">
        {/* Header */}
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Add User</h2>
              <p className="text-primary-light">Adding user under {subAdmin.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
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
            <label className="block text-sm font-medium text-neutral-600 mb-1">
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
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Password
            </label>
            <input
              type="password"
              value={formData.password}
              onChange={(e) => handleInputChange("password", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating..." : "Create User"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Add Sub Admin Modal Component
function AddSubAdminModal({
  onClose,
  onCreateSubAdmin
}: {
  onClose: () => void
  onCreateSubAdmin: (data: { name: string; email: string; password: string }) => void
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
      await onCreateSubAdmin(formData)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{ 
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full transform transition-all">
        {/* Header */}
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Add Sub Admin</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Password
            </label>
            <input
              type="password"
              value={formData.password}
              onChange={(e) => handleInputChange("password", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
              required
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating..." : "Create Sub Admin"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Lead Assignment Modal Component
function LeadAssignmentModal({
  user,
  leads,
  onClose,
  onAssignLead
}: {
  user: CrmUserProfile
  leads: any[]
  onClose: () => void
  onAssignLead: (leadId: string) => void
}) {
  return (
    <div className="fixed inset-0 bg-neutral-900 bg-opacity-75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-warning px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Assign Lead</h2>
              <p className="text-warning-light">Assigning lead to {user.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          {leads.length === 0 ? (
            <div className="text-center py-12">
              <i className="fas fa-tasks text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No unassigned leads available</p>
            </div>
          ) : (
            <div className="space-y-4">
              {leads.map((lead) => (
                <div key={lead.id} className="border border-neutral-200 rounded-lg p-4 hover:bg-neutral-100 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-800">{lead.full_name || lead.first_name || lead.last_name || 'Unnamed Lead'}</h3>
                      <p className="text-sm text-neutral-500">{lead.email || 'No email'}</p>
                      <p className="text-sm text-neutral-500">{lead.phone || lead.mobile || 'No phone'}</p>
                      <p className="text-sm text-neutral-500">{lead.company || 'No company'}</p>
                    </div>
                    <button
                      onClick={() => onAssignLead(lead.id)}
                      className="px-4 py-2 bg-warning text-white text-sm font-medium rounded-md hover:bg-warning-dark transition-colors"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-neutral-100 border-t border-neutral-200 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
