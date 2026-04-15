import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import Loader from '../../components/Loader'

interface IndependentUser {
  id: string
  name: string | null
  email: string | null
  phone: string | null
  role: string | null
  is_approved: boolean | null
  created_at: string
  [key: string]: unknown
}

export default function ManageIndependentTeam() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [users, setUsers] = useState<IndependentUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [selectedUser, setSelectedUser] = useState<IndependentUser | null>(null)

  useEffect(() => {
    if (!profile) {
      return
    }

    if (profile.role !== 'administrator' && profile.role !== 'organization') {
      navigate(getRoleBasedRoute('/dashboard', profile.role))
      return
    }

    void fetchUsers()
  }, [profile, navigate])

  const fetchUsers = async () => {
    try {
      setLoading(true)
      setError(null)

      const { data, error: usersError } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'independent_agent')
        .order('created_at', { ascending: false })

      if (usersError) {
        throw usersError
      }

      setUsers(data || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load independent team')
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async (id: string) => {
    try {
      setUpdatingId(id)
      setError(null)

      const { error: updateError } = await supabase
        .from('users')
        .update({ is_approved: true })
        .eq('id', id)

      if (updateError) {
        throw updateError
      }

      setUsers((prev) =>
        prev.map((user) =>
          user.id === id ? { ...user, is_approved: true } : user
        )
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve user')
    } finally {
      setUpdatingId(null)
    }
  }

  const formatRoleLabel = (role: string | null): string => {
    if (!role) return 'Unknown'
    if (role === 'channel_partner') return 'Channel Partner'
    if (role === 'independent_agent') return 'Independent Agent'
    return role.charAt(0).toUpperCase() + role.slice(1)
  }

  if (loading) {
    return <Loader />
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="text-error text-center">
            <p className="text-lg font-semibold mb-2">Error loading independent team</p>
            <p className="text-sm">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-users text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Manage Independent Agents</h1>
             <p className="text-neutral-600 text-lg">
                Approve Independent Agent 
            </p> 
          </div>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-list mr-2 text-neutral-600"></i>
            Independent Agent List
          </h2>
          <span className="text-sm text-neutral-600">
            Total: {users.length}
          </span>
        </div>

        {users.length === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-user-slash text-neutral-400 text-4xl mb-4"></i>
            <p className="text-neutral-600 text-lg">NO independent agent found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200">
              <thead className="bg-neutral-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-user mr-2"></i>
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-envelope mr-2"></i>
                    Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-phone mr-2"></i>
                    Phone
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-user-tag mr-2"></i>
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-check-circle mr-2"></i>
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-cogs mr-2"></i>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-neutral-200">
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="hover:bg-neutral-50 transition-colors cursor-pointer"
                    onClick={() => setSelectedUser(user)}
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-neutral-900">
                        {user.name || 'N/A'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-neutral-600">
                        {user.email || 'N/A'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-neutral-600">
                        {user.phone || 'N/A'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-800">
                        <i className="fas fa-id-badge mr-1"></i>
                        {formatRoleLabel(user.role)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${user.is_approved
                          ? 'bg-success-light text-success'
                          : 'bg-warning-light text-warning'
                          }`}
                      >
                        <i
                          className={`fas ${user.is_approved ? 'fa-check-circle' : 'fa-clock'
                            } mr-1`}
                        ></i>
                        {user.is_approved ? 'Approved' : 'Pending Approval'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {user.is_approved ? (
                        <button
                          type="button"
                          className="px-4 py-2 text-xs font-semibold rounded-lg border border-neutral-200 text-neutral-500 cursor-default"
                          disabled
                          onClick={(e) => e.stopPropagation()}
                        >
                          Already Approved
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleApprove(user.id)
                          }}
                          disabled={updatingId === user.id}
                          className={`px-4 py-2 text-xs font-semibold rounded-lg text-white shadow-sm transition-colors ${updatingId === user.id
                            ? 'bg-primary/60 cursor-not-allowed'
                            : 'bg-primary hover:bg-primary-dark'
                            }`}
                        >
                          {updatingId === user.id ? 'Approving...' : 'Approve'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 backdrop-blur-sm transition-opacity"
            style={{ backgroundColor: 'var(--color-background-overlay)', backdropFilter: 'blur(4px)' }}
            onClick={() => setSelectedUser(null)}
            aria-hidden="true"
          />
          <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-neutral-900">User Details</h3>
              <button
                onClick={() => setSelectedUser(null)}
                className="text-neutral-400 hover:text-neutral-600 transition-colors"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            <div className="px-6 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
              {Object.entries(selectedUser)
                .filter(([key, value]) => {
                  const allowedKeys = [
                    'name',
                    'email',
                    'phone',
                    'role',
                    'status',
                    'is_available_for_calls',
                    'department',
                    'employment_status',
                    'agent_type'
                  ]
                  return allowedKeys.includes(key) && value !== null && value !== ''
                })
                .map(([key, value]) => {
                  const label = key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
                  let display: string = ''
                  if (Array.isArray(value)) {
                    display = value.join(', ')
                  } else if (typeof value === 'boolean') {
                    display = value ? 'Yes' : 'No'
                  } else {
                    display = String(value)
                  }
                  return (
                    <div key={key}>
                      <label className="block text-sm font-medium text-neutral-600">{label}</label>
                      <p className="text-neutral-900 break-words">{display}</p>
                    </div>
                  )
                })}
            </div>
            <div className="px-6 py-4 bg-neutral-50 rounded-b-lg flex justify-end">
              {!selectedUser.is_approved && (
                <button
                  type="button"
                  onClick={async () => {
                    await handleApprove(selectedUser.id)
                    setSelectedUser(null)
                  }}
                  className="px-4 py-2 text-sm font-semibold rounded-lg text-white bg-primary hover:bg-primary-dark"
                >
                  Approve
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
