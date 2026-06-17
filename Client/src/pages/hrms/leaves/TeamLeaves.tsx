import { useState, useEffect, useCallback, useMemo } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { LeaveRequestService } from '../../../services/leaveRequestService'
import { EmployeeService } from '../../../services/employeeService'
import type { LeaveRequest, LeaveRequestStatus } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import { formatDate } from '../../../utils/dateFormat'
import Swal from 'sweetalert2'
import Loader from '../../../components/Loader'
import { hasPermissionSync } from '../../../utils/permissions'
import { usePermissions } from '../../../components/layout/permissions-context'

type StatusFilter = LeaveRequestStatus | 'all'

function getStatusBadgeClass(status: LeaveRequestStatus): string {
  switch (status) {
    case 'approved':
      return 'bg-success/10 text-success border-success/20'
    case 'rejected':
      return 'bg-error/10 text-error border-error/20'
    case 'cancelled':
      return 'bg-neutral-200 text-neutral-600 border-neutral-300'
    default:
      return 'bg-warning/10 text-warning border-warning/20'
  }
}

/**
 * Team Leaves page — visible to managers/supervisors who have `approve_leaves` permission.
 * Shows all leave requests from the team members, and allows approve/reject.
 */
export default function TeamLeaves() {
  const { data: profile } = useProfile()
  const { permissions: contextPermissions } = usePermissions()
  const [loading, setLoading] = useState(true)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchTerm, setSearchTerm] = useState('')

  /**
   * Permission gate: only managers/supervisors with `approve_leaves`
   * OR organization/admin/hr can access this page.
   */
  const canApproveLeaves = useMemo(() => {
    if (!profile) return false
    if (
      profile.role === 'administrator' ||
      profile.role === 'organization' ||
      profile.role === 'hr'
    ) return true
    if (profile.role === 'manager' || profile.is_supervisor === true) {
      return hasPermissionSync(profile, 'approve_leaves', contextPermissions)
    }
    return false
  }, [profile, contextPermissions])

  const loadTeamLeaves = useCallback(async () => {
    if (!profile || !canApproveLeaves) return

    setLoading(true)
    try {
      const employeeService = new EmployeeService(profile)
      const leaveRequestService = new LeaveRequestService(profile)
      const organizationId = profile.organization_id || profile.id

      /**
       * For HR/Organization, load all employees.
       * For Manager/Supervisor, load only direct reports (reporting_manager_id = current user).
       */
      const isHrOrOrg =
        profile.role === 'hr' ||
        profile.role === 'organization' ||
        profile.role === 'administrator'

      const rawMembers = await employeeService.getEmployeesByOrganization(organizationId, {
        ...(isHrOrOrg ? {} : { reporting_manager_id: profile.id })
      })
      const members = rawMembers.filter(m => m.id !== profile.id)
      setTeamMembers(members)

      if (members.length === 0) {
        setLeaveRequests([])
        return
      }

      const memberIds = members.map(m => m.id)
      const response = await leaveRequestService.getLeaveRequests({
        userIds: memberIds,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        organizationId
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
  }, [profile, canApproveLeaves, statusFilter])

  useEffect(() => {
    void loadTeamLeaves()
  }, [loadTeamLeaves])

  const handleApprove = async (requestId: string) => {
    if (!profile || !canApproveLeaves) return

    const result = await Swal.fire({
      title: 'Approve Leave Request?',
      text: 'This will deduct the leave balance and approve the request.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, Approve',
      cancelButtonText: 'Cancel'
    })

    if (result.isConfirmed) {
      try {
        const leaveRequestService = new LeaveRequestService(profile)
        const response = await leaveRequestService.approveLeave(requestId, profile.id)

        if (response.success) {
          void Swal.fire({
            title: 'Approved!',
            text: response.message,
            icon: 'success',
            timer: 2000,
            showConfirmButton: false,
            toast: true,
            position: 'top-end'
          })
          void loadTeamLeaves()
        } else {
          await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
        }
      } catch (error) {
        console.error('Error approving leave:', error)
        await Swal.fire({
          title: 'Error',
          text: error instanceof Error ? error.message : 'Failed to approve leave request',
          icon: 'error'
        })
      }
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
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Reject',
      cancelButtonText: 'Cancel',
      inputValidator: (value) => {
        if (!value || value.trim().length === 0) {
          return 'Rejection reason is required'
        }
        return null
      }
    })

    if (reason) {
      try {
        const leaveRequestService = new LeaveRequestService(profile)
        const response = await leaveRequestService.rejectLeave(requestId, profile.id, reason)

        if (response.success) {
          void Swal.fire({
            title: 'Rejected',
            text: response.message,
            icon: 'success',
            timer: 2000,
            showConfirmButton: false,
            toast: true,
            position: 'top-end'
          })
          void loadTeamLeaves()
        } else {
          await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
        }
      } catch (error) {
        console.error('Error rejecting leave:', error)
        await Swal.fire({
          title: 'Error',
          text: error instanceof Error ? error.message : 'Failed to reject leave request',
          icon: 'error'
        })
      }
    }
  }

  const filteredRequests = useMemo(() => {
    if (!searchTerm) return leaveRequests
    const searchLower = searchTerm.toLowerCase()
    return leaveRequests.filter((request) => {
      const name = request.user?.name?.toLowerCase() || ''
      const email = request.user?.email?.toLowerCase() || ''
      const leaveType = request.leave_type?.name?.toLowerCase() || ''
      return name.includes(searchLower) || email.includes(searchLower) || leaveType.includes(searchLower)
    })
  }, [leaveRequests, searchTerm])

  // Summary stats
  const pendingCount = leaveRequests.filter(r => r.status === 'pending').length
  const approvedCount = leaveRequests.filter(r => r.status === 'approved').length
  const rejectedCount = leaveRequests.filter(r => r.status === 'rejected').length

  if (!profile) return <Loader />

  // Access denied
  if (!canApproveLeaves) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="flex flex-col items-center justify-center py-24">
          <div className="w-20 h-20 bg-error/10 rounded-full flex items-center justify-center mb-6">
            <i className="fas fa-lock text-error text-3xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-800 mb-2">Access Restricted</h2>
          <p className="text-neutral-500 text-center max-w-md">
            You do not have permission to view or manage team leave requests.
            Please contact your administrator to grant the <strong>approve_leaves</strong> permission.
          </p>
        </div>
      </div>
    )
  }

  if (loading) return <Loader />

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Page Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-users-cog text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Team Leaves</h1>
              <p className="text-neutral-600 text-lg">
                Review and manage leave requests from your team members ({teamMembers.length} members)
              </p>
            </div>
          </div>

          {/* Refresh button */}
          <button
            onClick={() => void loadTeamLeaves()}
            disabled={loading}
            className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary/5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className={`fas fa-sync-alt mr-2 ${loading ? 'fa-spin' : ''}`}></i>
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
        <button
          onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border text-left transition-all hover:border-warning/50 ${statusFilter === 'pending' ? 'border-warning ring-2 ring-warning/20' : ''}`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 bg-warning/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-clock text-warning text-lg"></i>
            </div>
            {statusFilter === 'pending' && (
              <span className="text-xs text-warning font-semibold bg-warning/10 px-2 py-0.5 rounded-full">Active filter</span>
            )}
          </div>
          <p className="text-sm text-neutral-500 mb-1">Pending Requests</p>
          <p className="text-3xl font-bold text-warning">{pendingCount}</p>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border text-left transition-all hover:border-success/50 ${statusFilter === 'approved' ? 'border-success ring-2 ring-success/20' : ''}`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 bg-success/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-check-circle text-success text-lg"></i>
            </div>
            {statusFilter === 'approved' && (
              <span className="text-xs text-success font-semibold bg-success/10 px-2 py-0.5 rounded-full">Active filter</span>
            )}
          </div>
          <p className="text-sm text-neutral-500 mb-1">Approved</p>
          <p className="text-3xl font-bold text-success">{approvedCount}</p>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'rejected' ? 'all' : 'rejected')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border text-left transition-all hover:border-error/50 ${statusFilter === 'rejected' ? 'border-error ring-2 ring-error/20' : ''}`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 bg-error/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-times-circle text-error text-lg"></i>
            </div>
            {statusFilter === 'rejected' && (
              <span className="text-xs text-error font-semibold bg-error/10 px-2 py-0.5 rounded-full">Active filter</span>
            )}
          </div>
          <p className="text-sm text-neutral-500 mb-1">Rejected</p>
          <p className="text-3xl font-bold text-error">{rejectedCount}</p>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="flex-1">
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Search
            </label>
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
              <input
                id="team-leaves-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by employee name, email or leave type..."
                className="w-full pl-10 pr-4 py-2.5 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                >
                  <i className="fas fa-times"></i>
                </button>
              )}
            </div>
          </div>

          {/* Status filter */}
          <div className="md:w-52">
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Status
            </label>
            <select
              id="team-leaves-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-full px-3 py-2.5 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Clear filters */}
          {(statusFilter !== 'all' || searchTerm) && (
            <div className="md:self-end">
              <button
                onClick={() => { setStatusFilter('all'); setSearchTerm('') }}
                className="w-full px-4 py-2.5 text-sm font-medium text-error border-2 border-error/30 rounded-lg hover:bg-error/5 transition-colors"
              >
                <i className="fas fa-times mr-1.5"></i>
                Clear Filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Leave Requests Table */}
      <div className="bg-background-secondary rounded-lg shadow-lg border">
        <div className="p-6 border-b border-neutral-200">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-list-alt mr-2 text-neutral-600"></i>
              Leave Requests
              <span className="ml-2 text-sm font-normal text-neutral-500">
                ({filteredRequests.length}{filteredRequests.length !== leaveRequests.length ? ` of ${leaveRequests.length}` : ''})
              </span>
            </h2>
            {pendingCount > 0 && (
              <span className="inline-flex items-center px-3 py-1 bg-warning/10 text-warning text-sm font-semibold rounded-full">
                <i className="fas fa-bell mr-1.5 animate-bounce"></i>
                {pendingCount} pending action{pendingCount !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-calendar-check text-neutral-400 text-3xl"></i>
            </div>
            <h3 className="text-lg font-semibold text-neutral-700 mb-2">
              {leaveRequests.length === 0 ? 'No team leave requests' : 'No results found'}
            </h3>
            <p className="text-sm text-neutral-500">
              {leaveRequests.length === 0
                ? 'Your team members have not submitted any leave requests yet'
                : 'Try adjusting your search or filter criteria'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr className="border-b-2 border-neutral-200 bg-neutral-50">
                  <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">
                    Employee
                  </th>
                  <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">
                    Leave Type
                  </th>
                  <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">
                    Date Range
                  </th>
                  <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">
                    Days
                  </th>
                  <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">
                    Reason
                  </th>
                  <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">
                    Status
                  </th>
                  <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((request, index) => (
                  <tr
                    key={request.id}
                    className={`border-b border-neutral-100 hover:bg-neutral-50 transition-colors ${
                      request.status === 'pending'
                        ? 'bg-warning/5'
                        : index % 2 === 0
                          ? 'bg-white'
                          : 'bg-neutral-50/30'
                    }`}
                  >
                    {/* Employee */}
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <i className="fas fa-user text-primary text-sm"></i>
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-neutral-900 truncate">
                            {request.user?.name || 'Unknown'}
                          </div>
                          <div className="text-xs text-neutral-500 truncate">
                            {request.user?.email || ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Leave Type */}
                    <td className="py-4 px-5">
                      <span className="inline-flex items-center px-2.5 py-1 bg-primary/10 text-primary rounded-lg text-sm font-medium">
                        <i className="fas fa-tag mr-1.5 text-xs"></i>
                        {request.leave_type?.name || 'N/A'}
                      </span>
                    </td>

                    {/* Date Range */}
                    <td className="py-4 px-5">
                      <div className="text-sm text-neutral-700">
                        <div className="font-medium">{formatDate(new Date(request.start_date))}</div>
                        <div className="text-xs text-neutral-400 my-0.5">to</div>
                        <div className="font-medium">{formatDate(new Date(request.end_date))}</div>
                      </div>
                    </td>

                    {/* Days */}
                    <td className="py-4 px-5">
                      <span className="px-3 py-1.5 bg-primary/10 text-primary rounded-md text-sm font-semibold">
                        {request.total_days} {request.total_days === 1 ? 'day' : 'days'}
                      </span>
                    </td>

                    {/* Reason */}
                    <td className="py-4 px-5 text-sm text-neutral-600 max-w-[200px]">
                      <span
                        className="truncate block"
                        title={request.reason}
                      >
                        {request.reason || <span className="italic text-neutral-400">No reason provided</span>}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-4 px-5">
                      <span className={`inline-flex items-center px-3 py-1.5 rounded-md text-xs font-semibold border capitalize ${getStatusBadgeClass(request.status)}`}>
                        <i className={`fas ${
                          request.status === 'approved' ? 'fa-check-circle' :
                          request.status === 'rejected' ? 'fa-times-circle' :
                          request.status === 'cancelled' ? 'fa-ban' :
                          'fa-clock'
                        } mr-1.5`}></i>
                        {request.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-5">
                      {request.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => void handleApprove(request.id)}
                            className="inline-flex items-center px-3 py-1.5 bg-success text-white rounded-lg text-xs font-semibold hover:bg-success/90 transition-colors"
                          >
                            <i className="fas fa-check mr-1.5"></i>
                            Approve
                          </button>
                          <button
                            onClick={() => void handleReject(request.id)}
                            className="inline-flex items-center px-3 py-1.5 bg-error text-white rounded-lg text-xs font-semibold hover:bg-error/90 transition-colors"
                          >
                            <i className="fas fa-times mr-1.5"></i>
                            Reject
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs text-neutral-500">
                          {request.status === 'approved' && request.approver && (
                            <div>
                              <div className="font-medium text-success">
                                <i className="fas fa-user-check mr-1"></i>
                                {request.approver.name}
                              </div>
                              {request.approved_at && (
                                <div className="text-neutral-400 mt-0.5">
                                  {formatDate(new Date(request.approved_at))}
                                </div>
                              )}
                            </div>
                          )}
                          {request.status === 'rejected' && request.rejection_reason && (
                            <div>
                              <div className="font-medium text-error mb-0.5">
                                <i className="fas fa-comment-slash mr-1"></i>
                                Rejection reason:
                              </div>
                              <div
                                className="truncate max-w-[140px] text-neutral-500"
                                title={request.rejection_reason}
                              >
                                {request.rejection_reason}
                              </div>
                            </div>
                          )}
                          {request.status === 'cancelled' && (
                            <span className="text-neutral-400 italic">Cancelled by employee</span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
