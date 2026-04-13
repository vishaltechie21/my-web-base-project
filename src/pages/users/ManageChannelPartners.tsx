import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import Loader from '../../components/Loader'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar'
import { useFilterClearGuard } from '../../hooks/useUnsavedChangesPrompt'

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

function StatCard({ title, value, icon }: { title: string; value: string; icon: string }) {
  return (
    <div className="bg-white p-6 rounded-lg shadow-lg border cursor-pointer hover:shadow-xl transition-shadow duration-200">
      <div className="flex items-center">
        <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
          <i className={`${icon} text-xl text-primary`}></i>
        </div>
        <div>
          <p className="text-sm font-medium text-neutral-600">{title}</p>
          <p className="text-2xl font-bold text-neutral-900">{value}</p>
        </div>
      </div>
    </div>
  )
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
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="text-error text-center">
            <p className="text-lg font-semibold mb-2">Error loading channel partners</p>
            <p className="text-sm">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
      {showZohoFilters && (
        <div className="w-80 flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative">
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

      <div className="flex-1 min-w-0">
        <div className="mx-auto w-full max-w-7xl">
          <div className="mb-8">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-handshake text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">Manage Channel Partners</h1>
                  <p className="text-neutral-600 text-lg">approve registered channel partners</p>
                </div>
              </div>
              <div className="flex items-center gap-3 ml-auto">
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search channel partners by name, email, phone..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                  />
                </div>
                <button
                  data-filter-toggle="true"
                  onClick={() => setShowZohoFilters(!showZohoFilters)}
                  className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50 relative"
                >
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  {activeZohoFiltersCount > 0 ? 'Show Filters' : (showZohoFilters ? 'Hide Filters' : 'Show Filters')}
                  {activeZohoFiltersCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                      {activeZohoFiltersCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 mb-8">
            <StatCard
              title="Channel Partners"
              value={filteredPartners.length.toString()}
              icon="fas fa-handshake"
            />
            <StatCard
              title="Total Agents"
              value={filteredAgentsCount.toString()}
              icon="fas fa-users"
            />
          </div>

          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                <i className="fas fa-list mr-2 text-neutral-600"></i>
                Channel Partner List
              </h2>
              <span className="text-sm text-neutral-600">
                Total: {filteredPartners.length}
              </span>
            </div>

            {filteredPartners.length === 0 ? (
              <div className="text-center py-12">
                <i className="fas fa-user-slash text-neutral-400 text-4xl mb-4"></i>
                <p className="text-neutral-600 text-lg"> NO channel partner found </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPartners.map((partner) => {
                  const isExpanded = expandedPartnerId === partner.id
                  const agents = partnerAgents[partner.id] || []
                  const isLoadingAgents = partnerAgentsLoadingId === partner.id
                  const agentsError = partnerAgentsErrors[partner.id]
                  const agentCountLabel = partnerAgentCounts[partner.id] ?? agents.length

                  return (
                    <div
                      key={partner.id}
                      className="bg-white rounded-lg shadow-lg border hover:shadow-xl transition-shadow duration-200"
                    >
                      <div className="p-6">
                        <div className="flex items-start justify-between gap-3 mb-4">
                          <div className="flex items-center space-x-3 min-w-0 flex-1">
                            <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                              <i className="fas fa-handshake text-primary text-lg"></i>
                            </div>
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-neutral-800 truncate" title={partner.name || ''}>
                                {partner.name || 'N/A'}
                              </h3>
                              <p className="text-sm text-neutral-500 truncate" title={partner.email || ''}>
                                {partner.email || 'N/A'}
                              </p>
                              <p className="text-xs text-neutral-400 truncate" title={partner.phone || ''}>
                                {partner.phone || 'N/A'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`flex-shrink-0 self-start px-2 py-1 text-xs font-medium rounded-full ${
                              partner.is_approved
                                ? 'bg-success-light text-success'
                                : 'bg-warning-light text-warning'
                            }`}
                          >
                            {partner.is_approved ? 'Approved' : 'Pending'}
                          </span>
                        </div>

                        <div className="mb-4">
                          <div
                            className="text-center p-3 bg-neutral-100 rounded-lg cursor-pointer hover:bg-neutral-200 transition-colors"
                            onClick={() => handleTogglePartner(partner.id)}
                          >
                            <div className="text-lg font-bold text-neutral-800">
                              {isLoadingAgents ? '...' : agentCountLabel}
                            </div>
                            <div className="text-sm text-neutral-500">Agents</div>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => handleTogglePartner(partner.id)}
                            className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
                          >
                            <i className="fas fa-eye mr-1"></i>
                            {isExpanded ? 'Hide Agents' : 'View Agents'}
                          </button>
                          <button
                            onClick={() => setSelectedUser(partner)}
                            className="flex-1 px-3 py-2 text-xs font-medium text-info bg-info-light rounded-md hover:bg-info-light/80 transition-colors cursor-pointer"
                          >
                            <i className="fas fa-info-circle mr-1"></i>
                            View Details
                          </button>
                          {partner.is_approved ? (
                            <button
                              type="button"
                              className="flex-1 px-3 py-2 text-xs font-medium rounded-md border border-neutral-200 text-neutral-500 cursor-default"
                              disabled
                            >
                              Already Approved
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleApprove(partner.id)}
                              disabled={updatingId === partner.id}
                              className={`flex-1 px-3 py-2 text-xs font-medium rounded-md text-white shadow-sm transition-colors ${
                                updatingId === partner.id
                                  ? 'bg-primary/60 cursor-not-allowed'
                                  : 'bg-primary hover:bg-primary-dark'
                              }`}
                            >
                              {updatingId === partner.id ? 'Approving...' : 'Approve'}
                            </button>
                          )}
                        </div>

                        {isExpanded && (
                          <div className="mt-4 border-t border-neutral-200 pt-4">
                            <div className="flex items-center justify-between mb-3">
                              <div className="text-sm font-semibold text-neutral-700">
                                Agents under {partner.name || 'Channel Partner'} ({agents.length})
                              </div>
                            </div>
                            {isLoadingAgents ? (
                              <div className="text-sm text-neutral-500">Loading agents...</div>
                            ) : agentsError ? (
                              <div className="text-sm text-error">{agentsError}</div>
                            ) : agents.length === 0 ? (
                              <div className="text-sm text-neutral-500">
                                No agents found under this channel partner
                              </div>
                            ) : (
                              <div className="space-y-3">
                                {agents.map((agent) => (
                                  <div key={agent.id} className="w-full bg-white rounded-lg border p-4 shadow-sm">
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex items-center space-x-3 min-w-0">
                                        <div className="w-10 h-10 bg-success-light rounded-full flex items-center justify-center flex-shrink-0">
                                          <i className="fas fa-user text-success text-sm"></i>
                                        </div>
                                        <div className="min-w-0">
                                          <h4 className="text-sm font-semibold text-neutral-800 truncate" title={agent.name || ''}>
                                            {agent.name || 'N/A'}
                                          </h4>
                                          <p className="text-xs text-neutral-500 truncate" title={agent.email || ''}>
                                            {agent.email || 'N/A'}
                                          </p>
                                          <p className="text-xs text-neutral-400 truncate" title={agent.phone || ''}>
                                            {agent.phone || 'N/A'}
                                          </p>
                                        </div>
                                      </div>
                                      <span
                                        className={`flex-shrink-0 self-start px-2 py-1 text-xs font-medium rounded-full ${
                                          agent.status === 'active'
                                            ? 'bg-success-light text-success'
                                            : 'bg-error-light text-error'
                                        }`}
                                      >
                                        {agent.status || 'inactive'}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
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
