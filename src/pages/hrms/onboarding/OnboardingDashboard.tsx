import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { useHRMSOrganization } from '../../../hooks/useHRMSOrganization'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../../components/filters/ActiveFiltersIndicator'
import type { OnboardingDashboardStats, OnboardingListItem, OnboardingStatus } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import Loader from '../../../components/Loader'

export default function OnboardingDashboard() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const navigate = useNavigate()
  const location = useLocation()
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
  
  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  
  // Boarding type dropdown state - detect from current route
  const [showBoardingDropdown, setShowBoardingDropdown] = useState(false)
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
  if (profile && !['administrator', 'organization', 'hr', 'manager'].includes(profile.role)) {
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

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const service = new OnboardingManagementService(profile)
        const [dashboardStats, onboardingList] = await Promise.all([
          service.getDashboardStats(organizationId || undefined),
          service.getOnboardingList(
            filterStatus !== 'all' ? { status: filterStatus } : undefined,
            organizationId || undefined
          )
        ])
        setStats(dashboardStats)
        setOnboardings(onboardingList)
      } catch (error) {
        console.error('Error loading onboarding data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, filterStatus, organizationId])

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
                <i className="fas fa-user-plus text-white text-xl"></i>
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-4xl font-bold text-neutral-800">Boarding Dashboard</h1>
                  {/* Boarding Type Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowBoardingDropdown(!showBoardingDropdown)}
                      className="flex items-center gap-2 px-4 py-2 bg-background-secondary border border-neutral-300 rounded-lg hover:bg-neutral-100 transition-colors"
                    >
                      <i className={`fas ${boardingType === 'onboarding' ? 'fa-user-plus' : 'fa-user-minus'} text-neutral-600`}></i>
                      <span className="text-neutral-800 font-medium">
                        {boardingType === 'onboarding' ? 'Onboarding' : 'Offboarding'}
                      </span>
                      <i className={`fas fa-chevron-down text-neutral-600 text-xs transition-transform ${showBoardingDropdown ? 'rotate-180' : ''}`}></i>
                    </button>
                    {showBoardingDropdown && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setShowBoardingDropdown(false)}
                        ></div>
                        <div className="absolute top-full left-0 mt-2 w-48 bg-white border border-neutral-200 rounded-lg shadow-lg z-20">
                          <button
                            type="button"
                            onClick={() => {
                              setBoardingType('onboarding')
                              setShowBoardingDropdown(false)
                              navigate('/hrms/onboarding')
                            }}
                            className={`w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-neutral-50 transition-colors ${
                              boardingType === 'onboarding' ? 'bg-primary/5 text-primary' : 'text-neutral-700'
                            }`}
                          >
                            <i className="fas fa-user-plus text-neutral-600"></i>
                            <span className="font-medium">Onboarding</span>
                            {boardingType === 'onboarding' && (
                              <i className="fas fa-check ml-auto text-primary"></i>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBoardingType('offboarding')
                              setShowBoardingDropdown(false)
                              navigate('/hrms/offboarding')
                            }}
                            className={`w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-neutral-50 transition-colors border-t border-neutral-200 ${
                              boardingType === 'offboarding' ? 'bg-primary/5 text-primary' : 'text-neutral-700'
                            }`}
                          >
                            <i className="fas fa-user-minus text-neutral-600"></i>
                            <span className="font-medium">Offboarding</span>
                            {boardingType === 'offboarding' && (
                              <i className="fas fa-check ml-auto text-primary"></i>
                            )}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-neutral-600 text-lg">
                  {boardingType === 'onboarding' ? 'Manage employee onboarding process' : 'Manage employee offboarding process'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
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
                  onClick={() => navigate('/hrms/onboarding/create')}
                  className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors flex items-center"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Create New Onboarding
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
            <i className="fas fa-users text-primary text-xl"></i>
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
            <i className="fas fa-clock text-neutral-500 text-xl"></i>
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
            <i className="fas fa-spinner text-warning text-xl"></i>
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
            <i className="fas fa-check-circle text-success text-xl"></i>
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
            <i className="fas fa-times-circle text-error text-xl"></i>
          </div>
              <p className="text-3xl font-bold text-error">{stats.rejected}</p>
            </button>
          </div>

          {/* Onboarding List */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Onboarding List</h2>
        {filteredOnboardings.length === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-inbox text-neutral-400 text-4xl mb-4"></i>
            <p className="text-neutral-600">No onboardings found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Employee</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Department</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Designation</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Date of Joining</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Status</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Progress</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOnboardings.map((onboarding) => {
                  const checklistItems = (onboarding.checklist_template as any)?.items || []
                  const completedItems = checklistItems.filter((item: any) => onboarding.progress[item.id]?.completed).length
                  const totalItems = checklistItems.length
                  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

                  return (
                    <tr key={onboarding.id} className="border-b border-neutral-100 hover:bg-neutral-50">
                      <td className="py-3 px-4">
                        <div>
                          <p className="font-medium text-neutral-900">{onboarding.employee_name || 'N/A'}</p>
                          <p className="text-sm text-neutral-600">{onboarding.employee_email || ''}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-neutral-700">{onboarding.department || 'N/A'}</td>
                      <td className="py-3 px-4 text-neutral-700">{onboarding.designation || 'N/A'}</td>
                      <td className="py-3 px-4 text-neutral-700">
                        {onboarding.date_of_joining
                          ? new Date(onboarding.date_of_joining).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric'
                          })
                          : 'N/A'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded text-sm ${getStatusColor(onboarding.status)}`}>
                          {onboarding.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-neutral-200 rounded-full h-2">
                            <div
                              className="bg-primary h-2 rounded-full transition-all"
                              style={{ width: `${progressPercent}%` }}
                            ></div>
                          </div>
                          <span className="text-sm text-neutral-600">{progressPercent}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => navigate(`/hrms/onboarding/${onboarding.id}`)}
                          className="text-primary hover:text-primary-dark font-medium"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          )}
          </div>
        </div>
      </div>
    </div>
  )
}

