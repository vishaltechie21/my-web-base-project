import { useEffect, useState, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams, useParams, useLocation } from 'react-router-dom'
import { supabase } from '../../../../supabase/lib/supabase'
import type { Database } from '../../../../supabase/types/database.types'
import Swal from 'sweetalert2'
import { useProfile } from '../../hooks/useProfile'
import { sendLeadAssignmentNotifications } from '../../utils/notifications'
import { createAutoTimelineEvent } from '../../utils/timelineUtils'
import LeadSourceStats from '../../components/LeadSourceStats'
import { FilterUtils } from '../../utils/filterUtils'
import type { FilterGroup } from '../../types/filter'
import { useDebounce } from '../../hooks/useDebounce'
import { useFilterClearGuard } from '../../hooks/useUnsavedChangesPrompt'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import type { ZohoFilterData, FieldFilter, ZohoStyleFilterPanelHandle } from '../../components/filters/FilterSlidebar'
import { API_BASE_URL } from '../../api'
import { withItemsPerPageInSearchParams, parseItemsPerPageParam } from '../../utils/pagination'
import { removeSingleZohoFilterValue } from '../../utils/zohoFilters'
import { FieldSelectionModal } from '../../components/modals/FieldSelectionModal'
import { LEAD_EXPORT_FIELDS, ExportUtils } from '../../utils/exportUtils'
<<<<<<< HEAD:client/src/pages/leads/Leads.tsx
import NavbarActionsPortal from '../../components/layout/NavbarActionsPortal'
=======
import TaskWidget from '../../components/TaskWidget'
>>>>>>> f0324c2800691b072bf4aa4b601bde1b21df975c:src/pages/leads/Leads.tsx
import { CustomSelect } from '../../components/ui/CustomSelect'
import { MetricCard } from '../../components/ui/MetricCard'
import { SectionCard } from '../../components/ui/SectionCard'


const LEADS_FILTER_STORAGE_KEY = 'leads-filter-state'
const LEADS_ITEMS_PER_PAGE_STORAGE_KEY = 'leads-items-per-page'

type LeadRow = Database['public']['Tables']['leads']['Row'] & {
  organization?: { name: string; email: string } | null;
  assigned_user?: { name: string; email: string } | null;
}

