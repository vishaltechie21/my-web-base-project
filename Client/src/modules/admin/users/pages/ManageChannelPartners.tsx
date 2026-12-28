import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import ZohoStyleFilterPanel from '@shared/components/filters/FilterSlidebar'
import type { ZohoFilterData } from '@shared/components/filters/FilterSlidebar'
import { useFilterClearGuard } from '@shared/hooks/useUnsavedChangesPrompt'
import {
  Alert,
  Button,
  DataTable,
  FilterBar,
  Modal,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
} from '@shared/components/ui'
import { UserService } from '@shared/api/userService'
import { AccountDetailsModal, type ReviewedAccount } from '../components/AccountDetailsModal'

const AGENT_COLUMNS: DataTableColumn<ReviewedAccount>[] = [
  { key: 'name', header: 'Name', render: (_, agent) => <span className="font-semibold text-neutral-900">{agent.name || 'No name'}</span> },
  { key: 'email', header: 'Email', render: (_, agent) => agent.email || '-' },
  { key: 'phone', header: 'Phone', render: (_, agent) => agent.phone || '-' },
  { key: 'status', header: 'Status', render: (_, agent) => <StatusBadge status={agent.status || 'inactive'} /> },
]

export default function ManageChannelPartners() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [partners, setPartners] = useState<ReviewedAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [agentsOf, setAgentsOf] = useState<ReviewedAccount | null>(null)
  const [agents, setAgents] = useState<ReviewedAccount[]>([])
  const [agentsLoading, setAgentsLoading] = useState(false)
  const [agentsError, setAgentsError] = useState<string | null>(null)
  const [partnerAgentCounts, setPartnerAgentCounts] = useState<Record<string, number>>({})
  const [selectedUser, setSelectedUser] = useState<ReviewedAccount | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] })
  const hasActiveFilters = Boolean(searchTerm.trim()) || activeZohoFiltersCount > 0

  const fetchPartnerAgentCounts = useCallback(async (partnersList: ReviewedAccount[]) => {
    const partnerIds = partnersList.map((partner) => partner.id)

    if (partnerIds.length === 0) {
      setPartnerAgentCounts({})
      return
    }

    try {
      // Fetch all agents that belong to these partners
      const data = await UserService.listUsers({
        role: 'agent'
      })

      const counts = (data || []).reduce<Record<string, number>>((acc, agent) => {
        const parentId = (agent.parent_id || agent.reporting_manager_id) as string | null
        if (!parentId || !partnerIds.includes(parentId)) return acc
        acc[parentId] = (acc[parentId] || 0) + 1
        return acc
      }, {})

      partnerIds.forEach((partnerId) => {
        if (counts[partnerId] === undefined) {
          counts[partnerId] = 0
        }
      })

      setPartnerAgentCounts(counts)
    } catch (_err) {
      setPartnerAgentCounts((prev) => ({ ...prev }))
    }
  }, [])

  const fetchPartners = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      const data = await UserService.listUsers({
        role: 'channel_partner'
      })

      const nextPartners = data || []
      setPartners(nextPartners)
      await fetchPartnerAgentCounts(nextPartners)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load channel partners')
    } finally {
      setLoading(false)
    }
  }, [fetchPartnerAgentCounts])

  const handleApprove = async (id: string) => {
    try {
      setUpdatingId(id)
      setError(null)

      await UserService.updateEmployeeProfile(id, { is_approved: true })

      setPartners((prev) =>
        prev.map((partner) =>
          partner.id === id ? { ...partner, is_approved: true } : partner
        )
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve channel partner')
    } finally {
      setUpdatingId(null)
    }
  }

  useEffect(() => {
    if (!profile) {
      return
    }

    if (profile.role !== 'administrator' && profile.role !== 'organization') {
      navigate(getRoleBasedRoute('/dashboard', profile.role))
      return
    }

    void fetchPartners()
  }, [fetchPartners, navigate, profile])

  const openAgents = async (partner: ReviewedAccount) => {
    setAgentsOf(partner)
    setAgents([])
    setAgentsError(null)
    setAgentsLoading(true)
    try {
      const list = (await UserService.listUsers({ role: 'agent', reporting_manager_id: partner.id })) || []
      setAgents(list)
      setPartnerAgentCounts((prev) => ({ ...prev, [partner.id]: list.length }))
    } catch (err) {
      setAgentsError(err instanceof Error ? err.message : 'Failed to load agents')
    } finally {
      setAgentsLoading(false)
    }
  }

  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    const activeCount = filters.fieldFilters.filter((filter) => filter.active).length
    setActiveZohoFiltersCount(activeCount)
  }

  const handleClearZohoFilters = () => {
    setZohoFilters({ fieldFilters: [] })
    setActiveZohoFiltersCount(0)
  }

  const handleClearAllFilters = () => {
    setSearchTerm('')
    handleClearZohoFilters()
  }

  useFilterClearGuard({
    active: hasActiveFilters,
    onClear: handleClearAllFilters,
    beforeUnload: false
  })

  const checkFilterMatch = useCallback((partner: ReviewedAccount, filters: ZohoFilterData) => {
    if (!filters.fieldFilters || filters.fieldFilters.length === 0) return true

    return filters.fieldFilters.every((filter) => {
      if (!filter.active) return true

      if (filter.type === 'text' && typeof filter.value === 'string') {
        const query = filter.value.trim().toLowerCase()
        if (!query) return true

        let value = ''
        if (filter.id === 'name') value = partner.name || ''
        if (filter.id === 'email') value = partner.email || ''
        if (filter.id === 'phone') value = partner.phone || ''

        const isMatch = value.toLowerCase().includes(query)
        return filter.operator === 'exclude' ? !isMatch : isMatch
      }

      if (filter.id === 'status' && filter.type === 'multiselect' && Array.isArray(filter.value)) {
        if (filter.value.length === 0) return true
        const selected = filter.value.map((value) => String(value).toLowerCase())
        const statusValue = (partner.status ?? (partner.is_approved ? 'active' : 'suspended')) || ''
        const isMatch = selected.includes(statusValue.toLowerCase())
        return filter.operator === 'exclude' ? !isMatch : isMatch
      }

      return true
    })
  }, [])

  const filteredPartners = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()
    return partners.filter((partner) => {
      const matchesSearch = normalizedSearch
        ? [partner.name, partner.email, partner.phone]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedSearch))
        : true
      return matchesSearch && checkFilterMatch(partner, zohoFilters)
    })
  }, [partners, searchTerm, zohoFilters, checkFilterMatch])

  const columns: DataTableColumn<ReviewedAccount>[] = [
    {
      key: 'name',
      header: 'Partner',
      render: (_, partner) => (
        <div className="min-w-0">
          <div className="font-semibold text-neutral-900">{partner.name || 'No name'}</div>
          <div className="truncate text-xs text-neutral-500">{partner.email}</div>
        </div>
      ),
    },
    { key: 'phone', header: 'Phone', render: (_, partner) => partner.phone || '-' },
    { key: 'agents', header: 'Agents', align: 'right', render: (_, partner) => partnerAgentCounts[partner.id] ?? 0 },
    {
      key: 'is_approved',
      header: 'Status',
      render: (_, partner) => <StatusBadge status={partner.is_approved ? 'approved' : 'pending'} />,
    },
  ]

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
      {showZohoFilters && (
        <div className="w-80 flex-shrink-0 overflow-hidden border-r border-neutral-200 rounded-lg mr-5 relative">
          <ZohoStyleFilterPanel
            entityType="teams"
            userRole={profile?.role || 'organization'}
            userId={profile?.id || ''}
            organizationId={profile?.organization_id || undefined}
            onApplyFilters={handleApplyZohoFilters}
            onClearFilters={handleClearZohoFilters}
            activeFilterCount={activeZohoFiltersCount}
            isCollapsed={false}
            onClose={() => setShowZohoFilters(false)}
            hiddenFilterIds={['manager_id', 'agent_id', 'status']}
          />
        </div>
      )}

      <div className="mx-auto w-full min-w-0 max-w-7xl flex-1">
        <PageHeader
          title="Channel Partners"
          subtitle="Approve registered channel partners and see their agents."
          icon="fas fa-handshake"
          actions={
            <Button
              size="sm"
              variant="secondary"
              icon="fas fa-filter"
              data-filter-toggle="true"
              aria-pressed={showZohoFilters}
              onClick={() => setShowZohoFilters(!showZohoFilters)}
            >
              Filters{activeZohoFiltersCount > 0 ? ` (${activeZohoFiltersCount})` : ''}
            </Button>
          }
        />
        {error && (
          <Alert
            className="mb-3"
            action={
            <Button size="xs" variant="secondary" onClick={() => void fetchPartners()}>
              Try again
            </Button>
          }
          >
            {error}
          </Alert>
        )}
        <FilterBar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search name, email or phone"
        />
        <DataTable
          data={filteredPartners}
          columns={columns}
          loading={loading}
          showSearch={false}
          emptyTitle={hasActiveFilters ? 'No channel partner matches' : 'No channel partners yet'}
          onRowClick={setSelectedUser}
          rowActions={(partner) => (
            <div className="flex items-center justify-end gap-1">
              <Button size="xs" variant="secondary" icon="fas fa-users" onClick={() => void openAgents(partner)}>
                Agents
              </Button>
              {!partner.is_approved && (
                <Button size="xs" loading={updatingId === partner.id} onClick={() => void handleApprove(partner.id)}>
                  Approve
                </Button>
              )}
            </div>
          )}
        />
      </div>

      <Modal isOpen={agentsOf !== null} onClose={() => setAgentsOf(null)} title={`Agents of ${agentsOf?.name || 'partner'}`} size="lg">
        {agentsError ? (
          <Alert>{agentsError}</Alert>
        ) : (
          <DataTable data={agents} columns={AGENT_COLUMNS} loading={agentsLoading} showSearch={false} emptyTitle="No agents under this partner" />
        )}
      </Modal>
      <AccountDetailsModal
        account={selectedUser}
        approving={updatingId !== null}
        onApprove={handleApprove}
        onClose={() => setSelectedUser(null)}
      />
    </div>
  )
}
