import { useEffect, useState, useMemo, useRef } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import { useProfile } from '../../hooks/useProfile'
import { useDebounce } from '../../hooks/useDebounce'
import { useFilterClearGuard } from '../../hooks/useUnsavedChangesPrompt'
import { QuotationExpiryService } from '../../services/quotationExpiryService.ts'
import Swal from 'sweetalert2'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import Tooltip from '../../components/Tooltip'
import type { ZohoFilterData, FieldFilter, ZohoStyleFilterPanelHandle } from '../../components/filters/FilterSlidebar'
import { formatDate } from '../../utils/dateFormat'
import DealSourceStats from '../../components/DealSourceStats'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../utils/pagination'
import { removeSingleZohoFilterValue } from '../../utils/zohoFilters'
import { FieldSelectionModal } from '../../components/modals/FieldSelectionModal'
import { DEAL_EXPORT_FIELDS, ExportUtils } from '../../utils/exportUtils'
import TaskWidget from '../../components/TaskWidget'


type ReopenRequestInfo = {
  eventId: string;
  requestedStage: string;
  requestedBy: string;
  requestedByRole: string;
  requestedById: string | null;
  reason: string;
  requestedAt: string;
}

type DealRow = Database['public']['Tables']['leads']['Row'] & {
  organization?: { name: string; email: string } | null;
  assigned_user?: { name: string; email: string } | null;
  reopenRequest?: ReopenRequestInfo | null;
}

type TimelineEventRow = Database['public']['Tables']['timeline_events']['Row']

type TimelineEventWithLead = TimelineEventRow & {
  lead: DealRow | null;
}

const MAX_REASON_PREVIEW_LENGTH = 140

const truncateReasonText = (text: string, maxLength = MAX_REASON_PREVIEW_LENGTH): string => {
  if (!text) {
    return ''
  }

  if (text.length <= maxLength) {
    return text
  }

  const safeLength = Math.max(maxLength - 3, 0)
  return `${text.slice(0, safeLength)}...`
}

