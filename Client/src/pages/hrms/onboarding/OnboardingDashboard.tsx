import { useState, useEffect, useMemo } from 'react'
import Swal from 'sweetalert2'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { useHRMSOrganization } from '../../../hooks/useHRMSOrganization'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../../components/filters/ActiveFiltersIndicator'
import type { OnboardingDashboardStats, OnboardingListItem, OnboardingStatus, ChecklistItem } from '../../../types/hrms'
import Loader from '../../../components/Loader'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../../utils/pagination'
import { StatCard } from '../dashboard/components/StatCard'

export default function OnboardingDashboard() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<OnboardingDashboardStats>({
    total: 0,
    pending: 0,
    in_progress: 0,
    completed: 0,
    rejected: 0
  })
  const [onboardings, setOnboardings] = useState<OnboardingListItem[]>([])
  const [filterStatus, setFilterStatus] = useState<OnboardingStatus | 'all'>('all')
  const [canCreate, setCanCreate] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(() => getItemsPerPageFromSearchParams(searchParams))
  const [isPaginating, setIsPaginating] = useState(false)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'pending', 'in_progress', 'completed', 'rejected'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_onboarding_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['total', 'pending', 'in_progress', 'completed', 'rejected']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading onboarding metrics card order:', e)
        }
      }
      setCardOrder(['total', 'pending', 'in_progress', 'completed', 'rejected'])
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
      localStorage.setItem(`hrms_onboarding_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [isFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)

  // Boarding type dropdown state - detect from current route
  const [boardingType, setBoardingType] = useState<'onboarding' | 'offboarding'>(() => {
    return location.pathname.includes('/offboarding') ? 'offboarding' : 'onboarding'
  })

  // Update boarding type when route changes
  useEffect(() => {
    if (location.pathname.includes('/offboarding')) {
      setBoardingType('offboarding')
    } else {
      setBoardingType('onboarding')
    }
  }, [location.pathname])

  // Role check - allow administrators, organizations, HR, and managers
  const hasAccess = profile && ['administrator', 'organization', 'hr', 'manager'].includes(profile.role)

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const service = new OnboardingManagementService(profile)
        const [dashboardStats, onboardingList, hasChecklist] = await Promise.all([
          service.getDashboardStats(organizationId || undefined),
          service.getOnboardingList(
            filterStatus !== 'all' ? { status: filterStatus } : undefined,
            organizationId || undefined
          ),
          service.hasDefaultChecklist(boardingType, organizationId || undefined)
        ])
        setStats(dashboardStats)
        setOnboardings(onboardingList)
        setCanCreate(hasChecklist)
      } catch (error) {
        console.error('Error loading onboarding data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, filterStatus, organizationId, boardingType])

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters)
    if (!isAutoApply) {
      setShowFilters(false)
    }
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
  }

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0
    return zohoFilters.fieldFilters.filter(f => {
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      return f.active && f.value
    }).length
  }, [zohoFilters])

  const filteredOnboardings = useMemo(() => {
    let filtered = [...onboardings]

    // Apply Zoho filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          if (filter.field === 'status') {
            const match = filter.operator === 'include'
              ? filtered.filter(o => filterValues.includes(o.status))
              : filtered.filter(o => !filterValues.includes(o.status))
            filtered = match
          }
        } else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
          const fromDate = filter.value.from ? new Date(filter.value.from) : null
          const toDate = filter.value.to ? new Date(filter.value.to) : null

          if (fromDate || toDate) {
            filtered = filtered.filter(o => {
              const onboardingDate = o.date_of_joining ? new Date(o.date_of_joining) : null
              if (!onboardingDate) return false
              if (fromDate && onboardingDate < fromDate) return false
              if (toDate && onboardingDate > toDate) return false
              return true
            })
          }
        }
      })
    }

    // Apply search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase().trim()
      filtered = filtered.filter(o =>
        o.employee_name?.toLowerCase().includes(searchLower) ||
        o.employee_email?.toLowerCase().includes(searchLower)
      )
    }

    return filtered
  }, [onboardings, zohoFilters, searchTerm])

  const getStatusColor = (status: OnboardingStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-success/10 text-success'
      case 'in_progress':
        return 'bg-warning/10 text-warning'
      case 'rejected':
        return 'bg-error/10 text-error'
      case 'pending':
      default:
        return 'bg-neutral-200 text-neutral-600'
    }
  }

  // Pagination calculations
  const totalItems = filteredOnboardings.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedOnboardings = filteredOnboardings.slice(startIndex, endIndex)

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [filterStatus, zohoFilters, searchTerm])

  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return
    setIsPaginating(true)
    setTimeout(() => {
      setCurrentPage(newPage)
      setIsPaginating(false)
    }, 150)
  }

  if (profile && !hasAccess) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to access onboarding management.</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return <Loader />
  }

  return (
    <div className="flex min-h-full">
      {/* Filter Sidebar */}
      {showFilters && (
        <div
          className={`${(isFilterCollapsed && !isFilterHovered) ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <FilterSlidebar
            entityType="employees"
            userRole={profile?.role || 'agent'}
            userId={profile?.id || ''}
            organizationId={profile?.role === 'administrator' ? undefined : profile?.organization_id || undefined}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            activeFilterCount={activeFilterCount}
            isCollapsed={isFilterCollapsed && !isFilterHovered}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1">
        <div className="mx-auto w-full max-w-7xl p-6">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-user-plus text-white text-xl"></i>
                </div>
                <h1 className="text-4xl font-bold text-neutral-800">Boarding Dashboard</h1>
              </div>
              <div className="flex items-center gap-3">
                {/* Clear Filters Button */}
                {activeFilterCount > 0 && (
                  <button
                    onClick={handleClearFilters}
                    className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-error/10 text-error hover:bg-error/20"
                    title="Clear all active filters"
                  >
                    <i className="fas fa-times mr-1.5"></i>
                    Clear
                  </button>
                )}
                {/* Filter Toggle Button */}
                <button
                  data-filter-toggle="true"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (activeFilterCount > 0) {
                      setShowFilters(true)
                    } else {
                      setShowFilters(!showFilters)
                    }
                  }}
                  className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50 relative"
                >
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  {activeFilterCount > 0 ? 'Show Filters' : (showFilters ? 'Hide Filters' : 'Show Filters')}
                  {activeFilterCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
                {(['administrator', 'organization', 'hr'].includes(profile?.role || '')) && (
                  <button
                    onClick={() => navigate(`/hrms/${boardingType}/create`)}
                    disabled={!canCreate}
                    title={!canCreate ? `Please create a default ${boardingType} checklist first` : ''}
                    className={`px-6 py-3 rounded-lg transition-colors flex items-center ${canCreate
                      ? 'bg-primary text-white hover:bg-primary-dark'
                      : 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                      }`}
                  >
                    <i className="fas fa-plus mr-2"></i>
                    Create New {boardingType === 'onboarding' ? 'Onboarding' : 'Offboarding'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center">
              <div className="relative w-64 lg:w-80">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <i className="fas fa-search text-neutral-400"></i>
                </div>
                <input
                  type="text"
                  placeholder="Search employee..."
                  className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                  >
                    <i className="fas fa-times-circle"></i>
                  </button>
                )}
              </div>
            </div>
          </div>


          {activeFilterCount > 0 && (
            <ActiveFiltersIndicator
              filterCount={activeFilterCount}
              onClear={handleClearFilters}
              onToggleFilters={() => setShowFilters(!showFilters)}
              filtersVisible={showFilters}
            />
          )}


          <div className="grid grid-cols-2 gap-2 lg:gap-6 lg:grid-cols-5 mb-8">
            {cardOrder.map((key, index) => {
              switch (key) {
                case 'total':
                  return (
                    <StatCard
                      key={key}
                      title="All Onboardings"
                      value={stats.total}
                      icon="fas fa-users"
                      onClick={() => setFilterStatus('all')}
                      variant="primary"
                      minimal={true}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
                    />
                  )
                case 'pending':
                  return (
                    <StatCard
                      key={key}
                      title="Pending"
                      value={stats.pending}
                      icon="fas fa-clock"
                      onClick={() => setFilterStatus('pending')}
                      isActive={filterStatus === 'pending'}
                      variant="info"
                      minimal={true}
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
                      icon="fas fa-spinner"
                      onClick={() => setFilterStatus('in_progress')}
                      isActive={filterStatus === 'in_progress'}
                      variant="warning"
                      minimal={true}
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
                      icon="fas fa-check-circle"
                      onClick={() => setFilterStatus('completed')}
                      isActive={filterStatus === 'completed'}
                      variant="success"
                      minimal={true}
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
                      icon="fas fa-times-circle"
                      onClick={() => setFilterStatus('rejected')}
                      isActive={filterStatus === 'rejected'}
                      variant="error"
                      minimal={true}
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


          <div className="bg-background-secondary rounded-lg shadow-lg border flex flex-col">

            <div className="px-6 py-4 border-b border-neutral-200">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-semibold text-neutral-900">Onboarding List</h2>
                  <p className="text-sm text-neutral-500 mt-1">
                    View {totalItems > 0 ? `${startIndex + 1}-${Math.min(endIndex, totalItems)}` : '0-0'} of total {totalItems} items
                  </p>
                </div>
                <div className="flex items-center space-x-3 bg-primary/5 px-4 py-2 rounded-lg">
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
                      handlePageChange(1)
                    }}
                    disabled={isPaginating}
                    className="px-4 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <option value={10}>10 items</option>
                    <option value={20}>20 items</option>
                    <option value={50}>50 items</option>
                    <option value={100}>100 items</option>
                  </select>
                </div>
              </div>
            </div>


            <div className="flex-1 overflow-x-auto min-h-0">
              {paginatedOnboardings.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <i className="fas fa-inbox text-neutral-400 text-2xl"></i>
                  </div>
                  <p className="text-neutral-600">No onboardings found</p>
                </div>
              ) : (
                <table className="min-w-full divide-y divide-neutral-200">
                  <thead className="bg-neutral-50">
                    <tr>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px]">
                        <i className="fas fa-user mr-2"></i> Employee
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <i className="fas fa-building mr-2"></i> Department
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <i className="fas fa-calendar-alt mr-2"></i> Joined Date
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <i className="fas fa-info-circle mr-2"></i> Status
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[150px]">
                        <i className="fas fa-chart-line mr-2"></i> Progress
                      </th>
                      <th className="pl-10 py-4 text-left  text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[100px]">
                        <i className="fas fa-cog mr-2"></i> Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-neutral-200">
                    {paginatedOnboardings.map((onboarding) => {
                      const checklistItems = onboarding.checklist_template?.items || []
                      const completedItems = checklistItems.filter((item: ChecklistItem) => onboarding.progress[item.id]?.completed).length
                      const totalItems = checklistItems.length
                      const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

                      return (
                        <tr key={onboarding.id} className="hover:bg-neutral-50 transition-all duration-200">
                          <td className="px-3 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mr-3 flex-shrink-0">
                                <i className="fas fa-user text-primary"></i>
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-neutral-900">{onboarding.employee_name || 'N/A'}</div>
                                <div className="text-xs text-neutral-500">{onboarding.employee_email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <span className="text-sm font-medium text-neutral-900 capitalize">{onboarding.department || 'N/A'}</span>
                              {onboarding.designation && (
                                <span className="text-xs text-neutral-500">{onboarding.designation}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-700">
                            {onboarding.date_of_joining
                              ? new Date(onboarding.date_of_joining).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric'
                              })
                              : 'N/A'}
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold capitalize ${getStatusColor(onboarding.status)}`}>
                              <i className={`fas ${onboarding.status === 'completed' ? 'fa-check-circle' :
                                onboarding.status === 'in_progress' ? 'fa-spinner' :
                                  onboarding.status === 'rejected' ? 'fa-times-circle' :
                                    'fa-clock'
                                } mr-1.5`}></i>
                              {onboarding.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 bg-neutral-200 rounded-full h-2 w-24">
                                <div
                                  className="bg-primary h-2 rounded-full transition-all"
                                  style={{ width: `${progressPercent}%` }}
                                ></div>
                              </div>
                              <span className="text-xs font-medium text-neutral-600">{progressPercent}%</span>
                            </div>
                          </td>
                          <td className="pl-10 py-4 whitespace-nowrap">
                            <div className="flex items-center justify-start space-x-2">
                              <button
                                onClick={() => navigate(`/hrms/onboarding/${onboarding.id}`)}
                                className="px-3 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 text-xs font-semibold inline-flex items-center shadow-sm"
                              >
                                <i className="fas fa-eye mr-2"></i>
                                View
                              </button>
                              {onboarding.status === 'rejected' && (
                                <button
                                  onClick={async (e) => {
                                    e.stopPropagation()

                                    const result = await Swal.fire({
                                      title: 'Delete Onboarding?',
                                      text: 'Are you sure you want to delete this rejected onboarding? This action cannot be undone.',
                                      icon: 'warning',
                                      showCancelButton: true,
                                      confirmButtonColor: '#ef4444',
                                      confirmButtonText: 'Yes, delete it',
                                      cancelButtonText: 'Cancel'
                                    })

                                    if (result.isConfirmed) {
                                      try {
                                        if (!profile) return
                                        const service = new OnboardingManagementService(profile)
                                        await service.deleteOnboarding(onboarding.id)
                                        setOnboardings(prev => prev.filter(o => o.id !== onboarding.id))

                                        await Swal.fire({
                                          title: 'Deleted!',
                                          text: 'Onboarding deleted successfully',
                                          icon: 'success',
                                          confirmButtonText: 'OK'
                                        })
                                      } catch (error) {
                                        await Swal.fire({
                                          title: 'Error',
                                          text: error instanceof Error ? error.message : 'Error deleting onboarding',
                                          icon: 'error',
                                          confirmButtonText: 'OK'
                                        })
                                      }
                                    }
                                  }}
                                  className="px-2 py-2.5 bg-error gap-1.5 text-white rounded-lg hover:bg-red-700 transition-colors duration-200 text-xs font-semibold inline-flex items-center shadow-sm"
                                  title="Delete rejected onboarding"
                                >
                                  <i className="fas fa-trash-alt"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>


            {totalItems > 0 && (
              <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handlePageChange(1)}
                      disabled={currentPage === 1 || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-angle-double-left mr-1"></i>
                      First
                    </button>
                    <button
                      onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                      disabled={currentPage === 1 || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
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
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Next
                      <i className="fas fa-angle-right ml-1"></i>
                    </button>
                    <button
                      onClick={() => handlePageChange(totalPages)}
                      disabled={currentPage === totalPages || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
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
  )
}

