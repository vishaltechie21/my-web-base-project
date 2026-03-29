import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { useHRMSOrganization } from '../../../hooks/useHRMSOrganization'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../../components/filters/ActiveFiltersIndicator'
import NavbarActionsPortal from '../../../components/layout/NavbarActionsPortal'
import type { OnboardingDashboardStats, OnboardingListItem, OnboardingStatus, ChecklistItem } from '../../../types/hrms'
import Loader from '../../../components/Loader'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../../utils/pagination'
import {
  Ban,
  UserPlus,
  Filter,
  Plus,
  Users,
  Clock,
  RotateCw,
  CheckCircle2,
  XCircle,
  List,
  Inbox,
  User,
  Building2,
  Calendar,
  Info,
  TrendingUp,
  Settings,
  Eye,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Loader2
} from 'lucide-react'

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

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(() => getItemsPerPageFromSearchParams(searchParams))
  const [isPaginating, setIsPaginating] = useState(false)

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

  const handleApplyFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    setShowFilters(false)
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

    return filtered
  }, [onboardings, zohoFilters])

  const getStatusColor = (status: OnboardingStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-success/10 text-success border-success/20'
      case 'in_progress':
        return 'bg-warning/10 text-warning border-warning/20'
      case 'rejected':
        return 'bg-error/10 text-error border-error/20'
      case 'pending':
      default:
        return 'bg-neutral-200 text-neutral-600 border-neutral-300'
    }
  }

  const renderStatusIcon = (status: OnboardingStatus, className: string = 'w-4 h-4') => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className={`${className} text-success`} />
      case 'in_progress':
        return <Loader2 className={`${className} text-warning animate-spin`} />
      case 'rejected':
        return <XCircle className={`${className} text-error`} />
      case 'pending':
      default:
        return <Clock className={`${className} text-neutral-400`} />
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
  }, [filterStatus, zohoFilters])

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
            <Ban className="w-8 h-8 text-error" />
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
    <div className="flex h-screen overflow-hidden">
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
      <div className="flex-1 overflow-hidden">
        <div className="mx-auto w-full max-w-7xl p-6">
          {/* Header */}
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <UserPlus className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-4xl font-bold text-neutral-800">Boarding Dashboard</h1>
                </div>
                <p className="text-neutral-600 text-lg">
                  {boardingType === 'onboarding' ? 'Manage employee onboarding process' : 'Manage employee offboarding process'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <NavbarActionsPortal>
                <div className="shrink-0">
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
                  <Filter className="w-4 h-4 mr-2" />
                  {activeFilterCount > 0 ? 'Show Filters' : (showFilters ? 'Hide Filters' : 'Show Filters')}
                  {activeFilterCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
                </div>
              </NavbarActionsPortal>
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
                  <Plus className="w-5 h-5 mr-2" />
                  Create New {boardingType === 'onboarding' ? 'Onboarding' : 'Offboarding'}
                </button>
              )}
            </div>
          </div>

          {/* Active Filters Indicator */}
          {activeFilterCount > 0 && (
            <ActiveFiltersIndicator
              filterCount={activeFilterCount}
              onClear={handleClearFilters}
              onToggleFilters={() => setShowFilters(!showFilters)}
              filtersVisible={showFilters}
            />
          )}

          {/* Stats Cards */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5 mb-8">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setFilterStatus('all')
              }}
              className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${filterStatus === 'all'
                ? 'border-primary scale-105 shadow-xl'
                : 'border-transparent hover:border-primary/30 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-neutral-600">Total Onboardings</h3>
                <Users className="w-5 h-5 text-primary" />
              </div>
              <p className="text-3xl font-bold text-neutral-900">{stats.total}</p>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setFilterStatus('pending')
              }}
              className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${filterStatus === 'pending'
                ? 'border-neutral-500 scale-105 shadow-xl'
                : 'border-transparent hover:border-neutral-300 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-neutral-600">Pending</h3>
                <Clock className="w-5 h-5 text-neutral-500" />
              </div>
              <p className="text-3xl font-bold text-neutral-600">{stats.pending}</p>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setFilterStatus('in_progress')
              }}
              className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${filterStatus === 'in_progress'
                ? 'border-warning scale-105 shadow-xl'
                : 'border-transparent hover:border-warning/30 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-neutral-600">In Progress</h3>
                <RotateCw className="w-5 h-5 text-warning" />
              </div>
              <p className="text-3xl font-bold text-warning">{stats.in_progress}</p>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setFilterStatus('completed')
              }}
              className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${filterStatus === 'completed'
                ? 'border-success scale-105 shadow-xl'
                : 'border-transparent hover:border-success/30 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-neutral-600">Completed</h3>
                <CheckCircle2 className="w-5 h-5 text-success" />
              </div>
              <p className="text-3xl font-bold text-success">{stats.completed}</p>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setFilterStatus('rejected')
              }}
              className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 text-left ${filterStatus === 'rejected'
                ? 'border-error scale-105 shadow-xl'
                : 'border-transparent hover:border-error/30 hover:shadow-xl'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-neutral-600">Rejected</h3>
                <XCircle className="w-5 h-5 text-error" />
              </div>
              <p className="text-3xl font-bold text-error">{stats.rejected}</p>
            </button>
          </div>

          {/* Onboarding List */}
          <div className="bg-background-secondary rounded-lg shadow-lg border flex flex-col">
            {/* Table Header with Counts and Limit Selector */}
            <div className="px-6 py-4 border-b border-neutral-200">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-neutral-900">Onboarding List</h2>
                  <p className="mt-1 text-sm text-neutral-500">
                    View {totalItems > 0 ? `${startIndex + 1}-${Math.min(endIndex, totalItems)}` : '0-0'} of total {totalItems} items
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-lg bg-primary/5 px-4 py-2">
                  <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                    <List className="w-4 h-4 text-primary" />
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

            {/* Table Container */}
            <div className="flex-1 overflow-x-auto min-h-0">
              {paginatedOnboardings.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Inbox className="w-8 h-8 text-neutral-400" />
                  </div>
                  <p className="text-neutral-600">No onboardings found</p>
                </div>
              ) : (
                <table className="min-w-full divide-y divide-neutral-200">
                  <thead className="bg-neutral-50">
                    <tr>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px]">
                        <User className="w-4 h-4 mr-2" /> Employee
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <Building2 className="w-4 h-4 mr-2" /> Department
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <Calendar className="w-4 h-4 mr-2" /> Joined Date
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <Info className="w-4 h-4 mr-2" /> Status
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[150px]">
                        <TrendingUp className="w-4 h-4 mr-2" /> Progress
                      </th>
                      <th className="px-3 py-4 text-center text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[100px]">
                        <Settings className="w-4 h-4 mr-2" /> Actions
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
                                <User className="w-5 h-5 text-primary" />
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
                              <span className="mr-1.5 flex items-center">
                                {renderStatusIcon(onboarding.status)}
                              </span>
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
                          <td className="px-3 py-4 whitespace-nowrap text-center">
                            <button
                              onClick={() => navigate(`/hrms/onboarding/${onboarding.id}`)}
                              className="px-3 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 text-xs font-semibold inline-flex items-center shadow-sm"
                            >
                              <Eye className="w-4 h-4 mr-2" />
                              View
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Pagination Controls */}
            {totalItems > 0 && (
              <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handlePageChange(1)}
                      disabled={currentPage === 1 || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronsLeft className="w-4 h-4 mr-1" />
                      First
                    </button>
                    <button
                      onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                      disabled={currentPage === 1 || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4 mr-1" />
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
                      <ChevronRight className="w-4 h-4 ml-1" />
                    </button>
                    <button
                      onClick={() => handlePageChange(totalPages)}
                      disabled={currentPage === totalPages || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Last
                      <ChevronsRight className="w-4 h-4 ml-1" />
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