export default function Leads() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { agentId } = useParams<{ agentId?: string }>()
  const { data: profile, loading: profileLoading } = useProfile()
  const [rows, setRows] = useState<LeadRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [totalLeadsCount, setTotalLeadsCount] = useState<number>(0)
  const [notContactedCount, setNotContactedCount] = useState<number>(0)
  const [contactedCount, setContactedCount] = useState<number>(0)
  const [otherLeadCount, setOtherLeadCount] = useState<number>(0)
  const [filteredCount, setFilteredCount] = useState<number>(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [organizationFilter, setOrganizationFilter] = useState('all')
  const [leadSourceFilter, setLeadSourceFilter] = useState('all')
  const [organizations, setOrganizations] = useState<{ id: string, name: string }[]>([])
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [assigningLead, setAssigningLead] = useState<LeadRow | null>(null)
  const [assignableUsers, setAssignableUsers] = useState<{ id: string, name: string, email: string, role: string, organization_id: string | null }[]>([])
  const [loadingUsers, setLoadingUsers] = useState(false)

  // Bulk assign modal state
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false)
  const [bulkAssigning, setBulkAssigning] = useState(false)

  // Bulk selection state
  const [selectedLeads, setSelectedLeads] = useState<Set<string>>(new Set())
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [showSelectionDropdown, setShowSelectionDropdown] = useState(false)

  // Agent-specific state
  const [viewMode, setViewMode] = useState<'all' | 'agent'>('all')
  const [selectedAgent, setSelectedAgent] = useState<{ id: string, name: string, email: string, role: string } | null>(null)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    try {
      if (typeof window === 'undefined') return parseItemsPerPageParam(null)
      const sp = new URLSearchParams(window.location.search)
      const raw = sp.get('perPage')
      if (raw) return parseItemsPerPageParam(raw)
      return parseItemsPerPageParam(localStorage.getItem(LEADS_ITEMS_PER_PAGE_STORAGE_KEY))
    } catch {
      return parseItemsPerPageParam(null)
    }
  })
  const [isPaginating, setIsPaginating] = useState(false)

  // Advanced filtering state
  const [advancedFilters, setAdvancedFilters] = useState<FilterGroup>({
    id: 'default',
    name: 'Default',
    conditions: [],
    logic: 'AND'
  })

  // Zoho-style filter state
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [isRefreshingHousing, setIsRefreshingHousing] = useState(false)
  const [showExportModal, setShowExportModal] = useState(false)
  const [exportFormat, setExportFormat] = useState<'csv' | 'excel' | 'json'>('csv')
  const zohoFilterPanelRef = useRef<ZohoStyleFilterPanelHandle | null>(null)


  const normalizeLeadSourceLabel = (value: string) => {
    return value === 'Housing.com' ? 'Housing' : value
  }

  // Performance optimization
  const debouncedSearchTerm = useDebounce(searchTerm, 300) // 300ms debounce

  /**
   * Truncates text to exactly 10 characters with ellipsis
   * @param text - The text to truncate
   * @param maxLength - Maximum length before truncation (default: 10)
   * @returns Truncated text with ellipsis or original text if shorter
   */
  const truncateText = (text: string, maxLength: number = 10): string => {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  };

  // Check if user has permission to view leads
  const canViewLeads = profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'agent' || profile?.role === 'independent_agent' || profile?.role === 'channel_partner'

  // Track whether we've already applied URL-based filters to avoid re-running effects
  const hasAppliedUrlFilters = useRef(false)

  const hasActiveZohoFilters = (filters: ZohoFilterData | null | undefined): boolean => {
    if (!filters?.fieldFilters) return false
    return filters.fieldFilters.some((f: FieldFilter) => {
      if (f.type === 'multiselect') {
        return Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return Boolean(f.value.from || f.value.to)
      }
      if (f.type === 'number') {
        return typeof f.value === 'number' && f.value > 0
      }
      return Boolean(f.value)
    })
  }

  useEffect(() => {
    if (!showZohoFilters) return
    if (!leadSourceFilter || leadSourceFilter === 'all') return
    zohoFilterPanelRef.current?.syncLeadSourceFilter(normalizeLeadSourceLabel(leadSourceFilter))
  }, [showZohoFilters, leadSourceFilter])

  useEffect(() => {
    if (leadSourceFilter === 'Housing.com') {
      setLeadSourceFilter('Housing')
    }
  }, [leadSourceFilter])

  // Handle URL parameters for organization filter
  useEffect(() => {
    if (hasAppliedUrlFilters.current) {
      return
    }

    const organizationParam = searchParams.get('organization')
    if (organizationParam && profile?.role === 'administrator') {
      setOrganizationFilter(organizationParam)
    }
  }, [searchParams, profile?.role, hasAppliedUrlFilters])

  useEffect(() => {
    let isMounted = true
      ; (async () => {
        // Only fetch leads if user has permission
        if (!canViewLeads) {
          setLoading(false)
          return
        }

        setLoading(true)

        // Check if we're viewing a specific agent's leads
        if (agentId && (profile?.role === 'organization' || profile?.role === 'manager')) {
          // Fetch agent details
          const agentQuery = supabase
            .from('users')
            .select('id, name, email, role')
            .eq('id', agentId)

          if (profile.role === 'organization') {
            agentQuery.eq('organization_id', profile.id)
          }

          if (profile.role === 'manager') {
            agentQuery.eq('parent_id', profile.id)
            agentQuery.eq('role', 'agent')
          }

          const { data: agentData, error: agentError } = await agentQuery.single()

          if (agentError || !agentData) {
            if (isMounted) {
              setError('Agent not found')
              setRows([])
              setLoading(false)
            }
            return
          }

          if (isMounted) {
            setSelectedAgent(agentData)
            setViewMode('agent')
          }

          // Fetch leads for this specific agent (include deals) - fetch in chunks to bypass 1000 limit
          const allLeads: LeadRow[] = []
          let offset = 0
          const chunkSize = 1000
          let hasMore = true
          let fetchError: Error | null = null

          while (hasMore && isMounted && !fetchError) {
            const { data, error } = await supabase
              .from('leads')
              .select(`
              *,
              organization:users!leads_organization_id_fkey(name, email),
              assigned_user:users!leads_assigned_to_fkey(name, email)
            `)
              .eq('assigned_to', agentId)
              .order('created_at', { ascending: false })
              .range(offset, offset + chunkSize - 1)

            if (error) {
              fetchError = error
              break
            }

            if (data && data.length > 0) {
              allLeads.push(...data)
              offset += chunkSize
              hasMore = data.length === chunkSize
            } else {
              hasMore = false
            }
          }

          if (!isMounted) return
          if (fetchError) {
            setError(fetchError instanceof Error ? fetchError.message : String(fetchError))
            setRows([])
          } else {
            setRows(allLeads)
          }
        } else {
          // Original logic for all leads
          if (isMounted) {
            setViewMode('all')
            setSelectedAgent(null)
          }

          // Administrators can see all leads (no additional filter)

          // Fetch all leads in chunks to bypass 1000 limit restriction
          const allLeads: LeadRow[] = []
          let offset = 0
          const chunkSize = 1000
          let hasMore = true
          let fetchError: Error | null = null

          // Get manager agents once if needed (for manager role)
          let managerAgentIds: string[] = []
          if (profile?.role === 'manager') {
            const { data: managerAgents, error: agentsError } = await supabase
              .from('users')
              .select('id')
              .eq('parent_id', profile.id)
              .eq('role', 'agent')

            if (agentsError) {
              fetchError = agentsError
              hasMore = false
            } else {
              managerAgentIds = managerAgents?.map(agent => agent.id) || []
            }
          }

          while (hasMore && isMounted && !fetchError) {
            // Rebuild query for each chunk to ensure filters are applied
            let chunkQuery = supabase
              .from('leads')
              .select(`
              *,
              organization:users!leads_organization_id_fkey(name, email),
              assigned_user:users!leads_assigned_to_fkey(name, email)
            `)
              .order('created_at', { ascending: false })

            // Reapply role-based filtering
            if (profile?.role === 'organization') {
              chunkQuery = chunkQuery.eq('organization_id', profile.id)
            } else if (profile?.role === 'manager') {
              const allowedAssignees = [profile.id, ...managerAgentIds]
              chunkQuery = chunkQuery.in('assigned_to', allowedAssignees)
            } else if (profile?.role === 'agent') {
              chunkQuery = chunkQuery.eq('assigned_to', profile.id)
            }

            const { data, error } = await chunkQuery.range(offset, offset + chunkSize - 1)

            if (error) {
              fetchError = error
              break
            }

            if (data && data.length > 0) {
              allLeads.push(...data)
              offset += chunkSize
              hasMore = data.length === chunkSize
            } else {
              hasMore = false
            }
          }

          if (!isMounted) return
          if (fetchError) {
            setError(fetchError instanceof Error ? fetchError.message : String(fetchError))
            setRows([])
          } else {
            setRows(allLeads)
          }

          // Fetch organizations for filter (only for administrators)
          if (profile?.role === 'administrator' && isMounted) {
            const { data: orgData, error: orgError } = await supabase
              .from('users')
              .select('id, name')
              .eq('role', 'organization')
              .order('name')

            if (!orgError && orgData) {
              setOrganizations(orgData)
            }
          }
        }

        setLoading(false)
      })()
    return () => { isMounted = false }
  }, [canViewLeads, profile?.id, profile?.organization_id, profile?.role, agentId])

  // Fetch assignable users (organizations/administrators can assign agents; managers can assign their agents)
  useEffect(() => {
    const fetchAssignableUsers = async () => {
      if (!profile) {
        setAssignableUsers([])
        return
      }

      setLoadingUsers(true)
      try {
        let query = supabase
          .from('users')
          .select('id, name, email, role, organization_id')
          .eq('status', 'active')
          .order('name')

        if (profile.role === 'organization') {
          query = query.in('role', ['agent', 'independent_agent', 'channel_partner']).eq('organization_id', profile.id)
        } else if (profile.role === 'manager') {
          query = query.eq('parent_id', profile.id).eq('role', 'agent')
        } else if (profile.role === 'channel_partner') {
          query = query.eq('parent_id', profile.id).eq('role', 'agent')
        } else if (profile.role === 'administrator') {
          query = query.in('role', ['agent', 'independent_agent', 'channel_partner'])
        } else {
          setAssignableUsers([])
          setLoadingUsers(false)
          return
        }

        const { data, error } = await query
        if (error) throw error
        setAssignableUsers(data || [])
      } catch (error) {
        console.error('Error fetching assignable users:', error)
        setAssignableUsers([])
      } finally {
        setLoadingUsers(false)
      }
    }

    fetchAssignableUsers()
  }, [profile, profile?.id, profile?.role])

  // Fetch total leads count (excluding deals)
  useEffect(() => {
    let isMounted = true
      ; (async () => {
        if (!canViewLeads || !profile) {
          setTotalLeadsCount(0)
          return
        }

        try {
          let query = supabase
            .from('leads')
            .select('id', { count: 'exact', head: true })
            // Exclude deals from lead count (only count leads where is_deal is false or null)
            .or('is_deal.is.null,is_deal.eq.false')

          // Check if we're viewing a specific agent's leads
          if (agentId && profile.role === 'organization') {
            query = query.eq('assigned_to', agentId)
          } else {
            // Apply role-based filtering for lead visibility
            if (profile.role === 'organization') {
              query = query.eq('organization_id', profile.id)
            } else if (profile.role === 'manager') {
              // Managers can only see leads assigned to their agents
              const { data: managerAgents, error: agentsError } = await supabase
                .from('users')
                .select('id')
                .eq('parent_id', profile.id)
                .eq('role', 'agent')

              if (agentsError) throw agentsError

              const agentIds = managerAgents?.map(agent => agent.id) || []
              const allowedAssignees = [profile.id, ...agentIds]
              query = query.in('assigned_to', allowedAssignees)
            } else if (profile.role === 'agent' || profile.role === 'independent_agent' || profile.role === 'channel_partner') {
              // Agents and partners can only see leads assigned to them
              query = query.eq('assigned_to', profile.id)
            }
            // Administrators can see all leads (no additional filter)
          }

          const { count, error } = await query

          if (!isMounted) return
          if (error) {
            console.error('Error fetching total leads count:', error)
            setTotalLeadsCount(0)
          } else {
            setTotalLeadsCount(count || 0)
          }
        } catch (error) {
          console.error('Error fetching total leads count:', error)
          if (isMounted) {
            setTotalLeadsCount(0)
          }
        }
      })()
    return () => { isMounted = false }
  }, [canViewLeads, profile, profile?.id, profile?.organization_id, profile?.role, agentId])

  // Fetch status counts using count queries (not limited to 1000)
  useEffect(() => {
    let isMounted = true
      ; (async () => {
        if (!canViewLeads || !profile) {
          setNotContactedCount(0)
          setContactedCount(0)
          setOtherLeadCount(0)
          return
        }

        try {
          // Build base query for non-deal leads
          const buildCountQuery = () => {
            let query = supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .or('is_deal.is.null,is_deal.eq.false')

            // Apply role-based filtering
            if (agentId && profile.role === 'organization') {
              query = query.eq('assigned_to', agentId)
            } else {
              if (profile.role === 'organization') {
                query = query.eq('organization_id', profile.id)
              } else if (profile.role === 'manager') {
                // Will be handled separately for manager role
              } else if (profile.role === 'agent' || profile.role === 'independent_agent' || profile.role === 'channel_partner') {
                query = query.eq('assigned_to', profile.id)
              }
            }
            return query
          }

          // For manager role, get agent IDs first
          let managerAgentIds: string[] = []
          if (profile.role === 'manager') {
            const { data: managerAgents, error: agentsError } = await supabase
              .from('users')
              .select('id')
              .eq('parent_id', profile.id)
              .eq('role', 'agent')

            if (agentsError) throw agentsError
            managerAgentIds = managerAgents?.map(agent => agent.id) || []
          }

          // Build queries for each status
          const buildStatusQuery = (statusFilter: string | null) => {
            let query = buildCountQuery()

            if (profile.role === 'manager') {
              const allowedAssignees = [profile.id, ...managerAgentIds]
              query = query.in('assigned_to', allowedAssignees)
            }

            if (statusFilter === 'Not Contacted') {
              query = query.eq('status', 'Not Contacted')
            } else if (statusFilter === 'Contacted') {
              query = query.eq('status', 'Contacted')
            } else {
              // Other statuses: exclude 'Not Contacted' and 'Contacted'
              query = query.or('status.is.null,status.neq.Not Contacted')
                .or('status.is.null,status.neq.Contacted')
            }

            return query
          }

          // Fetch counts for each status in parallel
          const [notContactedResult, contactedResult, otherResult] = await Promise.all([
            buildStatusQuery('Not Contacted'),
            buildStatusQuery('Contacted'),
            buildStatusQuery('Other')
          ])

          if (!isMounted) return

          if (notContactedResult.error) {
            console.error('Error fetching not contacted count:', notContactedResult.error)
          } else {
            setNotContactedCount(notContactedResult.count || 0)
          }

          if (contactedResult.error) {
            console.error('Error fetching contacted count:', contactedResult.error)
          } else {
            setContactedCount(contactedResult.count || 0)
          }

          if (otherResult.error) {
            console.error('Error fetching other count:', otherResult.error)
          } else {
            setOtherLeadCount(otherResult.count || 0)
          }
        } catch (error) {
          console.error('Error fetching status counts:', error)
          if (isMounted) {
            setNotContactedCount(0)
            setContactedCount(0)
            setOtherLeadCount(0)
          }
        }
      })()
    return () => { isMounted = false }
  }, [canViewLeads, profile, profile?.id, profile?.organization_id, profile?.role, agentId])

  // Fetch filtered count using count query when filters are active (not limited to 1000)
  useEffect(() => {
    let isMounted = true
      ; (async () => {
        if (!canViewLeads || !profile) {
          setFilteredCount(0)
          return
        }

        // Only fetch filtered count if filters are active
        const hasActiveFilters = debouncedSearchTerm || (statusFilter !== 'all' && statusFilter !== '') || organizationFilter !== 'all' || leadSourceFilter !== 'all' || (advancedFilters.conditions.length > 0)

        if (!hasActiveFilters) {
          setFilteredCount(0) // Will use totalLeadsCount instead
          return
        }

        try {
          let query = supabase
            .from('leads')
            .select('id', { count: 'exact', head: true })

          // Apply role-based filtering
          if (agentId && profile.role === 'organization') {
            query = query.eq('assigned_to', agentId)
          } else {
            if (profile.role === 'organization') {
              query = query.eq('organization_id', profile.id)
            } else if (profile.role === 'manager') {
              const { data: managerAgents, error: agentsError } = await supabase
                .from('users')
                .select('id')
                .eq('parent_id', profile.id)
                .eq('role', 'agent')

              if (agentsError) throw agentsError

              const agentIds = managerAgents?.map(agent => agent.id) || []
              const allowedAssignees = [profile.id, ...agentIds]
              query = query.in('assigned_to', allowedAssignees)
            } else if (profile.role === 'agent' || profile.role === 'independent_agent' || profile.role === 'channel_partner') {
              query = query.eq('assigned_to', profile.id)
            }
          }

          // Apply status filter
          if (statusFilter === 'deals') {
            query = query.eq('is_deal', true)
          } else if (statusFilter !== 'all' && statusFilter !== '') {
            if (statusFilter === 'Other') {
              query = query.or('is_deal.is.null,is_deal.eq.false')
                .or('status.is.null,status.neq.Not Contacted')
                .or('status.is.null,status.neq.Contacted')
            } else {
              query = query.eq('status', statusFilter)
                .or('is_deal.is.null,is_deal.eq.false')
            }
          } else {
            query = query.or('is_deal.is.null,is_deal.eq.false')
          }

          // Apply organization filter
          if (organizationFilter !== 'all') {
            query = query.eq('organization_id', organizationFilter)
          }

          // Apply lead source filter
          if (leadSourceFilter !== 'all') {
            if (leadSourceFilter === 'Website') {
              query = query.eq('ad_platform', 'website')
            } else if (leadSourceFilter === 'Google') {
              query = query.or('lead_source.ilike.%google%,lead_source.ilike.%ads%')
                .not('lead_source', 'ilike', '%facebook%')
                .not('lead_source', 'ilike', '%meta%')
            } else if (leadSourceFilter === 'Meta') {
              query = query.or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%')
            } else if (leadSourceFilter === 'Manual Entry') {
              query = query.or('lead_source.ilike.%chat%,lead_source.ilike.%manual%,lead_source.eq.Manual Entry,lead_source.eq.Cold Call,lead_source.eq.External Referral,lead_source.eq.Web Research')
            } else if (leadSourceFilter === 'Excel Import') {
              query = query.or('lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%')
            } else if (leadSourceFilter === 'Other') {
              // Other excludes all main categories, manual entry, and excel import
              query = query.neq('ad_platform', 'website')
              query = query.not('lead_source', 'eq', 'Google')
              query = query.not('lead_source', 'eq', 'Meta')
              query = query.not('lead_source', 'ilike', '%ivr%')
              query = query.not('lead_source', 'ilike', '%inbound%')
              query = query.not('lead_source', 'ilike', '%housing%')
              // Exclude Manual Entry
              query = query.not('lead_source', 'ilike', '%manual%')
              query = query.not('lead_source', 'eq', 'Manual Entry')
              query = query.not('lead_source', 'eq', 'Cold Call')
              query = query.not('lead_source', 'eq', 'External Referral')
              query = query.not('lead_source', 'eq', 'Web Research')
              query = query.not('lead_source', 'ilike', '%chat%')
              // Exclude Excel Import
              query = query.not('lead_source', 'ilike', '%excel import%')
              query = query.not('lead_source', 'ilike', '%import%')
              query = query.not('lead_source', 'ilike', '%excel%')
              query = query.not('lead_source', 'ilike', '%csv%')
              query = query.not('lead_source', 'ilike', '%upload%')
            } else if (leadSourceFilter === 'Tata Tele') {
              // Match Inbound/IVR but EXCLUDE CallerDesk leads
              query = query.or('lead_source.ilike.%inbound%,lead_source.ilike.%ivr%')
              query = query.not('description', 'ilike', '%callerdesk%')
              query = query.not('lead_source', 'ilike', '%callerdesk%')
            } else if (leadSourceFilter === 'CallerDesk') {
              query = query.or('lead_source.ilike.%callerdesk%,description.ilike.%callerdesk%')
            } else if (leadSourceFilter === 'Housing' || leadSourceFilter === 'Housing.com') {
              query = query.or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%')
              // Exclude Website leads to avoid double counting (matching counting logic)
              query = query.neq('ad_platform', 'website')
            }
          }

          // Note: Search term and advanced filters are client-side only, so we can't count them server-side
          // We'll use the count query result and let client-side filtering handle the rest for display

          const { count, error } = await query

          if (!isMounted) return
          if (error) {
            console.error('Error fetching filtered count:', error)
            setFilteredCount(0)
          } else {
            setFilteredCount(count || 0)
          }
        } catch (error) {
          console.error('Error fetching filtered count:', error)
          if (isMounted) {
            setFilteredCount(0)
          }
        }
      })()
    return () => { isMounted = false }
  }, [canViewLeads, profile, profile?.id, profile?.organization_id, profile?.role, agentId, debouncedSearchTerm, statusFilter, organizationFilter, leadSourceFilter, advancedFilters.conditions.length])

  useEffect(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem(LEADS_FILTER_STORAGE_KEY) : null
      if (saved) {
        const parsed = JSON.parse(saved) as {
          searchTerm?: string
          statusFilter?: string
          organizationFilter?: string
          leadSourceFilter?: string
          advancedFilters?: FilterGroup
          zohoFilters?: ZohoFilterData | null
        }
        const normalizedStatusFilter = parsed.statusFilter === 'all' ? '' : parsed.statusFilter
        const hasRealFilters = Boolean(parsed.searchTerm && parsed.searchTerm.trim()) ||
          Boolean(normalizedStatusFilter && normalizedStatusFilter !== 'all') ||
          Boolean(parsed.organizationFilter && parsed.organizationFilter !== 'all') ||
          Boolean(parsed.leadSourceFilter && parsed.leadSourceFilter !== 'all') ||
          Boolean(parsed.advancedFilters?.conditions?.length) ||
          hasActiveZohoFilters(parsed.zohoFilters)

        if (!hasRealFilters) {
          localStorage.removeItem(LEADS_FILTER_STORAGE_KEY)
          const sessionFilters = FilterUtils.loadFiltersFromSession()
          if (sessionFilters) {
            setAdvancedFilters(sessionFilters)
          }
          return
        }

        if (parsed.searchTerm !== undefined) {
          setSearchTerm(parsed.searchTerm)
        }
        if (normalizedStatusFilter !== undefined) {
          setStatusFilter(normalizedStatusFilter)
        }
        if (parsed.organizationFilter !== undefined) {
          setOrganizationFilter(parsed.organizationFilter)
        }
        if (parsed.leadSourceFilter !== undefined) {
          setLeadSourceFilter(parsed.leadSourceFilter)
        }
        if (parsed.advancedFilters) {
          setAdvancedFilters(parsed.advancedFilters)
        } else {
          const sessionFilters = FilterUtils.loadFiltersFromSession()
          if (sessionFilters) {
            setAdvancedFilters(sessionFilters)
          }
        }
        if (parsed.zohoFilters) {
          setZohoFilters(parsed.zohoFilters)
        }
        hasAppliedUrlFilters.current = true
      } else {
        const sessionFilters = FilterUtils.loadFiltersFromSession()
        if (sessionFilters) {
          setAdvancedFilters(sessionFilters)
        }
      }
    } catch (error) {
      console.error('Failed to load leads filters from storage:', error)
    }
  }, [])

  useEffect(() => {
    try {
      if (typeof window === 'undefined') return
      const normalizedStatusFilter = statusFilter === 'all' ? '' : statusFilter
      const state = {
        searchTerm,
        statusFilter: normalizedStatusFilter,
        organizationFilter,
        leadSourceFilter,
        advancedFilters,
        zohoFilters
      }
      const hasRealFilters = Boolean(searchTerm && searchTerm.trim()) ||
        Boolean(normalizedStatusFilter && normalizedStatusFilter !== 'all') ||
        Boolean(organizationFilter && organizationFilter !== 'all') ||
        Boolean(leadSourceFilter && leadSourceFilter !== 'all') ||
        Boolean(advancedFilters?.conditions?.length) ||
        hasActiveZohoFilters(zohoFilters)

      if (!hasRealFilters) {
        localStorage.removeItem(LEADS_FILTER_STORAGE_KEY)
        return
      }

      localStorage.setItem(LEADS_FILTER_STORAGE_KEY, JSON.stringify(state))
    } catch (error) {
      console.error('Failed to save leads filters to storage:', error)
    }
  }, [searchTerm, statusFilter, organizationFilter, leadSourceFilter, advancedFilters, zohoFilters])

  const handleClearAdvancedFilters = () => {
    const emptyFilterGroup: FilterGroup = {
      id: 'empty',
      name: 'Empty',
      conditions: [],
      logic: 'AND'
    }
    setAdvancedFilters(emptyFilterGroup)
    setLeadSourceFilter('all') // Clear lead source filter
    setSearchTerm('') // Clear search term
    setStatusFilter('') // Clear status filter (empty string = no selection)
    setOrganizationFilter('all')
    setZohoFilters(null) // Clear Zoho filters
    try {
      localStorage.removeItem('filters-leads')
      localStorage.removeItem(LEADS_FILTER_STORAGE_KEY)
    } catch (error) {
      console.error('Failed to clear saved filters from localStorage:', error)
    }
    FilterUtils.clearSavedFilters()
    setCurrentPage(1)
  }

  // Zoho filter handlers
  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    const leadSourceZohoFilter = filters.fieldFilters.find(f => f.id === 'lead_source' && f.type === 'multiselect')
    if (leadSourceZohoFilter && Array.isArray(leadSourceZohoFilter.value) && leadSourceZohoFilter.value.length > 0) {
      if (leadSourceZohoFilter.value.length === 1) {
        setLeadSourceFilter(normalizeLeadSourceLabel(String(leadSourceZohoFilter.value[0])))
      } else if (leadSourceZohoFilter.value.length === 2) {
        const selected = new Set((leadSourceZohoFilter.value as string[]).map(v => String(v)))
        if (selected.has('Manual Entry') && selected.has('Excel Import')) {
          setLeadSourceFilter('Other')
        } else {
          setLeadSourceFilter('all')
        }
      } else {
        setLeadSourceFilter('all')
      }
    }
    setCurrentPage(1) // Reset to first page when filters change
    setShowZohoFilters(false) // Hide filter sidebar after applying
  }

  const handleClearZohoFilters = () => {
    setZohoFilters(null)
    localStorage.removeItem('filters-leads')
    setCurrentPage(1)
  }


  useEffect(() => {
    if (hasAppliedUrlFilters.current) {
      return
    }

    const statusParam = searchParams.get('status')

    if (!statusParam || statusParam === 'all') {
      setStatusFilter('')
    } else {
      setStatusFilter(statusParam)
    }

    hasAppliedUrlFilters.current = true
  }, [searchParams])

  // Enhanced filtering logic that combines basic and advanced filters with performance tracking
  const filteredRows = useMemo(() => {
    const result = rows.filter(row => {
      const leadSourceLower = row.lead_source?.toLowerCase() || ''
      const adPlatformValue = row.ad_platform || ''

      // Apply basic filters (existing logic) - use debounced search term
      const matchesSearch = !debouncedSearchTerm ||
        (row.full_name && row.full_name.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
        `${row.first_name} ${row.last_name}`.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.email?.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.phone?.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.description?.toLowerCase().includes(debouncedSearchTerm.toLowerCase())

      const matchesStatus = (statusFilter === 'all' || statusFilter === '')
        ? (row.is_deal === null || row.is_deal === false) // When showing 'all' or empty, exclude deals (only show leads)
        : statusFilter === 'deals'
          ? row.is_deal === true // When showing 'deals', only show deals
          : statusFilter === 'Other'
            ? (row.is_deal === null || row.is_deal === false) && row.status !== 'Not Contacted' && row.status !== 'Contacted'
            : (row.status === statusFilter && (row.is_deal === null || row.is_deal === false)) // For other status filters, only match leads (not deals)


      const matchesOrganization = organizationFilter === 'all' || row.organization_id === organizationFilter

      const matchesLeadSource = leadSourceFilter === 'all' ||
        (leadSourceFilter === 'Website' && adPlatformValue === 'website') ||
        (leadSourceFilter === 'Google' && (
          leadSourceLower.includes('google') ||
          (leadSourceLower.includes('ads') && !leadSourceLower.includes('meta') && !leadSourceLower.includes('facebook'))
        )) ||
        (leadSourceFilter === 'Meta' && (
          leadSourceLower.includes('facebook') ||
          leadSourceLower.includes('meta')
        )) ||
        (leadSourceFilter === 'Manual Entry' && (
          leadSourceLower === 'manual' ||
          leadSourceLower === 'manual entry' ||
          leadSourceLower === 'cold call' ||
          leadSourceLower === 'external referral' ||
          leadSourceLower === 'web research' ||
          leadSourceLower.includes('manual') ||
          leadSourceLower.includes('chat')
        )) ||
        (leadSourceFilter === 'Manual' && (
          leadSourceLower === 'manual' ||
          leadSourceLower === 'manual entry' ||
          leadSourceLower === 'cold call' ||
          leadSourceLower === 'external referral' ||
          leadSourceLower === 'web research' ||
          leadSourceLower.includes('manual')
        )) ||
        (leadSourceFilter === 'Excel Import' && (
          leadSourceLower.includes('import') ||
          leadSourceLower.includes('upload') ||
          leadSourceLower.includes('excel') ||
          leadSourceLower.includes('csv')
        )) ||
        (leadSourceFilter === 'Tata Tele' && (
          (leadSourceLower.includes('inbound') || leadSourceLower.includes('ivr')) &&
          !leadSourceLower.includes('callerdesk') &&
          (!row.description || !row.description.toLowerCase().includes('callerdesk'))
        )) ||
        (leadSourceFilter === 'CallerDesk' && (
          leadSourceLower.includes('callerdesk') ||
          (row.description && row.description.toLowerCase().includes('callerdesk'))
        )) ||
        ((leadSourceFilter === 'Housing' || leadSourceFilter === 'Housing.com') && (
          adPlatformValue !== 'website' && (
            leadSourceLower.includes('housing.com') ||
            leadSourceLower.includes('housing')
          )
        )) ||
        (leadSourceFilter === 'Other' && (
          // Other includes leads that don't match any of the main categories
          adPlatformValue !== 'website' &&
          !leadSourceLower.includes('google') &&
          !leadSourceLower.includes('ads') &&
          !leadSourceLower.includes('facebook') &&
          !leadSourceLower.includes('meta') &&
          !leadSourceLower.includes('inbound') &&
          !leadSourceLower.includes('ivr') &&
          !leadSourceLower.includes('housing.com') &&
          !leadSourceLower.includes('housing') &&
          // Exclude Manual Entry sources
          !leadSourceLower.includes('manual') &&
          leadSourceLower !== 'manual entry' &&
          leadSourceLower !== 'cold call' &&
          leadSourceLower !== 'external referral' &&
          leadSourceLower !== 'web research' &&
          !leadSourceLower.includes('chat') &&
          // Exclude Excel Import sources
          !leadSourceLower.includes('import') &&
          !leadSourceLower.includes('upload') &&
          !leadSourceLower.includes('excel') &&
          !leadSourceLower.includes('csv')
        ))

      const basicFiltersMatch = matchesSearch && matchesStatus && matchesOrganization && matchesLeadSource

      // Apply Zoho-style filters if active
      if (zohoFilters && zohoFilters.fieldFilters?.length > 0) {
        // Helper to check if a filter is active (has a value)
        const isFilterActive = (f: FieldFilter): boolean => {
          if (f.type === 'multiselect') {
            return Array.isArray(f.value) && f.value.length > 0
          }
          if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
            return Boolean(f.value.from || f.value.to)
          }
          if (f.type === 'number') {
            return typeof f.value === 'number' && f.value > 0
          }
          return Boolean(f.value)
        }

        // Separate include and exclude filters, only including active ones
        const includeFilters = zohoFilters.fieldFilters.filter((f: FieldFilter) =>
          (f.operator === 'include' || !f.operator) && isFilterActive(f)
        )
        const excludeFilters = zohoFilters.fieldFilters.filter((f: FieldFilter) =>
          f.operator === 'exclude' && isFilterActive(f)
        )

        // Helper function to normalize phone numbers for comparison
        const normalizePhone = (phone: string | null | undefined): string => {
          if (!phone) return ''
          // Remove all non-digit characters for comparison
          return phone.replace(/\D/g, '')
        }

        // Helper function to check if a single filter matches
        const checkFilterMatch = (filter: FieldFilter): boolean => {
          const fieldValue = (row as Record<string, unknown>)[filter.field]
          let filterMatch = false

          // Text filters
          if (filter.type === 'text' && typeof filter.value === 'string' && filter.value.trim()) {
            // Handle null/undefined/empty field values
            if (!fieldValue || fieldValue === null || fieldValue === undefined) {
              return false
            }

            // Special handling for phone fields - normalize both values for comparison
            if (filter.field === 'phone' || filter.field === 'mobile') {
              const normalizedFieldValue = normalizePhone(fieldValue as string)
              const normalizedFilterValue = normalizePhone(filter.value.trim())
              // Both values must be non-empty after normalization
              if (!normalizedFieldValue || !normalizedFilterValue) {
                return false
              }
              filterMatch = normalizedFieldValue.includes(normalizedFilterValue)
            } else {
              // For other text fields, use case-insensitive contains matching
              const fieldStr = String(fieldValue).trim()
              const filterStr = filter.value.trim()
              if (!fieldStr || !filterStr) {
                return false
              }
              filterMatch = fieldStr.toLowerCase().includes(filterStr.toLowerCase())
            }
          }

          // Multi-select filters (e.g., lead source, status)
          else if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
            // "assignment_status" filter checks the "assigned_to" field
            const targetFieldValue = filter.field === 'assignment_status' ? row.assigned_to : fieldValue

            // Handle null/undefined field values (except for assignment_status because we need to check for null)
            if (
              filter.field !== 'assignment_status' &&
              filter.field !== 'website_lead_source' &&
              (!targetFieldValue || targetFieldValue === null || targetFieldValue === undefined)
            ) {
              return false
            }

            // Special handling for lead_source field
            if (filter.field === 'lead_source') {
              filterMatch = filter.value.some((sourceValue: string) => {
                if (sourceValue === 'Website') {
                  return row.ad_platform === 'website'
                } else if (sourceValue === 'Google') {
                  const fieldStr = String(fieldValue).toLowerCase()
                  return fieldStr.includes('google') || fieldStr.includes('ads')
                } else if (sourceValue === 'Meta') {
                  const fieldStr = String(fieldValue).toLowerCase()
                  return fieldStr.includes('facebook') || fieldStr.includes('meta')
                } else if (sourceValue === 'Manual Entry') {
                  // Manual Entry filter maps to Manual Entry and Manual leads
                  const fieldValueLower = String(fieldValue).toLowerCase()
                  return fieldValueLower === 'manual' ||
                    fieldValueLower === 'manual entry' ||
                    fieldValueLower === 'web research' ||
                    fieldValueLower.includes('manual') ||
                    fieldValueLower.includes('chat')
                } else if (sourceValue === 'Excel Import') {
                  const fieldStr = String(fieldValue).toLowerCase()
                  return fieldStr.includes('import') || fieldStr.includes('upload') || fieldStr.includes('excel')
                } else if (sourceValue === 'Tata Tele') {
                  const fieldStr = String(fieldValue).toLowerCase()
                  const descStr = String(row.description || '').toLowerCase()
                  return (fieldStr.includes('inbound') || fieldStr.includes('ivr')) &&
                    !fieldStr.includes('callerdesk') && !descStr.includes('callerdesk')
                } else if (sourceValue === 'CallerDesk') {
                  const fieldStr = String(fieldValue).toLowerCase()
                  // Check description for CallerDesk string as well since lead_source might be generic 'Inbound Call'
                  const descStr = String(row.description || '').toLowerCase()
                  return fieldStr.includes('callerdesk') || descStr.includes('callerdesk')
                } else if (sourceValue === 'Housing' || sourceValue === 'Housing.com') {
                  const fieldStr = String(fieldValue).toLowerCase()
                  return fieldStr.includes('housing.com') || fieldStr.includes('housing')
                }
                return String(fieldValue) === sourceValue
              })
            } else if (filter.field === 'website_lead_source') {
              const adPlatformValue = String((row as Record<string, unknown>).ad_platform || '').toLowerCase()
              if (adPlatformValue !== 'website') {
                return false
              }
              const leadSourceValue = String((row as Record<string, unknown>).lead_source || '')
              if (!leadSourceValue) {
                return false
              }
              const normalizeWebsiteKey = (name: string) =>
                name.toLowerCase().replace(/\s+website\b/i, '').trim()
              const rowKey = normalizeWebsiteKey(leadSourceValue)
              const selectedSources = filter.value as string[]
              filterMatch = selectedSources.some(option => normalizeWebsiteKey(option) === rowKey)
            } else if (filter.field === 'organization_id') {
              // Special handling for organization_id filter (supports multiple organization IDs)
              filterMatch = filter.value.includes(String(targetFieldValue))
            } else if (filter.field === 'assigned_to') {
              // Special handling for assigned_to filter (supports multiple agent IDs)
              filterMatch = filter.value.includes(String(targetFieldValue))
            } else if (filter.field === 'assignment_status') {
              // Special handling for Assignment Status filter (Assigned/Unassigned)
              filterMatch = (filter.value as string[]).some((statusValue: string) => {
                if (statusValue === 'Assigned') {
                  return targetFieldValue !== null && targetFieldValue !== undefined && targetFieldValue !== ''
                } else if (statusValue === 'Unassigned') {
                  return targetFieldValue === null || targetFieldValue === undefined || targetFieldValue === ''
                }
                return false
              })
            } else {
              // For other multiselect fields, check if value is in the selected options
              filterMatch = filter.value.includes(String(targetFieldValue))
            }
          }

          // Date filters
          else if (filter.type === 'date' && typeof filter.value === 'string' && filter.value.trim()) {
            if (!fieldValue || fieldValue === null || fieldValue === undefined) {
              return false
            }
            try {
              const rowDate = new Date(String(fieldValue)).toISOString().split('T')[0]
              filterMatch = rowDate === filter.value.trim()
            } catch {
              return false
            }
          }

          // Date range filters
          else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
            if (!fieldValue || fieldValue === null || fieldValue === undefined) {
              return false
            }
            try {
              const rowDate = new Date(String(fieldValue))
              filterMatch = true

              if (typeof filter.value.from === 'string' && filter.value.from.trim()) {
                const fromDate = new Date(filter.value.from.trim())
                if (isNaN(fromDate.getTime())) {
                  return false
                }
                filterMatch = filterMatch && rowDate >= fromDate
              }

              if (typeof filter.value.to === 'string' && filter.value.to.trim()) {
                const toDate = new Date(filter.value.to.trim())
                if (isNaN(toDate.getTime())) {
                  return false
                }
                // Set to end of day for the "to" date
                toDate.setHours(23, 59, 59, 999)
                filterMatch = filterMatch && rowDate <= toDate
              }
            } catch {
              return false
            }
          }

          // Number filters
          else if (filter.type === 'number' && typeof filter.value === 'number' && !isNaN(filter.value)) {
            if (!fieldValue || fieldValue === null || fieldValue === undefined) {
              return false
            }
            const numValue = Number(fieldValue)
            if (isNaN(numValue)) {
              return false
            }
            filterMatch = numValue >= filter.value
          }

          return filterMatch
        }

        // Group filters by field to handle same-field filters with OR logic
        const filtersByField = new Map<string, FieldFilter[]>()
        includeFilters.forEach((filter: FieldFilter) => {
          if (!filtersByField.has(filter.field)) {
            filtersByField.set(filter.field, [])
          }
          filtersByField.get(filter.field)!.push(filter)
        })

        // Apply include filters: AND logic between different fields, OR logic for same field
        let includeMatch = true
        if (includeFilters.length > 0) {
          // For each field, at least one filter must match (OR within same field)
          // All fields must have at least one match (AND between different fields)
          includeMatch = Array.from(filtersByField.values()).every((fieldFilters: FieldFilter[]) => {
            // Within the same field, use OR logic (any filter can match)
            return fieldFilters.some((filter: FieldFilter) => checkFilterMatch(filter))
          })
        }

        // Apply exclude filters with AND logic (lead must NOT match ANY exclude filter)
        // Group exclude filters by field as well
        const excludeFiltersByField = new Map<string, FieldFilter[]>()
        excludeFilters.forEach((filter: FieldFilter) => {
          if (!excludeFiltersByField.has(filter.field)) {
            excludeFiltersByField.set(filter.field, [])
          }
          excludeFiltersByField.get(filter.field)!.push(filter)
        })

        let excludeMatch = true
        if (excludeFilters.length > 0) {
          // For exclude: lead must NOT match any exclude filter in any field
          // Within same field: if any exclude matches, exclude the lead (OR logic for excludes)
          // Between fields: if any field has a match, exclude the lead (OR logic)
          excludeMatch = !Array.from(excludeFiltersByField.values()).some((fieldFilters: FieldFilter[]) => {
            // If any exclude filter in this field matches, exclude the lead
            return fieldFilters.some((filter: FieldFilter) => checkFilterMatch(filter))
          })
        }

        // Lead must match all include filter fields (AND) AND not match any exclude filters
        if (!includeMatch || !excludeMatch) return false
      }

      // Apply advanced filters if any are active
      if (advancedFilters.conditions.length > 0) {
        const advancedFiltersMatch = FilterUtils.applyFilters([row], advancedFilters).length > 0
        return basicFiltersMatch && advancedFiltersMatch
      }

      return basicFiltersMatch
    })

    return result
  }, [rows, debouncedSearchTerm, statusFilter, organizationFilter, leadSourceFilter, advancedFilters, zohoFilters])

  const handleExportFilteredResults = async (format: 'csv' | 'excel' | 'json') => {
    setExportFormat(format)
    setShowExportModal(true)
  }

  const handlePerformExport = async (selectedFields: string[]) => {
    try {
      const dataset =
        advancedFilters.conditions.length > 0
          ? FilterUtils.applyFilters(filteredRows, advancedFilters)
          : filteredRows

      if (dataset.length === 0) {
        await Swal.fire({
          title: 'No Results',
          text: 'There are no leads matching the current filters to export.',
          icon: 'info',
          confirmButtonText: 'OK'
        })
        return
      }

      const filename = `leads_${new Date().toISOString().split('T')[0]}`
      await ExportUtils.exportData(dataset, LEAD_EXPORT_FIELDS, selectedFields, exportFormat, filename)

      await Swal.fire({
        title: 'Export Successful',
        text: 'Your document has been exported successfully.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Export failed:', error)
      await Swal.fire({
        title: 'Export Failed',
        text: 'Failed to export filtered results. Please try again.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }


  // Pagination calculations
  // Use real count from database when no filters are applied, otherwise use filtered count
  const hasActiveFilters = searchTerm || (statusFilter !== 'all' && statusFilter !== '') || organizationFilter !== 'all' || leadSourceFilter !== 'all' || (advancedFilters.conditions.length > 0) || (zohoFilters && zohoFilters.fieldFilters && zohoFilters.fieldFilters.some((f: FieldFilter) => {
    if (f.type === 'multiselect') {
      return Array.isArray(f.value) && f.value.length > 0
    }
    if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
      return Boolean(f.value.from || f.value.to)
    }
    if (f.type === 'number') {
      return typeof f.value === 'number' && f.value > 0
    }
    return Boolean(f.value)
  }))

  useFilterClearGuard({
    active: Boolean(hasActiveFilters),
    onClear: handleClearAdvancedFilters,
    beforeUnload: false
  })
  const hasClientOnlyFiltersForCounts = Boolean(searchTerm) || (advancedFilters.conditions.length > 0) || (zohoFilters && zohoFilters.fieldFilters && zohoFilters.fieldFilters.some((f: FieldFilter) => {
    if (f.type === 'multiselect') return Array.isArray(f.value) && f.value.length > 0
    if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) return Boolean(f.value.from || f.value.to)
    if (f.type === 'number') return typeof f.value === 'number' && f.value > 0
    return Boolean(f.value)
  }))
  const totalItems = hasActiveFilters
    ? (hasClientOnlyFiltersForCounts ? filteredRows.length : (filteredCount > 0 ? filteredCount : filteredRows.length))
    : totalLeadsCount
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedRows = filteredRows.slice(startIndex, endIndex)

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearchTerm, statusFilter, organizationFilter, leadSourceFilter, advancedFilters, zohoFilters])

  // Smooth pagination handler
  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return

    setIsPaginating(true)

    // Add a small delay to show loading state and prevent abrupt changes
    setTimeout(() => {
      setCurrentPage(newPage)
      setIsPaginating(false)
    }, 150)
  }

  // Handle scroll shadow indicators
  useEffect(() => {
    const scrollContainer = document.querySelector('.overflow-x-auto')
    const leftShadow = document.getElementById('left-shadow')
    const rightShadow = document.getElementById('right-shadow')

    if (!scrollContainer || !leftShadow || !rightShadow) return

    const updateShadows = () => {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainer

      // Show/hide left shadow
      if (scrollLeft > 0) {
        leftShadow.style.display = 'block'
      } else {
        leftShadow.style.display = 'none'
      }

      // Show/hide right shadow
      if (scrollLeft < scrollWidth - clientWidth) {
        rightShadow.style.display = 'block'
      } else {
        rightShadow.style.display = 'none'
      }
    }

    // Initial check
    updateShadows()

    // Add scroll listener
    scrollContainer.addEventListener('scroll', updateShadows)

    // Add resize listener
    window.addEventListener('resize', updateShadows)

    return () => {
      scrollContainer.removeEventListener('scroll', updateShadows)
      window.removeEventListener('resize', updateShadows)
    }
  }, [paginatedRows.length]) // Re-run when table content changes

  const handleRowClick = (leadId: string) => {
    navigate(`/leads/profile/${leadId}`, { state: { backTo: `${location.pathname}${location.search}` } })
  }

  const handleCardClick = (source: string) => {
    const normalizedSource = normalizeLeadSourceLabel(source)
    // Toggle filter: if clicking the same source, clear it; otherwise set it
    if (normalizeLeadSourceLabel(leadSourceFilter) === normalizedSource) {
      setLeadSourceFilter('all')
    } else {
      setLeadSourceFilter(normalizedSource)
    }
  }

  const handleRefreshHousingLeads = async () => {
    setIsRefreshingHousing(true)
    try {
      const organizationId = profile?.role === 'organization' ? profile.id : profile?.organization_id

      const response = await fetch(`${API_BASE_URL}/api/housing/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: organizationId || undefined,
        }),
      })

      const result = await response.json()

      if (result.success) {
        await Swal.fire({
          title: 'Refresh Done!',
          html: `
            <div class="text-left">
              <p class="mb-2">Leads refreshed successfully!</p>
              <ul class="list-disc list-inside space-y-1 text-sm">
                <li>Leads fetched: ${result.stats.fetched || 0}</li>
                <li>Leads inserted: ${result.stats.inserted || 0}</li>
                <li>Duplicates filtered: ${result.stats.filtered || 0}</li>
              </ul>
            </div>
          `,
          icon: 'success',
          confirmButtonText: 'OK',
          confirmButtonColor: '#2d65bc',
        })

        // Reload leads after sync
        window.location.reload()
      } else {
        throw new Error(result.error || 'Failed to sync Housing.com leads')
      }
    } catch (error) {
      console.error('Error refreshing Housing.com leads:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to refresh Housing.com leads. Please try again.',
        icon: 'error',
        confirmButtonText: 'OK',
        confirmButtonColor: '#2d65bc',
      })
    } finally {
      setIsRefreshingHousing(false)
    }
  }

  const handleAssignLead = (lead: LeadRow) => {
    // Prevent assignment of junk or unqualified leads
    if (lead.status === 'Junk Lead' || lead.status === 'Unqualified') {
      Swal.fire({
        title: 'Cannot Assign',
        text: 'Junk and unqualified leads cannot be assigned or reassigned.',
        icon: 'warning',
        confirmButtonText: 'OK'
      })
      return
    }
    setAssigningLead(lead)
    setShowAssignModal(true)
  }

  const handleAssignLeadToUser = async (userId: string, userName: string) => {
    if (!assigningLead) return

    const leadId = assigningLead.id
    const previousAssigneeId = assigningLead.assigned_to
    const previousAssigneeName = assigningLead.assigned_user?.name || 'Unassigned'
    const assignedByName = profile?.name || 'Unknown User'
    const isInitialAssignment = !previousAssigneeId

    // Prevent assignment of junk or unqualified leads
    if (assigningLead.status === 'Junk Lead' || assigningLead.status === 'Unqualified') {
      await Swal.fire({
        title: 'Cannot Assign',
        text: 'Junk and unqualified leads cannot be assigned or reassigned.',
        icon: 'warning',
        confirmButtonText: 'OK'
      })
      setShowAssignModal(false)
      setAssigningLead(null)
      return
    }

    console.log('Starting lead assignment:', {
      leadId: assigningLead.id,
      userId,
      userName,
      profile: profile?.role,
      organizationId: profile?.organization_id,
      currentUserId: profile?.id,
      authUser: await supabase.auth.getUser()
    })

    try {
      // STEP 1: Check for duplicate assignment
      if (assigningLead.assigned_to === userId) {
        // Close modal first
        setShowAssignModal(false)
        setAssigningLead(null)

        // Then show the warning
        await Swal.fire({
          title: 'Already Assigned',
          text: `This lead is already assigned to ${userName}`,
          icon: 'info',
          confirmButtonText: 'OK'
        })

        return
      }
      // Get user details for notification and state update
      // First try to find in assignableUsers to avoid extra query
      let userData = assignableUsers.find(u => u.id === userId)

      // If not found in assignableUsers, fetch from database
      if (!userData) {
        const { data: fetchedUserData, error: userError } = await supabase
          .from('users')
          .select('id, name, email, role, organization_id')
          .eq('id', userId)
          .single()

        if (userError) {
          console.error('Error fetching user data:', userError)
          throw userError
        }

        userData = fetchedUserData
      }

      if (profile?.role === 'manager' || profile?.role === 'channel_partner') {
        const { data: managedAgent, error: managedAgentError } = await supabase
          .from('users')
          .select('id')
          .eq('id', userId)
          .eq('parent_id', profile.id)
          .eq('role', 'agent')
          .single()

        if (managedAgentError || !managedAgent) {
          await Swal.fire({
            title: 'Permission Denied',
            text: 'You can only assign leads to agents under your management.',
            icon: 'error',
            confirmButtonText: 'OK'
          })
          setShowAssignModal(false)
          setAssigningLead(null)
          return
        }
      }

      console.log('User data fetched:', userData)

      console.log('Updating lead with:', {
        leadId: assigningLead.id,
        assignedTo: userId,
        userIdType: typeof userId,
        userIdLength: userId?.length
      })

      // Validate UUID format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      if (!uuidRegex.test(userId)) {
        throw new Error(`Invalid UUID format: ${userId}`)
      }

      // Remove updated_at since it doesn't exist in leads table
      // Also ensure organization_id is set for the lead
      const updateData: Partial<{ assigned_to: string; organization_id: string }> = {
        assigned_to: userId
      }

      // If the lead doesn't have an organization_id, set it to current user's organization
      if (!assigningLead.organization_id && profile?.role === 'organization') {
        updateData.organization_id = profile.id
      }

      const { error } = await supabase
        .from('leads')
        .update(updateData)
        .eq('id', assigningLead.id)

      if (error) {
        console.error('Error updating lead:', error)
        throw error
      }

      console.log('Lead updated successfully')

      // Update local state immediately with assigned user information
      setRows(prevRows =>
        prevRows.map(row =>
          row.id === assigningLead.id
            ? {
              ...row,
              assigned_to: userId,
              assigned_user: userData ? {
                name: userData.name,
                email: userData.email || ''
              } : null
            }
            : row
        )
      )

      const assignedAgentName = userData?.name ?? userName

      try {
        await createAutoTimelineEvent({
          leadId,
          eventType: 'assignment',
          eventSubtype: isInitialAssignment ? 'lead_assigned' : 'lead_reassigned',
          title: isInitialAssignment ? 'Lead Assigned' : 'Lead Reassigned',
          description: isInitialAssignment
            ? `Lead assigned to "${assignedAgentName}" by ${assignedByName}`
            : `Lead reassigned from "${previousAssigneeName}" to "${assignedAgentName}" by ${assignedByName}`,
          metadata: {
            old_agent: previousAssigneeName,
            old_agent_id: previousAssigneeId || '',
            new_agent: assignedAgentName,
            new_agent_id: userId,
            assigned_by: assignedByName,
            reassigned_by: assignedByName,
            field: 'assigned_to'
          }
        })
      } catch (timelineError) {
        console.error('Error recording assignment timeline event:', timelineError)
      }

      console.log('Local state updated, closing modal')

      // Close modal first for immediate feedback
      setShowAssignModal(false)
      setAssigningLead(null)

      // Show success message immediately
      await Swal.fire({
        title: 'Success!',
        text: `Lead assigned to ${userName}`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      })

      // Send notification for lead assignment (non-blocking, after UI update)
      if (userData && profile) {
        const leadName = assigningLead.full_name || `${assigningLead.first_name || ''} ${assigningLead.last_name || ''}`.trim() || 'Unknown Lead'

        // Send notification asynchronously without blocking UI
        sendLeadAssignmentNotifications({
          leadId: assigningLead.id,
          leadName: leadName,
          assignedToUserId: userId,
          assignedToUserName: userData.name,
          assignedToUserRole: userData.role,
          assignedByUserId: profile.id,
          assignedByUserName: profile.name,
          organizationId: assigningLead.organization_id || undefined
        }).catch((notificationError) => {
          console.error('❌ Notification failed but assignment succeeded:', notificationError)
          // Don't show error to user - assignment was successful
        })
      }
    } catch (error) {
      console.error('Error assigning lead:', error)

      console.log('Assignment failed, closing modal')

      // Close modal even on error
      setShowAssignModal(false)
      setAssigningLead(null)

      await Swal.fire({
        title: 'Error!',
        text: `Failed to assign lead: ${error instanceof Error ? error.message : 'Unknown error'}`,
        icon: 'error'
      })
    }
  }



  // Open bulk assign modal (validate selection first)
  const handleOpenBulkAssignModal = () => {
    if (selectedLeads.size === 0) return
    const selectedRowsForAssign = rows.filter(r => selectedLeads.has(r.id))

    // prevent junk/unqualified
    if (selectedRowsForAssign.some(r => r.status === 'Junk Lead' || r.status === 'Unqualified')) {
      Swal.fire({
        title: 'Cannot Assign',
        text: 'One or more selected leads are marked as Junk or Unqualified and cannot be assigned.',
        icon: 'warning',
        confirmButtonText: 'OK'
      })
      return
    }

    if (selectedRowsForAssign.some(r => r.assigned_to)) {
      Swal.fire({
        title: 'Some leads already assigned',
        text: 'One or more selected leads are already assigned. Proceeding will reassign them to the chosen user. Do you want to continue?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes, reassign',
        cancelButtonText: 'Cancel'
      }).then(result => {
        if (result.isConfirmed) {
          setShowBulkAssignModal(true)
        }
      })
      return
    }

    setShowBulkAssignModal(true)
  }

  // Perform bulk assignment to a single user for all selected leads
  const handleBulkAssignToUser = async (userId: string, userName: string) => {
    if (selectedLeads.size === 0) return
    setBulkAssigning(true)

    try {
      const leadIds = Array.from(selectedLeads)

      // Double-check no selected lead has been assigned in the meantime
      const { data: checkData, error: checkError } = await supabase
        .from('leads')
        .select('id, assigned_to, organization_id, full_name')
        .in('id', leadIds)

      if (checkError) throw checkError
      // allow reassignment; we'll create appropriate timeline events later

      // Update selected leads in one call
      const { error } = await supabase
        .from('leads')
        .update({ assigned_to: userId })
        .in('id', leadIds)

      if (error) throw error

      // Update local state immediately
      setRows(prev => prev.map(r => selectedLeads.has(r.id) ? { ...r, assigned_to: userId, assigned_user: { name: userName, email: r.assigned_user?.email ?? '' } } : r))

      // Create timeline event + notifications for each lead (do not block UI)
      const createTasks = (checkData || []).map(async (lead: LeadRow | { id: string; full_name?: string | null; organization_id?: string | null; assigned_to?: string | null }) => {
        try {
          const wasAssigned = Boolean(lead.assigned_to)
          const eventSubtype = wasAssigned ? 'lead_reassigned' : 'lead_assigned'
          const previousAgentId = lead.assigned_to || ''

          await createAutoTimelineEvent({
            leadId: lead.id,
            eventType: 'assignment',
            eventSubtype,
            title: wasAssigned ? 'Lead Reassigned' : 'Lead Assigned',
            description: wasAssigned
              ? `Lead reassigned from "${previousAgentId}" to "${userName}" by ${profile?.name || 'System'}`
              : `Lead assigned to "${userName}" by ${profile?.name || 'System'}`,
            metadata: {
              old_agent: '',
              old_agent_id: previousAgentId || '',
              new_agent: userName,
              new_agent_id: userId,
              assigned_by: profile?.name || ''
            }
          })

          // Send assignment notification (best-effort)
          await sendLeadAssignmentNotifications({
            leadId: lead.id,
            leadName: lead.full_name || 'Unknown Lead',
            assignedToUserId: userId,
            assignedToUserName: userName,
            assignedToUserRole: 'agent',
            assignedByUserId: profile?.id || '',
            assignedByUserName: profile?.name || '',
            organizationId: lead.organization_id || undefined
          })
        } catch (err) {
          console.error('Bulk assignment post-update task failed for lead', lead.id, err)
        }
      })

      await Promise.allSettled(createTasks)

      // Clear selection and close modal
      setSelectedLeads(new Set())
      setShowBulkAssignModal(false)

      await Swal.fire({
        title: 'Assigned',
        text: `${leadIds.length} lead${leadIds.length !== 1 ? 's' : ''} assigned to ${userName}`,
        icon: 'success',
        timer: 1800,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Bulk assign failed:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to assign selected leads',
        icon: 'error'
      })
    } finally {
      setBulkAssigning(false)
    }
  }

  const handleSelectLead = (leadId: string) => {
    setSelectedLeads(prev => {
      const newSet = new Set(prev);
      if (newSet.has(leadId)) {
        newSet.delete(leadId);
      } else {
        newSet.add(leadId);
      }
      return newSet;
    });
  };

  const handleSelectAllLeads = () => {
    // Get unique IDs from the current page content
    const pageIds = paginatedRows.map(row => row.id)

    // Check if the current page is fully selected
    const isPageSelected = pageIds.length > 0 && pageIds.every(id => selectedLeads.has(id))

    if (isPageSelected) {
      // If fully selected, deselect only the items on this page
      setSelectedLeads(prev => {
        const newSet = new Set(prev)
        pageIds.forEach(id => newSet.delete(id))
        return newSet
      })
    } else {
      // If not fully selected, add all items from this page (preserve existing selections from other pages)
      setSelectedLeads(prev => {
        const newSet = new Set(prev)
        pageIds.forEach(id => newSet.add(id))
        return newSet
      })
    }
  }

  const handleBulkDelete = async () => {
    if (selectedLeads.size === 0) return
    if (!(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager')) return

    const result = await Swal.fire({
      title: 'Delete Selected Leads?',
      text: `You are about to permanently delete ${selectedLeads.size} leads. This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d3322f',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, delete them!'
    })

    if (result.isConfirmed) {
      try {
        setLoading(true)
        const leadsToDelete = Array.from(selectedLeads)

        // 1. Delete call logs for all selected leads
        const { error: callLogsError } = await supabase
          .from('call_logs')
          .delete()
          .in('lead_id', leadsToDelete)

        if (callLogsError) {
          console.error('Error deleting call logs:', callLogsError)
          throw new Error('Failed to delete related call logs')
        }

        // 2. Delete timeline events for all selected leads
        const { error: timelineError } = await supabase
          .from('timeline_events')
          .delete()
          .in('lead_id', leadsToDelete)

        if (timelineError) {
          console.error('Error deleting timeline events:', timelineError)
          throw new Error('Failed to delete related timeline events')
        }

        // 3. Delete tasks
        const { error: tasksError } = await supabase
          .from('tasks')
          .delete()
          .in('lead_id', leadsToDelete)

        if (tasksError) {
          console.log('Note: Error deleting tasks (might not be linked or exist):', tasksError)
        }

        // 4. Finally delete the leads
        const { error } = await supabase
          .from('leads')
          .delete()
          .in('id', leadsToDelete)

        if (error) throw error

        // Update local state by removing deleted leads
        setRows(prevRows => prevRows.filter(row => !selectedLeads.has(row.id)))
        setSelectedLeads(new Set())
        setTotalLeadsCount(prev => Math.max(0, prev - selectedLeads.size))

        await Swal.fire(
          'Deleted!',
          'Selected leads have been deleted.',
          'success'
        )
      } catch (error) {
        console.error('Error deleting leads:', error)
        await Swal.fire(
          'Error!',
          'Failed to delete leads.',
          'error'
        )
      } finally {
        setLoading(false)
      }
    }
  }

  const getStatusColor = (status: string | null) => {
    switch (status) {
      case 'Qualified':
        return 'bg-success-light text-success-dark border-success-light'
      case 'Contacted':
        return 'bg-primary-100 text-primary-dark border-primary-100'
      case 'Attempted to Contact':
        return 'bg-warning-light text-warning-dark border-warning-light'
      case 'Not Contacted':
        return 'bg-neutral-50 text-neutral-700 border-neutral-200'
      case 'Unqualified':
        return 'bg-error-light text-error-dark border-error-light'
      case 'Junk Lead':
        return 'bg-error-light text-error-dark border-error-light'
      case 'Low Budget':
        return 'bg-neutral-100 text-neutral-600 border-neutral-200'
      case 'Follow Up':
        return 'bg-info-light text-info-dark border-info-light'
      default:
        return 'bg-error-light text-error-dark border-error-light'
    }
  }

  const getStatusIcon = (status: string | null) => {
    switch (status) {
      case 'Qualified':
        return 'fa-check-circle'
      case 'Contacted':
        return 'fa-phone'
      case 'Attempted to Contact':
        return 'fa-clock'
      case 'Not Contacted':
        return 'fa-user-clock'
      case 'Unqualified':
        return 'fa-times-circle'
      case 'Junk Lead':
        return 'fa-ban'
      case 'Low Budget':
        return 'fa-wallet'
      case 'Follow Up':
        return 'fa-history'
      default:
        return 'fa-exclamation-triangle'
    }
  }

  // Count active Zoho filters
  const activeZohoFiltersCount = zohoFilters && zohoFilters.fieldFilters
    ? zohoFilters.fieldFilters.filter((f: FieldFilter) => {
      if (f.type === 'multiselect') {
        return Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.value.from || f.value.to
      }
      if (f.type === 'number') {
        return typeof f.value === 'number' && f.value > 0
      }
      return f.value
    }).length
    : 0

  const leadSourceSummary = useMemo(() => {
    if (leadSourceFilter !== 'all') {
      return normalizeLeadSourceLabel(leadSourceFilter)
    }

    const leadSourceZohoFilter = zohoFilters?.fieldFilters?.find(f => f.id === 'lead_source' && f.type === 'multiselect')
    if (leadSourceZohoFilter && Array.isArray(leadSourceZohoFilter.value) && leadSourceZohoFilter.value.length === 1) {
      return normalizeLeadSourceLabel(String(leadSourceZohoFilter.value[0]))
    }

    return null
  }, [leadSourceFilter, zohoFilters])

  // Check if filter bar should be shown (includes status selection even if 'all')
  const shouldShowFilterBar = searchTerm || statusFilter !== '' || organizationFilter !== 'all' || leadSourceFilter !== 'all' || (advancedFilters.conditions.length > 0) || activeZohoFiltersCount > 0

  const hasClientOnlyFilters = Boolean(searchTerm) || (advancedFilters.conditions.length > 0) || activeZohoFiltersCount > 0
  const displayCount = hasClientOnlyFilters ? filteredRows.length : (filteredCount > 0 ? filteredCount : filteredRows.length)
  const displayCountCapped = Math.min(displayCount, totalLeadsCount)

  // Get detailed active filter information for display
  interface FilterDetail {
    key: string
    kind: 'search' | 'status' | 'organization' | 'lead_source_basic' | 'zoho'
    name: string
    subFilters?: string[]
    rawSubFilters?: string[]
    operator?: 'include' | 'exclude'
    zohoFilterId?: string
    zohoFilterType?: FieldFilter['type']
  }

  const activeFilterDetails = useMemo(() => {
    const filterDetails: FilterDetail[] = []

    // Add search term if active
    if (searchTerm && searchTerm.trim()) {
      filterDetails.push({
        key: 'search',
        kind: 'search',
        name: 'Search',
        subFilters: [searchTerm.trim()]
      })
    }

    // Add status filter if active
    if (statusFilter && statusFilter !== '' && statusFilter !== 'all') {
      filterDetails.push({
        key: 'status',
        kind: 'status',
        name: 'Status',
        subFilters: [statusFilter]
      })
    }

    // Add organization filter if active
    if (organizationFilter !== 'all') {
      const orgName = organizations.find(org => org.id === organizationFilter)?.name || organizationFilter
      filterDetails.push({
        key: 'organization',
        kind: 'organization',
        name: 'Organization',
        subFilters: [orgName]
      })
    }

    // Add lead source filter if active
    const hasZohoLeadSourceFilter = Boolean(
      zohoFilters?.fieldFilters?.some((f: FieldFilter) => f.id === 'lead_source' && f.type === 'multiselect' && Array.isArray(f.value) && f.value.length > 0)
    )

    if (leadSourceFilter !== 'all' && !hasZohoLeadSourceFilter) {
      filterDetails.push({
        key: 'lead_source_basic',
        kind: 'lead_source_basic',
        name: 'Lead Source',
        subFilters: [normalizeLeadSourceLabel(leadSourceFilter)]
      })
    }

    // Add Zoho filter details with sub-filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((f: FieldFilter) => {
        let isActive = false
        let subFilters: string[] = []
        let rawSubFilters: string[] = []

        if (f.type === 'multiselect') {
          isActive = Array.isArray(f.value) && f.value.length > 0
          if (isActive) {
            rawSubFilters = (f.value as string[]).map(v => String(v))
            subFilters = rawSubFilters.map(v => (f.id === 'lead_source' ? normalizeLeadSourceLabel(v) : v))
          }
        } else if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
          isActive = Boolean(f.value.from || f.value.to)
          if (isActive) {
            const dateParts: string[] = []
            const rawDateParts: string[] = []
            if (f.value.from) {
              dateParts.push(`From: ${f.value.from}`)
              rawDateParts.push('from')
            }
            if (f.value.to) {
              dateParts.push(`To: ${f.value.to}`)
              rawDateParts.push('to')
            }
            subFilters = dateParts
            rawSubFilters = rawDateParts
          }
        } else if (f.type === 'number') {
          isActive = typeof f.value === 'number' && f.value > 0
          if (isActive && f.value !== null) {
            subFilters = [f.value.toString()]
            rawSubFilters = [f.value.toString()]
          }
        } else if (f.type === 'date') {
          isActive = Boolean(f.value)
          if (isActive && typeof f.value === 'string') {
            subFilters = [f.value]
            rawSubFilters = [f.value]
          }
        } else {
          isActive = Boolean(f.value)
          if (isActive && typeof f.value === 'string') {
            subFilters = [f.value]
            rawSubFilters = [f.value]
          }
        }

        if (isActive) {
          filterDetails.push({
            key: `zoho:${f.id}:${f.operator}:${f.type}`,
            kind: 'zoho',
            name: f.label,
            subFilters: subFilters.length > 0 ? subFilters : undefined,
            rawSubFilters: rawSubFilters.length > 0 ? rawSubFilters : undefined,
            operator: f.operator,
            zohoFilterId: f.id,
            zohoFilterType: f.type
          })
        }
      })
    }

    return filterDetails
  }, [searchTerm, statusFilter, organizationFilter, organizations, leadSourceFilter, zohoFilters])

  // Get active filter names for backward compatibility
  const activeFilterNames = useMemo(() => {
    return activeFilterDetails.map(f => f.name)
  }, [activeFilterDetails])

  // Selection-derived helpers (used for bulk-assign validation)
  const selectedLeadRows = rows.filter(r => selectedLeads.has(r.id))
  // Allow bulk assign/reassign as long as there is at least one lead selected
  const canBulkAssign = selectedLeads.size > 0
  const bulkAssignDisabledReason = selectedLeads.size === 0 ? 'No leads selected' : ''

  const getLeadSourceFilterFromZoho = (fieldFilters: FieldFilter[]): string => {
    const leadSourceZohoFilter = fieldFilters.find(f => f.id === 'lead_source' && f.type === 'multiselect')
    if (leadSourceZohoFilter && Array.isArray(leadSourceZohoFilter.value) && leadSourceZohoFilter.value.length > 0) {
      if (leadSourceZohoFilter.value.length === 1) {
        return normalizeLeadSourceLabel(String(leadSourceZohoFilter.value[0]))
      }
      if (leadSourceZohoFilter.value.length === 2) {
        const selected = new Set((leadSourceZohoFilter.value as string[]).map(v => String(v)))
        if (selected.has('Manual Entry') && selected.has('Excel Import')) {
          return 'Other'
        }
      }
    }
    return 'all'
  }

  const handleRemoveSingleFilter = (filter: FilterDetail, rawValue?: string) => {
    if (filter.kind === 'search') {
      setSearchTerm('')
      return
    }
    if (filter.kind === 'status') {
      setStatusFilter('')
      return
    }
    if (filter.kind === 'organization') {
      setOrganizationFilter('all')
      return
    }
    if (filter.kind === 'lead_source_basic') {
      setLeadSourceFilter('all')
      return
    }

    if (filter.kind !== 'zoho' || !filter.zohoFilterId || !filter.zohoFilterType) return

    setZohoFilters(prev => {
      const next = removeSingleZohoFilterValue(prev, {
        zohoFilterId: filter.zohoFilterId!,
        zohoFilterType: filter.zohoFilterType!,
        operator: filter.operator,
        rawValue
      })

      // Sync to Zoho filter storage so sidebar also stays updated
      if (next) {
        localStorage.setItem('filters-leads', JSON.stringify({ fieldFilters: next.fieldFilters }))
      } else {
        localStorage.removeItem('filters-leads')
      }

      if (filter.zohoFilterId === 'lead_source') {
        setLeadSourceFilter(getLeadSourceFilterFromZoho(next?.fieldFilters ?? []))
      }

      return next
    })
  }

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
<<<<<<< HEAD:client/src/pages/leads/Leads.tsx
      {/* Filter Sidebar: full-screen overlay on mobile/tablet, inline on lg+ */}
      {showZohoFilters && (
        <div className="fixed inset-0 z-40 lg:static lg:inset-auto lg:z-auto lg:w-80 lg:shrink-0">
          <div
            className="absolute inset-0 bg-black/30 lg:hidden"
            onClick={() => setShowZohoFilters(false)}
            aria-hidden="true"
          />
          <div className="absolute left-0 top-0 bottom-0 w-full max-w-[20rem] bg-white border-r border-neutral-200 shadow-2xl overflow-hidden lg:relative lg:left-auto lg:top-auto lg:bottom-auto lg:max-w-none lg:w-80 lg:shadow-lg lg:rounded-lg lg:mr-5">
            <ZohoStyleFilterPanel
              ref={zohoFilterPanelRef}
              entityType="leads"
              userRole={profile?.role || 'agent'}
              userId={profile?.id || ''}
              organizationId={profile?.organization_id || undefined}
              onApplyFilters={handleApplyZohoFilters}
              onClearFilters={handleClearZohoFilters}
              activeFilterCount={activeZohoFiltersCount}
              onClose={() => setShowZohoFilters(false)}
            />
          </div>
        </div>
      )}
