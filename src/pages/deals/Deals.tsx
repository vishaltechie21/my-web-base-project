import { useEffect, useState, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import { useProfile } from '../../hooks/useProfile'
import { useDebounce } from '../../hooks/useDebounce'
import Swal from 'sweetalert2'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import type { ZohoFilterData, FieldFilter } from '../../components/filters/FilterSlidebar'

type DealRow = Database['public']['Tables']['leads']['Row'] & {
  organization?: { name: string; email: string } | null;
  assigned_user?: { name: string; email: string } | null;
}

export default function Deals() {
  const navigate = useNavigate()
  const location = useLocation()
  const { data: profile } = useProfile()
  const [rows, setRows] = useState<DealRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [currentPage, setCurrentPage] = useState(1)
  
  // Filter state
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  
  // Performance optimization
  const debouncedSearchTerm = useDebounce(searchTerm, 300) // 300ms debounce

  // Determine view type based on route
  const viewType = useMemo(() => {
    if (location.pathname === '/deals/won') return 'won'
    if (location.pathname === '/deals/lost') return 'lost'
    return 'all'
  }, [location.pathname])

  // Use view-specific entity type for filter storage
  const entityTypeForFilters = useMemo(() => {
    if (viewType === 'won') return 'deals-won'
    if (viewType === 'lost') return 'deals-lost'
    return 'deals'
  }, [viewType])

  // Reset filters and filter visibility when view type changes
  useEffect(() => {
    setZohoFilters(null)
    setSearchTerm('')
    setCurrentPage(1)
    setShowZohoFilters(false) // Reset filter visibility when switching views
    setIsFilterCollapsed(false) // Reset collapse state
  }, [viewType])

  // Get stage filter based on view type
  const stageFilterValue = useMemo(() => {
    if (viewType === 'won') return 'Closed Won'
    if (viewType === 'lost') return 'Closed Lost'
    return null
  }, [viewType])

  useEffect(() => {
    let isMounted = true
    ;(async () => {
      if (!profile) return

      setLoading(true)

      let query = supabase
        .from('leads')
        .select(`
          *,
          organization:users!leads_organization_id_fkey(name, email),
          assigned_user:users!leads_assigned_to_fkey(name, email)
        `)
        .eq('is_deal', true)
        .order('created_at', { ascending: false })

      // Apply stage filter based on route
      if (stageFilterValue) {
        query = query.eq('deal_stage', stageFilterValue)
      }

      // Apply role-based filtering for deal visibility
      if (profile?.role === 'organization') {
        query = query.eq('organization_id', profile.id)
      } else if (profile?.role === 'manager') {
        // Managers can only see deals assigned to their agents
        const { data: managerAgents, error: agentsError } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', profile.id)
          .eq('role', 'agent')

        if (agentsError) throw agentsError

        const agentIds = managerAgents?.map(agent => agent.id) || []
        if (agentIds.length > 0) {
          query = query.in('assigned_to', agentIds)
        } else {
          // If manager has no agents, show no deals
          query = query.eq('id', 'no-deals-for-manager')
        }
      } else if (profile?.role === 'agent') {
        // Agents can only see deals assigned to them
        query = query.eq('assigned_to', profile.id)
      }

      const { data, error } = await query

      if (!isMounted) return
      if (error) {
        setError(error.message)
        setRows([])
      } else {
        setRows(data ?? [])
      }

      setLoading(false)
    })()
    return () => { isMounted = false }
  }, [profile?.id, profile?.role, stageFilterValue])

  // Filter rows based on search and stage
  const filteredRows = useMemo(() => {
    return rows.filter(row => {
      // Apply basic filters
      const matchesSearch = !debouncedSearchTerm ||
        (row.full_name && row.full_name.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
        `${row.first_name} ${row.last_name}`.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.email?.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.phone?.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.mobile?.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.company?.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        row.lead_source?.toLowerCase().includes(debouncedSearchTerm.toLowerCase())

      const matchesStage = stageFilter === 'all' || row.deal_stage === stageFilter

      const basicFiltersMatch = matchesSearch && matchesStage

      // Apply Zoho-style filters if active
      if (zohoFilters && zohoFilters.fieldFilters?.length > 0) {
        let zohoMatch = true

        // Apply field filters
        zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
          const fieldValue = (row as Record<string, unknown>)[filter.field]
          let filterMatch = false

          // Text filters
          if (filter.type === 'text' && typeof filter.value === 'string' && filter.value) {
            filterMatch = Boolean(fieldValue?.toString().toLowerCase().includes(filter.value.toLowerCase()))
          }
          
          // Multi-select filters (e.g., deal_stage, lead_source)
          else if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
            // Special handling for deal_stage
            if (filter.field === 'deal_stage') {
              filterMatch = filter.value.includes(String(fieldValue))
            } else {
              filterMatch = filter.value.includes(String(fieldValue))
            }
          }
          
          // Date filters
          else if (filter.type === 'date' && typeof filter.value === 'string' && filter.value) {
            const rowDate = new Date(String(fieldValue)).toISOString().split('T')[0]
            filterMatch = rowDate === filter.value
          }
          
          // Date range filters
          else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
            const rowDate = new Date(String(fieldValue))
            filterMatch = true
            
            if (typeof filter.value.from === 'string' && filter.value.from) {
              const fromDate = new Date(filter.value.from)
              filterMatch = filterMatch && rowDate >= fromDate
            }
            
            if (typeof filter.value.to === 'string' && filter.value.to) {
              const toDate = new Date(filter.value.to)
              toDate.setHours(23, 59, 59, 999)
              filterMatch = filterMatch && rowDate <= toDate
            }
          }
          
          // Number filters (e.g., deal_value)
          else if (filter.type === 'number' && typeof filter.value === 'number' && filter.value > 0) {
            const fieldNum = Number(fieldValue) || 0
            filterMatch = fieldNum >= filter.value
          }

          // Apply include/exclude logic
          if (filter.operator === 'exclude') {
            zohoMatch = zohoMatch && !filterMatch
          } else {
            zohoMatch = zohoMatch && filterMatch
          }
        })

        if (!zohoMatch) return false
      }

      return basicFiltersMatch
    })
  }, [rows, debouncedSearchTerm, stageFilter, zohoFilters])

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

  // Get active filter names for display
  const activeFilterNames = useMemo(() => {
    const filterNames: string[] = []
    
    // Add search term if active
    if (searchTerm && searchTerm.trim()) {
      filterNames.push('Search')
    }
    
    // Add Zoho filter names
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((f: FieldFilter) => {
        let isActive = false
        
        if (f.type === 'multiselect') {
          isActive = Array.isArray(f.value) && f.value.length > 0
        } else if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
          isActive = Boolean(f.value.from || f.value.to)
        } else if (f.type === 'number') {
          isActive = typeof f.value === 'number' && f.value > 0
        } else {
          isActive = Boolean(f.value)
        }
        
        if (isActive) {
          filterNames.push(f.label)
        }
      })
    }
    
    return filterNames
  }, [searchTerm, zohoFilters])

  // Zoho filter handlers
  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    setCurrentPage(1) // Reset to first page when filters change
    setShowZohoFilters(false) // Hide filter sidebar after applying
  }

  const handleClearZohoFilters = () => {
    setZohoFilters(null)
    setSearchTerm('')
    // Clear Zoho filters from localStorage
    try {
      const entityTypeKey = viewType === 'won' ? 'deals-won' : viewType === 'lost' ? 'deals-lost' : 'deals'
      localStorage.removeItem(`filters-${entityTypeKey}`)
    } catch (error) {
      console.error('Failed to clear saved filters from localStorage:', error)
    }
    setCurrentPage(1)
  }

  const handleClearAllFilters = () => {
    handleClearZohoFilters()
  }

  const handleExportFilteredResults = async (format: 'csv' | 'excel' | 'json') => {
    try {
      const data = filteredRows.map(row => ({
        'Deal Name': row.full_name || `${row.first_name || ''} ${row.last_name || ''}`.trim(),
        'Email': row.email || '',
        'Phone': row.phone || '',
        'Deal Stage': row.deal_stage || '',
        'Deal Value': row.deal_value || '',
        'Company': row.company || '',
        'Status': row.status || '',
        'Created': new Date(row.created_at).toLocaleDateString()
      }))

      if (format === 'csv') {
        const csvContent = [
          Object.keys(data[0] || {}).join(','),
          ...data.map(row => Object.values(row).map(val => `"${val}"`).join(','))
        ].join('\n')
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = `deals-${new Date().toISOString().split('T')[0]}.csv`
        link.click()
      } else if (format === 'json') {
        const jsonContent = JSON.stringify(data, null, 2)
        const blob = new Blob([jsonContent], { type: 'application/json' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = `deals-${new Date().toISOString().split('T')[0]}.json`
        link.click()
      }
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
    navigate(`/leads/profile/${dealId}`)
  }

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

  const dealStages = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost']

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Filter Sidebar */}
      {showZohoFilters && (
        <div 
          className={`${(isFilterCollapsed && !isFilterHovered) ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <ZohoStyleFilterPanel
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
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mr-4 shadow-lg ${
                  viewType === 'won' ? 'bg-success' :
                  viewType === 'lost' ? 'bg-error' :
                  'bg-primary'
                }`}>
                  <i className={`fas text-white text-xl ${
                    viewType === 'won' ? 'fa-check-circle' :
                    viewType === 'lost' ? 'fa-times-circle' :
                    'fa-handshake'
                  }`}></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                    {viewType === 'won' ? 'Won Deals Management' :
                     viewType === 'lost' ? 'Lost Deals Management' :
                     'Deals Management'}
                  </h1>
                  <p className="text-neutral-600 text-lg">
                    {viewType === 'won' ? 'View and manage successfully closed deals' :
                     viewType === 'lost' ? 'View and analyze deals that were closed as lost' :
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
                      'Search deals...'
                    }
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                {/* Filter Toggle Button */}
                <button
                  onClick={() => {
                    if (activeZohoFiltersCount > 0) {
                      setShowZohoFilters(true);
                    } else {
                      setShowZohoFilters(!showZohoFilters);
                    }
                  }}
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
          {/* End Header */}
        </div>

        {/* Results Summary */}
        {(filteredRows.length !== rows.length || activeZohoFiltersCount > 0 || searchTerm) && (
          <div className="bg-primary-50 border-l-4 border-primary shadow-md rounded-lg p-4 mb-6 animate-in fade-in-0 slide-in-from-top-2 duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center">
                <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center mr-3">
                  <i className="fas fa-filter text-white text-sm"></i>
                </div>
                <div>
                  <span className="text-primary font-semibold text-sm block">
                    Filters Active{activeFilterNames.length > 0 && `: ${activeFilterNames.join(', ')}`}
                  </span>
                  <span className="text-primary font-medium text-sm">
                    Showing {filteredRows.length} of {rows.length} deals
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => handleExportFilteredResults('csv')}
                  className="text-sm text-info hover:text-info-dark font-medium transition-colors duration-200 cursor-pointer"
                >
                  <i className="fas fa-download mr-1"></i>
                  Export Results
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

          {/* Table */}
          <div className="bg-white rounded-lg shadow-lg border overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
            </div>
            <p className="text-neutral-600 text-lg">
              {viewType === 'won' ? 'Loading won deals...' :
               viewType === 'lost' ? 'Loading lost deals...' :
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
                   'Error Loading Deals'}
                </h3>
                <p className="text-error">{error}</p>
              </div>
            </div>
          </div>
        ) : totalItems === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-neutral-100 rounded-full mb-4">
              <i className={`fas text-neutral-400 text-2xl ${
                viewType === 'won' ? 'fa-check-circle' :
                viewType === 'lost' ? 'fa-times-circle' :
                'fa-handshake'
              }`}></i>
            </div>
            <h3 className="text-lg font-semibold text-neutral-900 mb-2">
              {viewType === 'won' ? 'No won deals found' :
               viewType === 'lost' ? 'No lost deals found' :
               'No deals found'}
            </h3>
            <p className="text-neutral-600 mb-4">
              {viewType === 'won' ? 'There are no deals with Closed Won status yet.' :
               viewType === 'lost' ? 'There are no deals with Closed Lost status yet.' :
               'Get started by converting qualified leads to deals.'}
            </p>
            <button
              onClick={() => navigate(-1)}
              className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-arrow-left mr-2"></i>
              Go Back
            </button>
          </div>
        ) : (
          <div>
            {/* Items per page selector */}
            <div className="px-6 py-3 border-b border-neutral-200 bg-neutral-50 flex justify-between items-center">
              <span className="text-sm font-medium text-neutral-600">
                Showing {startIndex + 1}-{Math.min(endIndex, totalItems)} of {totalItems} items
              </span>
              <div className="flex items-center space-x-2 bg-primary/5 px-4 py-2 rounded-lg">
                <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                  <i className="fas fa-list-ul text-primary"></i>
                  Show:
                </label>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value))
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
            <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200">
              <thead className="bg-neutral-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-user mr-2"></i>
                    Deal Name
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
                    <i className="fas fa-chart-line mr-2"></i>
                    Stage
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-indian-rupee-sign mr-2"></i>
                    Deal Value
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-user-tie mr-2"></i>
                    Assigned To
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    <i className="fas fa-calendar mr-2"></i>
                    Created
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-neutral-200">
                {paginatedRows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-neutral-50 transition-all duration-200 cursor-pointer"
                    onClick={() => handleRowClick(row.id)}
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center mr-3 ${
                          viewType === 'won' ? 'bg-success/10' :
                          viewType === 'lost' ? 'bg-error/10' :
                          'bg-primary/10'
                        }`}>
                          <i className={`fas ${
                            viewType === 'won' ? 'fa-check-circle text-success' :
                            viewType === 'lost' ? 'fa-times-circle text-error' :
                            'fa-handshake text-primary'
                          }`}></i>
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-neutral-900">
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
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStageColor(row.deal_stage)}`}>
                        {row.deal_stage || 'Qualified'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                      {row.deal_value ? (
                        <span className="font-semibold text-success flex items-center">
                          <i className="fas fa-indian-rupee-sign text-success mr-1"></i>
                          {Number(row.deal_value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      ) : (
                        <span className="text-neutral-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                      {row.assigned_user?.name || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                      {new Date(row.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            {/* Pagination Controls */}
            {totalItems > 0 && (
              <div className="px-6 py-4 border-t border-neutral-200 bg-white">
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
      {/* End Main Content */}
    </div>
  )
}