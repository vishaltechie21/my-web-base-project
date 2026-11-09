import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import Loader from '@shared/components/Loader'
import { StatCard } from '@hrms/dashboard/components/StatCard'
import {
  fetchRecruitmentApplications,
  fetchRecruitmentStats,
  type RecruitmentApplication,
  type RecruitmentDashboardStats,
  type RecruitmentStatus,
} from '@hrms/recruitment/api/recruitmentService'
import ZohoStyleFilterPanel from '@shared/components/filters/FilterSlidebar'
import type { ZohoFilterData, FieldFilter, ZohoStyleFilterPanelHandle } from '@shared/components/filters/FilterSlidebar'
import { CustomSelect } from '@shared/components/ui/CustomSelect'
import { removeSingleZohoFilterValue } from '@shared/utils/zohoFilters'
import { pageAgentsFromUserRows } from '@shared/utils/pageAgentOptions'

const STATUS_LABELS: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  in_progress: { label: 'In Progress', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200', icon: 'fa-spinner' },
  completed: { label: 'Completed', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200', icon: 'fa-check-double' },
  offer_accepted: { label: 'Offer Accepted', color: 'text-teal-700', bg: 'bg-teal-50 border-teal-200', icon: 'fa-handshake' },
  onboarded: { label: 'Onboarded', color: 'text-green-700', bg: 'bg-green-50 border-green-200', icon: 'fa-user-check' },
  rejected: { label: 'Rejected', color: 'text-red-700', bg: 'bg-red-50 border-red-200', icon: 'fa-times-circle' },
}

export default function RecruitmentDashboard() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [applications, setApplications] = useState<RecruitmentApplication[]>([])
  const [stats, setStats] = useState<RecruitmentDashboardStats>({
    total: 0, in_progress: 0, completed: 0, offer_accepted: 0, onboarded: 0, rejected: 0,
  })
  const [filterStatus, setFilterStatus] = useState<RecruitmentStatus | 'all'>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const zohoFilterPanelRef = useRef<ZohoStyleFilterPanelHandle | null>(null)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'in_progress', 'completed', 'onboarded', 'rejected'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_recruitment_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['total', 'in_progress', 'completed', 'onboarded', 'rejected']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading recruitment metrics card order:', e)
        }
      }
      setCardOrder(['total', 'in_progress', 'completed', 'onboarded', 'rejected'])
    }
  }, [profile?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`hrms_recruitment_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
  }

  const handleClearZohoFilters = () => {
    setZohoFilters(null)
    setSearchTerm('')
  }

  const activeZohoFiltersCount = zohoFilters && zohoFilters.fieldFilters
    ? zohoFilters.fieldFilters.filter((f: FieldFilter) => {
      if (f.type === 'multiselect') return Array.isArray(f.value) && f.value.length > 0
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) return f.value.from || f.value.to
      if (f.type === 'number') return typeof f.value === 'number' && f.value > 0
      return f.value
    }).length
    : 0

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(15)

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
  }

  // Check if filter bar should be shown
  const shouldShowFilterBar = Boolean(searchTerm) || (filterStatus !== 'all') || activeZohoFiltersCount > 0

  // Filter Details logic
  interface FilterDetail {
    key: string
    kind: 'search' | 'status' | 'zoho'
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
      filterDetails.push({ key: 'search', kind: 'search', name: 'Search', subFilters: [searchTerm.trim()] })
    }

    if (filterStatus !== 'all') {
      const label = STATUS_LABELS[filterStatus]?.label || filterStatus
      filterDetails.push({ key: 'status', kind: 'status', name: 'Status', subFilters: [label] })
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
            if (f.value.from) { subFilters.push(`From: ${f.value.from}`); rawSubFilters.push('from') }
            if (f.value.to) { subFilters.push(`To: ${f.value.to}`); rawSubFilters.push('to') }
          }
        } else if (f.type === 'number' || f.type === 'date') {
          isActive = Boolean(f.value)
          if (isActive && f.value !== null) {
            subFilters = [f.value.toString()]
            rawSubFilters = [f.value.toString()]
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
  }, [searchTerm, filterStatus, zohoFilters])

  const activeFilterNames = useMemo(() => activeFilterDetails.map(f => f.name), [activeFilterDetails])

  const handleRemoveSingleFilter = (filter: FilterDetail, rawValue?: string) => {
    if (filter.kind === 'search') {
      setSearchTerm('')
      return
    }
    if (filter.kind === 'status') {
      setFilterStatus('all')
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
      return next
    })
  }

  const handleClearAdvancedFilters = () => {
    setSearchTerm('')
    setFilterStatus('all')
    handleClearZohoFilters()
  }

  const hasAccess = profile && ['administrator', 'organization', 'hr'].includes(profile.role)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [appList, dashStats] = await Promise.all([
        fetchRecruitmentApplications(filterStatus !== 'all' ? { status: filterStatus } : undefined),
        fetchRecruitmentStats(),
      ])
      setApplications(appList)
      setStats(dashStats)
    } catch (err) {
      console.error('Error loading recruitment data:', err)
    } finally {
      setLoading(false)
    }
  }, [filterStatus])

  useEffect(() => {
    if (profile) loadData()
  }, [profile, loadData])

  const filteredApplications = useMemo(() => {
    let result = applications

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase()
      result = result.filter(
        (app) =>
          (app.job_application?.candidate_name || '').toLowerCase().includes(term) ||
          (app.job_application?.candidate_email || '').toLowerCase().includes(term) ||
          (app.job_application?.position_applied || '').toLowerCase().includes(term) ||
          (app.current_stage?.stage_name || '').toLowerCase().includes(term)
      )
    }

    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach(f => {
        if (!f.active) return
        
        if (f.id === 'candidate_name' && typeof f.value === 'string' && f.value) {
          const term = f.value.toLowerCase()
          result = result.filter(app => app.job_application?.candidate_name.toLowerCase().includes(term))
        }
        if (f.id === 'candidate_email' && typeof f.value === 'string' && f.value) {
          const term = f.value.toLowerCase()
          result = result.filter(app => app.job_application?.candidate_email.toLowerCase().includes(term))
        }
        if (f.id === 'position_applied' && typeof f.value === 'string' && f.value) {
          const term = f.value.toLowerCase()
          result = result.filter(app => app.job_application?.position_applied?.toLowerCase().includes(term))
        }
        if (f.id === 'status' && Array.isArray(f.value) && f.value.length > 0) {
          const statuses = f.value.map(v => String(v))
          result = result.filter(app => statuses.includes(app.status))
        }
        if (f.id === 'assigned_hr_id' && Array.isArray(f.value) && f.value.length > 0) {
          const hrs = f.value.map(v => String(v).toLowerCase())
          result = result.filter(app => app.assigned_hr && hrs.includes(app.assigned_hr.name.toLowerCase()))
        }
      })
    }

    return result
  }, [applications, searchTerm, zohoFilters])

  const totalPages = Math.ceil(filteredApplications.length / itemsPerPage)
  const paginatedList = filteredApplications.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  const pageAgentOptions = useMemo(
    () => pageAgentsFromUserRows(
      paginatedList.map((app) => ({
        user_id: app.assigned_hr_id,
        user: app.assigned_hr,
      }))
    ),
    [paginatedList]
  )

  if (loading || !profile) return <Loader />

  if (!hasAccess) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p className="text-neutral-500 text-lg">You don't have access to this section.</p>
      </div>
    )
  }

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
      {/* Sidebar for filters */}
      <div
        className={`flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-2xl rounded-lg transition-all duration-500 ease-in-out relative z-[60] bg-white ${showFilters ? 'w-80 mr-5 opacity-100' : 'w-0 mr-0 opacity-0'}`}
      >
        <ZohoStyleFilterPanel
          ref={zohoFilterPanelRef}
          entityType="recruitment"
          userRole={profile?.role || 'administrator'}
          userId={profile?.id || ''}
          organizationId={profile?.organization_id || undefined}
          onApplyFilters={handleApplyZohoFilters}
          onClearFilters={handleClearZohoFilters}
          activeFilterCount={activeZohoFiltersCount}
          onClose={() => setShowFilters(false)}
          disablePersistence={true}
          pageAgentOptions={pageAgentOptions}
        />
      </div>

      <div className="w-full max-w-7xl mx-auto">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8 gap-4">
            <div className="flex flex-col">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-user-tie text-white text-xl"></i>
                </div>
                <h1 className="text-4xl font-bold text-neutral-800">
                  Hiring
                </h1>
              </div>
              <p className="text-neutral-600 text-lg mt-2">
                Track shortlisted candidates through hiring stages
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={loadData}
                disabled={loading}
                className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-success text-white hover:bg-success-dark disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className={`fas fa-sync-alt mr-2 ${loading ? 'fa-spin' : ''}`}></i>
                Refresh
              </button>

              <div className="relative">
                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                <input
                  type="text"
                  placeholder="Search by candidate, position..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                />
              </div>

              <div className="relative group">
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${showFilters
                    ? 'bg-white text-primary border-2 border-primary shadow-md'
                    : 'bg-primary text-white border-2 border-primary hover:bg-primary-dark hover:shadow-lg'
                    } relative`}
                >
                  <i className={`fas fa-filter mr-2 ${showFilters ? 'text-primary' : 'text-white'}`}></i>
                  <span>{showFilters ? 'Hide Filters' : 'Show Filters'}</span>
                  {activeZohoFiltersCount > 0 && (
                    <span className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${showFilters ? 'bg-primary/10 text-primary' : 'bg-white/20 text-white'}`}>
                      {activeZohoFiltersCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-4 my-10">
            {cardOrder.map((key, index) => {
              switch (key) {
                case 'total':
                  return (
                    <StatCard
                      key={key}
                      title="Total"
                      value={stats.total}
                      icon="fa-solid fa-users"
                      variant="primary"
                      minimal={true}
                      onClick={() => setFilterStatus('all')}
                      isActive={filterStatus === 'all'}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
                    />
                  )
                case 'in_progress':
                  return (
                    <StatCard
                      key={key}
                      title="In Progress"
                      value={stats.in_progress}
                      icon="fa-solid fa-spinner"
                      variant="info"
                      minimal={true}
                      onClick={() => setFilterStatus('in_progress')}
                      isActive={filterStatus === 'in_progress'}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
                    />
                  )
                case 'completed':
                  return (
                    <StatCard
                      key={key}
                      title="Completed"
                      value={stats.completed}
                      icon="fa-solid fa-check-double"
                      variant="success"
                      minimal={true}
                      onClick={() => setFilterStatus('completed')}
                      isActive={filterStatus === 'completed'}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
                    />
                  )
                case 'onboarded':
                  return (
                    <StatCard
                      key={key}
                      title="Onboarded"
                      value={stats.onboarded}
                      icon="fa-solid fa-user-check"
                      variant="success"
                      minimal={true}
                      onClick={() => setFilterStatus('onboarded')}
                      isActive={filterStatus === 'onboarded'}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
                    />
                  )
                case 'rejected':
                  return (
                    <StatCard
                      key={key}
                      title="Rejected"
                      value={stats.rejected}
                      icon="fa-solid fa-times-circle"
                      variant="error"
                      minimal={true}
                      onClick={() => setFilterStatus('rejected')}
                      isActive={filterStatus === 'rejected'}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
                    />
                  )
                default:
                  return null
              }
            })}
          </div>

          {/* Filter Summary Bar */}
          {shouldShowFilterBar && (
            <div className="bg-primary-100 border-l-8 border-primary shadow-lg rounded-lg p-4 mb-6 animate-in fade-in-0 slide-in-from-top-2 duration-300 ring-2 ring-primary/20 hover:ring-primary/40 transition-all duration-300">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center mb-2">
                    <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3 shadow-md">
                      <i className="fas fa-filter text-white text-base"></i>
                    </div>
                    <div className="flex-1">
                      <span className="text-primary font-bold text-base block mb-1">
                        Filters Active{activeFilterNames.length > 0 && `: ${activeFilterNames.join(', ')}`}
                      </span>
                      <span className="text-primary font-semibold text-sm">
                        Showing {filteredApplications.length} of {applications.length} applications
                      </span>
                    </div>
                  </div>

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
                    onClick={() => setShowFilters(true)}
                    className="text-sm text-primary hover:text-primary-dark font-semibold transition-colors duration-200 cursor-pointer bg-primary/10 px-3 py-1.5 rounded-md hover:bg-primary/20"
                  >
                    <i className="fas fa-edit mr-1"></i>
                    Edit Filters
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

          {/* Table */}
          <div className="relative">
            <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden table-wrapper">
              <div className="px-6 py-4 border-b border-neutral-200">
                <div className="flex justify-between items-center">
                  <div>
                    <h2 className="text-lg font-semibold text-neutral-900">Recent Hirings</h2>
                    <p className="text-sm text-neutral-500 mt-1">
                      {filteredApplications.length === 0 ? (
                        'View 0 of total 0 items'
                      ) : (
                        `View ${(currentPage - 1) * itemsPerPage + 1}-${Math.min(currentPage * itemsPerPage, filteredApplications.length)} of total ${filteredApplications.length} items`
                      )}
                    </p>
                  </div>

                  <div className="flex flex-row items-center gap-3">
                    <button className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-xl transition-all duration-300 bg-white text-neutral-700 border border-neutral-200 hover:border-primary/50 hover:bg-neutral-50 cursor-pointer">
                      <i className="fas fa-list-check text-sm"></i>
                      <span>Bulk Select</span>
                    </button>

                    <div className="flex items-center space-x-3 bg-primary/5 px-4 py-1.5 rounded-xl">
                      <label className="text-sm font-bold text-neutral-600 flex items-center gap-2">
                        <i className="fas fa-layer-group text-primary/70"></i>
                        Show:
                      </label>
                      <CustomSelect
                        value={itemsPerPage}
                        onChange={(val) => {
                          setItemsPerPage(Number(val))
                          setCurrentPage(1)
                        }}
                        options={[
                          { value: 10, label: '10 items' },
                          { value: 15, label: '15 items' },
                          { value: 20, label: '20 items' },
                          { value: 50, label: '50 items' },
                          { value: 100, label: '100 items' },
                        ]}
                        className="w-32"
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200">
                      <th className="text-left px-4 py-3 font-semibold text-neutral-600 text-xs tracking-wider uppercase"><i className="fas fa-user mr-2 text-neutral-400"></i>Candidate</th>
                      <th className="text-left px-4 py-3 font-semibold text-neutral-600 text-xs tracking-wider uppercase"><i className="fas fa-briefcase mr-2 text-neutral-400"></i>Position</th>
                      <th className="text-left px-4 py-3 font-semibold text-neutral-600 text-xs tracking-wider uppercase"><i className="fas fa-layer-group mr-2 text-neutral-400"></i>Current Stage</th>
                      <th className="text-left px-4 py-3 font-semibold text-neutral-600 text-xs tracking-wider uppercase"><i className="fas fa-user-tie mr-2 text-neutral-400"></i>Assigned HR</th>
                      <th className="text-left px-4 py-3 font-semibold text-neutral-600 text-xs tracking-wider uppercase"><i className="fas fa-tag mr-2 text-neutral-400"></i>Status</th>
                      <th className="text-left px-4 py-3 font-semibold text-neutral-600 text-xs tracking-wider uppercase"><i className="fas fa-calendar mr-2 text-neutral-400"></i>DOJ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {paginatedList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-16 text-neutral-400">
                          <i className="fas fa-user-tie text-4xl mb-3 block opacity-50" />
                          <p className="text-base">No hiring applications found</p>
                          <p className="text-xs mt-1">Shortlist candidates from Recruitments to start hiring</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedList.map((app) => {
                        const jobApp = app.job_application
                        const statusInfo = STATUS_LABELS[app.status] || STATUS_LABELS.in_progress
                        return (
                          <tr
                            key={app.id}
                            className="hover:bg-neutral-50/50 transition-colors cursor-pointer group"
                            onClick={() => navigate(`/hrms/recruitment/${app.id}`)}
                          >
                            <td className="px-4 py-3">
                              <div>
                                <p className="font-medium text-neutral-900 group-hover:text-primary transition-colors">{jobApp?.candidate_name || 'Unknown'}</p>
                                <p className="text-xs text-neutral-500">{jobApp?.candidate_email}</p>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-neutral-700">
                              {jobApp?.position_applied || <span className="text-neutral-400 italic">—</span>}
                            </td>
                            <td className="px-4 py-3">
                              {app.current_stage ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <i className="fas fa-layer-group text-[10px]" />
                                  {app.current_stage.stage_name}
                                </span>
                              ) : (
                                <span className="text-xs text-neutral-400 italic">All done</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {app.assigned_hr ? (
                                <span className="text-xs font-medium text-primary">{app.assigned_hr.name}</span>
                              ) : (
                                <span className="text-xs text-neutral-400 italic">Unassigned</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${statusInfo.bg} ${statusInfo.color}`}>
                                <i className={`fas ${statusInfo.icon} text-[10px]`} />
                                {statusInfo.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-neutral-500">
                              {app.date_of_joining
                                ? new Date(app.date_of_joining).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                                : <span className="text-neutral-400 italic">—</span>
                              }
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 0 && (
                <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handlePageChange(1)}
                        disabled={currentPage === 1}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <i className="fas fa-angle-double-left mr-1"></i>
                        First
                      </button>
                      <button
                        onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                        disabled={currentPage === 1}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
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
                        disabled={currentPage === totalPages}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Next
                        <i className="fas fa-angle-right ml-1"></i>
                      </button>
                      <button
                        onClick={() => handlePageChange(totalPages)}
                        disabled={currentPage === totalPages}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Last
                        <i className="fas fa-angle-double-right ml-1"></i>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