=======
      {/* Filter Sidebar - Slider behavior */}
      <div
        className={`flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-2xl rounded-lg transition-all duration-500 ease-in-out relative z-[60] ${showZohoFilters ? 'w-80 mr-5 opacity-100' : 'w-0 mr-0 opacity-0'}`}
      >
        <ZohoStyleFilterPanel
          ref={zohoFilterPanelRef}
          entityType="leads"
          userRole={profile?.role || 'agent'}
          userId={profile?.id || ''}
          organizationId={profile?.organization_id || undefined}
          onApplyFilters={handleApplyZohoFilters}
          onClearFilters={handleClearZohoFilters}
          activeFilterCount={activeZohoFiltersCount}
          onClose={() => setShowZohoFilters(false)}
        />
      </div>
>>>>>>> f0324c2800691b072bf4aa4b601bde1b21df975c:src/pages/leads/Leads.tsx

      {/* Field Selection Modal */}
      <FieldSelectionModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}        onExport={handlePerformExport}
        availableFields={LEAD_EXPORT_FIELDS}
        title="Export Leads"
      />
      <TaskWidget user={profile ?? null} />


      {/* Main Content */}
      <div className="flex-1 min-w-0">
        {/* Permission Check */}
        {profileLoading ? (
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
                <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
              </div>
              <h3 className="text-lg font-semibold text-neutral-900 mb-2">Loading...</h3>
              <p className="text-neutral-600">Checking permissions...</p>
            </div>
          </div>
        ) : !canViewLeads ? (
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center max-w-md">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-error-light rounded-full mb-4">
                <i className="fas fa-lock text-error text-2xl"></i>
              </div>
              <h3 className="text-xl font-semibold text-neutral-900 mb-2">Access Denied</h3>
              <p className="text-neutral-600 mb-4">
                You don't have permission to view leads. Only administrators, organizations, managers, and agents can access this section.
              </p>
              <div className="bg-warning-light border border-warning-light rounded-lg p-4">
                <div className="flex items-center">
                  <i className="fas fa-info-circle text-warning mr-2"></i>
                  <p className="text-sm text-warning-dark">
                    Your current role: <span className="font-semibold">{profile?.role || 'Unknown'}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate(-1)}
                className="mt-4 min-h-[44px] bg-primary text-white px-6 py-2.5 rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Go Back
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            {/* Header */}
            <div className="mb-8 rounded-[30px] border border-[#dbead9] bg-[radial-gradient(circle_at_top_left,_rgba(22,163,74,0.16),_transparent_38%),linear-gradient(135deg,_#f6fff7,_#ffffff_60%,_#f3f4f6)] p-4 shadow-[0_24px_70px_rgba(15,23,42,0.08)] sm:p-6 lg:p-8">
              <div className="mb-6 flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                <div className="flex items-center">
                  {viewMode === 'agent' && (
                    <button
                      onClick={() => navigate(-1)}
                      className="mr-4 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl border border-[#d8ead9] bg-white/85 p-3 text-neutral-600 shadow-sm transition-colors duration-200 hover:bg-white hover:text-success cursor-pointer"
                    >
                      <i className="fas fa-arrow-left text-xl"></i>
                    </button>
                  )}
                  <div className="mr-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-success text-white shadow-[0_16px_32px_rgba(22,163,74,0.24)] flex-shrink-0">
                    <i className="fas fa-users text-white text-xl"></i>
                  </div>
                  <div>
                    <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#bbf7d0] bg-white/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-success shadow-sm">
                      <i className="fas fa-leaf text-[10px]"></i>
                      Lead Workspace
                    </span>
                    <h1 className="text-4xl font-black tracking-tight text-neutral-900 mb-1">
                      {viewMode === 'agent' ? `${selectedAgent?.name}'s Leads` :
                        profile?.role === 'organization' ? 'Leads Management' :
                          profile?.role === 'manager' ? 'Agent Leads Overview' :
                            profile?.role === 'agent' ? 'My Assigned Leads' :
                              'Leads Management'}
                    </h1>
                    <p className="max-w-2xl text-sm leading-6 text-neutral-600">
                      {viewMode === 'agent' ? `Viewing all leads assigned to ${selectedAgent?.name}` :
                        profile?.role === 'organization' ? "View and manage all your organization's leads" :
                          profile?.role === 'manager' ? 'Monitor leads assigned to your agents' :
                            profile?.role === 'agent' ? 'View and work on your assigned leads' :
                              'View and manage all leads'}
                    </p>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-3 xl:justify-end">
                  {/* Refresh Housing.com Leads Button */}
                  {(profile?.role === 'organization' || profile?.role === 'administrator') && (
                    <button
                      onClick={handleRefreshHousingLeads}
                      disabled={isRefreshingHousing}
                      className="inline-flex items-center rounded-full bg-success px-5 py-2.5 text-sm font-semibold text-white shadow-[0_14px_30px_rgba(22,163,74,0.22)] transition-all duration-200 hover:bg-success-dark disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Refresh Housing.com Leads"
                    >
                      {isRefreshingHousing ? (
                        <>
                          <i className="fas fa-spinner fa-spin mr-2"></i>
                          Syncing...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-sync-alt mr-2"></i>
                          Refresh
                        </>
                      )}
                    </button>
                  )}

                </div>
              </div>

              <NavbarActionsPortal>
                <div className="relative min-w-0 w-full max-w-full flex-1 sm:max-w-[28rem] lg:max-w-[36rem] xl:max-w-[40rem]">
                  <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-success/70"></i>
                  <input
                    type="text"
                    placeholder="Search leads by name, email, phone, or description..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full min-w-0 rounded-2xl border border-primary-200 bg-theme-secondary py-3 pl-12 pr-4 text-sm text-neutral-700 shadow-sm outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="relative shrink-0 group justify-self-start xl:justify-self-end">
                    <button
                      type="button"
                      data-filter-toggle="true"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                      }}
                      onMouseUp={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.stopPropagation(); // Prevent event bubbling to avoid conflict with click-outside handler
                        setShowZohoFilters(!showZohoFilters);
                      }}
