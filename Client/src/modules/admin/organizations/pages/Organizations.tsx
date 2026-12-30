import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import type { CRMFeature } from '@shared/types/user'
import EditOrganizationModal, { type OrganizationEdit } from '@admin/organizations/components/EditOrganizationModal'
import {
  Alert,
  Button,
  DataTable,
  EmptyState,
  Menu,
  MenuItem,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
} from '@shared/components/ui'
import { ModuleChips } from '@admin/subscriptions/components/SubscriptionPickers'
import { errorMessage } from '@shared/utils/errorMessage'
import {
  ORGANIZATIONS_KEY,
  OrganizationAdminApi,
  useManagedOrganizations,
  type ManagedOrganization,
} from '../api/organizationAdminApi'

const LIST_PATH = '/superadmin/organizations'

const COLUMNS: DataTableColumn<ManagedOrganization>[] = [
  {
    key: 'name',
    header: 'Organization',
    render: (_, org) => (
      <div className="min-w-0">
        <div className="font-semibold text-neutral-900">{org.name}</div>
        <div className="truncate text-xs text-neutral-500">{org.email}</div>
      </div>
    ),
  },
  {
    key: 'features',
    header: 'Modules',
    render: (_, org) =>
      org.features.length ? (
        <ModuleChips modules={org.features as CRMFeature[]} limit={4} />
      ) : (
        <span className="text-xs text-neutral-400">None</span>
      ),
  },
  { key: 'managers', header: 'Managers', align: 'right' },
  { key: 'agents', header: 'Agents', align: 'right' },
  { key: 'leads', header: 'Leads', align: 'right' },
  {
    key: 'status',
    header: 'Status',
    render: (_, org) => (
      <StatusBadge status={org.status === 'active' ? 'active' : 'inactive'} label={org.status === 'active' ? 'Active' : 'Suspended'} />
    ),
  },
]

export default function Organizations() {
  const { attemptNavigation } = useNavigationGuard()
  const queryClient = useQueryClient()
  const { data: organizations = [], isLoading, error, refetch } = useManagedOrganizations()
  const [editing, setEditing] = useState<ManagedOrganization | null>(null)

  const open = (path: string) => void attemptNavigation(path)

  const saveDetails = async (organization: ManagedOrganization, details: OrganizationEdit) => {
    await OrganizationAdminApi.updateDetails(organization.id, details)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ORGANIZATIONS_KEY }),
      queryClient.invalidateQueries({ queryKey: ['organizations-summary'] }),
    ])
    toast.success(`${details.name} updated`)
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="Organizations"
        subtitle="Every customer organization, its modules and its team."
        icon="fas fa-building"
        actions={
          <Button size="sm" icon="fas fa-plus" onClick={() => open(`${LIST_PATH}/create`)}>
            Add Organization
          </Button>
        }
      />

      {error ? (
        <Alert
          action={
            <Button size="xs" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      ) : (
        <DataTable
          data={organizations}
          columns={COLUMNS}
          loading={isLoading}
          searchKeys={['name', 'email']}
          searchPlaceholder="Search name or email"
          onRowClick={(org) => open(`${LIST_PATH}/${org.id}`)}
          emptyState={
            organizations.length === 0 ? (
              <EmptyState
                icon="fa-building"
                title="No organizations yet"
                description="Add the first customer organization to give it modules and a login."
                actionLabel="Add Organization"
                onAction={() => open(`${LIST_PATH}/create`)}
              />
            ) : undefined
          }
          rowActions={(org) => (
            <div className="flex items-center justify-end gap-1">
              <Button size="xs" variant="secondary" icon="fas fa-shield-halved" onClick={() => open(`${LIST_PATH}/${org.id}/access`)}>
                Access
              </Button>
              <Menu icon="fas fa-ellipsis-vertical" size="xs" variant="ghost" ariaLabel={`More actions for ${org.name}`}>
                {(close) => {
                  const pick = (action: () => void) => () => {
                    close()
                    action()
                  }
                  const go = (path: string) => pick(() => open(path))
                  return (
                    <>
                      <MenuItem icon="fas fa-pen" label="Edit" onClick={pick(() => setEditing(org))} />
                      <MenuItem icon="fas fa-eye" label="Details" onClick={go(`${LIST_PATH}/${org.id}`)} />
                      <MenuItem icon="fas fa-users" label="Team" onClick={go(`${LIST_PATH}/${org.id}/team`)} />
                      <MenuItem icon="fas fa-list" label="Leads" onClick={go(`/leads?organization=${org.id}`)} />
                      <MenuItem icon="fas fa-warehouse" label="Inventory" onClick={go(`/projects?organization=${org.id}`)} />
                    </>
                  )
                }}
              </Menu>
            </div>
          )}
        />
      )}

      {editing && (
        <EditOrganizationModal
          organization={editing}
          onClose={() => setEditing(null)}
          onUpdate={(details) => saveDetails(editing, details)}
        />
      )}
    </div>
  )
}
