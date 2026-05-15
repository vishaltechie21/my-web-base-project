import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile } from '../../types/user'
import { normalizeRole } from '../../types/user'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import Loader from '../../components/Loader'
import { UserService } from '../../services/userService'

interface UserWithOrganization extends CrmUserProfile {
  organization_name?: string | null
}

export default function UsersList() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [users, setUsers] = useState<UserWithOrganization[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!profile) {
      return
    }

    if (profile.role !== 'administrator') {
      navigate(getRoleBasedRoute('/dashboard', profile.role))
      return
    }

    fetchUsers()
  }, [profile, navigate])

  const fetchUsers = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch all managers and agents via backend API
      const managersAndAgents = await UserService.listUsers({
        role: ['manager', 'agent', 'sub_admin', 'user']
      })

      if (!managersAndAgents || managersAndAgents.length === 0) {
        setUsers([])
        setLoading(false)
        return
      }

      // Get unique organization IDs
      const organizationIds = Array.from(
        new Set(
          managersAndAgents
            .map((u) => u.organization_id)
            .filter((id): id is string => id !== null)
        )
      )

      // Fetch organization names via backend API
      const organizationMap: Record<string, string> = {}
      if (organizationIds.length > 0) {
        try {
          const organizations = await UserService.listUsers({
            role: 'organization'
          })

          if (organizations) {
            organizations.forEach((org) => {
              organizationMap[org.id] = org.name || 'Unknown Organization'
            })
          }
        } catch (orgErr) {
          console.error('Error fetching organizations:', orgErr)
          // Continue anyway, just without org names
        }
      }

      // Map users with organization names
      const usersWithOrg: UserWithOrganization[] = managersAndAgents.map((user) => ({
        ...(user as unknown as UserWithOrganization),
        role: normalizeRole(user.role),
        organization_name: user.organization_id
          ? organizationMap[user.organization_id] || 'Unknown Organization'
          : null
      }))

      setUsers(usersWithOrg)
    } catch (err) {
      console.error('Error fetching users:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch users')
    } finally {
      setLoading(false)
    }
  }

  const formatRoleLabel = (role: string | null | undefined): string => {
    if (!role) return 'Unknown'
    switch (role) {
      case 'manager':
        return 'Manager'
      case 'agent':
        return 'Agent'
      default:
        return role.charAt(0).toUpperCase() + role.slice(1)
    }
  }

  if (loading) {
    return <Loader />
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="text-error text-center">
            <p className="text-lg font-semibold mb-2">Error loading users</p>
            <p className="text-sm">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      
      <div className="mb-8">
        <div className="flex items-center mb-2">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-users text-white text-xl"></i>
          </div>
          <h1 className="text-4xl font-bold text-neutral-800">Users</h1>
        </div>
        <p className="text-neutral-600 text-lg">
          View all Managers and Agents across all Organizations
        </p>
      </div>

      
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-list mr-2 text-neutral-600"></i>
            All Managers and Agents
          </h2>
        </div>

        {users.length === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-users text-neutral-400 text-4xl mb-4"></i>
            <p className="text-neutral-600 text-lg">No managers or agents found</p>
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
                    <i className="fas fa-user-tie mr-2"></i>
                    Profile
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-building mr-2"></i>
                    Organisation
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-neutral-200">
                {users.map((user) => (
                  <tr key={user.id} className="hover:bg-neutral-50 transition-colors">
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
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          user.role === 'manager'
                            ? 'bg-primary-100 text-primary-800'
                            : 'bg-success-light text-success'
                        }`}
                      >
                        <i
                          className={`fas ${
                            user.role === 'manager' ? 'fa-user-tie' : 'fa-user'
                          } mr-1`}
                        ></i>
                        {formatRoleLabel(user.role)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-neutral-600">
                        {user.organization_name || 'N/A'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        onClick={() => navigate(`/activity-logs?user_id=${user.id}`)}
                        className="text-primary hover:text-primary-dark transition-colors flex items-center justify-end ml-auto"
                        title="View user activity logs"
                      >
                        <i className="fas fa-history mr-1.5"></i>
                        Activity
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}


