import { useState, useEffect, useMemo, useCallback } from 'react'
import Swal from 'sweetalert2'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { OnboardingManagementService } from '@hrms/onboarding/api/onboardingManagementService'
import type { OnboardingDashboardStats, OnboardingListItem, OnboardingStatus, ChecklistItem } from '@hrms/types'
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

function getProgressPercent(onboarding: OnboardingListItem): number {
  const checklistItems = onboarding.checklist_template?.items || []
  const totalItems = checklistItems.length
  if (totalItems === 0) return 0
  const completedItems = checklistItems.filter(
    (item: ChecklistItem) => onboarding.progress?.[item.id]?.completed
  ).length
  return Math.round((completedItems / totalItems) * 100)
}

function formatJoiningDate(dateStr?: string | null): string {
  if (!dateStr) return 'N/A'
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export default function OnboardingDashboard() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<OnboardingDashboardStats>({
    total: 0,
    pending: 0,
    in_progress: 0,
    completed: 0,
    rejected: 0,
  })
  const [onboardings, setOnboardings] = useState<OnboardingListItem[]>([])
  const [filterStatus, setFilterStatus] = useState<StatusFilter>('all')
  const [departmentFilter, setDepartmentFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [startDateFilter, setStartDateFilter] = useState('')
  const [endDateFilter, setEndDateFilter] = useState('')
  const [canCreate, setCanCreate] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const defaultItemsPerPage = useMemo(() => getItemsPerPageFromSearchParams(searchParams), [searchParams])

  const boardingType = useMemo<'onboarding' | 'offboarding'>(
    () => (location.pathname.includes('/offboarding') ? 'offboarding' : 'onboarding'),
    [location.pathname]
  )

  const hasAccess = profile && ['administrator', 'organization', 'hr', 'manager'].includes(profile.role)
  const canShowCreateBtn = Boolean(
    profile && ['administrator', 'organization', 'hr'].includes(profile.role)
  )

  useEffect(() => {
    if (!profile) return
    let cancelled = false

    const loadData = async () => {
      setLoading(true)
      try {
        const service = new OnboardingManagementService(profile)
        const [dashboardStats, onboardingList, hasChecklist] = await Promise.all([
          service.getDashboardStats(organizationId || undefined),
          service.getOnboardingList(undefined, organizationId || undefined),
          service.hasDefaultChecklist(boardingType, organizationId || undefined),
        ])
        if (cancelled) return
        setStats(dashboardStats)
        setOnboardings(onboardingList)
        setCanCreate(hasChecklist)
      } catch (error) {
        console.error('Error loading onboarding data:', error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadData()
    return () => {
      cancelled = true
    }
  }, [profile, organizationId, boardingType, refreshKey])

  const handleDeleteOnboarding = useCallback(
    async (onboarding: OnboardingListItem) => {
      const result = await Swal.fire({
        title: 'Delete Onboarding?',
        text: 'Are you sure you want to delete this rejected onboarding? This action cannot be undone.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'Yes, delete it',
        cancelButtonText: 'Cancel',
      })

      if (!result.isConfirmed || !profile) return

      setDeletingId(onboarding.id)
      try {
        const service = new OnboardingManagementService(profile)
        await service.deleteOnboarding(onboarding.id)
        setOnboardings((prev) => prev.filter((o) => o.id !== onboarding.id))
        setRefreshKey((k) => k + 1)

        await Swal.fire({
          title: 'Deleted!',
          text: 'Onboarding deleted successfully',
          icon: 'success',
          confirmButtonText: 'OK',
        })
      } catch (error) {
        await Swal.fire({
          title: 'Error',
          text: error instanceof Error ? error.message : 'Error deleting onboarding',
          icon: 'error',
          confirmButtonText: 'OK',
        })
      } finally {
        setDeletingId(null)
      }
    },
    [profile]
  )

  const departments = useMemo(() => {
    const unique = new Set<string>()
    onboardings.forEach((o) => {
      const dept = o.department?.trim()
      if (dept) unique.add(dept)
    })
    return Array.from(unique).sort((a, b) => a.localeCompare(b))
  }, [onboardings])

  const filteredOnboardings = useMemo(() => {
    let filtered = [...onboardings]

    if (filterStatus !== 'all') {
      filtered = filtered.filter((o) => o.status === filterStatus)
    }

    if (departmentFilter !== 'all') {
      filtered = filtered.filter((o) => (o.department || '').toLowerCase() === departmentFilter.toLowerCase())
    }

    if (startDateFilter) {
      const fromDate = new Date(startDateFilter)
      filtered = filtered.filter((o) => {
        if (!o.date_of_joining) return false
        return new Date(o.date_of_joining) >= fromDate
      })
    }

    if (endDateFilter) {
      const toDate = new Date(endDateFilter)
      filtered = filtered.filter((o) => {
        if (!o.date_of_joining) return false
        return new Date(o.date_of_joining) <= toDate
      })
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim()
      filtered = filtered.filter(
        (o) =>
          o.employee_name?.toLowerCase().includes(q) ||
          o.employee_email?.toLowerCase().includes(q) ||
          o.department?.toLowerCase().includes(q) ||
          o.designation?.toLowerCase().includes(q)
      )
    }

    return filtered
  }, [onboardings, filterStatus, departmentFilter, startDateFilter, endDateFilter, searchTerm])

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
        title: 'All Onboardings',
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
        icon: 'fas fa-clock',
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
      {
        key: 'rejected',
        title: 'Rejected',
        value: stats.rejected,
        icon: 'fas fa-times-circle',
        variant: 'error',
        isActive: filterStatus === 'rejected',
        onClick: () => setFilterStatus((prev) => (prev === 'rejected' ? 'all' : 'rejected')),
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

  const columns = useMemo<DataTableColumn<OnboardingListItem>[]>(
    () => [
      {
        key: 'employee',
        header: 'Employee',
        icon: 'fa-user',
        widthClassName: 'w-[25%]',
        isTitle: true,
        render: (_, row) => (
          <EmployeeCell
            name={row.employee_name || row.user?.name || 'N/A'}
            email={row.employee_email || row.user?.email}
          />
        ),
      },
      {
        key: 'department',
        header: 'Department',
        icon: 'fa-building',
        widthClassName: 'w-[18%]',
        inDl: true,
        render: (_, row) => (
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-medium text-neutral-900 capitalize truncate">
              {row.department || 'N/A'}
            </p>
            {row.designation && (
              <p className="text-[11px] text-neutral-500 truncate">{row.designation}</p>
            )}
          </div>
        ),
      },
      {
        key: 'date_of_joining',
        header: 'Joined Date',
        icon: 'fa-calendar-alt',
        widthClassName: 'w-[14%]',
        inDl: true,
        render: (_, row) => (
          <span className="text-xs sm:text-sm text-neutral-700 whitespace-nowrap">
            {formatJoiningDate(row.date_of_joining)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        icon: 'fa-info-circle',
        widthClassName: 'w-[14%]',
        isBadge: true,
        render: (_, row) => <StatusBadge status={row.status} />,
      },
      {
        key: 'progress',
        header: 'Progress',
        icon: 'fa-chart-line',
        widthClassName: 'w-[16%]',
        inDl: true,
        render: (_, row) => {
          const percent = getProgressPercent(row)
          return (
            <div className="flex items-center gap-2 min-w-[90px]">
              <div className="flex-1 bg-neutral-200 rounded-full h-2 max-w-[96px]">
                <div
                  className="bg-primary h-2 rounded-full transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-neutral-700 tabular-nums">{percent}%</span>
            </div>
          )
        },
      },
    ],
    []
  )

  const renderRowActions = useCallback(
    (row: OnboardingListItem) => {
      const isDeleting = deletingId === row.id
      return (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              navigate(`/hrms/onboarding/${row.id}`)
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary hover:bg-primary-dark text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <i className="fas fa-eye text-[10px]" aria-hidden="true" />
            <span>View</span>
          </button>
          {row.status === 'rejected' && (
            <button
              type="button"
              disabled={isDeleting}
              onClick={(e) => {
                e.stopPropagation()
                void handleDeleteOnboarding(row)
              }}
              title="Delete rejected onboarding"
              aria-label="Delete rejected onboarding"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              <i className="fas fa-trash-alt text-[10px]" aria-hidden="true" />
              <span className="md:hidden">Delete</span>
            </button>
          )}
        </div>
      )
    },
    [deletingId, handleDeleteOnboarding, navigate]
  )

  if (profile && !hasAccess) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-ban text-error text-2xl" aria-hidden="true" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
        <p className="text-sm sm:text-base text-neutral-600">
          You do not have permission to access onboarding management.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Boarding Dashboard"
        titleSize="lg"
        subtitle="Track employee onboarding progress, checklists, and approvals"
        icon={<i className="fas fa-user-plus" aria-hidden="true" />}
        showRefreshBtn={true}
        onRefreshClick={() => setRefreshKey((k) => k + 1)}
        isRefreshing={loading}
        actions={
          canShowCreateBtn ? (
            <button
              type="button"
              onClick={() => navigate(`/hrms/${boardingType}/create`)}
              disabled={!canCreate}
              title={!canCreate ? `Please create a default ${boardingType} checklist first` : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                canCreate
                  ? 'bg-primary hover:bg-primary-dark text-white cursor-pointer'
                  : 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
              }`}
            >
              <i className="fas fa-plus text-[11px]" aria-hidden="true" />
              <span>Create New {boardingType === 'onboarding' ? 'Onboarding' : 'Offboarding'}</span>
            </button>
          ) : undefined
        }
      >
        <StatCardRow items={statItems} columns={5} loading={loading && onboardings.length === 0} />
      </PageBanner>

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search employee name, email, or department..."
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

      <DataTable<OnboardingListItem>
        title="Onboarding List"
        rows={filteredOnboardings}
        columns={columns}
        rowActions={renderRowActions}
        rowActionsHeader="Actions"
        rowActionsClassName="w-[13%]"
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
        emptyIcon="fa-user-plus"
        emptyTitle="No onboardings found"
        emptyDescription={
          hasActiveFilters
            ? 'No onboarding records match the selected filters.'
            : 'New onboarding records will appear here once created.'
        }
        onRowClick={(row) => navigate(`/hrms/onboarding/${row.id}`)}
      />
    </div>
  )
}