<<<<<<< HEAD:client/src/pages/leads/Leads.tsx
                      className={`inline-flex items-center rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-200 ${activeZohoFiltersCount > 0
                        ? 'bg-neutral-100 text-neutral-400 border-2 border-neutral-200 cursor-not-allowed opacity-70'
                        : showZohoFilters
                          ? 'bg-theme-secondary text-success border-2 border-primary-200 shadow-md'
                          : 'bg-primary-50 text-success border-2 border-primary-200 hover:bg-primary-100'
                        } relative`}
                    >
                      <i className={`fas fa-filter mr-2 ${activeZohoFiltersCount > 0 ? 'text-neutral-400' : 'text-success'}`} data-filter-toggle="true"></i>
=======
                      className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${showZohoFilters
                          ? 'bg-white text-primary border-2 border-primary shadow-md'
                          : 'bg-primary text-white border-2 border-primary hover:bg-primary-700 hover:shadow-lg'
                        } relative`}
                    >
                      <i className={`fas fa-filter mr-2 ${showZohoFilters ? 'text-primary' : 'text-white'}`} data-filter-toggle="true"></i>
>>>>>>> f0324c2800691b072bf4aa4b601bde1b21df975c:src/pages/leads/Leads.tsx
                      <span data-filter-toggle="true">
                        {showZohoFilters ? 'Hide Filters' : 'Show Filters'}
                      </span>
                      {activeZohoFiltersCount > 0 && (
                        <span
                          data-filter-toggle="true"
                          className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${showZohoFilters ? 'bg-primary/10 text-primary' : 'bg-white/20 text-white'}`}>
                          {activeZohoFiltersCount}
                        </span>
                      )}
                    </button>