export default function Deals() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: profile } = useProfile()

  //Bulk Selection State
  const [selectedDeals, setSelectedDeals] = useState<Set<string>>(new Set())
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [showSelectionDropdown, setShowSelectionDropdown] = useState(false)


  // Determine view type based on route (supports role-based prefixes like /agent, /manager, /organization, /superadmin)
  const viewType = useMemo(() => {
    const path = location.pathname

    if (path.endsWith('/deals/won')) return 'won'
    if (path.endsWith('/deals/lost')) return 'lost'
    if (path.endsWith('/deals/reopen') || path.endsWith('/deals/reopen-requests')) return 'reopen'

    return 'all'
  }, [location.pathname])

  // Use view-specific entity type for filter storage
  const entityTypeForFilters = useMemo(() => {
    if (viewType === 'won') return 'deals-won'
    if (viewType === 'lost') return 'deals-lost'
    if (viewType === 'reopen') return 'deals-reopen'
    return 'deals'
  }, [viewType])

  const [rows, setRows] = useState<DealRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Initialize state from sessionStorage
  const [searchTerm, setSearchTerm] = useState(() => {
    try {
      return sessionStorage.getItem(`${entityTypeForFilters}-searchTerm`) || ''
    } catch { return '' }
  })

  const [stageFilter, setStageFilter] = useState(() => {
    try {
      return sessionStorage.getItem(`${entityTypeForFilters}-stageFilter`) || 'all'
    } catch { return 'all' }
  })

  const [dealSourceFilter, setDealSourceFilter] = useState(() => {
    try {
      return sessionStorage.getItem(`${entityTypeForFilters}-dealSourceFilter`) || 'all'
    } catch { return 'all' }
  })
  const [itemsPerPage, setItemsPerPage] = useState(() => getItemsPerPageFromSearchParams(searchParams))
  const [currentPage, setCurrentPage] = useState(1)

  // Deal counts by stage
  const [totalDealsCount, setTotalDealsCount] = useState<number>(0)
  const [qualifiedCount, setQualifiedCount] = useState<number>(0)
  const [siteVisitCount, setSiteVisitCount] = useState<number>(0)
  const [quotationCount, setQuotationCount] = useState<number>(0)
  const [negotiationCount, setNegotiationCount] = useState<number>(0)
  const [otherDealsCount, setOtherDealsCount] = useState<number>(0)

  // Filter state
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(() => {
    try {
      const saved = sessionStorage.getItem(`${entityTypeForFilters}-zohoFilters`)
      return saved ? JSON.parse(saved) : null
    } catch { return null }
  })
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [showExportModal, setShowExportModal] = useState(false)
  const [exportFormat, setExportFormat] = useState<'csv' | 'excel' | 'json'>('csv')
  const zohoFilterPanelRef = useRef<ZohoStyleFilterPanelHandle | null>(null)


  // Performance optimization
  const debouncedSearchTerm = useDebounce(searchTerm, 300) // 300ms debounce

  const handleSelectAllDeals = () => {
    // Get unique IDs from the current page content
    const pageIds = paginatedRows.map(row => row.id)

    // Check if the current page is fully selected
    const isPageSelected = pageIds.length > 0 && pageIds.every(id => selectedDeals.has(id))

    if (isPageSelected) {
      // If fully selected, deselect only the items on this page
      setSelectedDeals(prev => {
        const newSet = new Set(prev)
        pageIds.forEach(id => newSet.delete(id))
        return newSet
      })
    } else {
      // If not fully selected, add all items from this page (preserve existing selections from other pages)
      setSelectedDeals(prev => {
        const newSet = new Set(prev)
        pageIds.forEach(id => newSet.add(id))
        return newSet
      })
    }
  }

  const handleSelectDeal = (dealId: string) => {
    const newSelectedDeals = new Set(selectedDeals)
    if (newSelectedDeals.has(dealId)) {
      newSelectedDeals.delete(dealId)
    } else {
      newSelectedDeals.add(dealId)
    }
    setSelectedDeals(newSelectedDeals)
  }

  const handleBulkDelete = async (): Promise<void> => {
    if (selectedDeals.size === 0) return
    if (!(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager')) return

    const result = await Swal.fire({
      title: 'Delete Selected Deals?',
      text: `You are about to permanently delete ${selectedDeals.size} deal${selectedDeals.size !== 1 ? 's' : ''}. This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d3322f',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, delete them!'
    })

    if (result.isConfirmed) {
      try {
        setLoading(true)
        const dealsToDelete: string[] = Array.from(selectedDeals)

        // 1. Delete call logs for all selected deals
        const { error: callLogsError } = await supabase
          .from('call_logs')
          .delete()
          .in('lead_id', dealsToDelete)

        if (callLogsError) {
          console.error('Error deleting call logs:', callLogsError)
          throw new Error('Failed to delete related call logs')
        }

        // 2. Delete timeline events for all selected deals
        const { error: timelineError } = await supabase
          .from('timeline_events')
          .delete()
          .in('lead_id', dealsToDelete)

        if (timelineError) {
          console.error('Error deleting timeline events:', timelineError)
          throw new Error('Failed to delete related timeline events')
        }

        // 3. Delete tasks linked to these deals
        const { error: tasksError } = await supabase
          .from('tasks')
          .delete()
          .in('lead_id', dealsToDelete)

        if (tasksError) {
          console.log('Note: Error deleting tasks (might not be linked or exist):', tasksError)
        }

        // 4. Finally delete the deals (leads with is_deal = true)
        const { error: deleteError } = await supabase
          .from('leads')
          .delete()
          .in('id', dealsToDelete)

        if (deleteError) throw deleteError

        // Update local state by removing deleted deals
        const deletedSet = new Set(dealsToDelete)
        setRows(prevRows => prevRows.filter(row => !deletedSet.has(row.id)))
        setSelectedDeals(new Set())
        setIsSelectionMode(false)
        setTotalDealsCount(prev => Math.max(0, prev - dealsToDelete.length))

        await Swal.fire(
          'Deleted!',
          `${dealsToDelete.length} deal${dealsToDelete.length !== 1 ? 's have' : ' has'} been permanently deleted.`,
          'success'
        )
      } catch (error: unknown) {
        console.error('Error deleting deals:', error)
        await Swal.fire(
          'Error!',
          'Failed to delete selected deals. Please try again.',
          'error'
        )
      } finally {
        setLoading(false)
      }
    }
  }

  // Reset filters and filter visibility when view type changes
  // Persist filters to sessionStorage
  useEffect(() => {
    sessionStorage.setItem(`${entityTypeForFilters}-searchTerm`, searchTerm)
  }, [searchTerm, entityTypeForFilters])

  useEffect(() => {
    sessionStorage.setItem(`${entityTypeForFilters}-stageFilter`, stageFilter)
  }, [stageFilter, entityTypeForFilters])

  useEffect(() => {
    sessionStorage.setItem(`${entityTypeForFilters}-dealSourceFilter`, dealSourceFilter)
  }, [dealSourceFilter, entityTypeForFilters])

  useEffect(() => {
    if (zohoFilters) {
      sessionStorage.setItem(`${entityTypeForFilters}-zohoFilters`, JSON.stringify(zohoFilters))
    } else {
      sessionStorage.removeItem(`${entityTypeForFilters}-zohoFilters`)
    }
  }, [zohoFilters, entityTypeForFilters])

  // Load saved filters when view type changes
  useEffect(() => {
    setCurrentPage(1)
    setShowZohoFilters(false)
    setIsFilterCollapsed(false)

    // Load persisted filters for the new view type
    const savedSearch = sessionStorage.getItem(`${entityTypeForFilters}-searchTerm`) || ''
    const savedStage = sessionStorage.getItem(`${entityTypeForFilters}-stageFilter`) || 'all'
    const savedSource = sessionStorage.getItem(`${entityTypeForFilters}-dealSourceFilter`) || 'all'
    const savedZoho = sessionStorage.getItem(`${entityTypeForFilters}-zohoFilters`)

    setSearchTerm(savedSearch)
    setStageFilter(savedStage)
    setDealSourceFilter(savedSource)
    setZohoFilters(savedZoho ? JSON.parse(savedZoho) : null)
  }, [viewType, entityTypeForFilters])

  // Get stage filter based on view type
  const stageFilterValue = useMemo(() => {
    if (viewType === 'won') return 'Closed Won'
    if (viewType === 'lost') return 'Closed Lost'
    return null
  }, [viewType])

  useEffect(() => {
    let isMounted = true
      ; (async () => {
        const currentProfile = profile
        if (!currentProfile) return

        setLoading(true)
        setError(null)

        try {
          if (viewType === 'reopen') {
            let timelineQuery = supabase
              .from('timeline_events')
              .select(`
              id,
              event_date,
              organization_id,
              metadata,
              lead:leads (
                *,
                organization:users!leads_organization_id_fkey(name, email),
                assigned_user:users!leads_assigned_to_fkey(name, email)
              )
            `)
              .eq('title', 'Deal Reopen Request')
              .eq('event_type', 'status_change')
              .contains('metadata', { request_type: 'reopen_deal', status: 'pending' })
              .order('event_date', { ascending: false })

            if (currentProfile.role === 'organization') {
              timelineQuery = timelineQuery.eq('organization_id', currentProfile.id)
            } else if (currentProfile.role === 'manager') {
              // Managers can see all reopen requests from their agents
              // First, fetch all requests for the organization, then filter client-side
              // This is necessary because Supabase JSONB queries don't support OR with multiple contains
              timelineQuery = timelineQuery.eq('organization_id', currentProfile.organization_id || currentProfile.id)
            } else if (currentProfile.role === 'agent') {
              timelineQuery = timelineQuery.contains('metadata', { requested_by_id: currentProfile.id })
            } else if (currentProfile.role === 'administrator' && currentProfile.organization_id) {
              timelineQuery = timelineQuery.eq('organization_id', currentProfile.organization_id)
            }

            const { data: timelineData, error: timelineError } = await timelineQuery.returns<TimelineEventWithLead[]>()

            if (timelineError) {
              throw timelineError
            }

            if (!isMounted) return

            // For managers, get their agent IDs to filter requests
            let managerAgentIds: string[] = []
            if (currentProfile.role === 'manager') {
              const { data: managerAgents, error: agentsError } = await supabase
                .from('users')
                .select('id')
                .eq('parent_id', currentProfile.id)
                .eq('role', 'agent')

              if (agentsError) {
                console.error('Error fetching manager agents:', agentsError)
              } else {
                managerAgentIds = managerAgents?.map(agent => agent.id) || []
              }
            }

            const mappedRows = (timelineData ?? [])
              .map((event) => {
                const lead = event.lead as (DealRow | null)
                if (!lead || lead.is_deal !== true) {
                  return null
                }

                const metadata = (event.metadata && typeof event.metadata === 'object'
                  ? event.metadata
                  : {}) as Record<string, unknown>

                const requestedStage = typeof metadata.requested_stage === 'string'
                  ? metadata.requested_stage
                  : lead.deal_stage || 'Qualified'

                const requestedBy = typeof metadata.requested_by === 'string'
                  ? metadata.requested_by
                  : 'Unknown'

                const requestedByRole = typeof metadata.requested_by_role === 'string'
                  ? metadata.requested_by_role
                  : 'agent'

                const requestedById = typeof metadata.requested_by_id === 'string'
                  ? metadata.requested_by_id
                  : null

                const reason = typeof metadata.reason === 'string'
                  ? metadata.reason
                  : ''

                const requestedAt = typeof metadata.timestamp === 'string'
                  ? metadata.timestamp
                  : (event.event_date ?? new Date().toISOString())

                const row: DealRow = {
                  ...lead,
                  reopenRequest: {
                    eventId: event.id,
                    requestedStage,
                    requestedBy,
                    requestedByRole,
                    requestedById,
                    reason,
                    requestedAt
                  }
                }

                return row
              })
              .filter((row): row is DealRow => row !== null)
              .filter((row) => ['Closed Lost', 'Closed Won'].includes(row.deal_stage || ''))
              // For managers, only show requests from their agents
              .filter((row) => {
                if (currentProfile.role === 'manager') {
                  if (managerAgentIds.length === 0) {
                    return false // No agents, show nothing
                  }
                  return row.reopenRequest?.requestedById && managerAgentIds.includes(row.reopenRequest.requestedById)
                }
                return true
              })

            setRows(mappedRows)
          } else {
            let query = supabase
              .from('leads')
              .select(`
              *,
              organization:users!leads_organization_id_fkey(name, email),
              assigned_user:users!leads_assigned_to_fkey(name, email)
            `)
              .eq('is_deal', true)
              .order('created_at', { ascending: false })

            if (stageFilterValue) {
              query = query.eq('deal_stage', stageFilterValue)
            } else if (stageFilter === 'Qualified') {
              // Handle Qualified filter - include deals with Qualified stage or null deal_stage
              query = query.or('deal_stage.eq.Qualified,deal_stage.is.null')
            } else if (stageFilter !== 'all' && stageFilter !== 'Other') {
              // Handle other stage filters
              query = query.eq('deal_stage', stageFilter)
            } else if (stageFilter === 'Other') {
              // Handle Other filter - Closed Won or Closed Lost
              query = query.in('deal_stage', ['Closed Won', 'Closed Lost'])
            }

            if (currentProfile.role === 'organization') {
              query = query.eq('organization_id', currentProfile.id)
            } else if (currentProfile.role === 'manager') {
              const { data: managerAgents, error: agentsError } = await supabase
                .from('users')
                .select('id')
                .eq('parent_id', currentProfile.id)
                .eq('role', 'agent')

              if (agentsError) throw agentsError

              const agentIds = managerAgents?.map(agent => agent.id) || []
              if (agentIds.length > 0) {
                query = query.in('assigned_to', agentIds)
              } else {
                query = query.eq('id', 'no-deals-for-manager')
              }
            } else if (currentProfile.role === 'agent') {
              query = query.eq('assigned_to', currentProfile.id)
            }

            const { data, error } = await query

            if (!isMounted) return

            if (error) {
              throw error
            }

            const mappedDeals = (data ?? []).map(deal => ({
              ...deal,
              reopenRequest: null
            }))

            setRows(mappedDeals)

            // Check for expired quotations in background (async, don't block UI)
            // Check all deals (not filtered by won/lost) for expired quotations
            if (viewType !== 'won' && viewType !== 'lost') {
              void QuotationExpiryService.checkAllExpiredQuotations().then((processedCount: number) => {
                if (processedCount > 0 && isMounted) {
                  // Refresh deals data to reflect released units
                  // Note: We don't automatically refresh to avoid disrupting user experience
                  console.log(`Processed ${processedCount} expired quotation(s)`)
                }
              }).catch((error: unknown) => {
                console.error('Error checking expired quotations:', error)
              })
            }
          }
        } catch (fetchError) {
          if (!isMounted) return
          const message = fetchError instanceof Error ? fetchError.message : 'Failed to load deals'
          setError(message)
          setRows([])
        } finally {
          if (isMounted) {
            setLoading(false)
          }
        }
      })()
    return () => { isMounted = false }
  }, [profile, stageFilterValue, viewType, stageFilter])

  // Fetch deal counts by stage (only for main deals view, not won/lost/reopen)
  useEffect(() => {
    let isMounted = true
      ; (async () => {
        if (!profile || viewType !== 'all') {
          setTotalDealsCount(0)
          setQualifiedCount(0)
          setSiteVisitCount(0)
          setQuotationCount(0)
          setNegotiationCount(0)
          setOtherDealsCount(0)
          return
        }

        try {
          // Build base query with role-based filtering
          const buildBaseQuery = () => {
            let query = supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('is_deal', true)

            if (profile.role === 'organization') {
              query = query.eq('organization_id', profile.id)
            } else if (profile.role === 'manager') {
              // Managers see deals assigned to their agents
              // This will be handled separately
            } else if (profile.role === 'agent') {
              query = query.eq('assigned_to', profile.id)
            }
            // Administrators see all deals (no additional filter)

            return query
          }

          // Fetch total deals count
          const { count: totalCount, error: totalError } = await buildBaseQuery()

          // Fetch Qualified count (including deals with null deal_stage, as they default to Qualified)
          const { count: qualified, error: qualifiedError } = await buildBaseQuery()
            .or('deal_stage.eq.Qualified,deal_stage.is.null')

          // Fetch Site Visit count
          const { count: siteVisit, error: siteVisitError } = await buildBaseQuery()
            .eq('deal_stage', 'Site Visit')



          // Fetch Quotation count
          const { count: quotation, error: quotationError } = await buildBaseQuery()
            .eq('deal_stage', 'Quotation')

          // Fetch Negotiation count
          const { count: negotiation, error: negotiationError } = await buildBaseQuery()
            .eq('deal_stage', 'Negotiation')

          // Fetch Other Deals count (Closed Won + Closed Lost)
          const { count: otherDeals, error: otherDealsError } = await buildBaseQuery()
            .in('deal_stage', ['Closed Won', 'Closed Lost'])

          // Handle manager role separately
          if (profile.role === 'manager') {
            const { data: managerAgents, error: agentsError } = await supabase
              .from('users')
              .select('id')
              .eq('parent_id', profile.id)
              .eq('role', 'agent')

            if (!agentsError && managerAgents) {
              const agentIds = managerAgents.map(agent => agent.id)
              const allowedAssignees = [profile.id, ...agentIds]

              const { count: totalCountManager } = await supabase
                .from('leads')
                .select('id', { count: 'exact', head: true })
                .eq('is_deal', true)
                .in('assigned_to', allowedAssignees)

              const { count: qualifiedManager } = await supabase
                .from('leads')
                .select('id', { count: 'exact', head: true })
                .eq('is_deal', true)
                .in('assigned_to', allowedAssignees)
                .or('deal_stage.eq.Qualified,deal_stage.is.null')

              const { count: siteVisitManager } = await supabase
                .from('leads')
                .select('id', { count: 'exact', head: true })
                .eq('is_deal', true)
                .in('assigned_to', allowedAssignees)
                .eq('deal_stage', 'Site Visit')



              const { count: quotationManager } = await supabase
                .from('leads')
                .select('id', { count: 'exact', head: true })
                .eq('is_deal', true)
                .in('assigned_to', allowedAssignees)
                .eq('deal_stage', 'Quotation')

              const { count: negotiationManager } = await supabase
                .from('leads')
                .select('id', { count: 'exact', head: true })
                .eq('is_deal', true)
                .in('assigned_to', allowedAssignees)
                .eq('deal_stage', 'Negotiation')

              const { count: otherDealsManager } = await supabase
                .from('leads')
                .select('id', { count: 'exact', head: true })
                .eq('is_deal', true)
                .in('assigned_to', allowedAssignees)
                .in('deal_stage', ['Closed Won', 'Closed Lost'])

              if (!isMounted) return
              setTotalDealsCount(totalCountManager || 0)
              setQualifiedCount(qualifiedManager || 0)
              setSiteVisitCount(siteVisitManager || 0)
              // setSideVisitCount(sideVisitManager || 0)
              setQuotationCount(quotationManager || 0)
              setNegotiationCount(negotiationManager || 0)
              setOtherDealsCount(otherDealsManager || 0)
              return
            }
          }

          if (!isMounted) return

          if (totalError) console.error('Error fetching total deals count:', totalError)
          if (qualifiedError) console.error('Error fetching qualified count:', qualifiedError)
          if (siteVisitError) console.error('Error fetching site visit count:', siteVisitError)

          if (quotationError) console.error('Error fetching quotation count:', quotationError)
          if (negotiationError) console.error('Error fetching negotiation count:', negotiationError)
          if (otherDealsError) console.error('Error fetching other deals count:', otherDealsError)

          setTotalDealsCount(totalCount || 0)
          setQualifiedCount(qualified || 0)
          setSiteVisitCount(siteVisit || 0)
          setQuotationCount(quotation || 0)
          setNegotiationCount(negotiation || 0)
          setOtherDealsCount(otherDeals || 0)
        } catch (error) {
          console.error('Error fetching deal counts:', error)
          if (isMounted) {
            setTotalDealsCount(0)
            setQualifiedCount(0)
            setSiteVisitCount(0)
            setQuotationCount(0)
            setNegotiationCount(0)
            setOtherDealsCount(0)
          }
        }
      })()

    return () => {
      isMounted = false
    }
  }, [profile, viewType])

  // Listen for quotation expiry events to refresh deals data
  useEffect(() => {
    const handleQuotationExpired = () => {
      // Trigger a refresh by re-running the deals fetch
      // The useEffect above will handle the actual refresh
      if (profile?.id && profile?.role && profile?.organization_id) {
        // Force re-render by updating a dependency or just re-check expired quotations
        void QuotationExpiryService.checkAllExpiredQuotations().then((processedCount: number) => {
          if (processedCount > 0) {
            console.log(`Processed ${processedCount} expired quotation(s) - refreshing deals list`)
            // The deals list will be refreshed automatically via Socket.IO event
          }
        }).catch((error: unknown) => {
          console.error('Error checking expired quotations:', error)
        })
      }
    }

    window.addEventListener('quotationExpired', handleQuotationExpired)
    return () => {
      window.removeEventListener('quotationExpired', handleQuotationExpired)
    }
  }, [profile?.id, profile?.role, profile?.organization_id])

  // Filter rows based on search and stage
  const filteredRows = useMemo(() => {
    return rows.filter(row => {
      if (viewType === 'reopen' && !row.reopenRequest) {
        return false
      }

      const searchTermLower = debouncedSearchTerm.toLowerCase()
      const matchesSearch = !debouncedSearchTerm ||
        (row.full_name && row.full_name.toLowerCase().includes(searchTermLower)) ||
        `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim().toLowerCase().includes(searchTermLower) ||
        row.email?.toLowerCase().includes(searchTermLower) ||
        row.phone?.toLowerCase().includes(searchTermLower) ||
        row.mobile?.toLowerCase().includes(searchTermLower) ||
        row.company?.toLowerCase().includes(searchTermLower) ||
        row.lead_source?.toLowerCase().includes(searchTermLower) ||
        (viewType === 'reopen' && (
          row.reopenRequest?.requestedBy?.toLowerCase().includes(searchTermLower) ||
          row.reopenRequest?.reason?.toLowerCase().includes(searchTermLower) ||
          row.reopenRequest?.requestedStage?.toLowerCase().includes(searchTermLower)
        ))

      const stageToCompare = viewType === 'reopen'
        ? row.reopenRequest?.requestedStage
        : row.deal_stage

      const matchesStage = stageFilter === 'all'
        ? true
        : stageFilter === 'Other'
          ? stageToCompare === 'Closed Won' || stageToCompare === 'Closed Lost'
          : stageFilter === 'Qualified'
            ? (stageToCompare === 'Qualified' || stageToCompare === null)
            : stageToCompare === stageFilter

      // Deal source filter
      const leadSourceLower = row.lead_source?.toLowerCase() || ''
      const adPlatformValue = row.ad_platform || ''
      const matchesDealSource = dealSourceFilter === 'all' ||
        (dealSourceFilter === 'Website' && (adPlatformValue === 'website' || leadSourceLower.includes('website'))) ||
        (dealSourceFilter === 'Google' && (
          leadSourceLower.includes('google') ||
          leadSourceLower.includes('ads')
        )) ||
        (dealSourceFilter === 'Meta' && (
          leadSourceLower.includes('facebook') ||
          leadSourceLower.includes('meta')
        )) ||
        (dealSourceFilter === 'Housing' && (
          leadSourceLower.includes('housing.com') ||
          leadSourceLower.includes('housing')
        )) ||
        (dealSourceFilter === 'Manual Entry' && (
          leadSourceLower === 'manual' ||
          leadSourceLower === 'manual entry' ||
          leadSourceLower === 'cold call' ||
          leadSourceLower === 'external referral' ||
          leadSourceLower === 'web research' ||
          leadSourceLower.includes('manual') ||
          leadSourceLower.includes('chat')
        )) ||
        (dealSourceFilter === 'Excel Import' && (
          leadSourceLower.includes('import') ||
          leadSourceLower.includes('upload') ||
          leadSourceLower.includes('excel') ||
          leadSourceLower.includes('csv')
        )) ||
        (dealSourceFilter === 'Tata Tele' && (
          leadSourceLower.includes('inbound') ||
          leadSourceLower.includes('ivr')
        )) ||
        (dealSourceFilter === 'Other' && (
          // Other includes deals that don't match any of the main categories
          adPlatformValue !== 'website' &&
          !leadSourceLower.includes('website') &&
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

      const basicFiltersMatch = matchesSearch && matchesStage && matchesDealSource

      if (!basicFiltersMatch) {
        return false
      }

      // Apply Zoho-style filters if active (same logic pattern as Leads)
      if (zohoFilters && zohoFilters.fieldFilters?.length > 0) {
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

        const includeFilters = zohoFilters.fieldFilters.filter((f: FieldFilter) =>
          (f.operator === 'include' || !f.operator) && isFilterActive(f)
        )
        const excludeFilters = zohoFilters.fieldFilters.filter((f: FieldFilter) =>
          f.operator === 'exclude' && isFilterActive(f)
        )

        const checkFilterMatch = (filter: FieldFilter): boolean => {
          const fieldValue = (row as Record<string, unknown>)[filter.field]
          let filterMatch = false

          if (filter.type === 'text' && typeof filter.value === 'string' && filter.value.trim()) {
            if (!fieldValue && fieldValue !== 0) return false
            const fieldStr = String(fieldValue).trim()
            const filterStr = filter.value.trim()
            if (!fieldStr || !filterStr) return false
            filterMatch = fieldStr.toLowerCase().includes(filterStr.toLowerCase())
          }
          else if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
            const targetFieldValue = fieldValue
            if (filter.field !== 'deal_stage' && (!targetFieldValue && targetFieldValue !== 0)) {
              return false
            }
            if (filter.field === 'deal_stage') {
              const stageValue = targetFieldValue === null || targetFieldValue === undefined ? 'Qualified' : String(targetFieldValue)
              filterMatch = filter.value.includes(stageValue)
            } else if (filter.field === 'lead_source') {
              filterMatch = (filter.value as string[]).some((sourceValue: string) => {
                const fieldStrLower = String(fieldValue ?? '').toLowerCase()
                if (sourceValue === 'Website') {
                  return row.ad_platform === 'website'
                } else if (sourceValue === 'Google') {
                  return fieldStrLower.includes('google') || fieldStrLower.includes('ads')
                } else if (sourceValue === 'Meta') {
                  return fieldStrLower.includes('facebook') || fieldStrLower.includes('meta')
                } else if (sourceValue === 'Manual Entry') {
                  return fieldStrLower === 'manual' ||
                    fieldStrLower === 'manual entry' ||
                    fieldStrLower === 'cold call' ||
                    fieldStrLower === 'external referral' ||
                    fieldStrLower === 'web research' ||
                    fieldStrLower.includes('manual')
                } else if (sourceValue === 'Excel Import') {
                  return fieldStrLower.includes('import') ||
                    fieldStrLower.includes('upload') ||
                    fieldStrLower.includes('excel') ||
                    fieldStrLower.includes('csv')
                } else if (sourceValue === 'Tata Tele') {
                  return fieldStrLower.includes('inbound') || fieldStrLower.includes('ivr')
                } else if (sourceValue === 'Housing' || sourceValue === 'Housing.com') {
                  return fieldStrLower.includes('housing.com') || fieldStrLower.includes('housing')
                }
                return String(fieldValue) === sourceValue
              })
            } else {
              filterMatch = (filter.value as string[]).includes(String(targetFieldValue))
            }
          }
          else if (filter.type === 'date' && typeof filter.value === 'string' && filter.value.trim()) {
            if (!fieldValue) return false
            try {
              const rowDate = new Date(String(fieldValue)).toISOString().split('T')[0]
              filterMatch = rowDate === filter.value.trim()
            } catch {
              return false
            }
          }
          else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
            if (!fieldValue) return false
            try {
              const rowDate = new Date(String(fieldValue))
              filterMatch = true
              if (typeof filter.value.from === 'string' && filter.value.from.trim()) {
                const fromDate = new Date(filter.value.from.trim())
                if (isNaN(fromDate.getTime())) return false
                filterMatch = filterMatch && rowDate >= fromDate
              }
              if (typeof filter.value.to === 'string' && filter.value.to.trim()) {
                const toDate = new Date(filter.value.to.trim())
                if (isNaN(toDate.getTime())) return false
                toDate.setHours(23, 59, 59, 999)
                filterMatch = filterMatch && rowDate <= toDate
              }
            } catch {
              return false
            }
          }
          else if (filter.type === 'number' && typeof filter.value === 'number' && !isNaN(filter.value)) {
            if (!fieldValue && fieldValue !== 0) return false
            const numValue = Number(fieldValue)
            if (isNaN(numValue)) return false
            filterMatch = numValue >= filter.value
          }

          return filterMatch
        }

        const filtersByField = new Map<string, FieldFilter[]>()
        includeFilters.forEach((filter: FieldFilter) => {
          if (!filtersByField.has(filter.field)) filtersByField.set(filter.field, [])
          filtersByField.get(filter.field)!.push(filter)
        })

        let includeMatch = true
        if (includeFilters.length > 0) {
          includeMatch = Array.from(filtersByField.values()).every((fieldFilters: FieldFilter[]) => {
            return fieldFilters.some((filter: FieldFilter) => checkFilterMatch(filter))
          })
        }

        const excludeFiltersByField = new Map<string, FieldFilter[]>()
        excludeFilters.forEach((filter: FieldFilter) => {
          if (!excludeFiltersByField.has(filter.field)) excludeFiltersByField.set(filter.field, [])
          excludeFiltersByField.get(filter.field)!.push(filter)
        })

        let excludeMatch = true
        if (excludeFilters.length > 0) {
          excludeMatch = !Array.from(excludeFiltersByField.values()).some((fieldFilters: FieldFilter[]) => {
            return fieldFilters.some((filter: FieldFilter) => checkFilterMatch(filter))
          })
        }

        if (!includeMatch || !excludeMatch) return false
      }

      return basicFiltersMatch
    })
  }, [rows, debouncedSearchTerm, stageFilter, dealSourceFilter, zohoFilters, viewType])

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
  const hasActiveFilters =
    Boolean(searchTerm && searchTerm.trim()) ||
    stageFilter !== 'all' ||
    dealSourceFilter !== 'all' ||
    activeZohoFiltersCount > 0

  // Get detailed active filter information for display
  interface FilterDetail {
    key: string
    kind: 'search' | 'stage' | 'deal_source_basic' | 'zoho'
    name: string
    subFilters?: string[]
    rawSubFilters?: string[]
    operator?: 'include' | 'exclude'
    zohoFilterId?: string
    zohoFilterType?: FieldFilter['type']
  }

  const activeFilterDetails = useMemo(() => {
    const filterDetails: FilterDetail[] = []
    if (searchTerm && searchTerm.trim()) {
      filterDetails.push({
        key: 'search',
        kind: 'search',
        name: 'Search',
        subFilters: [searchTerm.trim()]
      })
    }
    if (stageFilter && stageFilter !== 'all') {
      filterDetails.push({
        key: 'stage',
        kind: 'stage',
        name: 'Stage',
        subFilters: [stageFilter]
      })
    } else if (stageFilterValue && viewType !== 'won' && viewType !== 'lost') {
      filterDetails.push({
        key: 'stage',
        kind: 'stage',
        name: 'Stage',
        subFilters: [stageFilterValue]
      })
    }
    // Add deal source filter only if Zoho lead_source is not active
    const hasZohoLeadSourceFilter = Boolean(
      zohoFilters?.fieldFilters?.some((f: FieldFilter) => f.id === 'lead_source' && f.type === 'multiselect' && Array.isArray(f.value) && f.value.length > 0)
    )
    if (dealSourceFilter && dealSourceFilter !== 'all' && !hasZohoLeadSourceFilter) {
      filterDetails.push({
        key: 'deal_source_basic',
        kind: 'deal_source_basic',
        name: 'Deal Source',
        subFilters: [dealSourceFilter]
      })
    }
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((f: FieldFilter) => {
        let isActive = false
        let subFilters: string[] = []
        let rawSubFilters: string[] = []
        if (f.type === 'multiselect') {
          isActive = Array.isArray(f.value) && f.value.length > 0
          if (isActive) {
            rawSubFilters = (f.value as string[]).map(v => String(v))
            subFilters = rawSubFilters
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
  }, [searchTerm, stageFilter, stageFilterValue, dealSourceFilter, zohoFilters, viewType])

  // Get active filter names for backward compatibility
  const activeFilterNames = useMemo(() => {
    return activeFilterDetails.map(f => f.name)
  }, [activeFilterDetails])

  const handleRemoveSingleFilter = (filter: FilterDetail, rawValue?: string) => {
    if (filter.kind === 'search') {
      setSearchTerm('')
      return
    }
    if (filter.kind === 'stage') {
      setStageFilter('all')
      zohoFilterPanelRef.current?.syncDealStageFilter('all')
      return
    }
    if (filter.kind === 'deal_source_basic') {
      setDealSourceFilter('all')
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
        localStorage.setItem(`filters-${entityTypeForFilters}`, JSON.stringify({ fieldFilters: next.fieldFilters }))
      } else {
        localStorage.removeItem(`filters-${entityTypeForFilters}`)
      }
      if (filter.zohoFilterId === 'lead_source') {
        const values = next?.fieldFilters.find(ff => ff.id === 'lead_source' && ff.type === 'multiselect')
        if (values && Array.isArray(values.value)) {
          const v = (values.value as string[]).map(x => String(x))
          if (v.length === 1) {
            setDealSourceFilter(v[0])
          } else if (v.length === 2) {
            const s = new Set(v)
            if (s.has('Manual Entry') && s.has('Excel Import')) {
              setDealSourceFilter('Other')
            } else {
              setDealSourceFilter('all')
            }
          } else {
            setDealSourceFilter('all')
          }
        } else {
          setDealSourceFilter('all')
        }
      }
      return next
    })
  }

  // Zoho filter handlers
  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    const leadSourceZohoFilter = filters.fieldFilters.find(f => f.id === 'lead_source' && f.type === 'multiselect')
    if (leadSourceZohoFilter && Array.isArray(leadSourceZohoFilter.value)) {
      const values = (leadSourceZohoFilter.value as string[]).map(v => String(v))
      if (values.length === 1) {
        setDealSourceFilter(values[0])
      } else if (values.length === 2) {
        const selected = new Set(values)
        if (selected.has('Manual Entry') && selected.has('Excel Import')) {
          setDealSourceFilter('Other')
        } else {
          setDealSourceFilter('all')
        }
      } else {
        setDealSourceFilter('all')
      }
    }
    setCurrentPage(1) // Reset to first page when filters change
    setShowZohoFilters(false) // Hide filter sidebar after applying
  }

  const handleClearZohoFilters = () => {
    setZohoFilters(null)
    setSearchTerm('')
    // Clear Zoho filters from localStorage
    try {
      const entityTypeKey = viewType === 'won'
        ? 'deals-won'
        : viewType === 'lost'
          ? 'deals-lost'
          : viewType === 'reopen'
            ? 'deals-reopen'
            : 'deals'
      localStorage.removeItem(`filters-${entityTypeKey}`)
    } catch (error) {
      console.error('Failed to clear saved filters from localStorage:', error)
    }
    setCurrentPage(1)
  }

  const handleClearAllFilters = () => {
    // Clear all filter states
    setZohoFilters(null)
    setSearchTerm('')
    setStageFilter('all')
    setDealSourceFilter('all')
    setCurrentPage(1)

    // Clear Zoho filters from localStorage
    try {
      const entityTypeKey = viewType === 'won'
        ? 'deals-won'
        : viewType === 'lost'
          ? 'deals-lost'
          : viewType === 'reopen'
            ? 'deals-reopen'
            : 'deals'
      localStorage.removeItem(`filters-${entityTypeKey}`)
    } catch (error) {
      console.error('Failed to clear saved filters from localStorage:', error)
    }
  }

  useFilterClearGuard({
    active: hasActiveFilters,
    onClear: handleClearAllFilters,
    beforeUnload: false
  })

  const handleExportFilteredResults = async (format: 'csv' | 'excel' | 'json') => {
    setExportFormat(format)
    setShowExportModal(true)
  }

  const handlePerformExport = async (selectedFields: string[]) => {
    try {
      if (filteredRows.length === 0) {
        await Swal.fire({
          title: 'No Results',
          text: 'There are no deals matching the current filters to export.',
          icon: 'info',
          confirmButtonText: 'OK'
        })
        return
      }

      const filename = `deals_${new Date().toISOString().split('T')[0]}`
      await ExportUtils.exportData(filteredRows, DEAL_EXPORT_FIELDS, selectedFields, exportFormat, filename)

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
  const totalItems = filteredRows.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedRows = filteredRows.slice(startIndex, endIndex)

  const handleRowClick = (dealId: string) => {
    navigate(`/deals/profile/${dealId}`, { state: { backTo: `${location.pathname}${location.search}` } })
  }

  const handleEmptyStateNavigation = () => {
    if (viewType === 'reopen') {
      navigate('/deals')
      return
    }

    navigate(-1)
  }

  const handleCardClick = (source: string) => {
    // Toggle filter: if clicking the same source, clear it; otherwise set it
    if (dealSourceFilter === source) {
      setDealSourceFilter('all')
    } else {
      setDealSourceFilter(source)
    }
    zohoFilterPanelRef.current?.syncLeadSourceFilter(source)
  }

  const handleStageCardClick = (stage: string) => {
    if (stageFilter === stage) {
      setStageFilter('all')
    } else {
      setStageFilter(stage)
    }
    zohoFilterPanelRef.current?.syncDealStageFilter(stage)
  }

  useEffect(() => {
    if (!showZohoFilters) return
    if (!stageFilter || stageFilter === 'all') return
    zohoFilterPanelRef.current?.syncDealStageFilter(stageFilter)
  }, [showZohoFilters, stageFilter])

  useEffect(() => {
    if (!dealSourceFilter || dealSourceFilter === 'all') return
    zohoFilterPanelRef.current?.syncLeadSourceFilter(dealSourceFilter)
  }, [dealSourceFilter])

  useEffect(() => {
    if (!showZohoFilters) return
    if (!dealSourceFilter || dealSourceFilter === 'all') return
    zohoFilterPanelRef.current?.syncLeadSourceFilter(dealSourceFilter)
  }, [showZohoFilters, dealSourceFilter])

  const getStageColor = (stage: string | null) => {
    switch (stage) {
      case 'Qualified':
        return 'bg-success-light text-success-dark border-success'
      case 'Site Visit':
        return 'bg-primary-100 text-primary-dark border-primary'
      case 'Quotation':
        return 'bg-info-light text-info-dark border-info'
      case 'Negotiation':
        return 'bg-warning-light text-warning-dark border-warning'
      case 'Closed Won':
        return 'bg-success text-white border-success'
      case 'Closed Lost':
        return 'bg-error text-white border-error'
      default:
        return 'bg-neutral-100 text-neutral-700 border-neutral-200'
    }
  }


  const headerIconName = useMemo(() => {
    if (viewType === 'won') return 'fa-check-circle'
    if (viewType === 'lost') return 'fa-times-circle'
    if (viewType === 'reopen') return 'fa-undo'
    return 'fa-handshake'
  }, [viewType])

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
      {/* Filter Sidebar - Slider behavior */}
      <div
        className={`flex-shrink-0 overflow-hidden shadow-2xl rounded-lg transition-all duration-500 ease-in-out relative z-[60] ${showZohoFilters ? ((isFilterCollapsed && !isFilterHovered) ? 'w-20 mr-5 opacity-100' : 'w-80 mr-5 opacity-100') : 'w-0 mr-0 opacity-0'}`}
        onMouseEnter={() => setIsFilterHovered(true)}
        onMouseLeave={() => setIsFilterHovered(false)}
      >
        <ZohoStyleFilterPanel
          ref={zohoFilterPanelRef}
          entityType={entityTypeForFilters as 'deals' | 'calls' | 'activities' | 'leads'}
          userRole={profile?.role || 'agent'}
          userId={profile?.id || ''}
          organizationId={profile?.organization_id || undefined}
          onApplyFilters={handleApplyZohoFilters}
          onClearFilters={handleClearZohoFilters}
          activeFilterCount={activeZohoFiltersCount}
          isCollapsed={isFilterCollapsed && !isFilterHovered}
          onClose={() => setShowZohoFilters(false)}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className={`fas ${headerIconName} text-white text-xl`}></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                    {viewType === 'won' ? 'Won Deals Management' :
                      viewType === 'lost' ? 'Lost Deals Management' :
                        viewType === 'reopen' ? 'Reopen Deal Requests' :
                          'Deals Management'}
                  </h1>
                  <p className="text-neutral-600 text-lg">
                    {viewType === 'won' ? 'View and manage successfully closed deals' :
                      viewType === 'lost' ? 'View and analyze deals that were closed as lost' :
                        viewType === 'reopen' ? 'Review and action pending deal reopen requests with role-based visibility' :
                          'Track and manage your qualified deals'}
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-3">
                {/* Search Bar */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder={
                      viewType === 'won' ? 'Search won deals...' :
                        viewType === 'lost' ? 'Search lost deals...' :
                          viewType === 'reopen' ? 'Search reopen requests...' :
                            'Search deals...'
                    }
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                {/* Filter Toggle Button */}
                <div className="relative group">
                  <button
                    data-filter-toggle="true"
                    onClick={(e) => {
                      e.stopPropagation(); // Prevent event bubbling to avoid conflict with click-outside handler
                      setShowZohoFilters(!showZohoFilters);
                    }}
                    className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${showZohoFilters
                        ? 'bg-white text-primary border-2 border-primary shadow-md'
                        : 'bg-primary text-white border-2 border-primary hover:bg-primary-700 hover:shadow-lg'
                      } relative`}
                  >
                    <i className={`fas fa-filter mr-2 ${showZohoFilters ? 'text-primary' : 'text-white'}`} data-filter-toggle="true"></i>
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
                </div>
              </div>
            </div>
          </div>
          {/* End Header */}
        </div>

        <div className="mx-auto w-full max-w-7xl">
          {/* Deal Stage Cards - Only show for main deals view */}
          {viewType === 'all' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4 mb-6 grid-center ">
              {/* Total Deals */}
              <div
                onClick={() => handleStageCardClick('all')}
                className={`bg-white p-4 rounded-lg shadow-lg cursor-pointer hover:shadow-xl transition-all duration-200 flex-1 min-w-0 ${stageFilter === 'all'
                  ? 'border-2 border-primary bg-primary-50'
                  : 'border hover:border-primary'
                  }`}
              >
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mr-3 flex-shrink-0">
                    <i className="fas fa-handshake text-primary text-lg"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-neutral-600 truncate">Total Deals</p>
                    <p className="text-xl font-bold text-neutral-900">{totalDealsCount}</p>
                  </div>
                </div>
              </div>

              {/* Qualified */}
              <div
                onClick={() => handleStageCardClick('Qualified')}
                className={`bg-white p-4 rounded-lg shadow-lg cursor-pointer hover:shadow-xl transition-all duration-200 flex-1 min-w-0 ${stageFilter === 'Qualified'
                  ? 'border-2 border-primary bg-primary-50'
                  : 'border hover:border-primary'
                  }`}
              >
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-success-light rounded-lg flex items-center justify-center mr-3 flex-shrink-0">
                    <i className="fas fa-check-circle text-success text-lg"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-neutral-600 truncate">Qualified</p>
                    <p className="text-xl font-bold text-neutral-900">{qualifiedCount}</p>
                  </div>
                </div>
              </div>

              {/* Site Visit */}
              <div
                onClick={() => handleStageCardClick('Site Visit')}
                className={`bg-white p-4 rounded-lg shadow-lg cursor-pointer hover:shadow-xl transition-all duration-200 flex-1 min-w-0 ${stageFilter === 'Site Visit'
                  ? 'border-2 border-primary bg-primary-50'
                  : 'border hover:border-primary'
                  }`}
              >
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-info-light rounded-lg flex items-center justify-center mr-3 flex-shrink-0">
                    <i className="fas fa-map-marker-alt text-info text-lg"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-neutral-600 truncate">Site Visits</p>
                    <p className="text-xl font-bold text-neutral-900">{siteVisitCount}</p>
                  </div>
                </div>
              </div>



              {/* Quotation */}
              <div
                onClick={() => handleStageCardClick('Quotation')}
                className={`bg-white p-4 rounded-lg shadow-lg cursor-pointer hover:shadow-xl transition-all duration-200 flex-1 min-w-0 ${stageFilter === 'Quotation'
                  ? 'border-2 border-primary bg-primary-50'
                  : 'border hover:border-primary'
                  }`}
              >
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-warning-light rounded-lg flex items-center justify-center mr-3 flex-shrink-0">
                    <i className="fas fa-file-invoice text-warning text-lg"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-neutral-600 truncate">Quotation</p>
                    <p className="text-xl font-bold text-neutral-900">{quotationCount}</p>
                  </div>
                </div>
              </div>

              {/* Negotiation */}
              <div
                onClick={() => handleStageCardClick('Negotiation')}
                className={`bg-white p-4 rounded-lg shadow-lg cursor-pointer hover:shadow-xl transition-all duration-200 flex-1 min-w-0 ${stageFilter === 'Negotiation'
                  ? 'border-2 border-primary bg-primary-50'
                  : 'border hover:border-primary'
                  }`}
              >
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-success-light rounded-lg flex items-center justify-center mr-3 flex-shrink-0">
                    <i className="fas fa-handshake text-success text-lg"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-neutral-600 truncate">Negotiation</p>
                    <p className="text-xl font-bold text-neutral-900">{negotiationCount}</p>
                  </div>
                </div>
              </div>

              {/* Other Deals */}
              <div
                onClick={() => handleStageCardClick('Other')}
                className={`bg-white p-4 rounded-lg shadow-lg cursor-pointer hover:shadow-xl transition-all duration-200 flex-1 min-w-0 ${stageFilter === 'Other'
                  ? 'border-2 border-primary bg-primary-50'
                  : 'border hover:border-primary'
                  }`}
              >
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-neutral-50 rounded-lg flex items-center justify-center mr-3 flex-shrink-0">
                    <i className="fas fa-ellipsis-h text-neutral-600 text-lg"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-neutral-600 truncate">Other Deals</p>
                    <p className="text-xl font-bold text-neutral-900">{otherDealsCount}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Deal Source Statistics - Only show for main deals view */}
          {viewType === 'all' && (
            <div className="mb-8">
              <DealSourceStats
                organizationId={
                  profile?.role === 'organization'
                    ? profile?.id
                    : profile?.role === 'manager' || profile?.role === 'agent'
                      ? profile?.organization_id || undefined
                      : undefined
                }
                agentId={profile?.role === 'agent' ? profile?.id : undefined}
                userRole={profile?.role}
                onCardClick={handleCardClick}
                activeFilter={dealSourceFilter === 'all' ? undefined : dealSourceFilter}
              />
            </div>
          )}

          {/* Results Summary */}
          {(searchTerm || stageFilter !== 'all' || dealSourceFilter !== 'all' || activeZohoFiltersCount > 0 || (Boolean(stageFilterValue) && viewType !== 'won' && viewType !== 'lost') || (filteredRows.length !== rows.length)) && (
            <div className="bg-primary-50 border-l-4 border-primary shadow-md rounded-lg p-4 mb-6 animate-in fade-in-0 slide-in-from-top-2 duration-300">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center mb-2">
                    <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center mr-3">
                      <i className="fas fa-filter text-white text-sm"></i>
                    </div>
                    <div className="flex-1">
                      <span className="text-primary font-semibold text-sm block">
                        Filters Active{activeFilterNames.length > 0 && `: ${activeFilterNames.join(', ')}`}
                      </span>
                      <span className="text-primary font-medium text-sm">
                        Showing {filteredRows.length} of {rows.length} {viewType === 'reopen' ? 'requests' : 'deals'} (30 Days)
                      </span>
                    </div>
                  </div>

                  {/* Detailed Filter Information */}
                  {activeFilterDetails.length > 0 && (
                    <div className="ml-11 mt-2 space-y-2">
                      {activeFilterDetails.map((filter, index) => (
                        <div key={index} className="bg-white/60 rounded-md p-2 border border-primary/20">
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
                    onClick={handleClearAllFilters}
                    className="text-sm text-error hover:text-error-dark font-semibold transition-colors duration-200 cursor-pointer bg-error-light px-3 py-1.5 rounded-md hover:bg-error/10"
                  >
                    <i className="fas fa-times mr-1"></i>
                    Clear Filters
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Table Container with Loading Overlay */}

          {/* Duplicate Bulk Action Bar (show near table as well) */}
          {selectedDeals.size > 0 && (profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
            <div className="mb-6">
              <div
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl px-6 py-4 bg-gradient-to-r from-[#4f7cc4] to-[#3b6fc1] shadow-lg border border-[#3a67b1]"
              >
                {/* Left: Selected Info */}
                <div className="flex items-center gap-3 text-white">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center">
                    <i className="fas fa-check-square text-white"></i>
                  </div>
                  <span className="font-semibold text-sm sm:text-base">
                    {selectedDeals.size} lead{selectedDeals.size !== 1 ? 's' : ''} selected
                  </span>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center gap-3 flex-wrap justify-end">
                  {/* Clear Selection */}
                  <button
                    onClick={() => {
                      setSelectedDeals(new Set())
                      setIsSelectionMode(false)
                    }}
                    className="inline-flex items-center gap-2 bg-yellow-400 hover:bg-yellow-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-all duration-200 shadow-sm hover:shadow-md"
                  >
                    <i className="fas fa-undo-alt text-xs"></i>
                    Clear Selection
                  </button>

                  {/* Delete Selected */}
                  {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                    <button
                      onClick={handleBulkDelete}
                      className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-all duration-200 shadow-sm hover:shadow-md">
                      <i className="fas fa-trash-alt text-sm"></i>
                      Delete Selected
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="mb-8">
            <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
              {loading ? (
                <div className="p-12 text-center">
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
                    <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
                  </div>
                  <p className="text-neutral-600 text-lg">
                    {viewType === 'won' ? 'Loading won deals...' :
                      viewType === 'lost' ? 'Loading lost deals...' :
                        viewType === 'reopen' ? 'Loading reopen requests...' :
                          'Loading deals...'}
                  </p>
                </div>
              ) : error ? (
                <div className="p-6 bg-error-light border border-error-light rounded-lg m-6">
                  <div className="flex items-center">
                    <i className="fas fa-exclamation-triangle text-error mr-3"></i>
                    <div>
                      <h3 className="text-error-dark font-semibold">
                        {viewType === 'won' ? 'Error Loading Won Deals' :
                          viewType === 'lost' ? 'Error Loading Lost Deals' :
                            viewType === 'reopen' ? 'Error Loading Reopen Requests' :
                              'Error Loading Deals'}
                      </h3>
                      <p className="text-error">{error}</p>
                    </div>
                  </div>
                </div>
              ) : totalItems === 0 ? (
                <div className="p-12 text-center">
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-neutral-100 rounded-full mb-4">
                    <i className={`fas text-neutral-400 text-2xl ${viewType === 'won' ? 'fa-check-circle' :
                      viewType === 'lost' ? 'fa-times-circle' :
                        viewType === 'reopen' ? 'fa-undo' :
                          'fa-handshake'
                      }`}></i>
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-900 mb-2">
                    {viewType === 'won' ? 'No won deals found' :
                      viewType === 'lost' ? 'No lost deals found' :
                        viewType === 'reopen' ? 'No reopen requests found' :
                          'No deals found'}
                  </h3>
                  <p className="text-neutral-600 mb-4">
                    {viewType === 'won' ? 'There are no deals with Closed Won status yet.' :
                      viewType === 'lost' ? 'There are no deals with Closed Lost status yet.' :
                        viewType === 'reopen' ? 'There are no pending reopen requests at the moment.' :
                          'Get started by converting qualified leads to deals.'}
                  </p>
                  <button
                    onClick={handleEmptyStateNavigation}
                    className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-arrow-left mr-2"></i>
                    Go Back
                  </button>
                </div>
              ) : (
                <div>
                  {/* Items per page selector */}
                  <div className="px-6 bg-neutral-50 flex justify-between items-center">
                    <span className="text-sm font-medium text-neutral-600">
                      {totalItems === 0 ? (
                        'Showing 0 of 0 items'
                      ) : (
                        `Showing ${startIndex + 1}-${Math.min(endIndex, totalItems)} of ${totalItems} items`
                      )}
                    </span>
                    <div className="flex items-center space-x-2 bg-primary/5 px-4 py-2 rounded-lg">
                      {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                        <div className="relative flex items-center mr-3">
                          <div className="relative">
                            <button
                              onClick={() => {
                                if (isSelectionMode) {
                                  setIsSelectionMode(false);
                                  setSelectedDeals(new Set());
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

                              {selectedDeals.size > 0 && (
                                <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isSelectionMode ? 'bg-white text-primary' : 'bg-primary text-white'}`}>
                                  {selectedDeals.size}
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
                                      handleSelectAllDeals(); // This will select all on current page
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
                      <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                        <i className="fas fa-list-ul text-primary"></i>
                        Show:
                      </label>
                      <select
                        value={itemsPerPage}
                        onChange={(e) => {
                          const nextValue = Number(e.target.value)
                          setItemsPerPage(nextValue)
                          const nextSearchParams = withItemsPerPageInSearchParams(searchParams, nextValue)
                          if (nextSearchParams.toString() !== searchParams.toString()) {
                            setSearchParams(nextSearchParams, { replace: true })
                          }
                          setCurrentPage(1)
                        }}
                        className="px-4 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer"
                      >
                        <option value={10}>10 items</option>
                        <option value={20}>20 items</option>
                        <option value={50}>50 items</option>
                        <option value={100}>100 items</option>
                      </select>
                    </div>
                  </div>
                  <div className="overflow-x-auto mt-2">
                    <table className="min-w-full divide-y divide-neutral-200">
                      <thead className="bg-neutral-50 border-t border-neutral-200">
                        {viewType === 'reopen' ? (
                          <tr>
                            {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                              <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider w-16">
                                {/* Checkbox - Show when selection mode is active */}
                                {isSelectionMode && (
                                  <input
                                    type="checkbox"
                                    className="rounded border-neutral-300 text-primary focus:ring-primary h-4 w-4 mt-2"
                                    checked={paginatedRows.length > 0 && paginatedRows.every(row => selectedDeals.has(row.id))}
                                    onChange={handleSelectAllDeals}
                                    title="Select/Deselect all on this page"
                                  />
                                )}
                              </th>
                            )}
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-user mr-2"></i>
                              Deal Name
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-flag mr-2"></i>
                              Requested Stage
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-user-check mr-2"></i>
                              Requested By
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-comment-dots mr-2"></i>
                              Reason
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-clock mr-2"></i>
                              Requested On
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                              <i className="fas fa-user-tie mr-2"></i>
                              Assigned To
                            </th>
                          </tr>
                        ) : (
                          <tr>
                            {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && (
                              <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider w-16">
                                {/* Checkbox - Show when selection mode is active */}
                                {isSelectionMode && (
                                  <input
                                    type="checkbox"
                                    className="rounded border-neutral-300 text-primary focus:ring-primary h-4 w-4 mt-2"
                                    checked={paginatedRows.length > 0 && paginatedRows.every(row => selectedDeals.has(row.id))}
                                    onChange={handleSelectAllDeals}
                                    title="Select/Deselect all on this page"
                                  />
                                )}
                              </th>
                            )}
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-user mr-2"></i>
                              Deal Name
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-envelope mr-2"></i>
                              Email
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-phone mr-2"></i>
                              Phone
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-bullhorn mr-2"></i>
                              Source
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-sitemap mr-2"></i>
                              Subsource
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-chart-line mr-2"></i>
                              Stage
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-indian-rupee-sign mr-2"></i>
                              Deal Value
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-user-tie mr-2"></i>
                              Assigned To
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 whitespace-nowrap uppercase tracking-wider">
                              <i className="fas fa-calendar mr-2"></i>
                              Created
                            </th>
                          </tr>
                        )}
                      </thead>
                      <tbody className="bg-white divide-y divide-neutral-200">
                        {paginatedRows.map((row) => {
                          if (viewType === 'reopen') {
                            const trimmedReason = row.reopenRequest?.reason?.trim() ?? ''
                            const hasReason = trimmedReason.length > 0
                            const reasonText = hasReason ? trimmedReason : 'No reason provided'
                            const truncatedReason = truncateReasonText(reasonText)

                            return (
                              <tr
                                key={`${row.id}-reopen`}
                                className="hover:bg-neutral-50 transition-all duration-200 cursor-pointer"
                                onClick={() => handleRowClick(row.id)}
                              >
                                {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && isSelectionMode && (
                                <td className="px-3 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    className="rounded border-neutral-300 text-primary focus:ring-primary h-4 w-4"
                                    checked={selectedDeals.has(row.id)}
                                    onChange={() => handleSelectDeal(row.id)}
                                  />
                                </td>
                                )}
                                {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && !isSelectionMode && (
                                  <td className="px-3 py-4 whitespace-nowrap"></td>
                                )}
                                <td className="px-6 py-4 align-top">
                                  <div className="flex items-start">
                                    <div className="w-10 h-10 rounded-full flex items-center justify-center mr-3 bg-warning/10">
                                      <i className="fas fa-undo text-warning"></i>
                                    </div>
                                    <div>
                                      <div className="text-sm font-semibold text-neutral-900">
                                        {row.full_name || `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() || 'Unknown'}
                                      </div>
                                      <div className="text-xs text-neutral-500 mt-1">
                                        {row.email || row.phone || row.mobile || 'No contact details'}
                                      </div>
                                      <div className="mt-2 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border border-warning text-warning-dark bg-warning-light/40">
                                        <i className="fas fa-clock mr-1"></i>
                                        Pending Approval
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap align-top">
                                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStageColor(row.reopenRequest?.requestedStage || null)}`}>
                                    {row.reopenRequest?.requestedStage || 'Qualified'}
                                  </span>
                                  <div className="text-xs text-neutral-500 mt-2">
                                    Current: {row.deal_stage || 'Unknown'}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap align-top text-sm text-neutral-900">
                                  <div className="font-semibold text-neutral-900">{row.reopenRequest?.requestedBy || 'Unknown'}</div>
                                  <div className="text-xs text-neutral-500 capitalize">{row.reopenRequest?.requestedByRole || 'agent'}</div>
                                </td>
                                <td className="px-6 py-4 align-top text-sm text-neutral-900">
                                  <Tooltip
                                    content={reasonText}
                                    className="block max-w-sm break-words"
                                    maxLength={MAX_REASON_PREVIEW_LENGTH}
                                  >
                                    <p className="text-sm text-neutral-900 leading-relaxed break-words">
                                      {truncatedReason}
                                    </p>
                                  </Tooltip>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap align-top text-sm text-neutral-900">
                                  {row.reopenRequest?.requestedAt ? formatDate(row.reopenRequest.requestedAt) : '-'}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap align-top text-sm text-neutral-900">
                                  {row.assigned_user?.name || 'Unassigned'}
                                </td>
                              </tr>
                            )
                          }

                          return (
                            <tr
                              key={row.id}
                              className="hover:bg-neutral-50 transition-all duration-200 cursor-pointer"
                              onClick={() => handleRowClick(row.id)}
                            >
                              {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && isSelectionMode && (
                                <td className="px-3 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    className="rounded border-neutral-300 text-primary focus:ring-primary h-4 w-4"
                                    checked={selectedDeals.has(row.id)}
                                    onChange={() => handleSelectDeal(row.id)}
                                  />
                                </td>
                              )}
                              {(profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'manager') && !isSelectionMode && (
                                <td className="px-3 py-4 whitespace-nowrap"></td>
                              )}
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center">
                                  <div className={`w-10 h-10 rounded-full flex items-center justify-center mr-3 ${viewType === 'won' ? 'bg-success/10' :
                                    viewType === 'lost' ? 'bg-error/10' :
                                      'bg-primary/10'
                                    }`}>
                                    <i className={`fas ${viewType === 'won' ? 'fa-check-circle text-success' :
                                      viewType === 'lost' ? 'fa-times-circle text-error' :
                                        'fa-handshake text-primary'
                                      }`}></i>
                                  </div>
                                  <div>
                                    <div className="text-sm font-semibold text-neutral-900 w-xs truncate">
                                      {row.full_name || `${row.first_name} ${row.last_name}` || 'Unknown'}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                {row.email || '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                {row.phone || '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                {row.lead_source || (row.ad_platform === 'website' ? 'Website' : '-')}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                {row.subsource || '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStageColor(row.deal_stage)}`}>
                                  {row.deal_stage || 'Qualified'}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                {row.deal_value ? (
                                  <span className="font-semibold text-success flex items-center">
                                    <i className="fas fa-indian-rupee-sign text-success mr-1"></i>
                                    {Number(row.deal_value).toLocaleString('en-IN', {
                                      minimumFractionDigits: 0,
                                      maximumFractionDigits: 2,
                                      useGrouping: true
                                    })}
                                  </span>
                                ) : (
                                  <span className="text-neutral-400">-</span>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                {row.assigned_user?.name || '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                                {formatDate(row.created_at)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Controls */}
                  {totalItems > 0 && (
                    <div className="px-6 py-4 bg-white">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => setCurrentPage(1)}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <i className="fas fa-angle-double-left mr-1"></i>
                            First
                          </button>
                          <button
                            onClick={() => setCurrentPage(Math.max(currentPage - 1, 1))}
                            disabled={currentPage === 1}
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
                            onClick={() => setCurrentPage(Math.min(currentPage + 1, totalPages))}
                            disabled={currentPage === totalPages}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Next
                            <i className="fas fa-angle-right ml-1"></i>
                          </button>
                          <button
                            onClick={() => setCurrentPage(totalPages)}
                            disabled={currentPage === totalPages}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Last
                            <i className="fas fa-angle-double-right ml-1"></i>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* End Main Content */}
      {/* Field Selection Modal */}
      <FieldSelectionModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handlePerformExport}
        availableFields={DEAL_EXPORT_FIELDS}
        title="Export Deals"
      />
      <TaskWidget user={profile ?? null} />
    </div>
  )
}
