import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { OffboardingService } from '@hrms/offboarding/api/offboardingService'
import type { OffboardingListItem, OnboardingStatus } from '@hrms/types'
import { formatDate } from '@shared/utils/dateFormat'
import { getItemsPerPageFromSearchParams } from '@shared/utils/pagination'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import { FilterBar, type FilterOption, type FilterSelectConfig } from '@shared/components/ui/FilterBar'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import StatusBadge from '@shared/components/ui/StatusBadge'
import EmployeeCell from '@shared/components/ui/EmployeeCell'

type StatusFilter = OnboardingStatus | 'all'

const STATUS_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
]

export default function OffboardingDashboard() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [offboardings, setOffboardings] = useState<OffboardingListItem[]>([])
  const [filterStatus, setFilterStatus] = useState<StatusFilter>('all')
  const [departmentFilter, setDepartmentFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [startDateFilter, setStartDateFilter] = useState('')
  const [endDateFilter, setEndDateFilter] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const defaultItemsPerPage = useMemo(() => getItemsPerPageFromSearchParams(searchParams), [searchParams])
  const allowedRoles = useMemo(() => ['administrator', 'organization', 'hr', 'manager'], [])
  const canCreate = profile ? ['administrator', 'organization', 'hr'].includes(profile.role) : false

  useEffect(() => {
    if (!profile || !allowedRoles.includes(profile.role)) {
      return
    }
    let cancelled = false

    const loadData = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await OffboardingService.getOffboardingList()
        if (!cancelled) {
          setOffboardings(data)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load offboarding data')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadData()
    return () => {
      cancelled = true
    }
  }, [profile, allowedRoles, refreshKey])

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
        rejected: 0,
      } as Record<'total' | OnboardingStatus, number>
    )
  }, [offboardings])

  const departments = useMemo(() => {
    const unique = new Set<string>()
    offboardings.forEach((o) => {
      const dept = o.user?.department?.trim()
      if (dept) unique.add(dept)
    })
    return Array.from(unique).sort((a, b) => a.localeCompare(b))
  }, [offboardings])

  const filteredOffboardings = useMemo(() => {
    let filtered = [...offboardings]

    if (filterStatus !== 'all') {
      filtered = filtered.filter((o) => o.status === filterStatus)
    }

    if (departmentFilter !== 'all') {
      filtered = filtered.filter(
        (o) => (o.user?.department || '').toLowerCase() === departmentFilter.toLowerCase()
      )
    }

    if (startDateFilter) {
      const fromDate = new Date(startDateFilter)
      filtered = filtered.filter((o) => {
        if (!o.exit_date) return false
        return new Date(o.exit_date) >= fromDate
      })
    }

    if (endDateFilter) {
      const toDate = new Date(endDateFilter)
      filtered = filtered.filter((o) => {
        if (!o.exit_date) return false
        return new Date(o.exit_date) <= toDate
      })
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim()
      filtered = filtered.filter(
        (o) =>
          o.user?.name?.toLowerCase().includes(q) ||
          o.user?.email?.toLowerCase().includes(q) ||
          o.user?.department?.toLowerCase().includes(q) ||
          o.assigned_hr?.name?.toLowerCase().includes(q) ||
          o.assigned_hr?.email?.toLowerCase().includes(q)
      )
    }

    return filtered
  }, [offboardings, filterStatus, departmentFilter, startDateFilter, endDateFilter, searchTerm])

  const handleResetFilters = () => {
    setSearchTerm('')
    setFilterStatus('all')
    setDepartmentFilter('all')
    setStartDateFilter('')
    setEndDateFilter('')
  }

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    filterStatus !== 'all' ||
    departmentFilter !== 'all' ||
    Boolean(startDateFilter) ||
    Boolean(endDateFilter)

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'total',
        title: 'All Offboardings',
        value: stats.total,
        icon: 'fas fa-users',
        variant: 'primary',
        isActive: filterStatus === 'all',
        onClick: () => setFilterStatus('all'),
      },
      {
        key: 'pending',
        title: 'Pending',
        value: stats.pending,
        icon: 'fas fa-hourglass-start',
        variant: 'info',
        isActive: filterStatus === 'pending',
        onClick: () => setFilterStatus((prev) => (prev === 'pending' ? 'all' : 'pending')),
      },
      {
        key: 'in_progress',
        title: 'In Progress',
        value: stats.in_progress,
        icon: 'fas fa-spinner',
        variant: 'warning',
        isActive: filterStatus === 'in_progress',
        onClick: () => setFilterStatus((prev) => (prev === 'in_progress' ? 'all' : 'in_progress')),
      },
      {
        key: 'completed',
        title: 'Completed',
        value: stats.completed,
        icon: 'fas fa-check-circle',
        variant: 'success',
        isActive: filterStatus === 'completed',
        onClick: () => setFilterStatus((prev) => (prev === 'completed' ? 'all' : 'completed')),
      },
    ],
    [stats, filterStatus]
  )

  const selectFilters = useMemo<FilterSelectConfig[]>(() => {
    if (departments.length === 0) return []
    return [
      {
        id: 'department',
        label: 'Department',
        value: departmentFilter,
        onChange: setDepartmentFilter,
        options: departments.map((d) => ({ value: d, label: d })),
        allLabel: 'All Departments',
      },
    ]
  }, [departments, departmentFilter])

  const columns = useMemo<DataTableColumn<OffboardingListItem>[]>(
    () => [
      {
        key: 'employee',
        header: 'Employee',
        icon: 'fa-user',
        widthClassName: 'w-[26%]',
        isTitle: true,
        render: (_, row) => (
          <EmployeeCell
            name={row.user?.name || 'Unknown'}
            email={row.user?.email}
          />
        ),
      },
      {
        key: 'exit_date',
        header: 'Exit Date',
        icon: 'fa-calendar-alt',
        widthClassName: 'w-[14%]',
        inDl: true,
        render: (_, row) => (
          <span className="text-xs sm:text-sm text-neutral-700 whitespace-nowrap">
            {formatDate(row.exit_date)}
          </span>
        ),
      },
      {
        key: 'assigned_hr',
        header: 'Assigned HR',
        icon: 'fa-user-tie',
        widthClassName: 'w-[22%]',
        inDl: true,
        render: (_, row) =>
          row.assigned_hr?.name ? (
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-neutral-900 truncate">
                {row.assigned_hr.name}
              </p>
              <p className="text-[11px] text-neutral-500 truncate">{row.assigned_hr.email}</p>
            </div>
          ) : (
            <span className="text-xs sm:text-sm text-neutral-500">Unassigned</span>
          ),
      },
      {
        key: 'status',
        header: 'Status',
        icon: 'fa-info-circle',
        widthClassName: 'w-[13%]',
        isBadge: true,
        render: (_, row) => <StatusBadge status={row.status} />,
      },
      {
        key: 'progress',
        header: 'Progress',
        icon: 'fa-chart-line',
        widthClassName: 'w-[14%]',
        inDl: true,
        render: (_, row) => {
          const totalItems = row.checklist_template?.items.length ?? 0
          if (totalItems === 0) {
            return <span className="text-xs text-neutral-500">No checklist</span>
          }
          const completedItems = Object.values(row.progress || {}).filter((entry) => entry?.completed).length
          const percent = Math.round((completedItems / totalItems) * 100)
          return (
            <div className="flex items-center gap-2 min-w-[90px]">
              <div className="flex-1 bg-neutral-200 rounded-full h-2 max-w-[84px]">
                <div
                  className="bg-primary h-2 rounded-full transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-neutral-700 tabular-nums whitespace-nowrap">
                {completedItems}/{totalItems}
              </span>
            </div>
          )
        },
      },
    ],
    []
  )

  const renderRowActions = useCallback(
    (row: OffboardingListItem) => (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          navigate(`/hrms/offboarding/${row.id}`)
        }}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary hover:bg-primary-dark text-white text-xs font-medium transition-colors cursor-pointer"
      >
        <i className="fas fa-eye text-[10px]" aria-hidden="true" />
        <span>View</span>
      </button>
    ),
    [navigate]
  )

  if (profile && !allowedRoles.includes(profile.role)) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-ban text-error text-2xl" aria-hidden="true"></i>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
        <p className="text-sm sm:text-base text-neutral-600">You do not have permission to view offboarding.</p>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
          <i className="fas fa-spinner fa-spin text-primary text-2xl" aria-hidden="true"></i>
        </div>
        <p className="text-neutral-600 text-base sm:text-lg">Loading profile...</p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Offboarding Management"
        titleSize="lg"
        subtitle="Track exit workflows and checklist progress"
        icon={<i className="fas fa-user-minus" aria-hidden="true" />}
        showRefreshBtn={true}
        onRefreshClick={() => setRefreshKey((k) => k + 1)}
        isRefreshing={loading}
        actions={
          canCreate ? (
            <button
              type="button"
              onClick={() => navigate('/hrms/offboarding/create')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dark px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-colors cursor-pointer"
            >
              <i className="fas fa-plus text-[11px]" aria-hidden="true" />
              <span>Create Offboarding</span>
            </button>
          ) : undefined
        }
      >
        <StatCardRow items={statItems} columns={4} loading={loading && offboardings.length === 0} />
      </PageBanner>

      {error && (
        <div className="mb-4 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-sm text-error">
          <i className="fas fa-exclamation-circle mr-2" aria-hidden="true"></i>
          {error}
        </div>
      )}

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search employee or assigned HR..."
        statusValue={filterStatus}
        onStatusChange={(val) => setFilterStatus(val as StatusFilter)}
        statusOptions={STATUS_OPTIONS}
        selectFilters={selectFilters}
        startDate={startDateFilter}
        onStartDateChange={setStartDateFilter}
        endDate={endDateFilter}
        onEndDateChange={setEndDateFilter}
        hasActiveFilters={hasActiveFilters}
        onReset={handleResetFilters}
      />

      <DataTable<OffboardingListItem>
        title="Offboarding Requests"
        rows={filteredOffboardings}
        columns={columns}
        rowActions={renderRowActions}
        rowActionsHeader="Actions"
        rowActionsClassName="w-[11%]"
        fixedLayout={true}
        stickyHeader={true}
        striped={true}
        defaultDensity="compact"
        showDensityToggle={true}
        showSearch={false}
        loading={loading}
        defaultItemsPerPage={defaultItemsPerPage}
        itemsPerPageOptions={[10, 20, 50, 100]}
        mobileFallback={true}
        emptyIcon="fa-user-minus"
        emptyTitle="No offboarding records found"
        emptyDescription={
          hasActiveFilters
            ? 'Adjust your filters to see matching offboarding records.'
            : 'Create a new offboarding workflow to get started.'
        }
        onRowClick={(row) => navigate(`/hrms/offboarding/${row.id}`)}
      />
    </div>
  )
}