<<<<<<< HEAD:client/src/pages/leads/Leads.tsx
                    {activeZohoFiltersCount > 0 && (
                      <div className="absolute top-full left-1/2 transform -translate-x-1/2 mt-2 px-2 py-1 bg-primary-700 text-neutral-200 text-xs rounded shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 whitespace-nowrap z-50 pointer-events-none">
                        Remove the filter
                      </div>
                    )}
=======
                  </div>
>>>>>>> f0324c2800691b072bf4aa4b601bde1b21df975c:src/pages/leads/Leads.tsx
                </div>
              </NavbarActionsPortal>

              {/* Stats Cards - Show for all roles including administrators */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {/* Total Leads */}
                <MetricCard
                  title={profile?.role === 'organization' || profile?.role === 'administrator' ? 'Total Leads' : profile?.role === 'manager' ? 'Agent Leads' : 'Total Leads'}
                  value={totalLeadsCount}
                  icon="fas fa-chart-bar"
                  isActive={statusFilter === 'all'}
                  onClick={() => setStatusFilter('all')}
                />

                {/* Contacted Leads */}
                <MetricCard
                  title="Contacted Leads"
                  value={contactedCount}
                  icon="fas fa-phone"
                  isActive={statusFilter === 'Contacted'}
                  onClick={() => setStatusFilter('Contacted')}
                />

                {/* Non Contacted Leads */}
                <MetricCard
                  title="Non Contacted Leads"
                  value={notContactedCount}
                  icon="fas fa-user-clock"
                  isActive={statusFilter === 'Not Contacted'}
                  onClick={() => setStatusFilter('Not Contacted')}
                />

                {/* Other Lead */}
                <MetricCard
                  title="Other Lead"
                  value={otherLeadCount}
                  icon="fas fa-ellipsis-h"
                  isActive={statusFilter === 'Other'}
                  onClick={() => setStatusFilter('Other')}
                />
              </div>

              {/* Top bulk action bar removed - actions are shown near the table */}


              {/* Advanced Filters Panel - Commented Out */}
              {/* {showAdvancedFilters && (
          <AdvancedFilterPanel
            userRole={profile?.role || 'agent'}
            userId={profile?.id || ''}
            organizationId={profile?.organization_id || undefined}
            onApplyFilters={handleApplyAdvancedFilters}
            onClearFilters={handleClearAdvancedFilters}
            onExportResults={handleExportFilteredResults}
            activeFilters={advancedFilters}
            isLoading={isApplyingFilters}
          />
        )} */}

              {/* Lead Source Statistics */}
              <SectionCard className="mb-8" contentClassName="p-6">
                <LeadSourceStats
                  organizationId={profile?.organization_id || undefined}
                  agentId={viewMode === 'agent' ? selectedAgent?.id : undefined}
                  userRole={profile?.role}
                  onCardClick={handleCardClick}
                  activeFilter={leadSourceFilter === 'all' ? undefined : leadSourceFilter}
                />
              </SectionCard>

              {/* Results Summary */}
              {shouldShowFilterBar && (
                <div className="bg-primary-100 border-l-8 border-primary shadow-lg rounded-lg p-4 mb-6 animate-in fade-in-0 slide-in-from-top-2 duration-300 ring-2 ring-primary/20 hover:ring-primary/40 transition-all duration-300">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center mb-2">
                        <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3 shadow-md animate-pulse">
                          <i className="fas fa-filter text-white text-base"></i>
                        </div>
                        <div className="flex-1">
                          <span className="text-primary font-bold text-base block mb-1">
                            Filters Active{activeFilterNames.length > 0 && `: ${activeFilterNames.join(', ')}`}
                          </span>
                          <span className="text-primary font-semibold text-sm">
                            {leadSourceSummary ? (
                              <>
                                Showing {displayCountCapped} leads from <span className="font-bold">{leadSourceSummary}</span> source (30 Days)
                                {displayCountCapped !== totalLeadsCount && (
                                  <> (filtered from {totalLeadsCount} total leads)</>
                                )}
                              </>
                            ) : (
                              <>Showing {displayCountCapped} of {totalLeadsCount} leads</>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Detailed Filter Information */}
                      {activeFilterDetails.length > 0 && (
                        <div className="ml-11 mt-2 space-y-2">
                          {activeFilterDetails.map((filter) => (
                            <div key={filter.key} className="bg-white/60 rounded-md p-2 border border-primary/20">
                              <div className="flex items-start gap-2">
                                <span className="text-primary font-semibold text-xs flex-shrink-0">
                                  {filter.name}
                                  {filter.operator && (
                                    <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] ${filter.operator === 'include'
                                      ? 'bg-success/20 text-success-dark'
                                      : 'bg-error/20 text-error-dark'
                                      }`}>
                                      {filter.operator === 'include' ? 'Include' : 'Exclude'}
                                    </span>
                                  )}
                                </span>
                                {filter.subFilters && filter.subFilters.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 flex-1">
                                    {filter.subFilters.map((subFilter, subIndex) => (
                                      <span
                                        key={subIndex}
                                        className="inline-flex items-center px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-medium border border-primary/20"
                                      >
                                        {subFilter}
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.preventDefault()
                                            e.stopPropagation()
                                            handleRemoveSingleFilter(filter, filter.rawSubFilters?.[subIndex] ?? subFilter)
                                          }}
                                          className="ml-1.5 text-primary/80 hover:text-primary transition-colors duration-200 cursor-pointer"
                                          aria-label={`Remove ${filter.name} filter`}
                                        >
                                          <i className="fas fa-times text-[10px]"></i>
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center space-x-2 sm:ml-4">
                      <button
                        onClick={() => handleExportFilteredResults('csv')}
                        className="text-sm text-info hover:text-info-dark font-medium transition-colors duration-200 cursor-pointer"
                      >
                        <i className="fas fa-download mr-1"></i>
                        Export Results
                      </button>
                      <button
                        data-filter-toggle="true"
                        onMouseDown={(e) => e.stopPropagation()}
                        onMouseUp={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowZohoFilters(true);
                        }}
                        className="text-sm text-primary hover:text-primary-dark font-semibold transition-colors duration-200 cursor-pointer bg-primary/10 px-3 py-1.5 rounded-md hover:bg-primary/20"
                      >
                        <i className="fas fa-edit mr-1" data-filter-toggle="true"></i>
                        <span data-filter-toggle="true">Edit Filters</span>
                      </button>
                      <button
                        onClick={handleClearAdvancedFilters}
                        className="text-sm text-error hover:text-error-dark font-semibold transition-colors duration-200 cursor-pointer bg-error-light px-3 py-1.5 rounded-md hover:bg-error/10"
                      >
                        <i className="fas fa-times mr-1"></i>
                        Clear Filters
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Table Container with Loading Overlay */}

            {/* Duplicate Bulk Action Bar (show near table as well) */}
            {selectedLeads.size > 0 && (profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
              <div className="mb-6">
                <div
                  className="
        flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4
        rounded-xl px-6 py-4
        bg-gradient-primary
        shadow-lg border border-primary-dark
      "
                >
                  {/* Left: Selected Info */}
                  <div className="flex items-center gap-3 text-white">
                    <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center">
                      <i className="fas fa-check-square text-white"></i>
                    </div>
                    <span className="font-semibold text-sm sm:text-base">
                      {selectedLeads.size} lead{selectedLeads.size !== 1 ? 's' : ''} selected
                    </span>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-3 flex-wrap justify-end">
                    {/* Clear Selection */}
                    <button
                      onClick={() => {
                        setSelectedLeads(new Set())
                        setIsSelectionMode(false)
                      }}
                      className="
            inline-flex items-center gap-2
            bg-yellow-400 hover:bg-yellow-500
            text-white text-sm font-semibold
            px-4 py-2 rounded-lg
            transition-all duration-200
            shadow-sm hover:shadow-md
          "
                    >
                      <i className="fas fa-undo-alt text-xs"></i>
                      Clear Selection
                    </button>

                    {/* Bulk Assign (Admin only) */}
                    {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                      <button
                        onClick={handleOpenBulkAssignModal}
                        disabled={!canBulkAssign}
                        title={bulkAssignDisabledReason || 'Bulk assign selected leads'}
                        className={`inline-flex items-center gap-2 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-all duration-200 shadow-sm hover:shadow-md ${canBulkAssign ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-emerald-300 cursor-not-allowed'}`}>
                        <i className="fas fa-user-plus text-sm"></i>
                        Bulk Assign
                      </button>
                    )}

                    {/* Delete Selected */}
                    {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                      <button
                        onClick={handleBulkDelete}
                        className="
              inline-flex items-center gap-2
              bg-red-600 hover:bg-red-700
              text-white text-sm font-semibold
              px-4 py-2 rounded-lg
              transition-all duration-200
              shadow-sm hover:shadow-md
            "
                      >
                        <i className="fas fa-trash-alt text-sm"></i>
                        Delete Selected
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
            <div className="relative">
              {/* Loading Overlay */}
              {isPaginating && (
                <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-10 flex items-center justify-center rounded-lg">
                  <div className="flex items-center gap-3 text-primary">
                    <div className="animate-spin rounded-full h-6 w-6 border-2 border-primary border-t-transparent"></div>
                    <span className="text-sm font-medium">Loading...</span>
                  </div>
                </div>
              )}

              {/* Table */}
              <SectionCard
                title="Recent Leads"
                subtitle={totalItems === 0 ? 'View 0 of total 0 items' : `View ${startIndex + 1}-${Math.min(endIndex, totalItems)} of total ${totalItems} items`}
                icon="fas fa-list"
                contentClassName="p-0 overflow-hidden table-wrapper"
                action={
                  <div className="flex flex-row items-center">
                    {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                      <div className="relative flex items-center mr-3">
                        <div className="relative">
                          <button
                            onClick={() => {
                              if (isSelectionMode) {
                                setIsSelectionMode(false);
                                setSelectedLeads(new Set());
                              } else {
                                setShowSelectionDropdown(!showSelectionDropdown);
                              }
                            }}
                            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-xl transition-all duration-300 ${isSelectionMode
                              ? 'bg-primary text-white shadow-lg shadow-primary/30 ring-2 ring-primary/20'
                              : 'bg-white text-neutral-700 border border-neutral-200 hover:border-primary/50 hover:bg-neutral-50'
                              }`}
                            title={isSelectionMode ? "Disable bulk selection" : "Enable bulk selection"}
                          >
                            <i className={`fas ${isSelectionMode ? 'fa-check-double' : 'fa-list-check'} text-sm`}></i>
                            <span>{isSelectionMode ? 'Selection Mode' : 'Bulk Select'}</span>
                            {selectedLeads.size > 0 && (
                              <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isSelectionMode ? 'bg-white text-primary' : 'bg-primary text-white'}`}>
                                {selectedLeads.size}
                              </span>
                            )}
                            {!isSelectionMode && <i className={`fas fa-chevron-down ml-1 text-[10px] transition-transform duration-200 ${showSelectionDropdown ? 'rotate-180' : ''}`}></i>}
                          </button>
                          {showSelectionDropdown && !isSelectionMode && (
                            <>
                              <div
                                className="fixed inset-0 z-20"
                                onClick={() => setShowSelectionDropdown(false)}
                              ></div>
                              <div className="absolute top-full right-0 mt-2 w-56 bg-white border border-neutral-200 rounded-xl shadow-xl z-30 py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                                <button
                                  onClick={() => {
                                    setIsSelectionMode(true);
                                    handleSelectAllLeads();
                                    setShowSelectionDropdown(false);
                                  }}
                                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-primary/5 hover:text-primary transition-colors text-left"
                                >
                                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                    <i className="fas fa-check-double text-xs"></i>
                                  </div>
                                  <div>
                                    <div className="font-bold">Select all on page</div>
                                    <div className="text-[10px] text-neutral-500">Select current page leads</div>
                                  </div>
                                </button>
                                <button
                                  onClick={() => {
                                    setIsSelectionMode(true);
                                    setShowSelectionDropdown(false);
                                  }}
                                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-primary/5 hover:text-primary transition-colors text-left"
                                >
                                  <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500">
                                    <i className="fas fa-mouse-pointer text-xs"></i>
                                  </div>
                                  <div>
                                    <div className="font-bold">Manual selection</div>
                                    <div className="text-[10px] text-neutral-500">Select one by one</div>
                                  </div>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                    <div className="flex items-center space-x-3 bg-primary/5 px-4 py-1.5 rounded-xl border border-primary/5">
                      <label className="text-sm font-bold text-neutral-600 flex items-center gap-2">
                        <i className="fas fa-layer-group text-primary/70"></i>
                        Show:
                      </label>
                      <CustomSelect
                        value={itemsPerPage}
                        onChange={(val) => {
                          const nextValue = Number(val);
                          setItemsPerPage(nextValue);
                          try {
                            if (typeof window !== 'undefined') {
                              localStorage.setItem(LEADS_ITEMS_PER_PAGE_STORAGE_KEY, String(nextValue));
                            }
                          } catch {
                            // ignore
                          }
                          const nextSearchParams = withItemsPerPageInSearchParams(searchParams, nextValue);
                          if (nextSearchParams.toString() !== searchParams.toString()) {
                            setSearchParams(nextSearchParams, { replace: true });
                          }
                          handlePageChange(1);
                        }}
                        disabled={isPaginating}
                        options={[
                          { value: 10, label: '10 items' },
                          { value: 20, label: '20 items' },
                          { value: 50, label: '50 items' },
                          { value: 100, label: '100 items' },
                        ]}
                        className="w-32"
                      />
                    </div>
                  </div>
                }
              >
                {loading ? (
                  <div className="p-12 text-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
                      <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
                    </div>
                    <p className="text-neutral-600 text-lg">Loading leads...</p>
                  </div>
                ) : error ? (
                  <div className="p-6 bg-error-light border border-error-light rounded-lg m-6">
                    <div className="flex items-center">
                      <i className="fas fa-exclamation-triangle text-error mr-3"></i>
                      <div>
                        <h3 className="text-error-dark font-semibold">Error Loading Leads</h3>
                        <p className="text-error">{error}</p>
                      </div>
                    </div>
                  </div>
                ) : totalItems === 0 ? (
                  <div className="p-12 text-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-neutral-100 rounded-full mb-4">
                      <i className="fas fa-users text-neutral-400 text-2xl"></i>
                    </div>
                    <h3 className="text-lg font-semibold text-neutral-900 mb-2">No leads found</h3>
                    <p className="text-neutral-600 mb-4">
                      {searchTerm || (statusFilter !== 'all' && statusFilter !== '')
                        ? 'Try adjusting your search or filter criteria.'
                        : 'Get started by importing leads from your advertising platforms.'
                      }
                    </p>

                  </div>
                ) : (
                  <>
                    <div className="relative min-w-0 overflow-x-auto">
                      <table className="min-w-[1400px] w-full divide-y divide-neutral-200">
                        <thead className="bg-neutral-50">
                          <tr>
                            {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                              <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider w-16">


                                {/* Checkbox - Show when selection mode is active */}
                                {isSelectionMode && (
                                  <input
                                    type="checkbox"
                                    className="rounded border-neutral-300 text-primary focus:ring-primary h-4 w-4 mt-2"
                                    checked={paginatedRows.length > 0 && paginatedRows.every(row => selectedLeads.has(row.id))}
                                    onChange={handleSelectAllLeads}
                                    title="Select/Deselect all on this page"
                                  />
                                )}
                              </th>
                            )}
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px]">
                              <i className="fas fa-user mr-2"></i>
                              Name
                            </th>
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px]">
                              <i className="fas fa-envelope mr-2"></i>
                              Email
                            </th>
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-phone mr-2"></i>
                              Phone
                            </th>
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-bullhorn mr-2"></i>
                              Source
                            </th>
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[160px]">
                              <i className="fas fa-tag mr-2"></i>
                              Subsources
                            </th>
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-info-circle mr-2"></i>
                              Status
                            </th>
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider w-[280px] max-w-[280px]">
                              <i className="fas fa-align-left mr-2"></i>
                              Description
                            </th>
                            <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-calendar mr-2"></i>
                              Created
                            </th>

                            {profile?.role === 'administrator' && (
                              <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[180px]">
                                <i className="fas fa-building mr-2"></i>
                                Organization
                              </th>
                            )}
                            <th className="px-3 py-4 text-center text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px] ">
                              {(profile?.role === 'organization' || profile?.role === 'administrator') ? (
                                <>
                                  <i className="fas fa-cog mr-2"></i>
                                  Actions
                                </>
                              ) : (
                                <>
                                  <i className="fas fa-user-check mr-2"></i>
                                  Assigned To
                                </>
                              )}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-neutral-200">
                          {paginatedRows.map((row) => (
                            <tr
                              key={row.id}
                              className="hover:bg-neutral-50 transition-all duration-200 cursor-pointer min-h-[60px]"
                              onClick={() => handleRowClick(row.id)}
                            >
                              {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && isSelectionMode && (
                                <td className="px-3 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    className="rounded border-neutral-300 text-primary focus:ring-primary h-4 w-4"
                                    checked={selectedLeads.has(row.id)}
                                    onChange={() => handleSelectLead(row.id)}
                                  />
                                </td>
                              )}
                              {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && !isSelectionMode && (
                                <td className="px-3 py-4 whitespace-nowrap"></td>
                              )}
                              <td className="px-3 py-4 whitespace-nowrap">
                                <div className="flex items-center">
                                  <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                                    <i className="fas fa-user text-primary"></i>
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className="text-sm font-semibold text-neutral-900 "
                                      title={row.full_name || (row.salutation ? `${row.salutation} ` : '') + (row.first_name ? `${row.first_name} ` : '') + (row.last_name ?? '-')}
                                    >
                                      {truncateText(row.full_name || (row.salutation ? `${row.salutation} ` : '') + (row.first_name ? `${row.first_name} ` : '') + (row.last_name ?? '-'))}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-900">
                                <span className="" title={row.email ?? '-'}>
                                  {row.email ? truncateText(row.email) : '-'}
                                </span>
                              </td>
                              <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-900">{row.phone ?? '-'}</td>
                              <td className="px-3 py-4 whitespace-nowrap">
                                <span
                                  className="bg-primary/10 text-primary px-2 py-1 rounded-full text-xs font-semibold truncate  inline-block"
                                  title={row.lead_source ?? '-'}
                                  style={{ maxWidth: '120px' }}
                                >
                                  {row.lead_source ?? '-'}
                                </span>
                              </td>
                              <td className="px-3 py-4 whitespace-nowrap">
                                <span
                                  className="inline-flex items-center gap-1 bg-info-light text-info-dark px-2 py-1 rounded-full text-xs font-semibold truncate "
                                  title={row.subsource ?? '-'}
                                  style={{ maxWidth: '180px' }}
                                >
                                  <i className="fas fa-tag text-[10px]"></i>
                                  <span className="truncate">{row.subsource ?? '-'}</span>
                                </span>
                              </td>
                              <td className="px-3 py-4 whitespace-nowrap">
                                <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStatusColor(row.status)}`}>
                                  <i className={`fas ${getStatusIcon(row.status)} mr-1.5`}></i>
                                  {row.status ?? 'Not Contacted'}
                                </span>
                              </td>
                              <td className="w-[280px] max-w-[280px] overflow-hidden px-3 py-4 align-top text-sm text-neutral-900">
                                <div
                                  className="line-clamp-3 break-words text-neutral-800"
                                  title={row.description && row.description.trim() !== '' ? row.description : undefined}
                                >
                                  {row.description?.trim() ? row.description : '-'}
                                </div>
                              </td>
                              <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-500">
                                <div className="flex items-center">
                                  <i className="fas fa-clock mr-2 text-primary"></i>
                                  {(() => {
                                    const date = new Date(row.created_at);
                                    const day = String(date.getDate()).padStart(2, '0');
                                    const month = String(date.getMonth() + 1).padStart(2, '0');
                                    const year = date.getFullYear();
                                    return `${day}/${month}/${year}`;
                                  })()}
                                </div>
                              </td>
                              {profile?.role === 'administrator' && (
                                <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-600 min-w-[180px]">
                                  {row.organization ? (
                                    <div className="flex items-center">
                                      <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-2">
                                        <i className="fas fa-building text-primary text-xs"></i>
                                      </div>
                                      <div>
                                        <div className="font-medium text-neutral-900">{row.organization.name}</div>
                                        {row.organization.email && (
                                          <div className="text-xs text-neutral-500 truncate" style={{ maxWidth: '150px' }} title={row.organization.email}>
                                            {row.organization.email}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-neutral-400 text-xs">-</span>
                                  )}
                                </td>
                              )}
                              <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-500 text-center min-w-[200px]">
                                <div className="flex items-center justify-center space-x-3">
                                  {/* Only organizations, administrators, and managers can assign leads */}
                                  {(profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'administrator') && (
                                    <div className="flex flex-col items-center space-y-3">
                                      {/* Show assignment status */}
                                      {row.assigned_user ? (
                                        <>
                                          <span className="bg-success-light text-success-dark px-3 py-2 rounded-lg text-xs font-semibold flex items-center">
                                            <i className="fas fa-user-check mr-2"></i>
                                            Assigned to {row.assigned_user.name}
                                          </span>
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              handleAssignLead(row)
                                            }}
                                            className="bg-warning text-white px-3 py-2 rounded-lg text-xs font-semibold hover:bg-warning-dark transition-colors duration-200 flex items-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            title={row.status === 'Junk Lead' || row.status === 'Unqualified' ? 'Cannot reassign junk or unqualified leads' : 'Reassign Lead'}
                                            disabled={viewMode === 'agent' || row.status === 'Junk Lead' || row.status === 'Unqualified'}
                                          >
                                            <i className="fas fa-user-edit mr-2"></i>
                                            Reassign
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleAssignLead(row)
                                          }}
                                          className="bg-primary text-white px-3 py-2 rounded-lg text-xs font-semibold hover:bg-primary-dark transition-colors duration-200 flex items-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                          title={row.status === 'Junk Lead' || row.status === 'Unqualified' ? 'Cannot assign junk or unqualified leads' : 'Assign Lead'}
                                          disabled={viewMode === 'agent' || row.status === 'Junk Lead' || row.status === 'Unqualified'}
                                        >
                                          <i className="fas fa-user-plus mr-2"></i>
                                          Assign
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {/* Show assigned user info for roles without assign permissions */}
                                  {profile?.role !== 'organization' && profile?.role !== 'manager' && profile?.role !== 'administrator' && row.assigned_user && (
                                    <div className="text-sm text-neutral-600">
                                      <i className="fas fa-user-check text-success mr-1"></i>
                                      {row.assigned_user.name}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                      {/* Pagination Controls */}
                      {totalItems > 0 && (
                      <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handlePageChange(1)}
                              disabled={currentPage === 1 || isPaginating}
                              className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <i className="fas fa-angle-double-left mr-1"></i>
                              First
                            </button>
                            <button
                              onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                              disabled={currentPage === 1 || isPaginating}
                              className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <i className="fas fa-angle-left mr-1"></i>
                              Previous
                            </button>
                          </div>

                          <div className="flex items-center space-x-2">
                            <span className="text-sm text-neutral-600">
                              Page {currentPage} of {totalPages}
                            </span>
                          </div>

                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handlePageChange(Math.min(currentPage + 1, totalPages))}
                              disabled={currentPage === totalPages || isPaginating}
                              className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Next
                              <i className="fas fa-angle-right ml-1"></i>
                            </button>
                            <button
                              onClick={() => handlePageChange(totalPages)}
                              disabled={currentPage === totalPages || isPaginating}
                              className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Last
                              <i className="fas fa-angle-double-right ml-1"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                      )}
                  </>
                )}
              </SectionCard>
            </div>

            {/* Assign Lead Modal */}
            {showAssignModal && assigningLead && (
              <AssignLeadModal
                lead={assigningLead}
                assignableUsers={assignableUsers}
                currentUserRole={profile?.role || 'agent'}
                loadingUsers={loadingUsers}
                onClose={() => {
                  console.log('Modal close button clicked')
                  setShowAssignModal(false)
                  setAssigningLead(null)
                  console.log('Modal closed - showAssignModal:', false, 'assigningLead:', null)
                }}
                onAssign={handleAssignLeadToUser}
              />
            )}

            {/* Bulk Assign Modal (for selected leads) */}
            {showBulkAssignModal && selectedLeadRows.length > 0 && (
              <BulkAssignModal
                leads={selectedLeadRows}
                assignableUsers={assignableUsers}
                loadingUsers={loadingUsers}
                isAssigning={bulkAssigning}
                onClose={() => setShowBulkAssignModal(false)}
                onAssign={handleBulkAssignToUser}
              />
            )}
          </div>
        )}
      </div>
      {/* End Main Content */}
    </div>
  )
}


// Assign Lead Modal Component
function AssignLeadModal({
  lead,
  assignableUsers,
  currentUserRole,
  loadingUsers,
  onClose,
  onAssign
}: {
  lead: LeadRow
  assignableUsers: { id: string, name: string, email: string, role: string, organization_id: string | null }[]
  currentUserRole: string
  loadingUsers: boolean
  onClose: () => void
  onAssign: (userId: string, userName: string) => void
}) {
  const [selectedUserId, setSelectedUserId] = useState('')

  // Filter assignable users to show only those from the same organization (and not the current owner)
  const filteredAssignableUsers = useMemo(() => {
    const byOrganization = lead.organization_id
      ? assignableUsers.filter(user => user.organization_id === lead.organization_id)
      : []

    return byOrganization
      .filter(user => user.id !== lead.assigned_to)
      .filter(user => (
        user.role === 'agent' ||
        (user.role === 'independent_agent' && (currentUserRole === 'administrator' || currentUserRole === 'organization')) ||
        (user.role === 'channel_partner' && (currentUserRole === 'administrator' || currentUserRole === 'organization'))
      ))
  }, [assignableUsers, lead.organization_id, lead.assigned_to, currentUserRole])

  // Reset form when modal opens
  useEffect(() => {
    setSelectedUserId('')
  }, [lead.id])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    console.log('Form submitted with selectedUserId:', selectedUserId)
    if (!selectedUserId) return

    const selectedUser = filteredAssignableUsers.find(user => user.id === selectedUserId)
    console.log('Selected user:', selectedUser)
    if (selectedUser?.role === 'channel_partner' && !(currentUserRole === 'administrator' || currentUserRole === 'organization')) {
      void Swal.fire({
        title: 'Not Allowed',
        text: 'Only Superadmin and Admin can assign leads to Channel Partners.',
        icon: 'warning',
        timer: 3000,
        showConfirmButton: false
      })
      return
    }
    if (selectedUser) {
      console.log('Calling onAssign with:', selectedUserId, selectedUser.name)
      onAssign(selectedUserId, selectedUser.name)
      // Reset the form after assignment
      setSelectedUserId('')
    }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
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
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 sm:mx-6">
        <div className="flex items-center justify-between p-6 border-b border-neutral-200 bg-gradient-to-r from-primary-50 to-primary-100 rounded-t-xl">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3">
              <i className="fas fa-user-plus text-white"></i>
            </div>
            <h2 className="text-xl font-semibold text-neutral-900">Assign Lead</h2>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-2 hover:bg-neutral-100 rounded-lg"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-neutral-800 mb-2">
              Assign "{lead.full_name || `${lead.first_name} ${lead.last_name}`}"
            </h3>
            <p className="text-neutral-600 text-sm">
              Select an agent to assign this lead to:
            </p>
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Select Agent *
            </label>
            {loadingUsers ? (
              <div className="flex items-center justify-center p-4 border border-neutral-300 rounded-lg">
                <i className="fas fa-spinner fa-spin text-primary mr-2"></i>
                <span className="text-neutral-600">Loading agents...</span>
              </div>
            ) : filteredAssignableUsers.length === 0 ? (
              <div className="p-4 border border-neutral-300 rounded-lg text-center">
                <i className="fas fa-users text-neutral-400 text-2xl mb-2"></i>
                <p className="text-neutral-600">No agents available for assignment from this organization</p>
              </div>
            ) : (
              <CustomSelect
                value={selectedUserId}
                onChange={(val) => setSelectedUserId(String(val))}
                options={[
                  { value: '', label: 'Select a profile...' },
                  ...filteredAssignableUsers.map((user) => ({
                    value: user.id,
                    label: `${user.name} (${user.email})`,
                    icon: user.role === 'channel_partner' ? 'fas fa-handshake' : user.role === 'independent_agent' ? 'fas fa-user-tie' : 'fas fa-user'
                  }))
                ]}
                className="w-full"
              />
            )}
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 text-sm font-medium text-neutral-700 bg-neutral-100 border border-neutral-300 rounded-lg hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedUserId || loadingUsers}
              className="min-h-[44px] px-6 py-2.5 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i className="fas fa-user-plus mr-2"></i>
              Assign Lead
            </button>
          </div>
        </form>     </div>
    </div>
  )
}
// Bulk Assign Modal Component
function BulkAssignModal({
  leads,
  assignableUsers,
  loadingUsers,
  isAssigning,
  onClose,
  onAssign
}: {
  leads: LeadRow[]
  assignableUsers: { id: string, name: string, email: string, role: string, organization_id: string | null }[]
  loadingUsers: boolean
  isAssigning?: boolean
  onClose: () => void
  onAssign: (userId: string, userName: string) => void
}) {
  const [selectedUserId, setSelectedUserId] = useState('')

  // If all selected leads belong to the same organization, show only agents from that org
  const filteredAssignableUsers = useMemo(() => {
    const orgIds = new Set(leads.map(l => l.organization_id || ''))
    if (orgIds.size === 1) {
      const orgId = Array.from(orgIds)[0]
      if (orgId) {
        return assignableUsers.filter(u => u.organization_id === orgId && u.role === 'agent')
      }
    }
    // Fallback: show all agents available to the current user (admin sees all)
    return assignableUsers.filter(u => u.role === 'agent')
  }, [leads, assignableUsers])

  // Stable key for leads id changes to satisfy exhaustive-deps
  const leadIdsKey = useMemo(() => leads.map(l => l.id).join(','), [leads])

  useEffect(() => {
    setSelectedUserId('')
  }, [leadIdsKey])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUserId) return
    const u = filteredAssignableUsers.find(x => x.id === selectedUserId)
    if (!u) return
    onAssign(u.id, u.name)
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 sm:mx-6">
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-600 text-white rounded-lg flex items-center justify-center">
              <i className="fas fa-users"></i>
            </div>
            <div>
              <h3 className="text-lg font-semibold">Bulk Assign {leads.length} lead{leads.length !== 1 ? 's' : ''}</h3>
              <p className="text-sm text-neutral-500">Selected leads must be unassigned to proceed.</p>
            </div>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-600 p-2 rounded-lg"><i className="fas fa-times"></i></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Assign to Agent *</label>
            {loadingUsers ? (
              <div className="p-3 border rounded-md text-center text-neutral-500">Loading agents...</div>
            ) : filteredAssignableUsers.length === 0 ? (
              <div className="p-3 border rounded-md text-center text-neutral-500">No agents available for the selected leads</div>
            ) : (
              <CustomSelect
                value={selectedUserId}
                onChange={(val) => setSelectedUserId(String(val))}
                options={[
                  { value: '', label: 'Select an agent...' },
                  ...filteredAssignableUsers.map(u => ({
                    value: u.id,
                    label: `${u.name} (${u.email})${u.organization_id ? ` — ${u.organization_id}` : ''}`,
                    icon: 'fas fa-user-plus'
                  }))
                ]}
                className="w-full"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t">
            <button type="button" onClick={onClose} className="px-4 py-2 bg-neutral-100 rounded-md">Cancel</button>
            <button type="submit" disabled={!selectedUserId || loadingUsers || isAssigning} className={`px-4 py-2 text-white rounded-md ${selectedUserId && !loadingUsers && !isAssigning ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-emerald-300 cursor-not-allowed'}`}>
              {isAssigning ? (<><i className="fas fa-spinner fa-spin mr-2"></i>Assigning...</>) : (<><i className="fas fa-user-plus mr-2" />Assign {leads.length}</>)}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}