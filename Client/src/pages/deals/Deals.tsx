import { useEffect, useState, useMemo, useRef } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { fetchDealsBoardRows, fetchDealsStageCounts, bulkDeleteDeals } from '../../services/dealsBoardApi'
import { useProfile } from '../../hooks/useProfile'
import { usePermissions } from '../../components/layout/permissions-context'
import { useDebounce } from '../../hooks/useDebounce'
import { useFilterClearGuard } from '../../hooks/useUnsavedChangesPrompt'
import { QuotationService } from '../../services/quotationService'
import Swal from 'sweetalert2'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import Tooltip from '../../components/Tooltip'
import type { ZohoFilterData, FieldFilter, ZohoStyleFilterPanelHandle } from '../../components/filters/FilterSlidebar'
import { formatDate } from '../../utils/dateFormat'
import DealSourceStats from '../../components/DealSourceStats'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../utils/pagination'
import { removeSingleZohoFilterValue } from '../../utils/zohoFilters'
import { DEAL_EXPORT_FIELDS, ExportUtils } from '../../utils/exportUtils'
import Loader from '../../components/Loader'

export interface DealRow {
  id: string
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  phone?: string | null
  mobile?: string | null
  company?: string | null
  lead_source?: string | null
  ad_platform?: string | null
  deal_stage?: string | null
  subsource?: string | null
  deal_value?: number | string | null
  assigned_user?: { name?: string | null } | null
  created_at: string
  reopenRequest?: {
    requestedBy?: string | null
    requestedByRole?: string | null
    reason?: string | null
    requestedStage?: string | null
    requestedAt?: string | null
  } | null
  [key: string]: unknown
}

const MAX_REASON_PREVIEW_LENGTH = 140

const truncateReasonText = (text: string, maxLength = MAX_REASON_PREVIEW_LENGTH): string => {
  if (!text) return ''
  if (text.length <= maxLength) return text
  const safeLength = Math.max(maxLength - 3, 0)
  return `${text.slice(0, safeLength)}...`
}

