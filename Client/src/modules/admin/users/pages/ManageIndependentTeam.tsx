import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import { UserService } from '@shared/api/userService'
import { Alert, Button, DataTable, PageHeader, StatusBadge, type DataTableColumn } from '@shared/components/ui'
import { AccountDetailsModal, type ReviewedAccount } from '../components/AccountDetailsModal'

const COLUMNS: DataTableColumn<ReviewedAccount>[] = [
  { key: 'name', header: 'Name', render: (_, user) => <span className="font-semibold text-neutral-900">{user.name || 'No name'}</span> },
  { key: 'email', header: 'Email', render: (_, user) => user.email || '-' },
  { key: 'phone', header: 'Phone', render: (_, user) => user.phone || '-' },
  { key: 'is_approved', header: 'Status', render: (_, user) => <StatusBadge status={user.is_approved ? 'approved' : 'pending'} /> },
]

export default function ManageIndependentTeam() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [users, setUsers] = useState<ReviewedAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [selectedUser, setSelectedUser] = useState<ReviewedAccount | null>(null)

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

      const data = await UserService.listUsers({
        role: 'independent_agent'
      })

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

      await UserService.updateEmployeeProfile(id, { is_approved: true })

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

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader title="Independent Agents" subtitle="Approve agents who registered on their own." icon="fas fa-users" />
      {error && (
        <Alert
          className="mb-3"
          action={
            <Button size="xs" variant="secondary" onClick={() => void fetchUsers()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      <DataTable
        data={users}
        columns={COLUMNS}
        loading={loading}
        searchKeys={['name', 'email', 'phone']}
        searchPlaceholder="Search name, email or phone"
        emptyTitle="No independent agents yet"
        emptyDescription="Agents who register on their own appear here for approval."
        onRowClick={setSelectedUser}
        rowActions={(user) =>
          !user.is_approved && (
            <Button size="xs" loading={updatingId === user.id} onClick={() => void handleApprove(user.id)}>
              Approve
            </Button>
          )
        }
      />
      <AccountDetailsModal
        account={selectedUser}
        approving={updatingId !== null}
        onApprove={handleApprove}
        onClose={() => setSelectedUser(null)}
      />
    </div>
  )
}
