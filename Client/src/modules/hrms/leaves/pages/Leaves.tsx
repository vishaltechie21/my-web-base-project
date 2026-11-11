import { useState, useEffect, useMemo, useCallback } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import { EmployeeService } from '@shared/api/employeeService'
import { LeavePolicyService } from '@hrms/leaves/api/leavePolicyService'
import { LeaveBalanceService } from '@hrms/leaves/api/leaveBalanceService'
import type { LeaveRequest, LeaveRequestStatus, LeaveType, LeaveBalance } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import Swal from 'sweetalert2'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import StatusBadge from '@shared/components/ui/StatusBadge'
import EmployeeCell from '@shared/components/ui/EmployeeCell'
import DateRangeCell from '@shared/components/ui/DateRangeCell'
import { FilterBar, type FilterSelectConfig } from '@shared/components/ui/FilterBar'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'
import { getLeaveBalanceMetrics } from '@hrms/leaves/utils/leaveBalanceMetrics'
import { formatLeaveDate } from '@shared/utils/dateFormat'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import { filterHrmsRosterEmployees, isHrmsTeamOnly } from '@shared/utils/hrmsTeamOnly'
import { hasPermissionSync } from '@shared/utils/permissions'
import { LeaveDetailsModal } from './LeaveModals'

type StatusFilter = LeaveRequestStatus | 'all'

