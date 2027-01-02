import React, { useState, useEffect, useRef, forwardRef, useImperativeHandle, useCallback, useMemo } from 'react'
import type { OrganizationPermission } from '@shared/types/user'
import { supabase } from '@core/supabase/client'
import { NumberInput } from '@shared/components/NumberInput'
import { formatDate } from '@shared/utils/dateFormat'
import { UI_TERMINOLOGY } from '@shared/constants/terminology'
import { useProfile } from '@shared/hooks/useProfile'
import { API_BASE_URL, getAuthHeaders, readStoredSessionRaw } from '@core/http/api'
import { getVisibleTeamIds, hasTeamVisibility } from '@shared/utils/teamVisibility'
import type { PageAgentOption } from '@shared/utils/pageAgentOptions'
import { DEFAULT_STAGES, stageLabel, type DealStage } from '@shared/utils/dealStages'
export type { PageAgentOption }

export interface FieldFilter {
  id: string
  field: string
  label: string
  type: 'text' | 'select' | 'multiselect' | 'date' | 'daterange' | 'number'
  operator: 'include' | 'exclude'
  value: string | string[] | number | { from?: string; to?: string } | null
  options?: string[]
  active: boolean
  displayValues?: string[]
  disableOperatorToggle?: boolean
}

export interface ZohoFilterData {
  fieldFilters: FieldFilter[]
}

export interface ZohoStyleFilterPanelHandle {
  syncDealStageFilter: (stage: string) => void
  syncLeadSourceFilter: (source: string) => void
  syncInventoryStatusFilter: (status: string) => void
  clearFilters: () => void
}

/** Same width as the filter sheet in index.css. */
const PHONE = '(max-width: 767px)'

interface ZohoStyleFilterPanelProps {
  entityType:
  | 'leads'
  | 'calls'
  | 'calls-all'
  | 'calls-missed'
  | 'calls-completed'
  | 'calls-tata-tele'
  | 'calls-caller-desk'
  | 'calls-ivrwale'
  | 'activities'
  | 'activities-closed'
  | 'deals'
  | 'deals-won'
  | 'deals-lost'
  | 'deals-reopen'
  | 'inventory'
  | 'attendance'
  | 'documents'
  | 'employees'
  | 'teams'
  | 'job_applications'
  | 'recruitment'
  | 'leaves'
  | 'google_ads_campaigns'
  | 'google_ads_ad_groups'
  | 'google_ads_keywords'
  | 'google_ads_ads'
  | 'google_ads_search_terms'
  | 'google_ads_bidding_strategies'
  | 'google_ads_audiences'
  userRole: string
  userId: string
  organizationId?: string
  projectId?: string
  onApplyFilters: (filters: ZohoFilterData, isAutoApply?: boolean) => void
  onClearFilters: () => void
  activeFilterCount?: number
  isCollapsed?: boolean
  onClose?: () => void
  inventoryScope?: 'grid' | 'list'
  onInventoryScopeChange?: (scope: 'grid' | 'list') => void
  hiddenFilterIds?: string[]
  disablePersistence?: boolean
  userPermissions?: OrganizationPermission[]
  /** When set, Agent / assigned_to filter options are limited to agents on the current page. */
  pageAgentOptions?: PageAgentOption[]
  /** The stages of the company, for the deal stage filter. */
  dealStages?: DealStage[]
}

