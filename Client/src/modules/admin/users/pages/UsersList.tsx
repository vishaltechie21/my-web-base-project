import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import type { CrmUserProfile } from '@shared/types/user'
import { normalizeRole } from '@shared/types/user'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import { Alert, Button, DataTable, PageHeader, type DataTableColumn } from '@shared/components/ui'
import { UserService } from '@shared/api/userService'
import { roleLabel } from '../utils/roleLabel'

interface UserWithOrganization extends CrmUserProfile {
  organization_name?: string | null
}

const COLUMNS: DataTableColumn<UserWithOrganization>[] = [
  {
    key: 'name',
    header: 'Name',
    render: (_, user) => (
      <div className="min-w-0">
        <div className="font-semibold text-neutral-900">{user.name || 'No name'}</div>
        <div className="truncate text-xs text-neutral-500">{user.email}</div>
      </div>
    ),
  },
  { key: 'phone', header: 'Phone', render: (_, user) => user.phone || '-' },
  { key: 'role', header: 'Role', render: (_, user) => roleLabel(user.role) },
  { key: 'organization_name', header: 'Organization', render: (_, user) => user.organization_name || '-' },
]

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

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader title="Users" subtitle="Managers and agents of every organization." icon="fas fa-users" />
      {error ? (
        <Alert
          action={
            <Button size="xs" variant="secondary" onClick={() => void fetchUsers()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      ) : (
        <DataTable
          data={users}
          columns={COLUMNS}
          loading={loading}
          searchKeys={['name', 'email', 'phone', 'organization_name']}
          searchPlaceholder="Search name, email, phone or organization"
          defaultItemsPerPage={20}
          emptyTitle="No managers or agents found"
          rowActions={(user) => (
            <Button size="xs" variant="secondary" icon="fas fa-history" onClick={() => navigate(`/activity-logs?user_id=${user.id}`)}>
              Activity
            </Button>
          )}
        />
      )}
    </div>
  )
}