export default function Leaves() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const isTeamOnlyHrms = isHrmsTeamOnly(profile)
  const { organizationId } = useHRMSOrganization()
  const [searchParams, setSearchParams] = useSearchParams()

  const isHr = profile?.role === 'hr'
  const isHrControlMode = isHr && searchParams.get('mode') === 'control'
  const isHrSelfMode = isHr && !isHrControlMode

  const canApproveRequests = useMemo(() => {
    if (!profile) return false
    return (
      profile.role === 'administrator' ||
      profile.role === 'organization' ||
      hasPermissionSync(profile, 'accept_leave_request') ||
      hasPermissionSync(profile, 'approve_leaves')
    )
  }, [profile])

  const canSelectOrgEmployee = useMemo(() => {
    if (!profile) return false
    return (
      profile.role === 'organization' ||
      profile.role === 'administrator' ||
      isHrControlMode ||
      profile.role === 'manager' ||
      hasTeamVisibility(profile)
    )
  }, [profile, isHrControlMode])

  const canRequestOwnLeave =
    !isTeamOnlyHrms &&
    Boolean(profile) &&
    profile?.role !== 'organization' &&
    profile?.role !== 'administrator' &&
    !isHrControlMode

  const [loading, setLoading] = useState(true)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>([])
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [filteredTeamMemberId, setFilteredTeamMemberId] = useState<string>(
    () => (isHrSelfMode ? 'all' : searchParams.get('teamMemberId') || 'all')
  )

  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => {
    const statusParam = searchParams.get('status') as StatusFilter | null
    if (statusParam && ['all', 'pending', 'approved', 'rejected', 'cancelled'].includes(statusParam)) {
      return statusParam
    }
    return 'all'
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [leaveTypeFilter, setLeaveTypeFilter] = useState<string>('all')
  const [startDateFilter, setStartDateFilter] = useState('')
  const [endDateFilter, setEndDateFilter] = useState('')
  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null)
  const [actioningId, setActioningId] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const currentYear = new Date().getFullYear()
  const tabParam = searchParams.get('tab')
  const urlTeamMemberId = searchParams.get('teamMemberId')

  useEffect(() => {
    if (isHrSelfMode) {
      setFilteredTeamMemberId('all')
      return
    }
    setFilteredTeamMemberId(urlTeamMemberId || 'all')
  }, [urlTeamMemberId, isHrSelfMode])

  useEffect(() => {
    const statusParam = searchParams.get('status') as StatusFilter | null
    if (statusParam && ['all', 'pending', 'approved', 'rejected', 'cancelled'].includes(statusParam)) {
      setStatusFilter(statusParam)
    } else if (tabParam === 'monthLeaves') {
      const now = new Date()
      const year = now.getFullYear()
      const month = now.getMonth()
      const firstDay = `${year}-${String(month + 1).padStart(2, '0')}-01`
      const lastDay = new Date(year, month + 1, 0).toISOString().split('T')[0]
      setStatusFilter('approved')
      setStartDateFilter(firstDay)
      setEndDateFilter(lastDay)
    } else {
      setStatusFilter('all')
    }
  }, [searchParams, tabParam])

  const isSelfLeaveView = useMemo(() => {
    if (!profile) return true
    if (profile.role === 'organization' || profile.role === 'administrator') return false
    if (isHrControlMode) return false
    return !filteredTeamMemberId || filteredTeamMemberId === 'all'
  }, [profile, filteredTeamMemberId, isHrControlMode])

  // Load employees list for Org/Admin/HR-control/Manager filter
  useEffect(() => {
    const loadEmployees = async () => {
      if (!profile || !canSelectOrgEmployee) return
      const targetOrgId =
        profile.role === 'administrator' ? organizationId : profile.organization_id || profile.id
      if (!targetOrgId) return

      try {
        const employeeService = new EmployeeService(profile)
        if (profile.role === 'organization' || profile.role === 'administrator') {
          const orgEmployees = await employeeService.getEmployeesByOrganization(targetOrgId, {
            roles: ['manager', 'agent', 'hr', 'other'],
            for_hrms_roster: true,
          })
          setEmployees(filterHrmsRosterEmployees(orgEmployees))
        } else if (profile.role === 'hr' && isHrControlMode) {
          const hrTeam = await employeeService.getEmployeesByOrganization(targetOrgId, {
            hr_manager_id: profile.id,
            for_hrms_roster: true,
          })
          setEmployees(filterHrmsRosterEmployees([profile, ...hrTeam]))
        } else {
          const teamData = await employeeService.getEmployeesByOrganization(targetOrgId, {
            for_hrms_roster: true,
          })
          setEmployees(filterHrmsRosterEmployees(teamData))
        }
      } catch (error) {
        console.error('Error loading employees for leaves:', error)
      }
    }

    void loadEmployees()
  }, [profile, canSelectOrgEmployee, isHrControlMode, organizationId])

  const loadData = useCallback(async () => {
    if (!profile) return
    const targetOrgId =
      profile.role === 'administrator' ? organizationId : profile.organization_id || profile.id
    if (!targetOrgId) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const leaveService = new LeaveService(profile)
      const includeInactive =
        profile.role === 'organization' ||
        profile.role === 'administrator' ||
        isHrControlMode

      let types: LeaveType[]
      if (includeInactive) {
        const policyService = new LeavePolicyService(profile)
        const response = await policyService.getLeaveTypesByOrg(targetOrgId, true)
        types = response.success && response.data ? response.data : []
      } else {
        types = await leaveService.getLeaveTypes(targetOrgId)
      }
      setLeaveTypes(types)

      const requestFilters: {
        userId?: string
        managerId?: string
        organizationId?: string
        hrManagerId?: string
      } = {}

      if (filteredTeamMemberId && filteredTeamMemberId !== 'all' && canSelectOrgEmployee) {
        requestFilters.userId = filteredTeamMemberId
      } else if (isSelfLeaveView) {
        requestFilters.userId = profile.id
      } else if (profile.role === 'manager' || hasTeamVisibility(profile)) {
        requestFilters.managerId = profile.id
      } else if (isHrControlMode) {
        requestFilters.hrManagerId = profile.id
      } else {
        requestFilters.organizationId = targetOrgId
      }

      const requests = await leaveService.getLeaveRequests(requestFilters)
      const sorted = [...requests].sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1
        if (a.status !== 'pending' && b.status === 'pending') return 1
        return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
      })
      setLeaveRequests(sorted)

      // Fetch balances to compute Days Taken This Year for personal view
      const isOrgAggregate =
        (profile.role === 'organization' || profile.role === 'administrator') &&
        (!filteredTeamMemberId || filteredTeamMemberId === 'all')

      if (!isOrgAggregate) {
        const balanceService = new LeaveBalanceService(profile)
        const targetUserId =
          filteredTeamMemberId && filteredTeamMemberId !== 'all' ? filteredTeamMemberId : profile.id
        const balanceRes = await balanceService.calculateLeaveBalance(targetUserId, currentYear)
        setLeaveBalances(balanceRes.success && balanceRes.data ? balanceRes.data : [])
      } else {
        setLeaveBalances([])
      }
    } catch (error) {
      console.error('Error loading leave requests:', error)
      setLeaveRequests([])
    } finally {
      setLoading(false)
    }
  }, [
    profile,
    organizationId,
    isHrControlMode,
    filteredTeamMemberId,
    canSelectOrgEmployee,
    isSelfLeaveView,
    currentYear,
  ])

  useEffect(() => {
    void loadData()
  }, [loadData, refreshKey])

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

  const handleEmployeeChange = (memberId: string) => {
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

  const handleResetFilters = () => {
    setSearchTerm('')
    setLeaveTypeFilter('all')
    setStartDateFilter('')
    setEndDateFilter('')
    handleEmployeeChange('all')
    handleStatusChange('all')
  }

  const handleCancelRequest = async (requestId: string) => {
    if (!profile) return

    const confirmResult = await Swal.fire({
      title: 'Cancel Leave Request?',
      text: 'This pending leave request will be marked as cancelled.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, Cancel Leave',
      cancelButtonText: 'Keep Request',
    })

    if (!confirmResult.isConfirmed) return

    try {
      setActioningId(requestId)
      const leaveService = new LeaveService(profile)
      await leaveService.cancelLeaveRequest(requestId)
      window.dispatchEvent(new Event('hrms-leaves-updated'))
      void Swal.fire({
        title: 'Cancelled',
        text: 'Your leave request has been cancelled.',
        icon: 'success',
        timer: 1800,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      })
      setRefreshKey((k) => k + 1)
    } catch (error) {
      console.error('Error cancelling leave request:', error)
      await Swal.fire({
        title: 'Cancel Failed',
        text: error instanceof Error ? error.message : 'Unable to cancel leave request',
        icon: 'error',
      })
    } finally {
      setActioningId(null)
    }
  }

  const handleApproveLeave = async (requestId: string) => {
    if (
      !profile ||
      (profile.role !== 'organization' &&
        profile.role !== 'administrator' &&
        profile.role !== 'manager' &&
        !hasTeamVisibility(profile) &&
        !isHrControlMode)
    ) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'You do not have permission to approve leave requests.',
        icon: 'error',
      })
      return
    }

    try {
      setActioningId(requestId)
      const leaveService = new LeaveService(profile)
      await leaveService.approveLeaveRequest(requestId, profile.id)
      window.dispatchEvent(new Event('hrms-leaves-updated'))
      void Swal.fire({
        title: 'Approved',
        text: 'Leave request approved successfully.',
        icon: 'success',
        timer: 1800,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      })
      setRefreshKey((k) => k + 1)
    } catch (error) {
      console.error('Error approving leave:', error)
      await Swal.fire({
        title: 'Approve Failed',
        text: error instanceof Error ? error.message : 'Failed to approve leave request',
        icon: 'error',
      })
    } finally {
      setActioningId(null)
    }
  }

  const handleRejectLeave = async (requestId: string) => {
    if (
      !profile ||
      (profile.role !== 'organization' &&
        profile.role !== 'administrator' &&
        profile.role !== 'manager' &&
        !hasTeamVisibility(profile) &&
        !isHrControlMode)
    ) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'You do not have permission to reject leave requests.',
        icon: 'error',
      })
      return
    }

    const { value: reason } = await Swal.fire({
      title: 'Reject Leave Request',
      input: 'textarea',
      inputLabel: 'Rejection Reason',
      inputPlaceholder: 'Enter reason for rejection...',
      inputAttributes: { 'aria-label': 'Enter rejection reason' },
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Reject',
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return 'Rejection reason is required'
        }
        return null
      },
    })

    if (!reason) return

    try {
      setActioningId(requestId)
      const leaveService = new LeaveService(profile)
      await leaveService.rejectLeaveRequest(requestId, profile.id, reason.trim())
      window.dispatchEvent(new Event('hrms-leaves-updated'))
      void Swal.fire({
        title: 'Rejected',
        text: 'Leave request rejected successfully.',
        icon: 'success',
        timer: 1800,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      })
      setRefreshKey((k) => k + 1)
    } catch (error) {
      console.error('Error rejecting leave:', error)
      await Swal.fire({
        title: 'Reject Failed',
        text: error instanceof Error ? error.message : 'Failed to reject leave request',
        icon: 'error',
      })
    } finally {
      setActioningId(null)
    }
  }

  const requestsWithoutStatus = useMemo(() => {
    let requests = [...leaveRequests]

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
      const q = searchTerm.toLowerCase().trim()
      requests = requests.filter((r) => {
        const emp = r.user?.name?.toLowerCase() || ''
        const email = r.user?.email?.toLowerCase() || ''
        const typeName = r.leave_type?.name?.toLowerCase() || ''
        const reason = r.reason?.toLowerCase() || ''
        return emp.includes(q) || email.includes(q) || typeName.includes(q) || reason.includes(q)
      })
    }

    return requests
  }, [leaveRequests, leaveTypeFilter, startDateFilter, endDateFilter, searchTerm])

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requestsWithoutStatus
    return requestsWithoutStatus.filter((r) => r.status === statusFilter)
  }, [requestsWithoutStatus, statusFilter])

  const pendingCount = useMemo(
    () => requestsWithoutStatus.filter((r) => r.status === 'pending').length,
    [requestsWithoutStatus]
  )
  const approvedCount = useMemo(
    () => requestsWithoutStatus.filter((r) => r.status === 'approved').length,
    [requestsWithoutStatus]
  )
  const rejectedCount = useMemo(
    () => requestsWithoutStatus.filter((r) => r.status === 'rejected').length,
    [requestsWithoutStatus]
  )

  const daysTakenThisYear = useMemo(() => {
    if (leaveBalances.length > 0) {
      return leaveBalances.reduce((sum, b) => sum + getLeaveBalanceMetrics(b).used, 0)
    }
    return leaveRequests
      .filter((r) => {
        if (r.status !== 'approved') return false
        const dateRef = r.is_short_leave && r.sl_date ? r.sl_date : r.start_date
        return dateRef ? new Date(dateRef).getFullYear() === currentYear : false
      })
      .reduce((sum, r) => sum + (r.total_days ?? 0), 0)
  }, [leaveBalances, leaveRequests, currentYear])

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'pending',
        title: 'Pending',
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
      {
        key: 'days-taken',
        title: `Days Taken (${currentYear})`,
        value: Number.isInteger(daysTakenThisYear) ? daysTakenThisYear : daysTakenThisYear.toFixed(1),
        icon: 'fas fa-calendar-day',
        variant: 'primary',
        onClick: () =>
          navigate(
            `/hrms/leaves/balance${
              filteredTeamMemberId !== 'all' ? `?teamMemberId=${encodeURIComponent(filteredTeamMemberId)}` : ''
            }`
          ),
        ariaLabel: 'View detailed leave balance',
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingCount, approvedCount, rejectedCount, daysTakenThisYear, currentYear, statusFilter, filteredTeamMemberId]
  )

  const selectFilters = useMemo<FilterSelectConfig[]>(() => {
    const configs: FilterSelectConfig[] = [
      {
        id: 'leave_type_id',
        label: 'Leave Type',
        value: leaveTypeFilter,
        onChange: setLeaveTypeFilter,
        options: leaveTypes
          .filter((t) => Boolean(t.name))
          .map((t) => ({ value: t.id, label: t.name })),
        allLabel: 'All Leave Types',
      },
    ]

    if (canSelectOrgEmployee && employees.length > 0) {
      configs.push({
        id: 'employee_id',
        label: 'Employee',
        value: filteredTeamMemberId,
        onChange: handleEmployeeChange,
        options: [...employees]
          .filter((e) => e.id !== profile?.id)
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
          .map((e) => ({ value: e.id, label: e.name || e.email || 'Unknown' })),
        allLabel: 'All Employees',
      })
    }

    return configs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaveTypes, leaveTypeFilter, canSelectOrgEmployee, employees, filteredTeamMemberId, profile?.id])

  const columns = useMemo<DataTableColumn<LeaveRequest>[]>(() => {
    const cols: DataTableColumn<LeaveRequest>[] = []

    if (!isSelfLeaveView) {
      cols.push({
        key: 'employee',
        header: 'Employee',
        widthClassName: 'w-[21%]',
        isTitle: true,
        render: (_, row) => (
          <EmployeeCell
            name={row.user?.name || 'Unknown'}
            email={row.user?.email}
            imageSrc={row.user?.profileimage}
          />
        ),
      })
    }

    cols.push(
      {
        key: 'leave_type',
        header: 'Leave Type',
        widthClassName: isSelfLeaveView ? 'w-[20%]' : 'w-[15%]',
        isTitle: isSelfLeaveView,
        inDl: !isSelfLeaveView,
        render: (_, row) => (
          <LeaveTypeChip name={row.leave_type?.name || 'Leave'} isShortLeave={row.is_short_leave} />
        ),
      },
      {
        key: 'dates',
        header: 'Dates',
        widthClassName: isSelfLeaveView ? 'w-[22%]' : 'w-[17%]',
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
        widthClassName: 'w-[8%]',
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
        widthClassName: isSelfLeaveView ? 'w-[24%]' : 'w-[14%]',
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
        widthClassName: 'w-[11%]',
        isBadge: true,
        render: (_, row) => <StatusBadge status={row.status} />,
      }
    )

    return cols
  }, [isSelfLeaveView])

  const renderRowActions = (row: LeaveRequest) => {
    const isBusy = actioningId === row.id
    const isOwnRequest = row.user_id === profile?.id
    const canApproveRow =
      canApproveRequests &&
      row.status === 'pending' &&
      !isSelfLeaveView &&
      !((profile?.role === 'manager' || profile?.role === 'hr') && isOwnRequest)

    if (row.status === 'pending') {
      return (
        <div className="flex items-center gap-1.5 flex-wrap">
          {isOwnRequest && (
            <button
              type="button"
              disabled={isBusy}
              onClick={(e) => {
                e.stopPropagation()
                void handleCancelRequest(row.id)
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
            >
              <i className="fas fa-ban text-[10px]" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}
          {canApproveRow && (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={(e) => {
                  e.stopPropagation()
                  void handleApproveLeave(row.id)
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <i className="fas fa-check text-[10px]" aria-hidden="true" />
                <span>Approve</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={(e) => {
                  e.stopPropagation()
                  void handleRejectLeave(row.id)
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <i className="fas fa-times text-[10px]" aria-hidden="true" />
                <span>Reject</span>
              </button>
            </>
          )}
          {!isOwnRequest && !canApproveRow && (
            <span className="text-xs text-neutral-500">Pending</span>
          )}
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
            <p className="text-[11px] text-neutral-600 truncate mt-0.5" title={row.rejection_reason}>
              {row.rejection_reason}
            </p>
          )}
        </div>
      )
    }

    return <span className="text-xs text-neutral-500 italic">Cancelled</span>
  }

  // Guard and legacy redirects after hooks
  if (isTeamOnlyHrms && profile) {
    return <Navigate to="/hrms/leaves/team" replace />
  }
  if (tabParam === 'balance') {
    const query = urlTeamMemberId ? `?teamMemberId=${encodeURIComponent(urlTeamMemberId)}` : ''
    return <Navigate to={`/hrms/leaves/balance${query}`} replace />
  }
  if (tabParam === 'calendar') {
    const query = urlTeamMemberId ? `?teamMemberId=${encodeURIComponent(urlTeamMemberId)}` : ''
    return <Navigate to={`/hrms/leaves/calendar${query}`} replace />
  }
  if (tabParam === 'todayLeaves') {
    const query = urlTeamMemberId ? `&teamMemberId=${encodeURIComponent(urlTeamMemberId)}` : ''
    return <Navigate to={`/hrms/leaves/calendar?today=1${query}`} replace />
  }
  if (tabParam === 'types') {
    return <Navigate to="/hrms/leaves/types" replace />
  }

  const pageTitle = isHrControlMode
    ? 'Leave Control'
    : isSelfLeaveView
      ? 'My Leaves'
      : 'Leave Requests'

  const pageSubtitle = isHrControlMode
    ? 'Monitor and approve leave requests for your assigned workforce'
    : filteredTeamMemberId !== 'all'
      ? 'Viewing leave requests for the selected employee'
      : isSelfLeaveView
        ? 'Track your leave requests, approvals, and days taken'
        : 'Review and manage organization leave requests'

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    statusFilter !== 'all' ||
    leaveTypeFilter !== 'all' ||
    filteredTeamMemberId !== 'all' ||
    Boolean(startDateFilter) ||
    Boolean(endDateFilter)

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title={pageTitle}
        titleSize="lg"
        subtitle={pageSubtitle}
        icon={<i className={isHrControlMode ? 'fas fa-clipboard-check' : 'fas fa-calendar-minus'} aria-hidden="true" />}
        showRefreshBtn={true}
        onRefreshClick={() => setRefreshKey((k) => k + 1)}
        isRefreshing={loading}
        actions={
          canRequestOwnLeave ? (
            <button
              type="button"
              onClick={() => navigate('/hrms/leaves/apply')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              <i className="fas fa-plus text-[11px]" aria-hidden="true" />
              <span>Apply Leave</span>
            </button>
          ) : undefined
        }
      >
        <StatCardRow items={statItems} columns={4} loading={loading && leaveRequests.length === 0} />
      </PageBanner>

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder={isSelfLeaveView ? 'Search by leave type or reason...' : 'Search employee, type, or reason...'}
        statusValue={statusFilter}
        onStatusChange={handleStatusChange}
        selectFilters={selectFilters}
        startDate={startDateFilter}
        onStartDateChange={setStartDateFilter}
        endDate={endDateFilter}
        onEndDateChange={setEndDateFilter}
        hasActiveFilters={hasActiveFilters}
        onReset={handleResetFilters}
      />

      <DataTable<LeaveRequest>
        title={isSelfLeaveView ? 'My Leave Requests' : 'Leave Requests'}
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
        emptyIcon="fa-calendar-times"
        emptyTitle="No leave requests found"
        emptyDescription={
          isSelfLeaveView
            ? 'Submit your first leave request using the Apply Leave button.'
            : 'No leave requests match the selected filters.'
        }
        onRowClick={(row) => setSelectedLeave(row)}
      />

      {selectedLeave && (
        <LeaveDetailsModal
          leave={selectedLeave}
          onClose={() => setSelectedLeave(null)}
          onApprove={
            canApproveRequests &&
            selectedLeave.status === 'pending' &&
            !isSelfLeaveView &&
            !((profile?.role === 'manager' || profile?.role === 'hr') && selectedLeave.user_id === profile?.id)
              ? () => {
                  const id = selectedLeave.id
                  setSelectedLeave(null)
                  void handleApproveLeave(id)
                }
              : undefined
          }
          onReject={
            canApproveRequests &&
            selectedLeave.status === 'pending' &&
            !isSelfLeaveView &&
            !((profile?.role === 'manager' || profile?.role === 'hr') && selectedLeave.user_id === profile?.id)
              ? () => {
                  const id = selectedLeave.id
                  setSelectedLeave(null)
                  void handleRejectLeave(id)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}