const ZohoStyleFilterPanel = forwardRef<ZohoStyleFilterPanelHandle, ZohoStyleFilterPanelProps>(({
  entityType,
  userRole,
  userId,
  organizationId,
  projectId,
  onApplyFilters,
  onClearFilters,
  activeFilterCount: _activeFilterCount = 0,
  isCollapsed = false,
  onClose,
  inventoryScope = 'grid',
  onInventoryScopeChange,
  hiddenFilterIds,
  disablePersistence = false,
  userPermissions,
  dealStages = DEFAULT_STAGES,
  pageAgentOptions,
}, ref) => {
  const { data: profile } = useProfile()
  const visibleTeamIds = getVisibleTeamIds(profile)
  const userHasTeamVisibility = hasTeamVisibility(profile)
  const [searchTerm, setSearchTerm] = useState('')
  const [organizations, setOrganizations] = useState<Array<{ id: string, name: string }>>([])
  const [agents, setAgents] = useState<Array<{ id: string, name: string, manager_id: string, manager_name: string }>>([])
  const [managers, setManagers] = useState<Array<{ id: string, name: string }>>([])
  const [pageAgentManagerMap, setPageAgentManagerMap] = useState<Map<string, { manager_id: string; manager_name: string }>>(new Map())
  const usePageAgentOptions = pageAgentOptions !== undefined
  const agentFilterOptions = useMemo(() => {
    if (usePageAgentOptions) {
      return pageAgentOptions.map((agent) => {
        const resolvedManager =
          pageAgentManagerMap.get(agent.id) ??
          (agent.manager_id
            ? {
                manager_id: agent.manager_id,
                manager_name:
                  agent.manager_name ||
                  managers.find((manager) => manager.id === agent.manager_id)?.name ||
                  '',
              }
            : null) ??
          (() => {
            const fullAgent = agents.find((entry) => entry.id === agent.id)
            if (!fullAgent?.manager_id) return null
            return {
              manager_id: fullAgent.manager_id,
              manager_name:
                fullAgent.manager_name ||
                managers.find((manager) => manager.id === fullAgent.manager_id)?.name ||
                '',
            }
          })()

        return {
          id: agent.id,
          name: agent.name,
          manager_id: resolvedManager?.manager_id || '',
          manager_name: resolvedManager?.manager_name || '',
        }
      })
    }
    return agents
  }, [usePageAgentOptions, pageAgentOptions, pageAgentManagerMap, agents, managers])
  const agentFilterOptionNames = useMemo(
    () => agentFilterOptions.map((agent) => agent.name),
    [agentFilterOptions]
  )
  const managerFilterOptions = useMemo(() => {
    if (!usePageAgentOptions) {
      return managers
    }

    const byId = new Map<string, { id: string; name: string }>()
    for (const agent of agentFilterOptions) {
      if (!agent.manager_id) continue
      const name =
        agent.manager_name ||
        managers.find((manager) => manager.id === agent.manager_id)?.name ||
        ''
      if (name) {
        byId.set(agent.manager_id, { id: agent.manager_id, name })
      }
    }
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [usePageAgentOptions, agentFilterOptions, managers])
  const managerFilterOptionNames = useMemo(
    () => managerFilterOptions.map((manager) => manager.name),
    [managerFilterOptions]
  )
  const [statusOptions, setStatusOptions] = useState<string[]>([])
  const [subsources, setSubsources] = useState<string[]>([])
  const [formNames, setFormNames] = useState<string[]>([])
  const [websiteSources, setWebsiteSources] = useState<string[]>([])
  const [projectBlocks, setProjectBlocks] = useState<Array<{ id: string, name: string }>>([])
  const [plotSizes, setPlotSizes] = useState<string[]>([])
  const [soldByOptions, setSoldByOptions] = useState<string[]>([])
  const [soldToOptions, setSoldToOptions] = useState<string[]>([])
  const [holdByOptions, setHoldByOptions] = useState<string[]>([])
  const [selectedBlocks, setSelectedBlocks] = useState<string[]>([])
  const [blockScopeMode, setBlockScopeMode] = useState<'all' | 'specific'>(inventoryScope === 'list' ? 'all' : 'specific')
  const [multiSelectSearchTerms, setMultiSelectSearchTerms] = useState<Record<string, string>>({})
  const [departments, setDepartments] = useState<string[]>([])
  const [leaveTypesData, setLeaveTypesData] = useState<Array<{ id: string, name: string }>>([])
  const sidebarRef = useRef<HTMLDivElement>(null)
  const hasInitializedFilters = useRef<string | null>(null)

  const filterStorageKey = projectId
    ? `filters-${entityType}-${projectId}`
    : `filters-${entityType}`
  const blockScopeStorageKey = `${filterStorageKey}-inventory-scope`

  const persistSelectedBlocks = useCallback((blocks: string[]) => {
    try {
      if (blocks.length > 0) {
        localStorage.setItem(`${filterStorageKey}-inventory-blocks`, JSON.stringify(blocks))
      } else {
        localStorage.removeItem(`${filterStorageKey}-inventory-blocks`)
      }
    } catch (error) {
      console.error('Failed to save block selections:', error)
    }
  }, [filterStorageKey])

  const resetSelectedBlocks = useCallback(() => {
    setSelectedBlocks(prev => prev.length === 0 ? prev : [])
    try {
      localStorage.removeItem(`${filterStorageKey}-inventory-blocks`)
    } catch (error) {
      console.error('Failed to clear block selections:', error)
    }
  }, [filterStorageKey])

  // Normalize entity type for filter logic (variant types use same filters as their base types)
  const normalizedEntityType: ZohoStyleFilterPanelProps['entityType'] =
    entityType === 'deals-won' || entityType === 'deals-lost' || entityType === 'deals-reopen'
      ? 'deals'
      : entityType === 'activities-closed'
        ? 'activities'
        : entityType === 'calls-all' || entityType === 'calls-missed' || entityType === 'calls-completed' || entityType === 'calls-tata-tele' || entityType === 'calls-caller-desk' || entityType === 'calls-ivrwale'
          ? 'calls'
          : entityType
  const isTeamsEntity = normalizedEntityType === 'teams'

  // Determine module-specific agent filter permission based on entity type
  // This permission is ONLY relevant for the 'other' role — it restricts agent lists
  // to those with is_available_for_callerdesk=true. All other roles (admin, organization,
  // manager, hr, agent) see the full agent list regardless of permissions.
  const hasAgentFilterPermission = (() => {
    if (userRole !== 'other') return false
    if (!userPermissions) return false
    // Map normalizedEntityType to the corresponding module-specific permission
    if (normalizedEntityType === 'leads') return userPermissions.includes('access_agent_filter_leads')
    if (normalizedEntityType === 'deals') return userPermissions.includes('access_agent_filter_deals')
    if (normalizedEntityType === 'calls') return userPermissions.includes('access_agent_filter_calls')
    if (normalizedEntityType === 'employees' || normalizedEntityType === 'activities') return userPermissions.includes('access_agent_filter_tasks')
    // Fallback to the generic permission for any other entity types
    return userPermissions.includes('access_agent_filter')
  })()
  const hiddenFilterIdSet = hiddenFilterIds && hiddenFilterIds.length > 0 ? new Set(hiddenFilterIds) : null


  // Function to merge saved filters with new filter structure
  const mergeSavedFilters = useCallback((newFilters: FieldFilter[]): FieldFilter[] => {
    if (disablePersistence) return newFilters
    const savedFilters = localStorage.getItem(filterStorageKey)
    if (!savedFilters) return newFilters

    try {
      const parsed = JSON.parse(savedFilters)
      if (!parsed.fieldFilters) return newFilters

      // Map saved filters by ID
      const savedFiltersMap = new Map<string, FieldFilter>(
        parsed.fieldFilters.map((f: FieldFilter) => [f.id, f])
      )

      // Merge saved values into new filter structure
      return newFilters.map(newFilter => {
        const savedFilter = savedFiltersMap.get(newFilter.id)
        if (savedFilter) {
          // Preserve saved values, but update options if they exist
          return {
            ...newFilter,
            active: savedFilter.active,
            value: savedFilter.value,
            operator: newFilter.disableOperatorToggle
              ? newFilter.operator
              : (savedFilter.operator || newFilter.operator),
            // Update options if they're different (for dynamic options like agents, organizations)
            options: newFilter.options && newFilter.options.length > 0
              ? newFilter.options
              : savedFilter.options || newFilter.options
          }
        }
        return newFilter
      })
    } catch (error) {
      console.error('Failed to load saved filters:', error)
      return newFilters
    }
  }, [filterStorageKey, disablePersistence])

  // Load saved filters on mount

  useEffect(() => {
    if (normalizedEntityType !== 'inventory') {
      resetSelectedBlocks()
      setBlockScopeMode(prev => (prev === 'specific' ? prev : 'specific'))
      return
    }

    try {
      const saved = localStorage.getItem(`${filterStorageKey}-inventory-blocks`)
      if (saved) {
        const parsed = JSON.parse(saved)
        setSelectedBlocks(Array.isArray(parsed) ? parsed : [])
      } else {
        setSelectedBlocks([])
      }
    } catch (error) {
      console.error('Failed to load block selections:', error)
      setSelectedBlocks([])
    }

    try {
      const savedScope = localStorage.getItem(blockScopeStorageKey)
      if (savedScope === 'all' || savedScope === 'specific') {
        setBlockScopeMode(prev => (prev === savedScope ? prev : savedScope))
      } else {
        const nextScope = inventoryScope === 'list' ? 'all' : 'specific'
        setBlockScopeMode(prev => (prev === nextScope ? prev : nextScope))
        localStorage.setItem(blockScopeStorageKey, nextScope)
      }
    } catch (error) {
      console.error('Failed to load block scope:', error)
      const fallbackScope = inventoryScope === 'list' ? 'all' : 'specific'
      setBlockScopeMode(prev => (prev === fallbackScope ? prev : fallbackScope))
    }
  }, [filterStorageKey, normalizedEntityType, blockScopeStorageKey, resetSelectedBlocks, inventoryScope])

  useEffect(() => {
    if (normalizedEntityType !== 'inventory') {
      return
    }
    const nextScope = inventoryScope === 'list' ? 'all' : 'specific'
    if (blockScopeMode === nextScope) {
      return
    }
    setBlockScopeMode(nextScope)
    try {
      localStorage.setItem(blockScopeStorageKey, nextScope)
    } catch (error) {
      console.error('Failed to persist block scope:', error)
    }
  }, [inventoryScope, normalizedEntityType, blockScopeStorageKey, blockScopeMode])

  // Fetch organization lead statuses
  useEffect(() => {
    const fetchStatusOptions = async () => {
      // Determine which organization ID to use
      let effectiveOrgId = organizationId

      // If no organizationId is provided but user is an organization/manager/agent, 
      // we might need to fetch it from their profile if not passed in props
      if (!effectiveOrgId && userRole !== 'administrator') {
        const savedSession = readStoredSessionRaw()
        if (savedSession) {
          try {
            const parsed = JSON.parse(savedSession)
            if (parsed.organization_id) {
              effectiveOrgId = parsed.organization_id
            }
          } catch (e) {
            console.error('Error parsing session for status options:', e)
          }
        }
      }

      if (effectiveOrgId && (normalizedEntityType === 'leads' || normalizedEntityType === 'deals')) {
        try {
          const { data, error } = await supabase
            .from('users')
            .select('lead_statuses')
            .eq('id', effectiveOrgId)
            .single()

          if (!error && data?.lead_statuses && Array.isArray(data.lead_statuses)) {
            // Include default statuses + custom organization statuses
            const defaults = ['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead', 'Dealer', 'Associate Disposition']
            const allStatuses = [...new Set([...defaults, ...data.lead_statuses])]
            setStatusOptions(allStatuses)
          } else {
            // Fallback to defaults
            setStatusOptions(['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead', 'Dealer', 'Associate Disposition'])
          }
        } catch (error) {
          console.error('Error fetching status options:', error)
          setStatusOptions(['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead', 'Dealer', 'Associate Disposition'])
        }
      } else {
        // Default statuses for admin or other entities
        setStatusOptions(['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead', 'Dealer', 'Associate Disposition'])
      }
    }

    fetchStatusOptions()
  }, [organizationId, userRole, normalizedEntityType])

  // Fetch organizations for admin users in leads, deals, and activities pages
  useEffect(() => {
    if (userRole === 'administrator' && (normalizedEntityType === 'leads' || normalizedEntityType === 'deals' || normalizedEntityType === 'activities')) {
      const fetchOrganizations = async () => {
        try {
          const { data, error } = await supabase
            .from('users')
            .select('id, name')
            .eq('role', 'organization')
            .order('name')

          if (!error && data) {
            setOrganizations(data)
          }
        } catch (error) {
          console.error('Error fetching organizations:', error)
        }
      }
      fetchOrganizations()
    }
  }, [userRole, entityType, normalizedEntityType])

  // Fetch agents and managers for organization users in leads, deals, and activities pages
  useEffect(() => {
    if ((userRole === 'organization' || (userRole === 'other' && hasAgentFilterPermission)) && (normalizedEntityType === 'leads' || normalizedEntityType === 'deals' || normalizedEntityType === 'activities') && organizationId) {
      const fetchAgentsAndManagers = async () => {
        try {
          // Fetch managers for this organization
          const { data: managersData, error: managersError } = await supabase
            .from('users')
            .select('id, name')
            .eq('role', 'manager')
            .eq('organization_id', organizationId)
            .order('name')

          if (!managersError && managersData) {
            setManagers(managersData)
          }

          // Fetch ALL agents for the organization
          let agentQuery = supabase
            .from('users')
            .select('id, name, parent_id')
            .eq('role', 'agent')
            .eq('organization_id', organizationId)
            .order('name')

          if (hasAgentFilterPermission) {
            agentQuery = agentQuery.contains('preferences', { is_available_for_callerdesk: true })
          }

          const { data: agentsData, error: agentsError } = await agentQuery

          if (!agentsError && agentsData) {
            // Map agents with manager info
            const agentsWithManager = agentsData.map(agent => {
              const manager = managersData?.find(m => m.id === agent.parent_id)
              return {
                id: agent.id,
                name: agent.name,
                manager_id: agent.parent_id || '',
                manager_name: manager?.name || ''
              }
            })
            setAgents(agentsWithManager)
          }
        } catch (error) {
          console.error('Error fetching agents and managers:', error)
        }
      }
      fetchAgentsAndManagers()
    }
  }, [userRole, entityType, organizationId, normalizedEntityType, hasAgentFilterPermission])

  useEffect(() => {
    if (userRole === 'organization' && normalizedEntityType === 'teams' && organizationId) {
      const fetchManagers = async () => {
        try {
          const { data: managersData, error: managersError } = await supabase
            .from('users')
            .select('id, name')
            .eq('role', 'manager')
            .eq('organization_id', organizationId)
            .order('name')

          if (!managersError && managersData) {
            setManagers(managersData)
          } else if (managersError) {
            console.error('FilterSlidebar: Error fetching managers for teams:', managersError)
          }
        } catch (error) {
          console.error('FilterSlidebar: Error fetching managers for teams:', error)
        }
      }
      fetchManagers()
    }
  }, [userRole, organizationId, normalizedEntityType])

  // Fetch agents for users with team visibility on leads, deals, and activities pages
  useEffect(() => {
    if (userHasTeamVisibility && (normalizedEntityType === 'leads' || normalizedEntityType === 'deals' || normalizedEntityType === 'activities') && userId && visibleTeamIds.length > 0) {
      const fetchManagerAgents = async () => {
        try {
          let agentQuery = supabase
            .from('users')
            .select('id, name, parent_id')
            .in('id', visibleTeamIds)
            .order('name')

          if (hasAgentFilterPermission) {
            agentQuery = agentQuery.contains('preferences', { is_available_for_callerdesk: true })
          }

          const { data: agentsData, error: agentsError } = await agentQuery

          if (!agentsError && agentsData) {
            const managerAgents = agentsData.map(agent => ({
              id: agent.id,
              name: agent.name,
              manager_id: agent.parent_id || '',
              manager_name: ''
            }))
            setAgents(managerAgents)
          }
        } catch (error) {
          console.error('Error fetching team agents:', error)
        }
      }
      fetchManagerAgents()
    }
  }, [userHasTeamVisibility, entityType, userId, normalizedEntityType, hasAgentFilterPermission, visibleTeamIds])

  // Fetch employees for attendance, documents, and employees pages
  useEffect(() => {
    if ((normalizedEntityType === 'attendance' || normalizedEntityType === 'documents' || normalizedEntityType === 'employees' || normalizedEntityType === 'teams' || normalizedEntityType === 'leaves') && organizationId) {
      const fetchEmployees = async () => {
        try {
          if (normalizedEntityType === 'teams') {
            let query = supabase
              .from('users')
              .select('id, name')
              .eq('organization_id', organizationId)
              .eq('role', 'agent')
              .order('name')

            if (hasAgentFilterPermission) {
              query = query.contains('preferences', { is_available_for_callerdesk: true })
            }

            if (userHasTeamVisibility && visibleTeamIds.length > 0) {
              query = query.in('id', visibleTeamIds)
            }

            const { data, error } = await query

            if (!error && data) {
              const teamAgents = data.map(emp => ({
                id: emp.id,
                name: emp.name,
                manager_id: '',
                manager_name: ''
              }))
              setAgents(teamAgents)
            } else if (error) {
              console.error('FilterSlidebar: Error fetching agents for teams:', error)
            }
            return
          }

          let query = supabase
            .from('users')
            .select('id, name')
            .eq('organization_id', organizationId)
            .in('role', ['manager', 'agent', 'hr', 'other'])
            .order('name')

          if (hasAgentFilterPermission) {
            query = query.contains('preferences', { is_available_for_callerdesk: true })
          }

          if (userHasTeamVisibility && visibleTeamIds.length > 0) {
            query = query.in('id', visibleTeamIds)
          }
          // For HR role, only show employees assigned to them
          else if (userRole === 'hr') {
            query = query.eq('hr_manager_id', userId)
          }

          const { data, error } = await query

          if (!error && data) {
            const employees = data.map(emp => ({
              id: emp.id,
              name: emp.name,
              manager_id: '',
              manager_name: ''
            }))
            setAgents(employees)
          } else if (error) {
            console.error(`FilterSlidebar: Error fetching employees for ${normalizedEntityType}:`, error)
          }
        } catch (error) {
          console.error(`Error fetching ${normalizedEntityType} employees:`, error)
        }
      }
      fetchEmployees()
    }
  }, [entityType, organizationId, userRole, userId, normalizedEntityType, hasAgentFilterPermission, userHasTeamVisibility, visibleTeamIds])

  // Fetch agents for calls page - skip when parent supplies current-page agents
  useEffect(() => {
    if (normalizedEntityType === 'calls' && organizationId && !usePageAgentOptions) {
      const fetchCallsAgents = async () => {
        try {
          // Fetch all agents for this organization instead of scanning huge call_logs table
          let callsAgentQuery = supabase
            .from('users')
            .select('id, name')
            .eq('organization_id', organizationId)
            .eq('role', 'agent')
            .order('name');

          if (hasAgentFilterPermission) {
            callsAgentQuery = callsAgentQuery.contains('preferences', { is_available_for_callerdesk: true });
          }

          if (userHasTeamVisibility && visibleTeamIds.length > 0) {
            callsAgentQuery = callsAgentQuery.in('id', visibleTeamIds);
          }

          const { data, error } = await callsAgentQuery;

          if (!error && data) {
            const callsAgents = data.map(agent => ({
              id: agent.id,
              name: agent.name,
              manager_id: '',
              manager_name: ''
            }))
            setAgents(callsAgents)
          } else if (error) {
            console.error('FilterSlidebar: Error fetching agents from users:', error)
          }
        } catch (error) {
          console.error('Error fetching calls agents:', error)
        }
      }
      fetchCallsAgents()
    }
  }, [entityType, organizationId, normalizedEntityType, hasAgentFilterPermission, userHasTeamVisibility, visibleTeamIds, usePageAgentOptions])

  // Resolve supervisor links for current-page agents when manager_id is not provided
  useEffect(() => {
    if (!usePageAgentOptions || !pageAgentOptions?.length) {
      setPageAgentManagerMap(new Map())
      return
    }

    const missingManagerIds = pageAgentOptions
      .filter((agent) => !agent.manager_id)
      .map((agent) => agent.id)

    if (missingManagerIds.length === 0) {
      setPageAgentManagerMap(new Map())
      return
    }

    let cancelled = false

    const loadManagerLinks = async () => {
      try {
        const { data, error } = await supabase
          .from('users')
          .select('id, parent_id, parent:parent_id(name)')
          .in('id', missingManagerIds)

        if (cancelled || error || !data) {
          if (error) {
            console.error('FilterSlidebar: Error resolving page agent managers:', error)
          }
          return
        }

        const nextMap = new Map<string, { manager_id: string; manager_name: string }>()
        for (const row of data) {
          const parent = row.parent as { name?: string } | null
          if (row.parent_id && parent?.name) {
            nextMap.set(row.id, { manager_id: row.parent_id, manager_name: parent.name })
          }
        }
        setPageAgentManagerMap(nextMap)
      } catch (error) {
        console.error('FilterSlidebar: Error resolving page agent managers:', error)
      }
    }

    void loadManagerLinks()

    return () => {
      cancelled = true
    }
  }, [usePageAgentOptions, pageAgentOptions])

  // Fetch subsources for leads page
  useEffect(() => {
    if (normalizedEntityType === 'leads') {
      const fetchSubsources = async () => {
        try {
          const { data, error } = await supabase
            .from('leads')
            .select('subsource')
            .not('subsource', 'is', null)
            .not('subsource', 'eq', '')

          if (!error && data) {
            // Extract unique subsources and sort them
            const uniqueSubsources = Array.from(
              new Set(data.map(item => item.subsource).filter((value): value is string => typeof value === 'string' && value.trim().length > 0))
            ).sort()

            // Always include "Site Visit" as an option
            const allSubsources = Array.from(new Set([...uniqueSubsources, 'Site Visit'])).sort()
            setSubsources(allSubsources)
          } else {
            // If no data, still include "Site Visit" as an option
            setSubsources(['Site Visit'])
          }
        } catch (error) {
          console.error('Error fetching subsources:', error)
          // On error, still include "Site Visit"
          setSubsources(['Site Visit'])
        }
      }
      fetchSubsources()
    }
  }, [entityType, normalizedEntityType])

  // Fetch website-specific lead sources for leads page
  useEffect(() => {
    if (normalizedEntityType === 'leads') {
      const fetchWebsiteSources = async () => {
        try {
          let query = supabase
            .from('leads')
            .select('lead_source, ad_platform')
            .not('lead_source', 'is', null)
            .not('lead_source', 'eq', '')

          query = query.or('ad_platform.eq.website,lead_source.ilike.%website%')

          const { data, error } = await query

          if (!error && data) {
            const rawSources = data
              .map(item => item.lead_source)
              .filter((value): value is string => Boolean(value && value.trim()))

            const websiteSourceMap = new Map<string, string>()

            const normalizeWebsiteKey = (name: string) =>
              name.toLowerCase().replace(/\s+website\b/i, '').trim()

            rawSources.forEach(source => {
              const trimmed = source.trim()
              const key = normalizeWebsiteKey(trimmed)
              const existing = websiteSourceMap.get(key)

              if (!existing) {
                websiteSourceMap.set(key, trimmed)
              } else if (!/website/i.test(existing) && /website/i.test(trimmed)) {
                websiteSourceMap.set(key, trimmed)
              }
            })

            const normalizedSources = Array.from(websiteSourceMap.values()).sort((a, b) => a.localeCompare(b))

            setWebsiteSources(normalizedSources)
          } else {
            setWebsiteSources([])
          }
        } catch (error) {
          console.error('Error fetching website lead sources:', error)
          setWebsiteSources([])
        }
      }
      fetchWebsiteSources()
    }
  }, [entityType, normalizedEntityType])

  // Fetch form names for leads page
  useEffect(() => {
    if (normalizedEntityType === 'leads') {
      const fetchFormNames = async () => {
        try {
          const { data, error } = await supabase
            .from('leads')
            .select('form_name')
            .not('form_name', 'is', null)
            .not('form_name', 'eq', '')

          if (!error && data) {
            // Extract unique form names and sort them
            const uniqueFormNames = Array.from(
              new Set(data.map(item => item.form_name).filter((value): value is string => typeof value === 'string' && value.trim().length > 0))
            ).sort()
            setFormNames(uniqueFormNames)
          } else {
            setFormNames([])
          }
        } catch (error) {
          console.error('Error fetching form names:', error)
          setFormNames([])
        }
      }
      fetchFormNames()
    }
  }, [entityType, normalizedEntityType])

  // Fetch departments for employees, teams, attendance, and documents
  useEffect(() => {
    if (normalizedEntityType === 'employees' || normalizedEntityType === 'teams' || normalizedEntityType === 'attendance' || normalizedEntityType === 'documents') {
      const fetchDepartments = async () => {
        try {
          const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ''
          const response = await fetch(`${API_BASE_URL}/api/departments${query}`, { headers: getAuthHeaders() })
          const result: { data?: { name: string; is_active: boolean | null }[] } = await response.json()
          if (response.ok && result.data) {
            setDepartments(result.data.filter(d => d.is_active).map(d => d.name).sort())
          }
        } catch (err) {
          console.error('Error fetching departments:', err)
        }
      }
      fetchDepartments()
    }
  }, [normalizedEntityType, organizationId])

  // Fetch leave types for leaves page
  useEffect(() => {
    if (normalizedEntityType === 'leaves' && organizationId) {
      const fetchLeaveTypes = async () => {
        try {
          const { data, error } = await supabase
            .from('leave_types')
            .select('id, name')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .order('name')
          
          if (!error && data) {
            setLeaveTypesData(data)
          }
        } catch (err) {
          console.error('Error fetching leave types for filter:', err)
        }
      }
      fetchLeaveTypes()
    }
  }, [normalizedEntityType, organizationId])

  // Fetch blocks for project inventory filters
  useEffect(() => {
    if (normalizedEntityType !== 'inventory' || !projectId) {
      setProjectBlocks([])
      return
    }

    const fetchBlocks = async () => {
      try {
        const { data, error } = await supabase
          .from('blocks')
          .select('id, name')
          .eq('project_id', projectId)
          .order('name')

        if (error && error.code !== '42P01') {
          console.error('Error fetching project blocks:', error)
          return
        }

        setProjectBlocks(data || [])
      } catch (error) {
        console.error('Error fetching project blocks:', error)
      }
    }

    void fetchBlocks()
  }, [normalizedEntityType, projectId])

  // Fetch unique plot sizes for inventory filters
  useEffect(() => {
    if (normalizedEntityType !== 'inventory' || !projectId) {
      setPlotSizes([])
      setSoldByOptions([])
      setSoldToOptions([])
      setHoldByOptions([])
      return
    }

    const fetchInventoryMeta = async () => {
      try {
        const { data, error } = await supabase
          .from('plots')
          .select('plot_size, sold_by, sold_to, hold_by')
          .eq('project_id', projectId)

        if (error && error.code !== '42P01') {
          console.error('Error fetching plot metadata:', error)
          return
        }

        const sizeSet = new Set<string>()
        const soldBySet = new Set<string>()
        const soldToSet = new Set<string>()
        const holdBySet = new Set<string>()

          ; (data || []).forEach(item => {
            if (item.plot_size) sizeSet.add(item.plot_size)
            if (item.sold_by) soldBySet.add(item.sold_by)
            if (item.sold_to) soldToSet.add(item.sold_to)
            if (item.hold_by) holdBySet.add(item.hold_by)
          })

        const sortStrings = (values: Set<string>) => Array.from(values).sort((a, b) => a.localeCompare(b))

        setPlotSizes(sortStrings(sizeSet))
        setSoldByOptions(sortStrings(soldBySet))
        setSoldToOptions(sortStrings(soldToSet))
        setHoldByOptions(sortStrings(holdBySet))
      } catch (error) {
        console.error('Error fetching plot sizes and attribution data:', error)
      }
    }

    void fetchInventoryMeta()
  }, [normalizedEntityType, projectId])

  // Field-based filters - relevant to each page
  const getFieldFilters = useCallback((): FieldFilter[] => {
    if (normalizedEntityType === 'leads') {
      const baseFilters: FieldFilter[] = [
        {
          id: 'full_name',
          field: 'full_name',
          label: 'Lead Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'email',
          field: 'email',
          label: 'Email',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'phone',
          field: 'phone',
          label: 'Phone',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: statusOptions.length > 0 ? statusOptions : ['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified'],
          active: false
        },
        {
          id: 'lead_source',
          field: 'lead_source',
          label: 'Lead Source',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Website', 'Google', 'Meta', 'Manual Entry', 'Excel Import', 'IVRWale', 'Housing.com', 'CallerDesk'],
          active: false
        },
        {
          id: 'website_lead_source',
          field: 'website_lead_source',
          label: 'Website Source',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: websiteSources.length > 0 ? websiteSources : [],
          active: false
        },
        {
          id: 'purpose_of_buying',
          field: 'purpose_of_buying',
          label: 'Purpose of Buying',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Investment', 'Self Use', 'Resale', 'Rental Income'],
          active: false
        },
        {
          id: 'interested_in_location',
          field: 'interested_in_location',
          label: 'Interested in Location',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'company',
          field: 'company',
          label: 'Company',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'assignment_status',
          field: 'assignment_status',
          label: 'Assign / Unassign',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Assigned', 'Unassigned'],
          active: false
        },
        {
          id: 'form_name',
          field: 'form_name',
          label: 'Form Name',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: formNames.length > 0 ? formNames : [],
          active: false
        },
        {
          id: 'subsource',
          field: 'subsource',
          label: 'Sub Source',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: subsources.length > 0 ? subsources : [],
          active: false
        },
        {
          id: 'city',
          field: 'city',
          label: 'City',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Date',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]

      // Add organization filter for admin users only when organizations are loaded
      if (userRole === 'administrator' && organizations.length > 0) {
        const orgFilter: FieldFilter = {
          id: 'organization_id',
          field: 'organization_id',
          label: 'Organization',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: organizations.map(org => org.name),
          active: false
        }
        return [...baseFilters, orgFilter]
      }

      // Add Agent and Manager filters for organization users and other users with permission
      if (userRole === 'organization' || (userRole === 'other' && hasAgentFilterPermission)) {
        const additionalFilters: FieldFilter[] = []

        // Add Manager filter if managers are loaded
        if (managerFilterOptions.length > 0) {
          const managerFilter: FieldFilter = {
            id: 'manager_id',
            field: 'manager_id',
            label: 'Manager',
            type: 'multiselect',
            operator: 'include',
            value: [],
            options: managerFilterOptionNames,
            active: false
          }
          additionalFilters.push(managerFilter)
        }

        // Add Agent filter if agents are loaded
        if (agentFilterOptions.length > 0) {
          const agentFilter: FieldFilter = {
            id: 'assigned_to',
            field: 'assigned_to',
            label: 'Agent',
            type: 'multiselect',
            operator: 'include',
            value: [],
            options: agentFilterOptionNames,
            active: false
          }
          additionalFilters.push(agentFilter)
        }

        if (additionalFilters.length > 0) {
          return [...baseFilters, ...additionalFilters]
        }
      }

      // Add Agent filter for manager users
      if (userRole === 'manager' && agentFilterOptions.length > 0) {
        const agentFilter: FieldFilter = {
          id: 'assigned_to',
          field: 'assigned_to',
          label: 'Agent',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        }
        return [...baseFilters, agentFilter]
      }

      return baseFilters
    } else if (normalizedEntityType === 'teams') {
      const baseFilters: FieldFilter[] = [
        {
          id: 'name',
          field: 'name',
          label: 'Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'email',
          field: 'email',
          label: 'Email',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'phone',
          field: 'phone',
          label: 'Phone',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['active', 'suspended'],
          active: false
        }
      ]

      if (userRole === 'organization' && managerFilterOptions.length > 0) {
        baseFilters.push({
          id: 'manager_id',
          field: 'manager_id',
          label: 'Manager',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: managerFilterOptionNames,
          active: false
        })
      }

      if ((userRole === 'organization' || (userRole === 'other' && hasAgentFilterPermission)) && agentFilterOptions.length > 0) {
        baseFilters.push({
          id: 'agent_id',
          field: 'id',
          label: 'Agent',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        })
      }

      return baseFilters
    } else if (normalizedEntityType === 'google_ads_campaigns') {
      return [
        {
          id: 'campaignName',
          field: 'campaignName',
          label: 'Campaign',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['ENABLED', 'PAUSED', 'REMOVED'],
          active: false
        },
        {
          id: 'campaignType',
          field: 'campaignType',
          label: 'Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['SEARCH', 'DISPLAY', 'SHOPPING', 'PERFORMANCE_MAX', 'VIDEO', 'DISCOVERY', 'LOCAL', 'SMART', 'APP'],
          active: false
        },
        {
          id: 'impressions',
          field: 'impressions',
          label: 'Impressions ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        },
        {
          id: 'clicks',
          field: 'clicks',
          label: 'Clicks ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        },
        {
          id: 'conversions',
          field: 'conversions',
          label: 'Conversions ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        }
      ]
    } else if (normalizedEntityType === 'google_ads_ad_groups') {
      return [
        {
          id: 'adGroupName',
          field: 'adGroupName',
          label: 'Ad Group',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['ENABLED', 'PAUSED', 'REMOVED'],
          active: false
        },
        {
          id: 'campaignId',
          field: 'campaignId',
          label: 'Campaign ID',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'impressions',
          field: 'impressions',
          label: 'Impressions ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        },
        {
          id: 'clicks',
          field: 'clicks',
          label: 'Clicks ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        }
      ]
    } else if (normalizedEntityType === 'google_ads_keywords') {
      return [
        {
          id: 'keywordText',
          field: 'keywordText',
          label: 'Keyword',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'matchType',
          field: 'matchType',
          label: 'Match Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['EXACT', 'PHRASE', 'BROAD'],
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['ENABLED', 'PAUSED', 'REMOVED'],
          active: false
        },
        {
          id: 'impressions',
          field: 'impressions',
          label: 'Impressions ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        },
        {
          id: 'clicks',
          field: 'clicks',
          label: 'Clicks ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        }
      ]
    } else if (normalizedEntityType === 'google_ads_ads') {
      return [
        {
          id: 'adType',
          field: 'adType',
          label: 'Ad Type',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['ENABLED', 'PAUSED', 'REMOVED'],
          active: false
        },
        {
          id: 'campaignId',
          field: 'campaignId',
          label: 'Campaign ID',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'adGroupId',
          field: 'adGroupId',
          label: 'Ad Group ID',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'impressions',
          field: 'impressions',
          label: 'Impressions ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        }
      ]
    } else if (normalizedEntityType === 'google_ads_search_terms') {
      return [
        {
          id: 'searchTerm',
          field: 'searchTerm',
          label: 'Search Term',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'campaignName',
          field: 'campaignName',
          label: 'Campaign',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'adGroupName',
          field: 'adGroupName',
          label: 'Ad Group',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'matchType',
          field: 'matchType',
          label: 'Match Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['EXACT', 'PHRASE', 'BROAD', 'NEAR_EXACT', 'NEAR_PHRASE'],
          active: false
        },
        {
          id: 'impressions',
          field: 'impressions',
          label: 'Impressions ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        },
        {
          id: 'clicks',
          field: 'clicks',
          label: 'Clicks ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        }
      ]
    } else if (normalizedEntityType === 'google_ads_bidding_strategies') {
      return [
        {
          id: 'biddingStrategyType',
          field: 'biddingStrategyType',
          label: 'Strategy Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: [
            'MAXIMIZE_CONVERSIONS',
            'MAXIMIZE_CONVERSION_VALUE',
            'TARGET_CPA',
            'TARGET_ROAS',
            'TARGET_SPEND',
            'MAXIMIZE_CLICKS',
            'MANUAL_CPC',
            'ENHANCED_CPC',
            'TARGET_IMPRESSION_SHARE'
          ],
          active: false
        },
        {
          id: 'campaignCount',
          field: 'campaignCount',
          label: 'Campaigns ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        },
        {
          id: 'totalImpressions',
          field: 'totalImpressions',
          label: 'Total Impressions ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        }
      ]
    } else if (normalizedEntityType === 'google_ads_audiences') {
      return [
        {
          id: 'audienceName',
          field: 'audienceName',
          label: 'Audience Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'audienceType',
          field: 'audienceType',
          label: 'Audience Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: [
            'REMARKETING',
            'SIMILAR',
            'CUSTOM_INTENT',
            'CUSTOM_AFFINITY',
            'IN_MARKET',
            'AFFINITY',
            'DETAILED_DEMOGRAPHICS',
            'CUSTOMER_MATCH'
          ],
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['ENABLED', 'PAUSED', 'REMOVED'],
          active: false
        },
        {
          id: 'size',
          field: 'size',
          label: 'Size ≥',
          type: 'number',
          operator: 'include',
          value: 0,
          active: false
        }
      ]
    } else if (normalizedEntityType === 'calls') {
      const baseFilters: FieldFilter[] = [
        {
          id: 'call_type',
          field: 'call_type',
          label: 'Call Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['inbound', 'outbound'],
          active: false
        },
        {
          id: 'caller_number',
          field: 'caller_number',
          label: 'Caller Number',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'called_number',
          field: 'called_number',
          label: 'Called Number',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'has_recording',
          field: 'recording_url',
          label: 'Has Recording',
          type: 'select',
          operator: 'include',
          value: '',
          options: ['Yes', 'No'],
          active: false
        },
        {
          id: 'calling_platform',
          field: 'calling_platform',
          label: 'Platform',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Tata Tele', 'CallerDesk', 'IVRWale'],
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Date Range',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]

      if (agentFilterOptions.length > 0 && (userRole !== 'other' || hasAgentFilterPermission)) {
        const agentFilter: FieldFilter = {
          id: 'agent_id',
          field: 'agent_id',
          label: 'Agent',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        }
        return [...baseFilters, agentFilter]
      }

      return baseFilters
    } else if (normalizedEntityType === 'job_applications') {
      const baseFilters: FieldFilter[] = [
        {
          id: 'candidate_name',
          field: 'candidate_name',
          label: 'Candidate Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'candidate_email',
          field: 'candidate_email',
          label: 'Email',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'candidate_phone',
          field: 'candidate_phone',
          label: 'Phone',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'position_applied',
          field: 'position_applied',
          label: 'Position',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'source',
          field: 'source',
          label: 'Source',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Website', 'LinkedIn', 'Referral', 'Other'],
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['new', 'telephonic', 'screening', 'shortlisted', 'rejected', 'on_hold'],
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Applied Date Range',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]
      
      if (agentFilterOptions.length > 0) {
        const agentFilter: FieldFilter = {
          id: 'assigned_hr_id',
          field: 'assigned_hr_id',
          label: 'Assigned HR',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        }
        return [...baseFilters, agentFilter]
      }
      
      return baseFilters
    } else if (normalizedEntityType === 'recruitment') {
      const baseFilters: FieldFilter[] = [
        {
          id: 'candidate_name',
          field: 'candidate_name',
          label: 'Candidate Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'position_applied',
          field: 'position_applied',
          label: 'Position Applied',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['in_progress', 'completed', 'offer_accepted', 'onboarded', 'rejected'],
          active: false
        },
        {
          id: 'doj_range',
          field: 'date_of_joining',
          label: 'Date of Joining',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Created Date Range',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]

      if (agentFilterOptions.length > 0) {
        const agentFilter: FieldFilter = {
          id: 'assigned_hr_id',
          field: 'assigned_hr_id',
          label: 'Assigned HR',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        }
        return [...baseFilters, agentFilter]
      }

      return baseFilters
    } else if (normalizedEntityType === 'deals') {
      const baseFilters: FieldFilter[] = [
        {
          id: 'full_name',
          field: 'full_name',
          label: 'Deal Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'email',
          field: 'email',
          label: 'Email',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'phone',
          field: 'phone',
          label: 'Phone',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'purpose_of_buying',
          field: 'purpose_of_buying',
          label: 'Purpose of Buying',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Investment', 'Self Use', 'Resale', 'Rental Income'],
          active: false
        },
        {
          id: 'interested_in_location',
          field: 'interested_in_location',
          label: 'Interested in Location',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'deal_stage',
          field: 'deal_stage',
          label: 'Deal Stage',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: DEFAULT_STAGES.map(({ key }) => key),
          active: false
        },
        {
          id: 'deal_value',
          field: 'deal_value',
          label: 'Deal Value',
          type: 'number',
          operator: 'include',
          value: null,
          active: false
        },
        {
          id: 'company',
          field: 'company',
          label: 'Company',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Date',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]

      // Add organization filter for admin users only when organizations are loaded
      if (userRole === 'administrator' && organizations.length > 0) {
        const orgFilter: FieldFilter = {
          id: 'organization_id',
          field: 'organization_id',
          label: 'Organization',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: organizations.map(org => org.name),
          active: false
        }
        return [...baseFilters, orgFilter]
      }

      // Add Agent and Manager filters for organization users and other users with permission
      if (userRole === 'organization' || (userRole === 'other' && hasAgentFilterPermission)) {
        const additionalFilters: FieldFilter[] = []

        // Add Manager filter if managers are loaded
        if (managerFilterOptions.length > 0) {
          const managerFilter: FieldFilter = {
            id: 'manager_id',
            field: 'manager_id',
            label: 'Manager',
            type: 'multiselect',
            operator: 'include',
            value: [],
            options: managerFilterOptionNames,
            active: false
          }
          additionalFilters.push(managerFilter)
        }

        // Add Agent filter if agents are loaded
        if (agentFilterOptions.length > 0) {
          const agentFilter: FieldFilter = {
            id: 'assigned_to',
            field: 'assigned_to',
            label: 'Agent',
            type: 'multiselect',
            operator: 'include',
            value: [],
            options: agentFilterOptionNames,
            active: false
          }
          additionalFilters.push(agentFilter)
        }

        if (additionalFilters.length > 0) {
          return [...baseFilters, ...additionalFilters]
        }
      }

      // Add Agent filter for manager users
      if (userRole === 'manager' && agentFilterOptions.length > 0) {
        const agentFilter: FieldFilter = {
          id: 'assigned_to',
          field: 'assigned_to',
          label: 'Agent',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        }
        return [...baseFilters, agentFilter]
      }

      return baseFilters
    } else if (normalizedEntityType === 'activities') {
      const baseFilters: FieldFilter[] = [
        {
          id: 'task_subject',
          field: 'task_subject',
          label: 'Task Subject',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'task_type',
          field: 'task_type',
          label: 'Task Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['call', 'meeting', 'email'],
          active: false
        },
        {
          id: 'task_priority',
          field: 'task_priority',
          label: 'Priority',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['low', 'normal', 'high', 'urgent'],
          active: false
        },
        {
          id: 'lead_name',
          field: 'lead_name',
          label: 'Lead Name',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Created Date',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        },
        {
          id: 'due_date_range',
          field: 'due_date',
          label: 'Due Date',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        },
        {
          id: 'meeting_date_range',
          field: 'meeting_date',
          label: 'Meeting Date',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]

      // Add organization filter for admin users only when organizations are loaded
      if (userRole === 'administrator' && organizations.length > 0) {
        const orgFilter: FieldFilter = {
          id: 'organization_id',
          field: 'organization_id',
          label: 'Organization',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: organizations.map(org => org.name),
          active: false
        }
        return [...baseFilters, orgFilter]
      }

      // Add Agent and Manager filters for organization users and other users with permission
      if (userRole === 'organization' || (userRole === 'other' && hasAgentFilterPermission)) {
        const additionalFilters: FieldFilter[] = []

        // Add Manager filter if managers are loaded
        if (managerFilterOptions.length > 0) {
          const managerFilter: FieldFilter = {
            id: 'manager_id',
            field: 'manager_id',
            label: 'Manager',
            type: 'multiselect',
            operator: 'include',
            value: [],
            options: managerFilterOptionNames,
            active: false
          }
          additionalFilters.push(managerFilter)
        }

        // Add Creator filter if agents are loaded
        if (agentFilterOptions.length > 0) {
          const agentFilter: FieldFilter = {
            id: 'agent_id',
            field: 'agent_id',
            label: 'Creator',
            type: 'multiselect',
            operator: 'include',
            value: [],
            options: agentFilterOptionNames,
            active: false
          }
          additionalFilters.push(agentFilter)
        }

        if (additionalFilters.length > 0) {
          return [...baseFilters, ...additionalFilters]
        }
      }

      // Add Creator filter for manager users
      if (userRole === 'manager' && agentFilterOptions.length > 0) {
        const agentFilter: FieldFilter = {
          id: 'agent_id',
          field: 'agent_id',
          label: 'Creator',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        }
        return [...baseFilters, agentFilter]
      }

      return baseFilters
    } else if (normalizedEntityType === 'inventory') {
      const filters: FieldFilter[] = [
        {
          id: 'plot_status',
          field: 'status',
          label: 'Unit Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['Empty', 'Available', 'Hold', 'Strong Hold', UI_TERMINOLOGY.SOLD, 'Registry', 'Resell'],
          active: false
        },
        {
          id: 'plot_size',
          field: 'plot_size',
          label: 'Unit Size',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: plotSizes,
          active: false
        },
        {
          id: 'sold_by',
          field: 'sold_by',
          label: UI_TERMINOLOGY.SOLD_BY,
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: soldByOptions,
          active: false
        },
        {
          id: 'sold_to',
          field: 'sold_to',
          label: UI_TERMINOLOGY.SOLD_TO,
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: soldToOptions,
          active: false
        },
        {
          id: 'hold_by',
          field: 'hold_by',
          label: 'Hold By',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: holdByOptions,
          active: false
        },
        {
          id: 'unit_description',
          field: 'unit_description',
          label: 'Description',
          type: 'text',
          operator: 'include',
          value: '',
          active: false
        }
      ]

      return filters
    } else if (normalizedEntityType === 'attendance') {
      const showEmployeeFilter = userRole === 'administrator' || userRole === 'organization' || userRole === 'hr' || userHasTeamVisibility
      const filters: FieldFilter[] = [
        ...(showEmployeeFilter ? [{
          id: 'user_id',
          field: 'user_id',
          label: 'Employee',
          type: 'multiselect' as const,
          operator: 'include' as const,
          value: [] as string[],
          options: agentFilterOptionNames,
          active: false
        }] : []),
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['present', 'absent', 'half_day', 'on_leave'],
          active: false
        },
        {
          id: 'date_range',
          field: 'date',
          label: 'Date Range',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]
      return filters
    } else if (normalizedEntityType === 'leaves') {
      const showEmployeeFilter = userRole === 'administrator' || userRole === 'organization' || userRole === 'hr' || userRole === 'manager' || userHasTeamVisibility
      const filters: FieldFilter[] = [
        ...(showEmployeeFilter ? [{
          id: 'user_id',
          field: 'user_id',
          label: 'Employee',
          type: 'multiselect' as const,
          operator: 'include' as const,
          value: [] as string[],
          options: agentFilterOptionNames,
          active: false
        }] : []),
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['pending', 'approved', 'rejected', 'cancelled'],
          active: false
        },
        {
          id: 'leave_type_id',
          field: 'leave_type_id',
          label: 'Leave Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: leaveTypesData.map(t => t.name),
          active: false
        },
        {
          id: 'date_range',
          field: 'date',
          label: 'Date Range',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]
      return filters
    } else if (normalizedEntityType === 'documents') {
      const filters: FieldFilter[] = [
        {
          id: 'user_id',
          field: 'user_id',
          label: 'Employee',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        },
        {
          id: 'document_type',
          field: 'document_type',
          label: 'Document Type',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['offer_letter', 'id_proof', 'address_proof', 'experience_certificate', 'salary_slip', 'policy', 'other'],
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Date Range',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]
      if (userRole === 'other' && !hasAgentFilterPermission) {
        return filters.filter(f => f.id !== 'user_id')
      }
      return filters
    } else if (normalizedEntityType === 'employees' || normalizedEntityType === 'teams') {
      const filters: FieldFilter[] = [
        {
          id: 'id',
          field: 'id',
          label: isTeamsEntity ? 'Team Member' : 'Employee',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: agentFilterOptionNames,
          active: false
        },
        {
          id: 'role',
          field: 'role',
          label: 'Role',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['manager', 'agent', 'hr', 'other'],
          active: false
        },
        {
          id: 'department',
          field: 'department',
          label: 'Department',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: departments.length > 0 ? departments : [],
          active: false
        },
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [],
          options: ['active', 'inactive', 'suspended'],
          active: false
        },
        {
          id: 'date_range',
          field: 'created_at',
          label: 'Date Range',
          type: 'daterange',
          operator: 'include',
          value: { from: '', to: '' },
          active: false
        }
      ]
      if (userRole === 'other' && !hasAgentFilterPermission) {
        return filters.filter(f => f.id !== 'id')
      }
      return filters
    }
    return []
  }, [normalizedEntityType, departments, statusOptions, formNames, subsources, websiteSources, userRole, organizations, managerFilterOptions, managerFilterOptionNames, agentFilterOptions, agentFilterOptionNames, isTeamsEntity, plotSizes, soldByOptions, soldToOptions, holdByOptions, hasAgentFilterPermission, leaveTypesData, userHasTeamVisibility])

  const [fieldFilters, setFieldFilters] = useState<FieldFilter[]>(getFieldFilters())



  // Load saved filters on mount and when entity changes
  useEffect(() => {
    // Prevent infinite loop by checking if we've already initialized for this storage key
    if (hasInitializedFilters.current === filterStorageKey) return

    if (disablePersistence) {
      hasInitializedFilters.current = filterStorageKey
      return
    }

    const savedFilters = localStorage.getItem(filterStorageKey)
    if (savedFilters) {
      try {
        const parsed = JSON.parse(savedFilters)
        if (parsed.fieldFilters) {
          const newFilters = getFieldFilters()
          const mergedFilters = mergeSavedFilters(newFilters)
          setFieldFilters(mergedFilters)

          // Mark as initialized BEFORE calling onApplyFilters to prevent loops 
          // if onApplyFilters triggers a re-render
          hasInitializedFilters.current = filterStorageKey

          // Apply filters to parent component to ensure persistence (isAutoApply = true)
          onApplyFilters({ fieldFilters: mergedFilters }, true)
        }
      } catch (error) {
        console.error('Failed to load saved filters:', error)
      }
      hasInitializedFilters.current = filterStorageKey
    } else {
      // Even if no saved filters, mark as initialized for this key
      hasInitializedFilters.current = filterStorageKey
    }
  }, [filterStorageKey, getFieldFilters, mergeSavedFilters, onApplyFilters, disablePersistence])

  // Update fieldFilters when organizations are loaded for admin
  useEffect(() => {
    if (userRole === 'administrator' && (normalizedEntityType === 'leads' || normalizedEntityType === 'deals' || normalizedEntityType === 'activities') && organizations.length > 0) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [organizations, userRole, normalizedEntityType, getFieldFilters, mergeSavedFilters])

  // Update fieldFilters when agents or managers are loaded for organization or permitted users
  useEffect(() => {
    if ((userRole === 'organization' || (userRole === 'other' && hasAgentFilterPermission)) && (normalizedEntityType === 'leads' || normalizedEntityType === 'deals' || normalizedEntityType === 'activities' || normalizedEntityType === 'teams') && (agentFilterOptions.length > 0 || managerFilterOptions.length > 0)) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [agents, agentFilterOptions, managerFilterOptions, managers, userRole, normalizedEntityType, getFieldFilters, mergeSavedFilters, hasAgentFilterPermission])

  // Update fieldFilters when agents are loaded for attendance, employees, documents, leaves
  useEffect(() => {
    const isTargetEntity = normalizedEntityType === 'employees' || normalizedEntityType === 'attendance' || normalizedEntityType === 'documents' || normalizedEntityType === 'teams' || normalizedEntityType === 'leaves'
    const canSeeEmployeeFilter = userRole === 'administrator' || userRole === 'organization' || userRole === 'hr' || userRole === 'manager' || userHasTeamVisibility || (userRole === 'other' && hasAgentFilterPermission)
    
    if (isTargetEntity && canSeeEmployeeFilter && agentFilterOptions.length > 0) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [agents, agentFilterOptions, userRole, normalizedEntityType, getFieldFilters, mergeSavedFilters, hasAgentFilterPermission, userHasTeamVisibility])

  // Update fieldFilters when leave types are loaded for leaves page
  useEffect(() => {
    if (normalizedEntityType === 'leaves' && leaveTypesData.length > 0) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [leaveTypesData, normalizedEntityType, getFieldFilters, mergeSavedFilters])

  // Update fieldFilters when departments are loaded
  useEffect(() => {
    if ((normalizedEntityType === 'employees' || normalizedEntityType === 'teams' || normalizedEntityType === 'attendance' || normalizedEntityType === 'documents') && departments.length > 0) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [departments, normalizedEntityType, getFieldFilters, mergeSavedFilters])

  // Update fieldFilters when agents are loaded for manager users
  useEffect(() => {
    if (userRole === 'manager' && (normalizedEntityType === 'leads' || normalizedEntityType === 'deals' || normalizedEntityType === 'activities') && agentFilterOptions.length > 0) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [agents, agentFilterOptions, userRole, normalizedEntityType, getFieldFilters, mergeSavedFilters])

  // Update fieldFilters when statusOptions change
  useEffect(() => {
    if ((normalizedEntityType === 'leads' || normalizedEntityType === 'deals') && statusOptions.length > 0) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [statusOptions, normalizedEntityType, getFieldFilters, mergeSavedFilters])

  // Update fieldFilters when subsources, formNames, or websiteSources are loaded
  useEffect(() => {
    if (normalizedEntityType === 'leads' && (subsources.length > 0 || formNames.length > 0 || websiteSources.length > 0)) {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [subsources, formNames, websiteSources, normalizedEntityType, getFieldFilters, mergeSavedFilters])

  // Update fieldFilters when call page agents change
  useEffect(() => {
    if (normalizedEntityType === 'calls') {
      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [agents, agentFilterOptions, pageAgentOptions, normalizedEntityType, getFieldFilters, mergeSavedFilters])

  // Refresh agent filter options when the parent supplies new current-page agents
  useEffect(() => {
    if (!usePageAgentOptions) return
    const newFilters = getFieldFilters()
    const mergedFilters = mergeSavedFilters(newFilters)
    setFieldFilters(mergedFilters)
  }, [pageAgentOptions, pageAgentManagerMap, managerFilterOptions, usePageAgentOptions, getFieldFilters, mergeSavedFilters])

  // Update filters when inventory-specific data loads
  useEffect(() => {
    if (normalizedEntityType === 'inventory') {
      if (projectBlocks.length === 0) {
        resetSelectedBlocks()
      } else {
        const validIds = new Set(projectBlocks.map(block => block.id))
        const filtered = selectedBlocks.filter(id => validIds.has(id))
        if (filtered.length !== selectedBlocks.length) {
          setSelectedBlocks(filtered)
          persistSelectedBlocks(filtered)
        }
      }

      const newFilters = getFieldFilters()
      const mergedFilters = mergeSavedFilters(newFilters)
      setFieldFilters(mergedFilters)
    }
  }, [projectBlocks, plotSizes, normalizedEntityType, getFieldFilters, mergeSavedFilters, selectedBlocks, persistSelectedBlocks, resetSelectedBlocks])

  // Filter search results
  const filteredFieldFilters = fieldFilters.filter(filter => {
    if (hiddenFilterIdSet?.has(filter.id)) {
      return false
    }
    return filter.label.toLowerCase().includes(searchTerm.toLowerCase())
  })

  // Update field filter
  const updateFieldFilter = (filterId: string, updates: Partial<FieldFilter>) => {
    setFieldFilters(prev =>
      prev.map(filter =>
        filter.id === filterId ? { ...filter, ...updates } : filter
      )
    )
  }

  const clearMultiSelectSearch = (filterId: string) => {
    setMultiSelectSearchTerms(prev => {
      if (!(filterId in prev)) {
        return prev
      }
      const { [filterId]: _removed, ...rest } = prev
      return rest
    })
  }

  const handleToggleFilterActive = (filterId: string, isActive: boolean) => {
    updateFieldFilter(filterId, { active: !isActive })
    if (isActive) {
      clearMultiSelectSearch(filterId)
    }
  }

  const handleMultiSelectSearchChange = (filterId: string, query: string) => {
    setMultiSelectSearchTerms(prev => {
      if (query.trim() === '') {
        const { [filterId]: _removed, ...rest } = prev
        return rest
      }
      return {
        ...prev,
        [filterId]: query
      }
    })
  }

  // Handle multiselect checkbox toggle
  const handleMultiSelectToggle = (filterId: string, option: string) => {
    let shouldClearSearch = false
    setFieldFilters(prev =>
      prev.map(filter => {
        if (filter.id === filterId) {
          const currentValue = Array.isArray(filter.value) ? filter.value : []
          const newValue = currentValue.includes(option)
            ? currentValue.filter((v: string) => v !== option)
            : [...currentValue, option]
          if (newValue.length === 0) {
            shouldClearSearch = true
          }
          return { ...filter, value: newValue, active: newValue.length > 0 }
        }
        return filter
      })
    )
    if (shouldClearSearch) {
      clearMultiSelectSearch(filterId)
    }
  }

  const handleMultiSelectSelectAll = (filterId: string, optionsToToggle: string[]) => {
    if (optionsToToggle.length === 0) {
      return
    }

    let shouldClearSearch = false
    setFieldFilters(prev =>
      prev.map(filter => {
        if (filter.id !== filterId) {
          return filter
        }

        const currentValue = Array.isArray(filter.value) ? filter.value : []
        const allSelected = optionsToToggle.every((option) => currentValue.includes(option))
        const newValue = allSelected
          ? currentValue.filter((value) => !optionsToToggle.includes(value))
          : Array.from(new Set([...currentValue, ...optionsToToggle]))

        if (newValue.length === 0) {
          shouldClearSearch = true
        }

        return { ...filter, value: newValue, active: newValue.length > 0 }
      })
    )

    if (shouldClearSearch) {
      clearMultiSelectSearch(filterId)
    }
  }

  const handleBlockSelectionToggle = (blockId: string) => {
    setSelectedBlocks(prev => {
      const nextSelection = prev.includes(blockId)
        ? prev.filter(id => id !== blockId)
        : [...prev, blockId]
      persistSelectedBlocks(nextSelection)
      return nextSelection
    })
  }

  const handleBlockScopeChange = (scope: 'all' | 'specific') => {
    setBlockScopeMode(prev => (prev === scope ? prev : scope))
    try {
      localStorage.setItem(blockScopeStorageKey, scope)
    } catch (error) {
      console.error('Failed to persist block scope:', error)
    }
    const nextInventoryScope = scope === 'all' ? 'list' : 'grid'
    if (inventoryScope !== nextInventoryScope) {
      onInventoryScopeChange?.(nextInventoryScope)
    }
  }

  // Apply filters
  const handleApplyFilters = () => {
    const activeFieldFilters = fieldFilters.filter(f => {
      if (hiddenFilterIdSet?.has(f.id)) {
        return false
      }
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      if (f.type === 'number') {
        return f.active && typeof f.value === 'number' && f.value > 0
      }
      return f.active && f.value
    })

    // Map organization names to IDs if organization filter is present
    const filtersWithIds = activeFieldFilters.map(filter => {
      if (filter.id === 'organization_id' && Array.isArray(filter.value) && filter.value.length > 0) {
        // Map organization names to IDs
        const orgIds: string[] = []
        const displayValues: string[] = []

        for (const name of filter.value) {
          if (typeof name === 'string') {
            const org = organizations.find(o => o.name === name)
            if (org?.id) {
              orgIds.push(org.id)
              displayValues.push(name)
            }
          }
        }

        return {
          ...filter,
          value: orgIds,
          displayValues
        }
      }

      // Map manager names to agent IDs for manager filter
      if (filter.id === 'manager_id' && Array.isArray(filter.value) && filter.value.length > 0) {
        if (normalizedEntityType === 'teams') {
          const selectedManagerIds: string[] = []
          const displayValues: string[] = []

          for (const name of filter.value) {
            if (typeof name === 'string') {
              const manager = managerFilterOptions.find(m => m.name === name) ?? managers.find(m => m.name === name)
              if (manager?.id) {
                selectedManagerIds.push(manager.id)
                displayValues.push(name)
              }
            }
          }

          return {
            ...filter,
            value: selectedManagerIds,
            displayValues,
            field: 'parent_id'
          }
        }

        // Get all agents under the selected managers
        const selectedManagerIds: string[] = []
        const displayValues: string[] = []

        for (const name of filter.value) {
          if (typeof name === 'string') {
            const manager = managerFilterOptions.find(m => m.name === name) ?? managers.find(m => m.name === name)
            if (manager?.id) {
              selectedManagerIds.push(manager.id)
              displayValues.push(name)
            }
          }
        }

        // Get all agent IDs under these managers
        const agentIds = agents
          .filter(agent => selectedManagerIds.includes(agent.manager_id))
          .map(agent => agent.id)

        // Include both agents AND managers (so manager's own tasks show up)
        const allIds = [...agentIds, ...selectedManagerIds]

        return {
          ...filter,
          value: allIds,
          displayValues,
          field: 'assigned_to' // Change field to assigned_to since we're filtering by agent/manager IDs
        }
      }

      // Map agent names to IDs for agent filter (leads, deals, calls, recruitment)
      if ((filter.id === 'assigned_to' || filter.id === 'agent_id' || filter.id === 'assigned_hr_id') && Array.isArray(filter.value) && filter.value.length > 0) {
        const agentIds: string[] = []
        const displayValues: string[] = []

        for (const name of filter.value) {
          if (typeof name === 'string') {
            const agent = agentFilterOptions.find(a => a.name === name) ?? agents.find(a => a.name === name)
            if (agent?.id) {
              agentIds.push(agent.id)
              displayValues.push(name)
            }
          }
        }

        return {
          ...filter,
          value: agentIds,
          displayValues
        }
      }

      // Map employee names to IDs for attendance, documents user_id filter, and employees id filter
      if ((filter.id === 'user_id' || filter.id === 'id') && Array.isArray(filter.value) && filter.value.length > 0) {
        const userIds: string[] = []
        const displayValues: string[] = []

        for (const name of filter.value) {
          if (typeof name === 'string') {
            const agent = agentFilterOptions.find(a => a.name === name) ?? agents.find(a => a.name === name)
            if (agent?.id) {
              userIds.push(agent.id)
              displayValues.push(name)
            }
          }
        }

        return {
          ...filter,
          value: userIds,
          displayValues
        }
      }

      // Map leave type names to IDs for leaves page
      if (filter.id === 'leave_type_id' && Array.isArray(filter.value) && filter.value.length > 0) {
        const typeIds: string[] = []
        const displayValues: string[] = []

        for (const name of filter.value) {
          if (typeof name === 'string') {
            const type = leaveTypesData.find(t => t.name === name)
            if (type?.id) {
              typeIds.push(type.id)
              displayValues.push(name)
            }
          }
        }

        return {
          ...filter,
          value: typeIds,
          displayValues
        }
      }

      return filter
    })

    const extraFilters: FieldFilter[] = []
    if (normalizedEntityType === 'inventory' && blockScopeMode === 'specific' && selectedBlocks.length > 0) {
      extraFilters.push({
        id: 'block_id',
        field: 'block_id',
        label: 'Block / Sector',
        type: 'multiselect',
        operator: 'include',
        value: selectedBlocks,
        options: projectBlocks.map(block => block.name),
        active: true
      })
    }

    const filterData = {
      fieldFilters: [...filtersWithIds, ...extraFilters]
    }

    // Save filters to localStorage
    try {
      if (!disablePersistence) {
        localStorage.setItem(filterStorageKey, JSON.stringify({
          fieldFilters
        }))
      }
    } catch (error) {
      console.error('Failed to save filters:', error)
    }

    onApplyFilters(filterData)
  }

  // Reset local filter state (internal helper)
  const resetLocalState = () => {
    setFieldFilters(prev => prev.map(f => ({
      ...f,
      active: false,
      value: f.type === 'multiselect' ? [] : f.type === 'daterange' ? { from: '', to: '' } : f.type === 'number' ? null : ''
    })))
    setMultiSelectSearchTerms({})
    setSearchTerm('')
    resetSelectedBlocks()
    setBlockScopeMode(prev => (prev === 'specific' ? prev : 'specific'))
    if (normalizedEntityType === 'inventory') {
      if (inventoryScope !== 'grid') {
        onInventoryScopeChange?.('grid')
      }
      try {
        localStorage.removeItem(blockScopeStorageKey)
      } catch (error) {
        console.error('Failed to clear block scope:', error)
      }
    }

    // Clear saved filters from localStorage
    try {
      localStorage.removeItem(filterStorageKey)
    } catch (error) {
      console.error('Failed to clear saved filters:', error)
    }
  }

  // Clear all filters (triggered from UI)
  const handleClearAllFilters = () => {
    resetLocalState()
    onClearFilters()

    // Close the sidebar when resetting filters
    if (onClose) {
      onClose()
    }
  }

  // Expose methods via ref
  useImperativeHandle(ref, () => ({
    syncDealStageFilter: (stage: string) => {
      setFieldFilters(prev =>
        prev.map(filter => {
          if (filter.id === 'deal_stage') {
            const value = stage === 'all' ? [] : [stage]
            return {
              ...filter,
              value,
              active: value.length > 0
            }
          }
          return filter
        })
      )
    },
    syncLeadSourceFilter: (source: string) => {
      setFieldFilters(prev =>
        prev.map(filter => {
          if (filter.id === 'lead_source') {
            const value = source === 'all' ? [] : [source]
            return {
              ...filter,
              value,
              active: value.length > 0
            }
          }
          return filter
        })
      )
    },
    syncInventoryStatusFilter: (status: string) => {
      setFieldFilters(prev =>
        prev.map(filter => {
          if (filter.id === 'plot_status') {
            const value = status === 'all' ? [] : [status]
            return {
              ...filter,
              value,
              active: value.length > 0
            }
          }
          return filter
        })
      )
    },
    clearFilters: resetLocalState
  }))

  // Click outside detection to close sidebar
  useEffect(() => {
    if (!onClose || isCollapsed) return

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement

      // Check if click is on any element with data-filter-toggle or data-sidebar-toggle
      let element: HTMLElement | null = target
      while (element) {
        if (
          element.getAttribute?.('data-filter-toggle') === 'true' ||
          element.getAttribute?.('data-sidebar-toggle') === 'true' ||
          element.dataset?.filterToggle === 'true'
        ) {
          return // Don't close if clicking a toggle button
        }
        element = element.parentElement
      }

      // Check if click is inside the sidebar component
      if (sidebarRef.current && sidebarRef.current.contains(target as Node)) {
        return
      }

      // Check if click is inside the wrapper div (parent of sidebar)
      // The wrapper div is a sibling of the main content, so we need to check parent elements
      element = target
      while (element) {
        // Check if this element is the wrapper div (has the width classes that indicate it's the filter sidebar wrapper)
        if (element.classList.contains('w-80') || element.classList.contains('w-20')) {
          // Check if it's likely the filter sidebar wrapper by checking if it contains our sidebar
          if (sidebarRef.current && element.contains(sidebarRef.current)) {
            return
          }
        }
        element = element.parentElement as HTMLElement
      }

      // Click is outside both the sidebar and its wrapper, so close it
      onClose()
    }

    // Add event listener after a small delay to avoid immediate closure
    const timeoutId = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside)
    }, 100)

    return () => {
      clearTimeout(timeoutId)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [onClose, isCollapsed])

  // Count active filters
  const activeFiltersCount = fieldFilters.filter(f => {
    if (hiddenFilterIdSet?.has(f.id)) {
      return false
    }
    if (f.type === 'multiselect') {
      return f.active && Array.isArray(f.value) && f.value.length > 0
    }
    if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
      return f.active && (f.value.from || f.value.to)
    }
    if (f.type === 'number') {
      return f.active && typeof f.value === 'number' && f.value > 0
    }
    return f.active && f.value
  }).length

  // Collapsed view - just show icon with notification badge
  // (not on a phone, where the panel is a full-screen sheet)
  if (isCollapsed && !window.matchMedia(PHONE).matches) {
    return (
      <div ref={sidebarRef} className="h-full flex flex-col bg-background-secondary shadow-sm">
        <div className="flex items-center justify-center pt-6">
          <div className="relative">
            <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-filter text-primary text-xl"></i>
            </div>
            {activeFiltersCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-error text-white text-xs font-bold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center border-2 border-background-secondary shadow-sm">
                {activeFiltersCount}
              </span>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div ref={sidebarRef} className="filter-panel flex flex-col bg-background-secondary shadow-sm max-h-screen">
      
      <div className="p-4 border-b border-neutral-200 flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-neutral-800 flex items-center">
            <i className="fas fa-filter text-primary mr-2"></i>
            Filter {normalizedEntityType.charAt(0).toUpperCase() + normalizedEntityType.slice(1)}
          </h2>
          {activeFiltersCount > 0 && (
            <span className="bg-primary text-white text-xs px-3 py-1 rounded-full font-semibold">
              {activeFiltersCount}
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filters"
              className="ml-auto flex h-10 w-10 items-center justify-center rounded-lg text-neutral-600 md:hidden"
            >
              <i className="fas fa-times" aria-hidden="true"></i>
            </button>
          )}
        </div>

        
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <i className="fas fa-search text-neutral-400 text-sm"></i>
          </div>
          <input
            type="text"
            placeholder="Search filters..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary transition-all duration-200"
          />
        </div>
      </div>

      
      <div className="min-h-0 flex-1 overflow-y-auto md:max-h-[calc(100vh-350px)] md:flex-none">
        {filteredFieldFilters.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <i className="fas fa-search text-neutral-300 text-3xl mb-3"></i>
            <p className="text-neutral-500 text-sm">No filters match your search</p>
          </div>
        ) : (
          <div className="space-y-1">
            {normalizedEntityType === 'inventory' && projectBlocks.length > 0 && (
              <div className="p-4 border-b border-neutral-100">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-sm font-semibold text-neutral-800">Inventory Scope</p>
                    <p className="text-xs text-neutral-500">Toggle between all blocks or a specific block view.</p>
                  </div>
                  <span className="text-xs text-neutral-500">
                    {blockScopeMode === 'all' ? 'All Blocks' : `${selectedBlocks.length}/${projectBlocks.length} selected`}
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-neutral-200 overflow-hidden">
                  <button
                    type="button"
                    className={`px-4 py-2 text-xs font-semibold transition-colors duration-200 ${blockScopeMode === 'all' ? 'bg-primary text-white' : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    onClick={() => handleBlockScopeChange('all')}
                  >
                    <i className="fas fa-layer-group mr-2"></i>
                    All Blocks
                  </button>
                  <button
                    type="button"
                    className={`px-4 py-2 text-xs font-semibold transition-colors duration-200 ${blockScopeMode === 'specific' ? 'bg-primary text-white' : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    onClick={() => handleBlockScopeChange('specific')}
                  >
                    <i className="fas fa-th-large mr-2"></i>
                    Specific Blocks
                  </button>
                </div>
                {blockScopeMode === 'specific' && (
                  <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 max-h-48 overflow-y-auto">
                    {projectBlocks.map(block => {
                      const isSelected = selectedBlocks.includes(block.id)
                      return (
                        <label
                          key={block.id}
                          className="flex items-center gap-2 px-3 py-2 hover:bg-neutral-100 cursor-pointer text-sm text-neutral-700"
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleBlockSelectionToggle(block.id)}
                            className="h-4 w-4 text-primary border-neutral-300 rounded focus:ring-primary focus:ring-2 cursor-pointer"
                          />
                          <span>{block.name}</span>
                        </label>
                      )
                    })}
                    {projectBlocks.length === 0 && (
                      <p className="text-xs text-neutral-500 px-3 py-2">No blocks configured yet.</p>
                    )}
                  </div>
                )}
                {blockScopeMode === 'all' && (
                  <p className="mt-3 text-xs text-neutral-500 flex items-center gap-1">
                    <i className="fas fa-info-circle"></i>
                    Status filters will apply across every block.
                  </p>
                )}
                {blockScopeMode === 'specific' && selectedBlocks.length === 0 && (
                  <p className="mt-3 text-xs text-warning flex items-center gap-1">
                    <i className="fas fa-exclamation-circle"></i>
                    Select at least one block to filter inventory data.
                  </p>
                )}
              </div>
            )}
            {filteredFieldFilters.map(filter => (
              <div
                key={filter.id}
                className="p-4 hover:bg-neutral-50 transition-colors duration-150 border-b border-neutral-100 last:border-b-0"
              >
                
                <div className="flex items-center justify-between mb-3">
                  <label className="flex items-center cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={filter.active}
                      onChange={() => handleToggleFilterActive(filter.id, filter.active)}
                      className="h-4 w-4 text-primary border-neutral-300 rounded focus:ring-primary focus:ring-2 cursor-pointer"
                    />
                    <span className="ml-3 text-sm font-semibold text-neutral-800">{filter.label}</span>
                  </label>

                  
                  {filter.active && (
                    <div className="flex items-center gap-1 bg-neutral-100 rounded-lg p-1">
                      <button
                        onClick={() => updateFieldFilter(filter.id, { operator: 'include' })}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors duration-150 ${filter.operator === 'include'
                          ? 'bg-success text-white'
                          : 'text-neutral-600 hover:text-neutral-800'
                          }`}
                      >
                        Include
                      </button>
                      <button
                        onClick={() => updateFieldFilter(filter.id, { operator: 'exclude' })}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors duration-150 ${filter.operator === 'exclude'
                          ? 'bg-error text-white'
                          : 'text-neutral-600 hover:text-neutral-800'
                          }`}
                      >
                        Exclude
                      </button>
                    </div>
                  )}
                </div>

                
                {filter.active && (
                  <div className="mt-3 pl-7 space-y-2">
                    
                    {filter.type === 'text' && (
                      <input
                        type="text"
                        placeholder={`Enter ${filter.label.toLowerCase()}...`}
                        value={typeof filter.value === 'string' ? filter.value : ''}
                        onChange={(e) =>
                          updateFieldFilter(filter.id, { value: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                      />
                    )}

                    
                    {filter.type === 'select' && (
                      <select
                        value={typeof filter.value === 'string' ? filter.value : ''}
                        onChange={(e) =>
                          updateFieldFilter(filter.id, { value: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                      >
                        <option value="">Select...</option>
                        {filter.options?.map(option => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    )}

                    
                    {filter.type === 'multiselect' && (() => {
                      const searchValue = multiSelectSearchTerms[filter.id] ?? ''
                      const normalizedQuery = searchValue.trim().toLowerCase()
                      const isStage = filter.id === 'deal_stage'
                      const optionList = isStage ? dealStages.filter(({ active }) => active).map(({ key }) => key) : filter.options ?? []
                      const nameOf = (option: string) => (isStage ? stageLabel(option, dealStages) : option)
                      const filteredOptions = normalizedQuery
                        ? optionList.filter(option =>
                          nameOf(option).toLowerCase().includes(normalizedQuery)
                        )
                        : optionList
                      const selectedValues = Array.isArray(filter.value) ? filter.value : []
                      const allFilteredSelected =
                        filteredOptions.length > 0 &&
                        filteredOptions.every((option) => selectedValues.includes(option))
                      const someFilteredSelected = filteredOptions.some((option) =>
                        selectedValues.includes(option)
                      )

                      return (
                        <div className="space-y-3 bg-neutral-50 rounded-lg p-3 border border-neutral-200">
                          <div>
                            <p className="text-xs text-neutral-600 font-medium mb-2">
                              Select {filter.operator === 'include' ? 'to include' : 'to exclude'}:
                            </p>
                            <input
                              type="search"
                              value={searchValue}
                              onChange={(e) => handleMultiSelectSearchChange(filter.id, e.target.value)}
                              placeholder={`Search ${filter.label.toLowerCase()}...`}
                              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200 bg-white"
                            />
                          </div>
                          <div className="space-y-2 max-h-48 overflow-y-auto">
                            {filteredOptions.length > 0 ? (
                              <>
                                <label className="flex items-center p-2 border-b border-neutral-200 hover:bg-background-secondary rounded-md cursor-pointer transition-colors duration-150">
                                  <input
                                    type="checkbox"
                                    checked={allFilteredSelected}
                                    ref={(el) => {
                                      if (el) {
                                        el.indeterminate = someFilteredSelected && !allFilteredSelected
                                      }
                                    }}
                                    onChange={() => handleMultiSelectSelectAll(filter.id, filteredOptions)}
                                    className="h-4 w-4 text-primary border-neutral-300 rounded focus:ring-primary focus:ring-2 cursor-pointer"
                                  />
                                  <span className="ml-3 text-sm font-medium text-neutral-700">
                                    Select all{normalizedQuery ? ' matching' : ''}
                                  </span>
                                </label>
                                {filteredOptions.map(option => {
                                const isChecked = Array.isArray(filter.value) && filter.value.includes(option)
                                return (
                                  <label
                                    key={option}
                                    className="flex items-center p-2 hover:bg-background-secondary rounded-md cursor-pointer transition-colors duration-150"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => handleMultiSelectToggle(filter.id, option)}
                                      className="h-4 w-4 text-primary border-neutral-300 rounded focus:ring-primary focus:ring-2 cursor-pointer"
                                    />
                                    <span className="ml-3 text-sm text-neutral-700">{nameOf(option)}</span>
                                  </label>
                                )
                              })}
                              </>
                            ) : (
                              <p className="text-xs text-neutral-500 px-2 py-1 italic">
                                No matching options
                              </p>
                            )}
                          </div>
                          {Array.isArray(filter.value) && filter.value.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-neutral-200">
                              <p className="text-xs text-neutral-600">
                                <span className="font-medium">{filter.value.length}</span> selected
                              </p>
                            </div>
                          )}
                        </div>
                      )
                    })()}

                    
                    {filter.type === 'date' && (
                      <input
                        type="date"
                        value={typeof filter.value === 'string' ? filter.value : ''}
                        onChange={(e) =>
                          updateFieldFilter(filter.id, { value: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                      />
                    )}

                    
                    {filter.type === 'daterange' && (
                      <div className="space-y-3 bg-neutral-50 rounded-lg p-3 border border-neutral-200">
                        <div className="grid grid-cols-1 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-neutral-600 mb-1">From Date</label>
                            <input
                              type="date"
                              value={typeof filter.value === 'object' && filter.value !== null && 'from' in filter.value ? filter.value.from || '' : ''}
                              onChange={(e) =>
                                updateFieldFilter(filter.id, {
                                  value: {
                                    from: e.target.value,
                                    to: typeof filter.value === 'object' && filter.value !== null && 'to' in filter.value ? filter.value.to : ''
                                  }
                                })
                              }
                              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-neutral-600 mb-1">To Date</label>
                            <input
                              type="date"
                              value={typeof filter.value === 'object' && filter.value !== null && 'to' in filter.value ? filter.value.to || '' : ''}
                              onChange={(e) =>
                                updateFieldFilter(filter.id, {
                                  value: {
                                    from: typeof filter.value === 'object' && filter.value !== null && 'from' in filter.value ? filter.value.from : '',
                                    to: e.target.value
                                  }
                                })
                              }
                              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                            />
                          </div>
                        </div>
                        {typeof filter.value === 'object' && filter.value !== null && 'from' in filter.value && 'to' in filter.value && filter.value.from && filter.value.to && (
                          <div className="mt-2 pt-2 border-t border-neutral-200">
                            <p className="text-xs text-neutral-600">
                              <i className="fas fa-calendar-alt mr-1 text-primary"></i>
                              From <span className="font-medium">{filter.value.from ? formatDate(filter.value.from) : '--/--/----'}</span> to <span className="font-medium">{filter.value.to ? formatDate(filter.value.to) : '--/--/----'}</span>
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    
                    {filter.type === 'number' && (
                      <NumberInput
                        min="0"
                        step="0.01"
                        placeholder={`Enter ${filter.label.toLowerCase()}...`}
                        value={typeof filter.value === 'number' ? filter.value : ''}
                        onChange={(e) => {
                          const value = e.target.value.trim()
                          const numValue = value === '' ? null : Number(value)
                          updateFieldFilter(filter.id, { value: (numValue !== null && !isNaN(numValue)) ? numValue : null })
                        }}
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      
      <div className="p-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
        {activeFiltersCount > 0 && (
          <div className="bg-info/10 border border-info/20 rounded-lg p-2 mb-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-info font-medium">
                <i className="fas fa-info-circle mr-1"></i>
                {activeFiltersCount} filter{activeFiltersCount !== 1 ? 's' : ''} active
              </span>
              <button
                onClick={handleClearAllFilters}
                className="text-info hover:text-info-dark font-medium underline"
              >
                Clear all
              </button>
            </div>
          </div>
        )}

        <button
          onClick={handleApplyFilters}
          disabled={activeFiltersCount === 0}
          className="w-full bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
        >
          <i className="fas fa-check mr-2"></i>
          Apply Filters {activeFiltersCount > 0 && `(${activeFiltersCount})`}
        </button>

        <button
          onClick={handleClearAllFilters}
          className="w-full bg-neutral-100 text-neutral-700 py-2 rounded-lg font-medium hover:bg-neutral-200 transition-colors duration-200 flex items-center justify-center text-sm mt-1"
        >
          <i className="fas fa-redo mr-2"></i>
          Reset All Filters
        </button>
      </div>
    </div>
  )
})

ZohoStyleFilterPanel.displayName = 'ZohoStyleFilterPanel'

export default ZohoStyleFilterPanel
