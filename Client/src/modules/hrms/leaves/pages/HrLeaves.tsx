import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import type { HrLeaveRequest } from '@shared/api/hrManagementService'
import { HrManagementService } from '@shared/api/hrManagementService'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import StatusBadge from '@shared/components/ui/StatusBadge'
import EmployeeCell from '@shared/components/ui/EmployeeCell'
import DateRangeCell from '@shared/components/ui/DateRangeCell'
import { FilterBar } from '@shared/components/ui/FilterBar'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected'

export default function HrLeaves() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [leaves, setLeaves] = useState<HrLeaveRequest[]>([])
  const [filter, setFilter] = useState<StatusFilter>('pending')
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  useEffect(() => {
    if (profileLoading) {
      return
    }
    if (!profile || profile.role !== 'hr') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  const loadLeaves = useCallback(async () => {
    if (!profile || profile.role !== 'hr') {
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await HrManagementService.getHrLeaveRequests()
      setLeaves(data)
    } catch (err) {
      console.error('Failed to load leave requests:', err)
      setError(err instanceof Error ? err.message : 'Failed to load leave requests')
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    void loadLeaves()
  }, [loadLeaves])

  const searchedLeaves = useMemo(() => {
    if (!searchTerm.trim()) return leaves
    const q = searchTerm.toLowerCase().trim()
    return leaves.filter((leave) => {
      const name = leave.user?.name?.toLowerCase() || ''
      const email = leave.user?.email?.toLowerCase() || ''
      const type = leave.leave_types?.name?.toLowerCase() || ''
      const reason = leave.reason?.toLowerCase() || ''
      return name.includes(q) || email.includes(q) || type.includes(q) || reason.includes(q)
    })
  }, [leaves, searchTerm])

  const filteredLeaves = useMemo(() => {
    if (filter === 'all') {
      return searchedLeaves
    }
    return searchedLeaves.filter((leave) => leave.status === filter)
  }, [filter, searchedLeaves])

  const handleStatusUpdate = async (requestId: string, status: 'approved' | 'rejected') => {
    let reason: string | undefined
    if (status === 'rejected') {
      const { value: rejectionReason } = await Swal.fire({
        title: 'Reject leave request',
        input: 'textarea',
        inputLabel: 'Reason for rejection',
        inputPlaceholder: 'Enter reason',
        inputAttributes: { 'aria-label': 'Enter reason for rejection' },
        showCancelButton: true,
        confirmButtonColor: '#e11d48',
        inputValidator: (value) => {
          if (!value || !value.trim()) {
            return 'Rejection reason is required'
          }
          return null
        },
      })
      if (!rejectionReason) {
        return
      }
      reason = rejectionReason.trim()
    }

    try {
      setUpdatingId(requestId)
      await HrManagementService.updateLeaveStatus(requestId, { status, reason })
      setLeaves((prev) =>
        prev.map((leave) =>
          leave.id === requestId ? { ...leave, status, rejection_reason: reason ?? null } : leave
        )
      )
      window.dispatchEvent(new Event('hrms-leaves-updated'))
      void Swal.fire({
        icon: 'success',
        title: `Request ${status}`,
        timer: 1800,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      })
    } catch (err) {
      console.error('Failed to update leave status:', err)
      await Swal.fire({
        icon: 'error',
        title: 'Update failed',
        text: err instanceof Error ? err.message : 'Unable to update leave status',
        confirmButtonColor: '#d3322f',
      })
    } finally {
      setUpdatingId(null)
    }
  }

  const pendingCount = useMemo(() => searchedLeaves.filter((l) => l.status === 'pending').length, [searchedLeaves])
  const approvedCount = useMemo(() => searchedLeaves.filter((l) => l.status === 'approved').length, [searchedLeaves])
  const rejectedCount = useMemo(() => searchedLeaves.filter((l) => l.status === 'rejected').length, [searchedLeaves])

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'all',
        title: 'Total Requests',
        value: searchedLeaves.length,
        icon: 'fas fa-list',
        variant: 'primary',
        isActive: filter === 'all',
        onClick: () => setFilter('all'),
      },
      {
        key: 'pending',
        title: 'Pending',
        value: pendingCount,
        icon: 'fas fa-clock',
        variant: 'warning',
        isActive: filter === 'pending',
        onClick: () => setFilter(filter === 'pending' ? 'all' : 'pending'),
      },
      {
        key: 'approved',
        title: 'Approved',
        value: approvedCount,
        icon: 'fas fa-check-circle',
        variant: 'success',
        isActive: filter === 'approved',
        onClick: () => setFilter(filter === 'approved' ? 'all' : 'approved'),
      },
      {
        key: 'rejected',
        title: 'Rejected',
        value: rejectedCount,
        icon: 'fas fa-times-circle',
        variant: 'error',
        isActive: filter === 'rejected',
        onClick: () => setFilter(filter === 'rejected' ? 'all' : 'rejected'),
      },
    ],
    [searchedLeaves.length, pendingCount, approvedCount, rejectedCount, filter]
  )

  const columns = useMemo<DataTableColumn<HrLeaveRequest>[]>(
    () => [
      {
        key: 'employee',
        header: 'Employee',
        widthClassName: 'w-[22%]',
        isTitle: true,
        render: (_, row) => (
          <EmployeeCell name={row.user?.name || 'Unknown Employee'} email={row.user?.email} />
        ),
      },
      {
        key: 'leave_type',
        header: 'Leave Type',
        widthClassName: 'w-[15%]',
        inDl: true,
        render: (_, row) => <LeaveTypeChip name={row.leave_types?.name || 'Leave'} />,
      },
      {
        key: 'dates',
        header: 'Dates',
        widthClassName: 'w-[17%]',
        inDl: true,
        render: (_, row) => <DateRangeCell startDate={row.start_date} endDate={row.end_date} />,
      },
      {
        key: 'days',
        header: 'Days',
        align: 'right',
        widthClassName: 'w-[7%]',
        inDl: true,
        render: (_, row) => (
          <span className="inline-block font-semibold text-neutral-800 tabular-nums">
            {row.total_days}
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

  const renderRowActions = (leave: HrLeaveRequest) => {
    const isBusy = updatingId === leave.id
    if (leave.status === 'pending') {
      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleStatusUpdate(leave.id, 'approved')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <i className="fas fa-check text-[10px]" aria-hidden="true" />
            <span>Approve</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleStatusUpdate(leave.id, 'rejected')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <i className="fas fa-times text-[10px]" aria-hidden="true" />
            <span>Reject</span>
          </button>
        </div>
      )
    }

    if (leave.status === 'rejected' && leave.rejection_reason) {
      return (
        <span className="text-xs text-rose-700 truncate block max-w-[175px]" title={leave.rejection_reason}>
          {leave.rejection_reason}
        </span>
      )
    }

    return <StatusBadge status={leave.status} size="sm" />
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Leave Approvals"
        titleSize="lg"
        subtitle="Review and act on leave requests from your team"
        icon={<i className="fas fa-calendar-check" aria-hidden="true" />}
        badge={
          pendingCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <i className="fas fa-clock text-[10px]" aria-hidden="true" />
              {pendingCount} pending
            </span>
          ) : undefined
        }
        showRefreshBtn={true}
        onRefreshClick={() => void loadLeaves()}
        isRefreshing={loading}
      >
        <StatCardRow items={statItems} columns={4} loading={(loading || profileLoading) && leaves.length === 0} />
      </PageBanner>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center gap-2">
          <i className="fas fa-circle-exclamation" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search by employee, leave type, or reason..."
        statusValue={filter}
        onStatusChange={(val) => setFilter(val as StatusFilter)}
        statusOptions={[
          { value: 'all', label: 'All Statuses' },
          { value: 'pending', label: 'Pending' },
          { value: 'approved', label: 'Approved' },
          { value: 'rejected', label: 'Rejected' },
        ]}
        hasActiveFilters={Boolean(searchTerm.trim() || filter !== 'all')}
        onReset={() => {
          setSearchTerm('')
          setFilter('all')
        }}
      />

      <DataTable<HrLeaveRequest>
        title="HR Leave Queue"
        rows={filteredLeaves}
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
        loading={loading || profileLoading}
        defaultItemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50, 100]}
        mobileFallback={true}
        emptyIcon="fa-inbox"
        emptyTitle="No leave requests"
        emptyDescription="No leave requests match this filter."
      />
    </div>
  )
}
