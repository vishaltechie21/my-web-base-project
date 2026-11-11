import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { LeaveRequestService } from '@hrms/leaves/api/leaveRequestService'
import { LeavePolicyService } from '@hrms/leaves/api/leavePolicyService'
import { EmployeeService } from '@shared/api/employeeService'
import type { LeaveRequest, LeaveRequestStatus, LeaveType } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import { formatLeaveDate } from '@shared/utils/dateFormat'
import Swal from 'sweetalert2'
import { hasPermissionSync } from '@shared/utils/permissions'
import { usePermissions } from '@core/auth/permissions-context'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import { filterHrmsRosterEmployees } from '@shared/utils/hrmsTeamOnly'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import StatusBadge from '@shared/components/ui/StatusBadge'
import EmployeeCell from '@shared/components/ui/EmployeeCell'
import DateRangeCell from '@shared/components/ui/DateRangeCell'
import { FilterBar, type FilterSelectConfig } from '@shared/components/ui/FilterBar'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'
import FilterSlidebar, {
  type ZohoFilterData,
  type ZohoStyleFilterPanelHandle,
} from '@shared/components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '@shared/components/filters/ActiveFiltersIndicator'
import { LeaveDetailsModal } from './LeaveModals'

type StatusFilter = LeaveRequestStatus | 'all'

/**
 * Team Requests page — visible to managers/supervisors with team visibility or approval rights,
 * as well as HR, organization admins, and administrators.
 */
