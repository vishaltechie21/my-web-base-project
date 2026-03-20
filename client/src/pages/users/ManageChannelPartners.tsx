import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import Loader from '../../components/Loader'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar'
import NavbarActionsPortal from '../../components/layout/NavbarActionsPortal'
import { useFilterClearGuard } from '../../hooks/useUnsavedChangesPrompt'
import { SectionCard } from '../../components/ui/SectionCard'

interface ChannelPartnerUser {
  id: string
  name: string | null
  email: string | null
  phone: string | null
  role?: string | null
  status?: string | null
  is_approved: boolean | null
  created_at: string
  [key: string]: unknown
}

interface AgentUser {
  id: string
  name: string | null
  email: string | null
  phone: string | null
  role?: string | null
  status?: string | null
  created_at: string
  [key: string]: unknown
}

export default function ManageChannelPartners() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [partners, setPartners] = useState<ChannelPartnerUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [expandedPartnerId, setExpandedPartnerId] = useState<string | null>(null)
  const [partnerAgents, setPartnerAgents] = useState<Record<string, AgentUser[]>>({})
  const [partnerAgentsLoadingId, setPartnerAgentsLoadingId] = useState<string | null>(null)
  const [partnerAgentsErrors, setPartnerAgentsErrors] = useState<Record<string, string | null>>({})
  const [partnerAgentCounts, setPartnerAgentCounts] = useState<Record<string, number>>({})
  const [selectedUser, setSelectedUser] = useState<ChannelPartnerUser | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] })
  const hasActiveFilters = Boolean(searchTerm.trim()) || activeZohoFiltersCount > 0

  const fetchPartnerAgentCounts = useCallback(async (partnersList: ChannelPartnerUser[]) => {
    const partnerIds = partnersList.map((partner) => partner.id)

    if (partnerIds.length === 0) {
      setPartnerAgentCounts({})
      return
    }

    try {
      const { data, error: countsError } = await supabase
        .from('users')
        .select('id, parent_id')
        .eq('role', 'agent')
        .in('parent_id', partnerIds)

      if (countsError) {
        throw countsError
      }

      const counts = (data || []).reduce<Record<string, number>>((acc, agent) => {
        const parentId = agent.parent_id as string | null
        if (!parentId) return acc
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

      const { data, error: usersError } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'channel_partner')
        .order('created_at', { ascending: false })

      if (usersError) {
        throw usersError
      }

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

      const { error: updateError } = await supabase
        .from('users')
        .update({ is_approved: true })
        .eq('id', id)

      if (updateError) {
        throw updateError
      }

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

  const fetchPartnerAgents = async (partnerId: string) => {
    try {
      setPartnerAgentsLoadingId(partnerId)
      setPartnerAgentsErrors((prev) => ({ ...prev, [partnerId]: null }))

      const { data, error: agentsError } = await supabase
        .from('users')
        .select('id, name, email, phone, role, status, created_at')
        .eq('parent_id', partnerId)
        .eq('role', 'agent')
        .order('created_at', { ascending: false })

      if (agentsError) {
        throw agentsError
      }

      const agentsList = data || []
      setPartnerAgents((prev) => ({ ...prev, [partnerId]: agentsList }))
      setPartnerAgentCounts((prev) => ({ ...prev, [partnerId]: agentsList.length }))
    } catch (err) {
      setPartnerAgentsErrors((prev) => ({
        ...prev,
        [partnerId]: err instanceof Error ? err.message : 'Failed to load agents'
      }))
    } finally {
      setPartnerAgentsLoadingId((prev) => (prev === partnerId ? null : prev))
    }
  }

  const handleTogglePartner = (partnerId: string) => {
    if (expandedPartnerId === partnerId) {
      setExpandedPartnerId(null)
      return
    }

    setExpandedPartnerId(partnerId)
    if (!partnerAgents[partnerId]) {
      void fetchPartnerAgents(partnerId)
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

  const checkFilterMatch = useCallback((partner: ChannelPartnerUser, filters: ZohoFilterData) => {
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

  const filteredAgentsCount = useMemo(() => {
    return filteredPartners.reduce((sum, partner) => sum + (partnerAgentCounts[partner.id] ?? 0), 0)
  }, [filteredPartners, partnerAgentCounts])

  if (loading) {
    return <Loader />
  }

  if (error) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-0">
        <div className="rounded-lg border bg-background-secondary p-6 shadow-lg">
          <div className="text-center text-error">
            <p className="mb-2 text-lg font-semibold">Error loading channel partners</p>
            <p className="text-sm">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-col md:flex-row">
      {showZohoFilters && (
        <div className="relative mb-4 w-full shrink-0 overflow-hidden rounded-lg border-r border-neutral-200 shadow-lg md:mb-0 md:mr-5 md:w-80">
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

      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full min-w-0 max-w-7xl space-y-8">
          <div className="mb-8 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-center">
              <div className="mr-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg">
                <i className="fas fa-handshake text-xl text-white"></i>
              </div>
              <div className="min-w-0">
                <h1 className="mb-2 text-4xl font-bold text-neutral-800 break-words">Manage Channel Partners</h1>
                <p className="text-lg text-neutral-600 break-words">
                  Approve registered channel partners and review their agents.
                </p>
              </div>
            </div>
            <NavbarActionsPortal>
              <div className="flex min-w-0 w-full max-w-full flex-1 flex-wrap items-center gap-2 sm:w-auto sm:flex-initial">
                <div className="relative min-w-0 w-full max-w-full sm:max-w-xs">
                  <i className="fas fa-search absolute top-1/2 left-3 -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search by name, email, phone..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-neutral-300 py-2 pr-4 pl-10 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>
              <div className="shrink-0">
                <button
                  type="button"
                  data-filter-toggle="true"
                  onClick={() => setShowZohoFilters(!showZohoFilters)}
                  className="relative inline-flex items-center rounded-lg border-2 border-primary bg-white px-4 py-2.5 text-sm font-semibold text-primary transition-all duration-200 hover:bg-primary/5"
                >
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  {activeZohoFiltersCount > 0 ? 'Show Filters' : showZohoFilters ? 'Hide Filters' : 'Show Filters'}
                  {activeZohoFiltersCount > 0 && (
                    <span className="ml-2 rounded-full bg-primary px-2 py-1 text-xs font-bold text-white">
                      {activeZohoFiltersCount}
                    </span>
                  )}
                </button>
              </div>
            </NavbarActionsPortal>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="rounded-lg border bg-background-secondary p-6 shadow-lg transition-shadow hover:shadow-xl">
              <div className="flex items-center">
                <div className="mr-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <i className="fas fa-handshake text-xl text-primary"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-600">Channel Partners</p>
                  <p className="text-2xl font-bold text-neutral-900">{filteredPartners.length}</p>
                </div>
              </div>
            </div>
            <div className="rounded-lg border bg-background-secondary p-6 shadow-lg transition-shadow hover:shadow-xl">
              <div className="flex items-center">
                <div className="mr-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <i className="fas fa-users text-xl text-primary"></i>
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-600">Total Agents</p>
                  <p className="text-2xl font-bold text-neutral-900">{filteredAgentsCount}</p>
                </div>
              </div>
            </div>
          </div>

          <SectionCard
            title="Channel Partner List"
            subtitle="Partners matching your search and filters"
            icon="fas fa-list"
            action={
              <span className="text-sm font-semibold text-neutral-600">
                Total: {filteredPartners.length}
              </span>
            }
            className="shadow-lg"
          >
            {filteredPartners.length === 0 ? (
              <div className="py-12 text-center">
                <i className="fas fa-user-slash mb-4 text-4xl text-neutral-400"></i>
                <p className="text-lg text-neutral-600">No channel partners found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[52rem] w-full divide-y divide-neutral-200">
                  <thead className="bg-neutral-50">
                    <tr>
                      <th
                        scope="col"
                        className="px-4 py-3 text-left text-xs font-bold tracking-wider text-neutral-500 uppercase sm:px-6"
                      >
                        <i className="fas fa-user mr-2"></i>
                        Partner
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-left text-xs font-bold tracking-wider text-neutral-500 uppercase sm:px-6"
                      >
                        <i className="fas fa-envelope mr-2"></i>
                        Email
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-left text-xs font-bold tracking-wider text-neutral-500 uppercase sm:px-6"
                      >
                        <i className="fas fa-phone mr-2"></i>
                        Phone
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-center text-xs font-bold tracking-wider text-neutral-500 uppercase sm:px-6"
                      >
                        <i className="fas fa-users mr-2"></i>
                        Agents
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-left text-xs font-bold tracking-wider text-neutral-500 uppercase sm:px-6"
                      >
                        Status
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right text-xs font-bold tracking-wider text-neutral-500 uppercase sm:px-6"
                      >
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 bg-white">
                    {filteredPartners.map((partner) => {
                      const isExpanded = expandedPartnerId === partner.id
                      const agents = partnerAgents[partner.id] || []
                      const isLoadingAgents = partnerAgentsLoadingId === partner.id
                      const agentsError = partnerAgentsErrors[partner.id]
                      const agentCountLabel = partnerAgentCounts[partner.id] ?? agents.length

                      return (
                        <Fragment key={partner.id}>
                          <tr className="transition-colors hover:bg-neutral-50">
                            <td className="px-4 py-4 sm:px-6">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                                  <i className="fas fa-handshake text-primary"></i>
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-neutral-900" title={partner.name || ''}>
                                    {partner.name || 'N/A'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="max-w-[12rem] px-4 py-4 text-sm text-neutral-600 sm:px-6">
                              <span className="line-clamp-2 break-all">{partner.email || 'N/A'}</span>
                            </td>
                            <td className="px-4 py-4 text-sm whitespace-nowrap text-neutral-600 sm:px-6">
                              {partner.phone || 'N/A'}
                            </td>
                            <td className="px-4 py-4 text-center sm:px-6">
                              <button
                                type="button"
                                onClick={() => handleTogglePartner(partner.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 px-3 py-1.5 text-sm font-semibold text-neutral-800 transition-colors hover:bg-neutral-200"
                              >
                                {isLoadingAgents ? '...' : agentCountLabel}
                                <i
                                  className={`fas fa-chevron-down text-xs text-neutral-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                  aria-hidden
                                ></i>
                              </button>
                            </td>
                            <td className="px-4 py-4 sm:px-6">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                                  partner.is_approved
                                    ? 'bg-success-light text-success'
                                    : 'bg-warning-light text-warning'
                                }`}
                              >
                                {partner.is_approved ? 'Approved' : 'Pending'}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right sm:px-6">
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedUser(partner)}
                                  className="rounded-lg bg-info-light px-3 py-2 text-xs font-semibold text-info-dark transition-colors hover:opacity-90"
                                >
                                  <i className="fas fa-info-circle mr-1"></i>
                                  Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTogglePartner(partner.id)}
                                  className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
                                >
                                  <i className="fas fa-eye mr-1"></i>
                                  {isExpanded ? 'Hide' : 'Agents'}
                                </button>
                                {partner.is_approved ? (
                                  <span className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-500">
                                    Approved
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleApprove(partner.id)}
                                    disabled={updatingId === partner.id}
                                    className={`rounded-lg px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors ${
                                      updatingId === partner.id
                                        ? 'cursor-not-allowed bg-primary/60'
                                        : 'bg-primary hover:bg-primary-dark'
                                    }`}
                                  >
                                    {updatingId === partner.id ? '...' : 'Approve'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-neutral-50">
                              <td colSpan={6} className="px-4 py-4 sm:px-6">
                                <div className="rounded-lg border border-neutral-200 bg-white p-4 shadow-sm">
                                  <p className="mb-3 text-sm font-semibold text-neutral-800">
                                    Agents under {partner.name || 'this partner'} ({agents.length})
                                  </p>
                                  {isLoadingAgents ? (
                                    <p className="text-sm text-neutral-500">Loading agents...</p>
                                  ) : agentsError ? (
                                    <p className="text-sm text-error">{agentsError}</p>
                                  ) : agents.length === 0 ? (
                                    <p className="text-sm text-neutral-500">No agents under this channel partner.</p>
                                  ) : (
                                    <div className="overflow-x-auto">
                                      <table className="min-w-full divide-y divide-neutral-200 text-sm">
                                        <thead className="bg-neutral-50">
                                          <tr>
                                            <th className="px-3 py-2 text-left text-xs font-bold text-neutral-500 uppercase">
                                              Name
                                            </th>
                                            <th className="px-3 py-2 text-left text-xs font-bold text-neutral-500 uppercase">
                                              Email
                                            </th>
                                            <th className="px-3 py-2 text-left text-xs font-bold text-neutral-500 uppercase">
                                              Phone
                                            </th>
                                            <th className="px-3 py-2 text-left text-xs font-bold text-neutral-500 uppercase">
                                              Status
                                            </th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-100 bg-white">
                                          {agents.map((agent) => (
                                            <tr key={agent.id} className="hover:bg-neutral-50">
                                              <td className="px-3 py-2 font-medium text-neutral-900">
                                                {agent.name || 'N/A'}
                                              </td>
                                              <td className="max-w-[10rem] px-3 py-2 break-all text-neutral-600">
                                                {agent.email || 'N/A'}
                                              </td>
                                              <td className="px-3 py-2 whitespace-nowrap text-neutral-600">
                                                {agent.phone || 'N/A'}
                                              </td>
                                              <td className="px-3 py-2">
                                                <span
                                                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                                                    agent.status === 'active'
                                                      ? 'bg-success-light text-success'
                                                      : 'bg-error-light text-error'
                                                  }`}
                                                >
                                                  {agent.status || 'inactive'}
                                                </span>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-neutral-900/50 backdrop-blur-sm"
            onClick={() => setSelectedUser(null)}
            aria-label="Close dialog"
          />
          <div
            className="relative w-full max-w-lg rounded-[1.125rem] border border-neutral-200 bg-white shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="channel-partner-detail-title"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h3 id="channel-partner-detail-title" className="text-lg font-semibold text-neutral-900">
                Channel partner details
              </h3>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="text-neutral-400 transition-colors hover:text-neutral-600"
              >
                <i className="fas fa-times text-xl" aria-hidden></i>
              </button>
            </div>
            <div className="max-h-[70vh] space-y-4 overflow-y-auto px-6 py-4">
              {Object.entries(selectedUser)
                .filter(([key, value]) => key !== 'id' && value !== null && value !== '')
                .map(([key, value]) => {
                  const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
                  let display = ''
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
                      <p className="break-words text-neutral-900">{display}</p>
                    </div>
                  )
                })}
            </div>
            <div className="flex justify-end rounded-b-[1.125rem] bg-neutral-50 px-6 py-4">
              {!selectedUser.is_approved && (
                <button
                  type="button"
                  onClick={async () => {
                    await handleApprove(selectedUser.id)
                    setSelectedUser(null)
                  }}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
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