export default function Deals() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()

  // Selection State
  const [selectedDeals, setSelectedDeals] = useState<Set<string>>(new Set())
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [showSelectionDropdown, setShowSelectionDropdown] = useState(false)

  // View Type
  const viewType = useMemo(() => {
    const path = location.pathname
    if (path.endsWith('/deals/won')) return 'won'
    if (path.endsWith('/deals/lost')) return 'lost'
    if (path.endsWith('/deals/reopen') || path.endsWith('/deals/reopen-requests')) return 'reopen'
    return 'all'
  }, [location.pathname])

  const entityTypeForFilters = useMemo(() => {
    if (viewType === 'won') return 'deals-won'
    if (viewType === 'lost') return 'deals-lost'
    if (viewType === 'reopen') return 'deals-reopen'
    return 'deals'
  }, [viewType])

  const [rows, setRows] = useState<DealRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters State
  const [searchTerm, setSearchTerm] = useState(() => sessionStorage.getItem(`${entityTypeForFilters}-searchTerm`) || '')
  const [stageFilter, setStageFilter] = useState(() => sessionStorage.getItem(`${entityTypeForFilters}-stageFilter`) || 'all')
  const [dealSourceFilter, setDealSourceFilter] = useState(() => sessionStorage.getItem(`${entityTypeForFilters}-dealSourceFilter`) || 'all')
  const [itemsPerPage, setItemsPerPage] = useState(() => getItemsPerPageFromSearchParams(searchParams))
  const [currentPage, setCurrentPage] = useState(1)

  // Deal counts by stage
  const [counts, setCounts] = useState({
    total: 0,
    qualified: 0,
    siteVisit: 0,
    quotation: 0,
    negotiation: 0,
    other: 0
  })

  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(() => {
    try {
      const saved = sessionStorage.getItem(`${entityTypeForFilters}-zohoFilters`)
      return saved ? JSON.parse(saved) : null
    } catch { return null }
  })
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [exportFormat, setExportFormat] = useState<'csv' | 'excel' | 'json'>('csv')
  const zohoFilterPanelRef = useRef<ZohoStyleFilterPanelHandle | null>(null)

  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  // Fetch Logic
  useEffect(() => {
    let isMounted = true
    const fetchData = async () => {
      if (!profile) return
      setLoading(true)
      try {
        const stageFilterValue = viewType === 'won' ? 'Closed Won' : viewType === 'lost' ? 'Closed Lost' : null
        const rawRows = await fetchDealsBoardRows({ viewType, stageFilter, stageFilterValue })
        if (isMounted) setRows(rawRows as DealRow[])
        
        if (viewType === 'all') {
          const c = await fetchDealsStageCounts()
          if (isMounted) setCounts({
            total: c.totalDealsCount,
            qualified: c.qualifiedCount,
            siteVisit: c.siteVisitCount,
            quotation: c.quotationCount,
            negotiation: c.negotiationCount,
            other: c.otherDealsCount
          })
        }
      } catch (err) {
        if (isMounted) setError(err instanceof Error ? err.message : 'Failed to load deals')
      } finally {
        if (isMounted) setLoading(false)
      }
    }
    fetchData()
    return () => { isMounted = false }
  }, [profile, viewType, stageFilter])

  // Handlers
  const handleSelectAllDeals = () => {
    const pageIds = paginatedRows.map(row => row.id)
    const isPageSelected = pageIds.length > 0 && pageIds.every(id => selectedDeals.has(id))
    setSelectedDeals(prev => {
      const next = new Set(prev)
      if (isPageSelected) pageIds.forEach(id => next.delete(id))
      else pageIds.forEach(id => next.add(id))
      return next
    })
  }

  const handleSelectDeal = (dealId: string) => {
    setSelectedDeals(prev => {
      const next = new Set(prev)
      if (next.has(dealId)) next.delete(dealId)
      else next.add(dealId)
      return next
    })
  }

  const handleBulkDelete = async () => {
    if (selectedDeals.size === 0) return
    const result = await Swal.fire({
      title: 'Delete Selected Deals?',
      text: `Permanently delete ${selectedDeals.size} deals?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Yes, delete!'
    })
    if (result.isConfirmed) {
      try {
        setLoading(true)
        await bulkDeleteDeals(Array.from(selectedDeals))
        setRows(prev => prev.filter(r => !selectedDeals.has(r.id)))
        setSelectedDeals(new Set())
        setIsSelectionMode(false)
        await Swal.fire('Deleted!', 'Deals removed.', 'success')
      } catch {
        await Swal.fire('Error', 'Deletion failed.', 'error')
      } finally {
        setLoading(false)
      }
    }
  }

  const handleClearAllFilters = () => {
    setZohoFilters(null)
    setSearchTerm('')
    setStageFilter('all')
    setDealSourceFilter('all')
    setCurrentPage(1)
  }

  const filteredRows = useMemo(() => {
    return rows.filter(row => {
      const searchTermLower = debouncedSearchTerm.toLowerCase()
      const matchesSearch = !debouncedSearchTerm || 
        (row.full_name?.toLowerCase().includes(searchTermLower)) ||
        (row.email?.toLowerCase().includes(searchTermLower)) ||
        (row.phone?.toLowerCase().includes(searchTermLower))
      
      const matchesStage = stageFilter === 'all' ? true : row.deal_stage === stageFilter
      return matchesSearch && matchesStage
    })
  }, [rows, debouncedSearchTerm, stageFilter])

  const startIndex = (currentPage - 1) * itemsPerPage
  const paginatedRows = filteredRows.slice(startIndex, startIndex + itemsPerPage)
  const totalItems = filteredRows.length

  const getStageStyles = (stage: string | null | undefined) => {
    switch (stage) {
      case 'Qualified': return 'bg-emerald-50 text-emerald-700 border-emerald-200'
      case 'Site Visit': return 'bg-blue-50 text-blue-700 border-blue-200'
      case 'Quotation': return 'bg-amber-50 text-amber-700 border-amber-200'
      case 'Negotiation': return 'bg-purple-50 text-purple-700 border-purple-200'
      case 'Closed Won': return 'bg-emerald-600 text-white border-emerald-600'
      case 'Closed Lost': return 'bg-rose-600 text-white border-rose-600'
      default: return 'bg-slate-50 text-slate-600 border-slate-200'
    }
  }

  return (
    <div className="flex w-full min-h-screen bg-neutral-50/50">
      {/* Filters Sidebar */}
      <div
        className={`flex-shrink-0 overflow-hidden transition-all duration-500 ease-in-out relative z-[60] ${showZohoFilters ? 'w-80 mr-6' : 'w-0 mr-0'}`}
      >
        <ZohoStyleFilterPanel
          ref={zohoFilterPanelRef}
          entityType="deals"
          userRole={profile?.role || 'agent'}
          userId={profile?.id || ''}
          onApplyFilters={handleApplyZohoFilters}
          onClearFilters={() => setZohoFilters(null)}
          onClose={() => setShowZohoFilters(false)}
        />
      </div>

      <div className="flex-1 min-w-0 p-8 space-y-10">
        {/* Premium Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-emerald-600 rounded-[1.25rem] flex items-center justify-center shadow-xl shadow-emerald-200 ring-4 ring-emerald-50">
                <i className={`fas ${viewType === 'won' ? 'fa-award' : 'fa-handshake'} text-white text-2xl`}></i>
              </div>
              <div>
                <h1 className="text-4xl font-black text-neutral-900 tracking-tight">
                  {viewType === 'won' ? 'Won Opportunities' : viewType === 'lost' ? 'Lost Analysis' : 'Revenue Pipeline'}
                </h1>
                <p className="text-neutral-500 font-bold text-lg mt-1">
                  Manage and track high-value real estate conversions.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative group">
              <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-emerald-500 transition-colors"></i>
              <input
                type="text"
                placeholder="Search deals..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-11 pr-6 py-3.5 bg-white border border-neutral-200 rounded-2xl focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 w-80 shadow-sm transition-all font-bold text-neutral-700"
              />
            </div>
            <button
              onClick={() => setShowZohoFilters(!showZohoFilters)}
              className={`p-3.5 rounded-2xl border transition-all duration-300 ${showZohoFilters ? 'bg-emerald-600 border-emerald-600 text-white shadow-lg shadow-emerald-200' : 'bg-white border-neutral-200 text-neutral-600 hover:border-emerald-500 hover:text-emerald-500'}`}
            >
              <i className="fas fa-sliders-h text-xl"></i>
            </button>
          </div>
        </div>

        {/* Pipeline Overview - Horizontal Funnel */}
        {viewType === 'all' && (
          <div className="bg-white rounded-[2.5rem] p-8 border border-neutral-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-xl font-black text-neutral-900 flex items-center gap-3">
                <div className="w-2 h-8 bg-emerald-500 rounded-full"></div>
                Pipeline Overview
              </h2>
              <div className="px-4 py-2 bg-emerald-50 rounded-xl text-emerald-700 text-xs font-black uppercase tracking-widest">
                Real-time metrics
              </div>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
              {[
                { label: 'Qualified', count: counts.qualified, color: 'emerald', icon: 'fa-check-double' },
                { label: 'Site Visit', count: counts.siteVisit, color: 'blue', icon: 'fa-map-location-dot' },
                { label: 'Negotiation', count: counts.negotiation, color: 'purple', icon: 'fa-handshake-angle' },
                { label: 'Quotation', count: counts.quotation, color: 'amber', icon: 'fa-file-invoice-dollar' },
                { label: 'Closed Won', count: '-', color: 'emerald', icon: 'fa-trophy', bg: 'bg-emerald-600 text-white' },
                { label: 'Closed Lost', count: '-', color: 'rose', icon: 'fa-circle-xmark' }
              ].map((stage, i) => (
                <button
                  key={stage.label}
                  onClick={() => handleStageCardClick(stage.label)}
                  className={`group relative p-6 rounded-3xl border transition-all duration-500 text-left ${
                    stageFilter === stage.label 
                    ? 'bg-neutral-900 border-neutral-900 shadow-2xl scale-[1.02]' 
                    : 'bg-neutral-50 border-neutral-100 hover:border-emerald-500/50 hover:bg-white hover:shadow-xl'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 transition-transform group-hover:scale-110 ${
                    stageFilter === stage.label ? 'bg-emerald-500 text-white' : `bg-${stage.color}-50 text-${stage.color}-600`
                  }`}>
                    <i className={`fas ${stage.icon} text-lg`}></i>
                  </div>
                  <div className={`text-[10px] font-black uppercase tracking-widest mb-1 ${stageFilter === stage.label ? 'text-neutral-400' : 'text-neutral-400'}`}>
                    {stage.label}
                  </div>
                  <div className={`text-2xl font-black ${stageFilter === stage.label ? 'text-white' : 'text-neutral-900'}`}>
                    {stage.count}
                  </div>
                  {i < 5 && (
                    <div className="hidden lg:block absolute -right-3 top-1/2 -translate-y-1/2 text-neutral-200">
                      <i className="fas fa-chevron-right"></i>
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Source Stats */}
        {viewType === 'all' && (
          <div className="bg-white rounded-[2.5rem] p-8 border border-neutral-100 shadow-sm overflow-hidden">
             <div className="flex items-center justify-between mb-8">
              <h2 className="text-xl font-black text-neutral-900 flex items-center gap-3">
                <div className="w-2 h-8 bg-teal-500 rounded-full"></div>
                Traffic Sources
              </h2>
            </div>
            <DealSourceStats 
              onCardClick={handleCardClick}
              activeFilter={dealSourceFilter}
              userRole={profile?.role}
            />
          </div>
        )}

        {/* Main Table Container */}
        <div className="bg-white rounded-[2.5rem] border border-neutral-100 shadow-sm overflow-hidden">
          {/* Table Header Controls */}
          <div className="px-8 py-6 bg-neutral-50/50 border-b border-neutral-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
             <div className="flex items-center gap-4">
               {isSelectionMode && (
                 <div className="flex items-center gap-3 animate-in fade-in slide-in-from-left-4">
                   <button 
                     onClick={handleSelectAllDeals}
                     className="px-4 py-2 bg-neutral-900 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-black transition-all"
                   >
                     Select Page
                   </button>
                   {selectedDeals.size > 0 && (
                     <button 
                       onClick={handleBulkDelete}
                       className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-rose-700 shadow-lg shadow-rose-200 transition-all"
                     >
                       Delete ({selectedDeals.size})
                     </button>
                   )}
                 </div>
               )}
               {!isSelectionMode && (
                 <button 
                   onClick={() => setIsSelectionMode(true)}
                   className="px-6 py-2.5 bg-white border border-neutral-200 rounded-xl text-xs font-black uppercase tracking-widest text-neutral-600 hover:border-emerald-500 hover:text-emerald-500 transition-all"
                 >
                   Bulk Actions
                 </button>
               )}
               {isSelectionMode && (
                 <button 
                   onClick={() => { setIsSelectionMode(false); setSelectedDeals(new Set()); }}
                   className="text-neutral-400 hover:text-neutral-600"
                 >
                   <i className="fas fa-times text-xl"></i>
                 </button>
               )}
             </div>

             <div className="flex items-center gap-6">
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Show</span>
                  <select 
                    value={itemsPerPage}
                    onChange={(e) => setItemsPerPage(Number(e.target.value))}
                    className="bg-transparent font-black text-neutral-900 focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
                <div className="h-6 w-px bg-neutral-200"></div>
                <div className="flex items-center gap-2">
                   <button 
                     disabled={currentPage === 1}
                     onClick={() => setCurrentPage(prev => prev - 1)}
                     className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:bg-neutral-100 disabled:opacity-30"
                   >
                     <i className="fas fa-chevron-left"></i>
                   </button>
                   <span className="text-xs font-black text-neutral-900 px-3 py-1 bg-white rounded-lg border border-neutral-100 shadow-sm">
                     {currentPage} / {Math.max(1, Math.ceil(totalItems / itemsPerPage))}
                   </span>
                   <button 
                     disabled={currentPage >= Math.ceil(totalItems / itemsPerPage)}
                     onClick={() => setCurrentPage(prev => prev + 1)}
                     className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:bg-neutral-100 disabled:opacity-30"
                   >
                     <i className="fas fa-chevron-right"></i>
                   </button>
                </div>
             </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-neutral-50/50">
                  {isSelectionMode && <th className="w-16 px-8 py-6"></th>}
                  {[
                    { label: 'Opportunity', icon: 'fa-user' },
                    { label: 'Contact', icon: 'fa-envelope' },
                    { label: 'Source', icon: 'fa-bullhorn' },
                    { label: 'Pipeline Stage', icon: 'fa-chart-pie' },
                    { label: 'Deal Value', icon: 'fa-indian-rupee-sign' },
                    { label: 'Assigned Agent', icon: 'fa-user-tie' },
                    { label: 'Timeline', icon: 'fa-clock' }
                  ].map((col) => (
                    <th key={col.label} className="px-8 py-6 text-left">
                      <div className="flex items-center gap-2 text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                        <i className={`fas ${col.icon} text-emerald-500/50`}></i>
                        {col.label}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-24 text-center">
                      <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mx-auto mb-4"></div>
                      <p className="text-sm font-black text-neutral-400 uppercase tracking-widest">Synchronizing Deals...</p>
                    </td>
                  </tr>
                ) : paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-32 text-center">
                      <div className="w-20 h-20 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-6">
                        <i className="fas fa-inbox text-neutral-200 text-3xl"></i>
                      </div>
                      <h3 className="text-xl font-black text-neutral-900 mb-2">Empty Pipeline</h3>
                      <p className="text-neutral-400 font-bold">No deals matched your current filters.</p>
                    </td>
                  </tr>
                ) : paginatedRows.map((row) => (
                  <tr 
                    key={row.id} 
                    className="group hover:bg-emerald-50/30 transition-all duration-300 cursor-pointer"
                    onClick={() => handleRowClick(row.id)}
                  >
                    {isSelectionMode && (
                      <td className="px-8 py-6" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedDeals.has(row.id)}
                          onChange={() => handleSelectDeal(row.id)}
                          className="w-5 h-5 rounded-lg border-neutral-300 text-emerald-600 focus:ring-emerald-500/20 transition-all cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-neutral-100 rounded-2xl flex items-center justify-center font-black text-neutral-400 uppercase group-hover:bg-emerald-100 group-hover:text-emerald-600 transition-colors">
                          {row.full_name?.charAt(0) || 'D'}
                        </div>
                        <div>
                          <div className="text-base font-black text-neutral-900 tracking-tight group-hover:text-emerald-700 transition-colors">
                            {row.full_name || 'Unnamed Deal'}
                          </div>
                          <div className="text-xs font-bold text-neutral-400 mt-0.5">
                            {row.company || 'Private Individual'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-neutral-700 flex items-center gap-2">
                          <i className="fas fa-envelope text-neutral-300 text-[10px]"></i>
                          {row.email || '—'}
                        </div>
                        <div className="text-sm font-bold text-neutral-700 flex items-center gap-2">
                          <i className="fas fa-phone text-neutral-300 text-[10px]"></i>
                          {row.phone || row.mobile || '—'}
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-black text-neutral-900 uppercase tracking-tighter">
                          {row.ad_platform === 'website' ? 'Website' : (row.lead_source || 'Unknown')}
                        </span>
                        <span className="text-[10px] font-bold text-neutral-400">
                          {row.subsource || 'Organic'}
                        </span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={`inline-flex items-center px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all ${getStageStyles(row.deal_stage)}`}>
                        {row.deal_stage || 'Qualified'}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div className="text-lg font-black text-neutral-900 tracking-tight">
                        ₹{row.deal_value ? Number(row.deal_value).toLocaleString() : '0'}
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-neutral-50 border border-neutral-100 rounded-full flex items-center justify-center">
                          <i className="fas fa-user-tie text-neutral-400 text-[10px]"></i>
                        </div>
                        <span className="text-sm font-bold text-neutral-700">
                          {row.assigned_user?.name || 'Unassigned'}
                        </span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                       <div className="text-xs font-bold text-neutral-400">
                         {formatDate(row.created_at)}
                       </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )

  // Sub-handlers for filters
  function handleApplyZohoFilters(filters: ZohoFilterData) {
    setZohoFilters(filters)
    setShowZohoFilters(false)
    setCurrentPage(1)
  }

  function handleStageCardClick(stage: string) {
    setStageFilter(prev => prev === stage ? 'all' : stage)
    setCurrentPage(1)
  }

  function handleCardClick(source: string) {
    setDealSourceFilter(prev => prev === source ? 'all' : source)
    setCurrentPage(1)
  }

  function handleRowClick(dealId: string) {
    navigate(`/deals/profile/${dealId}`, { state: { backTo: `${location.pathname}${location.search}` } })
  }

  function handleRemoveSingleFilter(filter: any, rawValue?: string) {
    if (filter.kind === 'search') setSearchTerm('')
    else if (filter.kind === 'stage') setStageFilter('all')
    else if (filter.kind === 'deal_source_basic') setDealSourceFilter('all')
  }
}