export default function TeamLeaves() {
  const { data: profile } = useProfile()
  const { organizationId: effectiveOrgId } = useHRMSOrganization()
  const { permissions: contextPermissions } = usePermissions()
  const [searchParams, setSearchParams] = useSearchParams()

  const legacyTab = searchParams.get('tab')
  const legacyMemberId = searchParams.get('teamMemberId')

  const [loading, setLoading] = useState(true)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])

  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => {
    const statusParam = searchParams.get('status') as StatusFilter | null
    if (statusParam && ['all', 'pending', 'approved', 'rejected', 'cancelled'].includes(statusParam)) {
      return statusParam
    }
    return 'all'
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [leaveTypeFilter, setLeaveTypeFilter] = useState<string>('all')
  const [filteredTeamMemberId, setFilteredTeamMemberId] = useState<string>(
    searchParams.get('teamMemberId') || 'all'
  )
  const [startDateFilter, setStartDateFilter] = useState('')
  const [endDateFilter, setEndDateFilter] = useState('')

  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null)
  const [actioningId, setActioningId] = useState<string | null>(null)

  const [showFilters, setShowFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const filterPanelRef = useRef<ZohoStyleFilterPanelHandle | null>(null)

  const canViewTeamLeaves = useMemo(() => {
    if (!profile) return false
    if (
      profile.role === 'administrator' ||
      profile.role === 'organization' ||
      profile.role === 'hr'
    ) {
      return true
    }
    return (
      profile.role === 'manager' ||
      hasTeamVisibility(profile) ||
      hasPermissionSync(profile, 'approve_leaves', contextPermissions) ||
      hasPermissionSync(profile, 'accept_leave_request', contextPermissions)
    )
  }, [profile, contextPermissions])

  const canApproveLeaves = useMemo(() => {
    if (!profile || !canViewTeamLeaves) return false
    return (
      profile.role === 'administrator' ||
      profile.role === 'organization' ||
      hasPermissionSync(profile, 'accept_leave_request', contextPermissions) ||
      hasPermissionSync(profile, 'approve_leaves', contextPermissions)
    )
  }, [profile, contextPermissions, canViewTeamLeaves])

  useEffect(() => {
    const teamMemberId = searchParams.get('teamMemberId')
    setFilteredTeamMemberId(teamMemberId || 'all')
  }, [searchParams])

  useEffect(() => {
    const status = searchParams.get('status') as StatusFilter | null
    if (status && ['all', 'pending', 'approved', 'rejected', 'cancelled'].includes(status)) {
      setStatusFilter(status)
    } else {
      setStatusFilter('all')
    }
  }, [searchParams])

  const loadTeamLeaves = useCallback(async () => {
    if (!profile || !canViewTeamLeaves) return
    const targetOrgId = effectiveOrgId || profile.organization_id || profile.id
    if (!targetOrgId) return

    setLoading(true)
    try {
      const employeeService = new EmployeeService(profile)
      const leaveRequestService = new LeaveRequestService(profile)
      const policyService = new LeavePolicyService(profile)

      const [rawMembers, typesResponse] = await Promise.all([
        employeeService.getEmployeesByOrganization(targetOrgId, {
          for_hrms_roster: true,
        }),
        policyService.getLeaveTypesByOrg(targetOrgId, true),
      ])

      const members = filterHrmsRosterEmployees(rawMembers).filter((m) => m.id !== profile.id)
      setTeamMembers(members)
      setLeaveTypes(typesResponse.success && typesResponse.data ? typesResponse.data : [])

      if (members.length === 0) {
        setLeaveRequests([])
        return
      }

      const memberIds = members.map((m) => m.id)
      const response = await leaveRequestService.getLeaveRequests({
        userIds: memberIds,
        organizationId: targetOrgId,
      })

      if (response.success && response.data) {
        const sorted = [...response.data].sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1
          if (a.status !== 'pending' && b.status === 'pending') return 1
          return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
        })
        setLeaveRequests(sorted)
      } else {
        setLeaveRequests([])
      }
    } catch (error) {
      console.error('Error loading team leaves:', error)
      setLeaveRequests([])
    } finally {
      setLoading(false)
    }
  }, [profile, canViewTeamLeaves, effectiveOrgId])

  useEffect(() => {
    void loadTeamLeaves()
  }, [loadTeamLeaves])

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters)
    if (!isAutoApply) {
      setShowFilters(false)
    }
  }

  const handleClearZohoFilters = () => {
    setZohoFilters(null)
    localStorage.removeItem('filters-leaves')
    filterPanelRef.current?.clearFilters()
  }

  const activeZohoFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0
    return zohoFilters.fieldFilters.filter((f) => {
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      return f.active && f.value
    }).length
  }, [zohoFilters])

  const handleStatusChange = (nextStatus: string) => {
    const normalized = (['all', 'pending', 'approved', 'rejected', 'cancelled'].includes(nextStatus)
      ? nextStatus
      : 'all') as StatusFilter
    setStatusFilter(normalized)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (normalized === 'all') {
        next.delete('status')
      } else {
        next.set('status', normalized)
      }
      return next
    }, { replace: true })
  }

  const handleEmployeeFilterChange = (memberId: string) => {
    setFilteredTeamMemberId(memberId)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (memberId && memberId !== 'all') {
        next.set('teamMemberId', memberId)
      } else {
        next.delete('teamMemberId')
      }
      return next
    }, { replace: true })
  }

  const handleResetAllFilters = () => {
    setSearchTerm('')
    setLeaveTypeFilter('all')
    setStartDateFilter('')
    setEndDateFilter('')
    handleEmployeeFilterChange('all')
    handleStatusChange('all')
    handleClearZohoFilters()
  }

  const handleApprove = async (requestId: string) => {
    if (!profile || !canApproveLeaves) return

    const result = await Swal.fire({
      title: 'Approve Leave Request?',
      text: 'This will deduct the leave balance and approve the request.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, Approve',
      cancelButtonText: 'Cancel',
    })

    if (!result.isConfirmed) return

    try {
      setActioningId(requestId)
      const leaveRequestService = new LeaveRequestService(profile)
      const response = await leaveRequestService.approveLeave(requestId, profile.id)

      if (response.success) {
        window.dispatchEvent(new Event('hrms-leaves-updated'))
        void Swal.fire({
          title: 'Approved',
          text: response.message,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        })
        await loadTeamLeaves()
      } else {
        await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
      }
    } catch (error) {
      console.error('Error approving leave:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to approve leave request',
        icon: 'error',
      })
    } finally {
      setActioningId(null)
    }
  }

  const handleReject = async (requestId: string) => {
    if (!profile || !canApproveLeaves) return

    const { value: reason } = await Swal.fire({
      title: 'Reject Leave Request',
      input: 'textarea',
      inputLabel: 'Rejection Reason',
      inputPlaceholder: 'Enter the reason for rejection...',
      inputAttributes: { 'aria-label': 'Enter rejection reason' },
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Reject',
      cancelButtonText: 'Cancel',
      inputValidator: (value) => {
        if (!value || value.trim().length === 0) {
          return 'Rejection reason is required'
        }
        return null
      },
    })

    if (!reason) return

    try {
      setActioningId(requestId)
      const leaveRequestService = new LeaveRequestService(profile)
      const response = await leaveRequestService.rejectLeave(requestId, profile.id, reason.trim())

      if (response.success) {
        window.dispatchEvent(new Event('hrms-leaves-updated'))
        void Swal.fire({
          title: 'Rejected',
          text: response.message,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        })
        await loadTeamLeaves()
      } else {
        await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
      }
    } catch (error) {
      console.error('Error rejecting leave:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to reject leave request',
        icon: 'error',
      })
    } finally {
      setActioningId(null)
    }
  }

  const requestsBeforeStatusFilter = useMemo(() => {
    let requests = [...leaveRequests]

    if (filteredTeamMemberId && filteredTeamMemberId !== 'all') {
      requests = requests.filter((r) => r.user_id === filteredTeamMemberId)
    }

    if (leaveTypeFilter && leaveTypeFilter !== 'all') {
      requests = requests.filter((r) => r.leave_type_id === leaveTypeFilter)
    }

    if (startDateFilter) {
      requests = requests.filter((r) => {
        const refEnd = r.is_short_leave && r.sl_date ? r.sl_date : r.end_date
        return refEnd >= startDateFilter
      })
    }

    if (endDateFilter) {
      requests = requests.filter((r) => {
        const refStart = r.is_short_leave && r.sl_date ? r.sl_date : r.start_date
        return refStart <= endDateFilter
      })
    }

    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase().trim()
      requests = requests.filter((r) => {
        const name = r.user?.name?.toLowerCase() || ''
        const email = r.user?.email?.toLowerCase() || ''
        const leaveType = r.leave_type?.name?.toLowerCase() || ''
        const reason = r.reason?.toLowerCase() || ''
        return (
          name.includes(searchLower) ||
          email.includes(searchLower) ||
          leaveType.includes(searchLower) ||
          reason.includes(searchLower)
        )
      })
    }

    if (zohoFilters?.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          if (filter.field === 'user_id') {
            requests =
              filter.operator === 'include'
                ? requests.filter((r) => filterValues.includes(r.user_id))
                : requests.filter((r) => !filterValues.includes(r.user_id))
          } else if (filter.field === 'leave_type_id') {
            requests =
              filter.operator === 'include'
                ? requests.filter((r) => filterValues.includes(r.leave_type_id))
                : requests.filter((r) => !filterValues.includes(r.leave_type_id))
          }
        }

        if (
          filter.id === 'date_range' &&
          filter.value &&
          typeof filter.value === 'object' &&
          'from' in filter.value &&
          'to' in filter.value
        ) {
          const fromDate = filter.value.from ? String(filter.value.from) : null
          const toDate = filter.value.to ? String(filter.value.to) : null
          if (fromDate) requests = requests.filter((r) => r.end_date >= fromDate)
          if (toDate) requests = requests.filter((r) => r.start_date <= toDate)
        }
      })
    }

    return requests
  }, [
    leaveRequests,
    filteredTeamMemberId,
    leaveTypeFilter,
    startDateFilter,
    endDateFilter,
    searchTerm,
    zohoFilters,
  ])

  const pendingCount = useMemo(
    () => requestsBeforeStatusFilter.filter((r) => r.status === 'pending').length,
    [requestsBeforeStatusFilter]
  )
  const approvedCount = useMemo(
    () => requestsBeforeStatusFilter.filter((r) => r.status === 'approved').length,
    [requestsBeforeStatusFilter]
  )
  const rejectedCount = useMemo(
    () => requestsBeforeStatusFilter.filter((r) => r.status === 'rejected').length,
    [requestsBeforeStatusFilter]
  )

  const filteredRequests = useMemo(() => {
    let requests = [...requestsBeforeStatusFilter]

    if (statusFilter !== 'all') {
      requests = requests.filter((r) => r.status === statusFilter)
    }

    if (zohoFilters?.fieldFilters) {
      const statusFilterObj = zohoFilters.fieldFilters.find((f) => f.id === 'status' && f.active)
      if (statusFilterObj && Array.isArray(statusFilterObj.value) && statusFilterObj.value.length > 0) {
        const filterValues = statusFilterObj.value as string[]
        requests =
          statusFilterObj.operator === 'include'
            ? requests.filter((r) => filterValues.includes(r.status))
            : requests.filter((r) => !filterValues.includes(r.status))
      }
    }

    return requests
  }, [requestsBeforeStatusFilter, statusFilter, zohoFilters])

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'team-members',
        title: 'Team Members',
        value: teamMembers.length,
        icon: 'fas fa-users',
        variant: 'primary',
        isActive: statusFilter === 'all',
        onClick: () => handleStatusChange('all'),
        ariaLabel: 'Show all leave requests',
      },
      {
        key: 'pending',
        title: 'Pending Requests',
        value: pendingCount,
        icon: 'fas fa-clock',
        variant: 'warning',
        isActive: statusFilter === 'pending',
        onClick: () => handleStatusChange(statusFilter === 'pending' ? 'all' : 'pending'),
      },
      {
        key: 'approved',
        title: 'Approved',
        value: approvedCount,
        icon: 'fas fa-check-circle',
        variant: 'success',
        isActive: statusFilter === 'approved',
        onClick: () => handleStatusChange(statusFilter === 'approved' ? 'all' : 'approved'),
      },
      {
        key: 'rejected',
        title: 'Rejected',
        value: rejectedCount,
        icon: 'fas fa-times-circle',
        variant: 'error',
        isActive: statusFilter === 'rejected',
        onClick: () => handleStatusChange(statusFilter === 'rejected' ? 'all' : 'rejected'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [teamMembers.length, pendingCount, approvedCount, rejectedCount, statusFilter]
  )

  const selectFilters = useMemo<FilterSelectConfig[]>(() => {
    const typeOptions = leaveTypes
      .filter((t) => Boolean(t.name))
      .map((t) => ({ value: t.id, label: t.name }))

    const employeeOptions = [...teamMembers]
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
      .map((m) => ({ value: m.id, label: m.name || m.email || 'Unknown' }))

    return [
      {
        id: 'leave_type_id',
        label: 'Leave Type',
        value: leaveTypeFilter,
        onChange: setLeaveTypeFilter,
        options: typeOptions,
        allLabel: 'All Leave Types',
      },
      {
        id: 'user_id',
        label: 'Employee',
        value: filteredTeamMemberId,
        onChange: handleEmployeeFilterChange,
        options: employeeOptions,
        allLabel: 'All Employees',
      },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaveTypes, teamMembers, leaveTypeFilter, filteredTeamMemberId])

  const columns = useMemo<DataTableColumn<LeaveRequest>[]>(
    () => [
      {
        key: 'employee',
        header: 'Employee',
        widthClassName: 'w-[22%]',
        isTitle: true,
        render: (_, row) => (
          <EmployeeCell
            name={row.user?.name || 'Unknown'}
            email={row.user?.email}
            imageSrc={row.user?.profileimage}
          />
        ),
      },
      {
        key: 'leave_type',
        header: 'Leave Type',
        widthClassName: 'w-[15%]',
        inDl: true,
        render: (_, row) => (
          <LeaveTypeChip name={row.leave_type?.name || 'N/A'} isShortLeave={row.is_short_leave} />
        ),
      },
      {
        key: 'dates',
        header: 'Dates',
        widthClassName: 'w-[17%]',
        inDl: true,
        render: (_, row) => (
          <DateRangeCell
            startDate={row.start_date}
            endDate={row.end_date}
            isShortLeave={row.is_short_leave}
            slDate={row.sl_date}
            slStartTime={row.sl_start_time}
            slHours={row.sl_hours}
          />
        ),
      },
      {
        key: 'days',
        header: 'Days',
        align: 'right',
        widthClassName: 'w-[7%]',
        inDl: true,
        render: (_, row) => (
          <span className="inline-block font-semibold text-neutral-800 tabular-nums">
            {row.is_short_leave ? `${row.sl_hours ?? 0}h` : row.total_days}
          </span>
        ),
      },
      {
        key: 'reason',
        header: 'Reason',
        widthClassName: 'w-[14%]',
        inDl: true,
        render: (_, row) => (
          <span
            className="block truncate text-xs text-neutral-600"
            title={row.reason || undefined}
          >
            {row.reason?.trim() ? row.reason : <span className="text-neutral-400 italic">—</span>}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        widthClassName: 'w-[10%]',
        isBadge: true,
        render: (_, row) => <StatusBadge status={row.status} />,
      },
    ],
    []
  )

  const renderRowActions = (row: LeaveRequest) => {
    const isBusy = actioningId === row.id

    if (row.status === 'pending') {
      if (!canApproveLeaves || row.user_id === profile?.id) {
        return <span className="text-xs text-neutral-500">Awaiting review</span>
      }
      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation()
              void handleApprove(row.id)
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          >
            <i className="fas fa-check text-[10px]" aria-hidden="true" />
            <span>Approve</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation()
              void handleReject(row.id)
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
          >
            <i className="fas fa-times text-[10px]" aria-hidden="true" />
            <span>Reject</span>
          </button>
        </div>
      )
    }

    if (row.status === 'approved') {
      const roleLabel = row.approver?.role?.trim()
      return (
        <div className="text-xs leading-tight">
          {row.approver?.name ? (
            <p className="font-medium text-neutral-700 truncate" title={row.approver.name}>
              Approved by {row.approver.name}
              {roleLabel ? <span className="text-neutral-500 capitalize"> ({roleLabel})</span> : null}
            </p>
          ) : (
            <p className="font-medium text-neutral-700">Approved</p>
          )}
          {row.approved_at && (
            <p className="text-[11px] text-neutral-500 mt-0.5">{formatLeaveDate(row.approved_at)}</p>
          )}
        </div>
      )
    }

    if (row.status === 'rejected') {
      return (
        <div className="text-xs leading-tight max-w-[175px]">
          <p className="font-medium text-rose-700 truncate">
            Rejected{row.approver?.name ? ` by ${row.approver.name}` : ''}
          </p>
          {row.rejection_reason && (
            <p
              className="text-[11px] text-neutral-600 truncate mt-0.5"
              title={row.rejection_reason}
            >
              {row.rejection_reason}
            </p>
          )}
        </div>
      )
    }

    return <span className="text-xs text-neutral-500 italic">Cancelled</span>
  }

  // Legacy query-param tab redirects (preserve teamMemberId when present)
  if (legacyTab === 'balance') {
    const query = legacyMemberId ? `?teamMemberId=${encodeURIComponent(legacyMemberId)}` : ''
    return <Navigate to={`/hrms/leaves/balance${query}`} replace />
  }
  if (legacyTab === 'calendar') {
    const query = legacyMemberId ? `?teamMemberId=${encodeURIComponent(legacyMemberId)}` : ''
    return <Navigate to={`/hrms/leaves/calendar${query}`} replace />
  }
  if (legacyTab === 'types') {
    return <Navigate to="/hrms/leaves/types" replace />
  }

  if (profile && !canViewTeamLeaves) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="flex flex-col items-center justify-center py-24">
          <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mb-6 border border-rose-200">
            <i className="fas fa-lock text-rose-600 text-3xl" aria-hidden="true"></i>
          </div>
          <h2 className="text-2xl font-semibold text-neutral-900 mb-2">Access Restricted</h2>
          <p className="text-neutral-600 text-center max-w-md text-sm">
            You do not have visibility into team leave requests. Contact your administrator if you need delegated team access.
          </p>
        </div>
      </div>
    )
  }

  const hasAnyFilters =
    Boolean(searchTerm.trim()) ||
    statusFilter !== 'all' ||
    leaveTypeFilter !== 'all' ||
    filteredTeamMemberId !== 'all' ||
    Boolean(startDateFilter) ||
    Boolean(endDateFilter) ||
    activeZohoFilterCount > 0

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <div className="flex flex-1 gap-4 items-start">
        {showFilters && (
          <div className="w-80 shrink-0 overflow-hidden border border-neutral-200 shadow-md rounded-xl bg-white sticky top-4 z-10">
            <FilterSlidebar
              ref={filterPanelRef}
              entityType="leaves"
              userRole={profile?.role || 'agent'}
              userId={profile?.id || ''}
              organizationId={profile?.organization_id || undefined}
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleClearZohoFilters}
              activeFilterCount={activeZohoFilterCount}
              isCollapsed={false}
              onClose={() => setShowFilters(false)}
            />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <PageBanner
            title="Team Requests"
            titleSize="lg"
            subtitle={`Review and manage leave requests from your team (${teamMembers.length} member${teamMembers.length === 1 ? '' : 's'})`}
            icon={<i className="fas fa-users-cog" aria-hidden="true" />}
            badge={
              pendingCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  <i className="fas fa-clock text-[10px]" aria-hidden="true" />
                  {pendingCount} pending
                </span>
              ) : undefined
            }
            showFilterBtn={true}
            onFilterClick={() => setShowFilters((prev) => !prev)}
            isFilterActive={showFilters || activeZohoFilterCount > 0}
            activeFiltersCount={activeZohoFilterCount}
            showRefreshBtn={true}
            onRefreshClick={() => void loadTeamLeaves()}
            isRefreshing={loading}
          >
            <StatCardRow items={statItems} columns={4} loading={loading && leaveRequests.length === 0} />
          </PageBanner>

          {activeZohoFilterCount > 0 && (
            <div className="mb-4">
              <ActiveFiltersIndicator
                filterCount={activeZohoFilterCount}
                onClear={handleClearZohoFilters}
                onToggleFilters={() => setShowFilters((prev) => !prev)}
                filtersVisible={showFilters}
              />
            </div>
          )}

          <FilterBar
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search employee, type, or reason..."
            statusValue={statusFilter}
            onStatusChange={handleStatusChange}
            selectFilters={selectFilters}
            startDate={startDateFilter}
            onStartDateChange={setStartDateFilter}
            endDate={endDateFilter}
            onEndDateChange={setEndDateFilter}
            hasActiveFilters={hasAnyFilters}
            onReset={handleResetAllFilters}
          />

          <DataTable<LeaveRequest>
            title="Team Leave Requests"
            titleBadge={
              pendingCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  <i className="fas fa-bell text-[10px]" aria-hidden="true" />
                  {pendingCount} pending action{pendingCount === 1 ? '' : 's'}
                </span>
              ) : undefined
            }
            rows={filteredRequests}
            columns={columns}
            rowActions={renderRowActions}
            rowActionsHeader="Actions"
            rowActionsClassName="w-[15%]"
            fixedLayout={true}
            stickyHeader={true}
            striped={true}
            defaultDensity="compact"
            showDensityToggle={true}
            showSearch={false}
            loading={loading}
            defaultItemsPerPage={10}
            itemsPerPageOptions={[10, 25, 50, 100]}
            mobileFallback={true}
            emptyIcon="fa-calendar-check"
            emptyTitle={leaveRequests.length === 0 ? 'No team leave requests' : 'No matching leave requests'}
            emptyDescription={
              leaveRequests.length === 0
                ? 'Your team members have not submitted any leave requests yet.'
                : 'Try adjusting your search or filter criteria.'
            }
            onRowClick={(row) => setSelectedLeave(row)}
          />
        </div>
      </div>

      {selectedLeave && (
        <LeaveDetailsModal
          leave={selectedLeave}
          onClose={() => setSelectedLeave(null)}
          onApprove={
            canApproveLeaves && selectedLeave.status === 'pending' && selectedLeave.user_id !== profile?.id
              ? () => {
                  const id = selectedLeave.id
                  setSelectedLeave(null)
                  void handleApprove(id)
                }
              : undefined
          }
          onReject={
            canApproveLeaves && selectedLeave.status === 'pending' && selectedLeave.user_id !== profile?.id
              ? () => {
                  const id = selectedLeave.id
                  setSelectedLeave(null)
                  void handleReject(id)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}
