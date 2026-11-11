import { useState, useEffect, useCallback, useMemo } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { LeaveRequestService } from '@hrms/leaves/api/leaveRequestService'
import { LeavePolicyService } from '@hrms/leaves/api/leavePolicyService'
import type { LeaveRequest, LeaveRequestStatus, LeaveType } from '@hrms/types'
import { formatLeaveDate } from '@shared/utils/dateFormat'
import Swal from 'sweetalert2'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import StatusBadge from '@shared/components/ui/StatusBadge'
import EmployeeCell from '@shared/components/ui/EmployeeCell'
import DateRangeCell from '@shared/components/ui/DateRangeCell'
import { FilterBar, type FilterSelectConfig } from '@shared/components/ui/FilterBar'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'
import { LeaveDetailsModal } from './LeaveModals'

type StatusFilter = LeaveRequestStatus | 'all'

export default function LeaveApprovals() {
  const { data: profile } = useProfile()
  const { organizationId: effectiveOrgId } = useHRMSOrganization()
  const [loading, setLoading] = useState(true)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [leaveTypeFilter, setLeaveTypeFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null)
  const [actioningId, setActioningId] = useState<string | null>(null)

  const loadLeaveRequests = useCallback(async () => {
    if (!profile) return

    const orgId = effectiveOrgId || profile.organization_id || profile.id
    if (!orgId) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const requestService = new LeaveRequestService(profile)
      const policyService = new LeavePolicyService(profile)

      const [response, typesRes] = await Promise.all([
        requestService.getOrgLeaveRequests(orgId),
        policyService.getLeaveTypesByOrg(orgId, true),
      ])

      if (typesRes.success && typesRes.data) {
        setLeaveTypes(typesRes.data)
      }

      if (response.success && response.data) {
        const sorted = [...response.data].sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1
          if (a.status !== 'pending' && b.status === 'pending') return 1
          return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
        })
        setLeaveRequests(sorted)
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK',
        })
      }
    } catch (error) {
      console.error('Error loading leave requests:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to load leave requests',
        icon: 'error',
        confirmButtonText: 'OK',
      })
    } finally {
      setLoading(false)
    }
  }, [profile, effectiveOrgId])

  useEffect(() => {
    void loadLeaveRequests()
  }, [loadLeaveRequests])

  const handleApprove = async (requestId: string) => {
    if (!profile) return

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
      const requestService = new LeaveRequestService(profile)
      const response = await requestService.approveLeave(requestId, profile.id)

      if (response.success) {
        window.dispatchEvent(new Event('hrms-leaves-updated'))
        void Swal.fire({
          title: 'Approved',
          text: response.message,
          icon: 'success',
          timer: 1800,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        })
        void loadLeaveRequests()
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK',
        })
      }
    } catch (error) {
      console.error('Error approving leave:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to approve leave request',
        icon: 'error',
        confirmButtonText: 'OK',
      })
    } finally {
      setActioningId(null)
    }
  }

  const handleReject = async (requestId: string) => {
    if (!profile) return

    const { value: reason } = await Swal.fire({
      title: 'Reject Leave Request',
      input: 'textarea',
      inputLabel: 'Rejection Reason',
      inputPlaceholder: 'Enter the reason for rejection...',
      inputAttributes: {
        'aria-label': 'Enter rejection reason',
      },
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
      const requestService = new LeaveRequestService(profile)
      const response = await requestService.rejectLeave(requestId, profile.id, reason.trim())

      if (response.success) {
        window.dispatchEvent(new Event('hrms-leaves-updated'))
        void Swal.fire({
          title: 'Rejected',
          text: response.message,
          icon: 'success',
          timer: 1800,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        })
        void loadLeaveRequests()
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK',
        })
      }
    } catch (error) {
      console.error('Error rejecting leave:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to reject leave request',
        icon: 'error',
        confirmButtonText: 'OK',
      })
    } finally {
      setActioningId(null)
    }
  }

  const requestsBeforeStatus = useMemo(() => {
    return leaveRequests.filter((request) => {
      if (leaveTypeFilter !== 'all' && request.leave_type_id !== leaveTypeFilter) {
        return false
      }
      if (searchTerm.trim()) {
        const searchLower = searchTerm.toLowerCase().trim()
        const employeeName = request.user?.name?.toLowerCase() || ''
        const employeeEmail = request.user?.email?.toLowerCase() || ''
        const leaveTypeName = request.leave_type?.name?.toLowerCase() || ''
        const reason = request.reason?.toLowerCase() || ''
        return (
          employeeName.includes(searchLower) ||
          employeeEmail.includes(searchLower) ||
          leaveTypeName.includes(searchLower) ||
          reason.includes(searchLower)
        )
      }
      return true
    })
  }, [leaveRequests, leaveTypeFilter, searchTerm])

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requestsBeforeStatus
    return requestsBeforeStatus.filter((r) => r.status === statusFilter)
  }, [requestsBeforeStatus, statusFilter])

  const pendingCount = useMemo(
    () => requestsBeforeStatus.filter((r) => r.status === 'pending').length,
    [requestsBeforeStatus]
  )
  const approvedCount = useMemo(
    () => requestsBeforeStatus.filter((r) => r.status === 'approved').length,
    [requestsBeforeStatus]
  )
  const rejectedCount = useMemo(
    () => requestsBeforeStatus.filter((r) => r.status === 'rejected').length,
    [requestsBeforeStatus]
  )

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'all',
        title: 'All Requests',
        value: requestsBeforeStatus.length,
        icon: 'fas fa-list',
        variant: 'primary',
        isActive: statusFilter === 'all',
        onClick: () => setStatusFilter('all'),
      },
      {
        key: 'pending',
        title: 'Pending',
        value: pendingCount,
        icon: 'fas fa-clock',
        variant: 'warning',
        isActive: statusFilter === 'pending',
        onClick: () => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending'),
      },
      {
        key: 'approved',
        title: 'Approved',
        value: approvedCount,
        icon: 'fas fa-check-circle',
        variant: 'success',
        isActive: statusFilter === 'approved',
        onClick: () => setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved'),
      },
      {
        key: 'rejected',
        title: 'Rejected',
        value: rejectedCount,
        icon: 'fas fa-times-circle',
        variant: 'error',
        isActive: statusFilter === 'rejected',
        onClick: () => setStatusFilter(statusFilter === 'rejected' ? 'all' : 'rejected'),
      },
    ],
    [requestsBeforeStatus.length, pendingCount, approvedCount, rejectedCount, statusFilter]
  )

  const selectFilters = useMemo<FilterSelectConfig[]>(() => {
    if (leaveTypes.length === 0) return []
    return [
      {
        id: 'leave_type_id',
        label: 'Leave Type',
        value: leaveTypeFilter,
        onChange: setLeaveTypeFilter,
        options: leaveTypes.filter((t) => Boolean(t.name)).map((t) => ({ value: t.id, label: t.name })),
        allLabel: 'All Leave Types',
      },
    ]
  }, [leaveTypes, leaveTypeFilter])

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
          <span className="block truncate text-xs text-neutral-600" title={row.reason || undefined}>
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
      if (row.user_id === profile?.id) {
        return <span className="text-xs text-neutral-500">Own request</span>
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
              void handleReject(row.id)
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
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
            <p className="text-[11px] text-neutral-600 truncate mt-0.5" title={row.rejection_reason}>
              {row.rejection_reason}
            </p>
          )}
        </div>
      )
    }

    return <span className="text-xs text-neutral-500 italic">Cancelled</span>
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Leave Approvals"
        titleSize="lg"
        subtitle="Review and approve employee leave requests"
        icon={<i className="fas fa-check-circle" aria-hidden="true" />}
        badge={
          pendingCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <i className="fas fa-clock text-[10px]" aria-hidden="true" />
              {pendingCount} pending
            </span>
          ) : undefined
        }
        showRefreshBtn={true}
        onRefreshClick={() => void loadLeaveRequests()}
        isRefreshing={loading}
      >
        <StatCardRow items={statItems} columns={4} loading={loading && leaveRequests.length === 0} />
      </PageBanner>

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search by employee name, leave type, or reason..."
        statusValue={statusFilter}
        onStatusChange={(val) => setStatusFilter(val as StatusFilter)}
        selectFilters={selectFilters}
        hasActiveFilters={Boolean(searchTerm.trim() || statusFilter !== 'all' || leaveTypeFilter !== 'all')}
        onReset={() => {
          setSearchTerm('')
          setStatusFilter('all')
          setLeaveTypeFilter('all')
        }}
      />

      <DataTable<LeaveRequest>
        title="Leave Requests"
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
        emptyIcon="fa-inbox"
        emptyTitle="No leave requests found"
        emptyDescription="All leave requests matching your filters have been processed."
        onRowClick={(row) => setSelectedLeave(row)}
      />

      {selectedLeave && (
        <LeaveDetailsModal
          leave={selectedLeave}
          onClose={() => setSelectedLeave(null)}
          onApprove={
            selectedLeave.status === 'pending' && selectedLeave.user_id !== profile?.id
              ? () => {
                  const id = selectedLeave.id
                  setSelectedLeave(null)
                  void handleApprove(id)
                }
              : undefined
          }
          onReject={
            selectedLeave.status === 'pending' && selectedLeave.user_id !== profile?.id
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
