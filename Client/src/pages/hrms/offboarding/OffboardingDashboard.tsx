import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { OffboardingService } from '../../../services/offboardingService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../../components/filters/ActiveFiltersIndicator'
import type { OffboardingListItem, OnboardingStatus } from '../../../types/hrms'
import { formatDate } from '../../../utils/dateFormat'
import Loader from '../../../components/Loader'
import { StatCard } from '../dashboard/components/StatCard'

const STATUS_BADGE: Record<OnboardingStatus, string> = {
  pending: 'bg-warning/10 text-warning',
  in_progress: 'bg-info/10 text-info',
  completed: 'bg-success/10 text-success',
  rejected: 'bg-error/10 text-error'
}

export default function OffboardingDashboard() {
  const { data: profile } = useProfile()

  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [offboardings, setOffboardings] = useState<OffboardingListItem[]>([])
  const [filterStatus, setFilterStatus] = useState<OnboardingStatus | 'all'>('all')
  const [searchTerm, setSearchTerm] = useState('')

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'pending', 'in_progress', 'completed'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_offboarding_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['total', 'pending', 'in_progress', 'completed']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading offboarding metrics card order:', e)
        }
      }
      setCardOrder(['total', 'pending', 'in_progress', 'completed'])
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
      localStorage.setItem(`hrms_offboarding_metrics_order_${profile.role}`, JSON.stringify(newOrder))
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

  const allowedRoles = useMemo(() => ['administrator', 'organization', 'hr', 'manager'], [])
  const canCreate = profile ? ['administrator', 'organization', 'hr'].includes(profile.role) : false

  useEffect(() => {
    if (!profile || !allowedRoles.includes(profile.role)) {
      return
    }

    const loadData = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await OffboardingService.getOffboardingList(filterStatus === 'all' ? undefined : filterStatus)
        setOffboardings(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load offboarding data')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, filterStatus, allowedRoles])

  const stats = useMemo(() => {
    return offboardings.reduce(
      (acc, item) => {
        acc.total += 1
        acc[item.status] += 1
        return acc
      },
      {
        total: 0,
        pending: 0,
        in_progress: 0,
        completed: 0,
        rejected: 0
      } as Record<'total' | OnboardingStatus, number>
    )
  }, [offboardings])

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

  const filteredOffboardings = useMemo(() => {
    let filtered = [...offboardings]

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
              const exitDate = o.exit_date ? new Date(o.exit_date) : null
              if (!exitDate) return false
              if (fromDate && exitDate < fromDate) return false
              if (toDate && exitDate > toDate) return false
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
        o.user?.name?.toLowerCase().includes(searchLower) ||
        o.user?.email?.toLowerCase().includes(searchLower)
      )
    }

    return filtered
  }, [offboardings, zohoFilters, searchTerm])

  if (profile && !allowedRoles.includes(profile.role)) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to view offboarding.</p>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading profile...</p>
        </div>
      </div>
    )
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

          <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-user-minus text-white text-xl"></i>
              </div>
              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Offboarding Management</h1>
                <p className="text-neutral-600 text-lg">Track exit workflows and checklist progress</p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {/* Search */}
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

              {/* Filter Toggle Button */}
              <div className="flex items-center gap-2">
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
                <button
                  data-filter-toggle="true"
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowFilters(!showFilters)
                  }}
                  className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50 relative"
                >
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  {showFilters ? 'Hide Filters' : 'Show Filters'}
                  {activeFilterCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Create Offboarding */}
              {canCreate && (
                <button
                  type="button"
                  onClick={() => navigate('/hrms/offboarding/create')}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-white shadow-lg hover:bg-primary-dark transition-colors"
                >
                  <i className="fas fa-plus"></i>
                  Create Offboarding
                </button>
              )}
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


          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
            {cardOrder.map((key, index) => {
              switch (key) {
                case 'total':
                  return (
                    <StatCard
                      key={key}
                      title="All Offboardings"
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
                      icon="fas fa-hourglass-start"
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
                default:
                  return null
              }
            })}
          </div>


          {error && (
            <div className="mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-error">
              <i className="fas fa-exclamation-circle mr-2"></i>
              {error}
            </div>
          )}


          <div className="bg-background-secondary border rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900">Offboarding Requests</h2>
              <p className="text-sm text-neutral-500">
                Showing {filteredOffboardings.length} of {offboardings.length} records
              </p>
            </div>

            {loading ? (
              <Loader embedded />
            ) : filteredOffboardings.length === 0 ? (
              <div className="py-16 text-center text-neutral-600">
                <p className="text-lg font-semibold text-neutral-800 mb-2">No offboarding records found</p>
                <p className="text-neutral-500">Adjust your filters or create a new offboarding.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-neutral-200 text-sm">
                  <thead>
                    <tr className="text-left text-neutral-600">
                      <th className="py-3 pr-4 font-medium">Employee</th>
                      <th className="py-3 pr-4 font-medium">Exit Date</th>
                      <th className="py-3 pr-4 font-medium">Assigned HR</th>
                      <th className="py-3 pr-4 font-medium">Status</th>
                      <th className="py-3 pr-4 font-medium">Checklist Progress</th>
                      <th className="py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-neutral-700">
                    {filteredOffboardings.map((item) => {
                      const totalItems = item.checklist_template?.items.length ?? 0
                      const completedItems = totalItems
                        ? Object.values(item.progress || {}).filter((entry) => entry?.completed).length
                        : 0

                      return (
                        <tr key={item.id} className="hover:bg-neutral-50 transition-colors">
                          <td className="py-4 pr-4">
                            <div className="font-semibold text-neutral-900">{item.user?.name || 'Unknown'}</div>
                            <div className="text-xs text-neutral-500">{item.user?.email}</div>
                          </td>
                          <td className="py-4 pr-4 text-neutral-800">
                            {formatDate(item.exit_date)}
                          </td>
                          <td className="py-4 pr-4 text-neutral-800">
                            {item.assigned_hr?.name ? (
                              <>
                                <span className="font-medium">{item.assigned_hr.name}</span>
                                <span className="block text-xs text-neutral-500">{item.assigned_hr.email}</span>
                              </>
                            ) : (
                              <span className="text-neutral-500">Unassigned</span>
                            )}
                          </td>
                          <td className="py-4 pr-4">
                            <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${STATUS_BADGE[item.status]}`}>
                              {item.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-4 pr-4 text-neutral-900">
                            {totalItems > 0 ? (
                              <span className="font-medium">
                                {completedItems}/{totalItems} completed
                              </span>
                            ) : (
                              <span className="text-neutral-500">No checklist</span>
                            )}
                          </td>
                          <td className="py-4 text-right">
                            <button
                              type="button"
                              onClick={() => navigate(`/hrms/offboarding/${item.id}`)}
                              className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm text-neutral-700 hover:border-primary/40 hover:text-primary transition-colors"
                            >
                              <i className="fas fa-eye"></i>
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

