import { useState, useEffect } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { LeaveRequestService } from '../../../services/leaveRequestService'
import { RoleGuard } from '../../../components/layout/RoleGuard'
import type { LeaveRequest, LeaveRequestStatus } from '../../../types/hrms'
import { formatDate } from '../../../utils/dateFormat'
import Swal from 'sweetalert2'

export default function LeaveApprovals() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [statusFilter, setStatusFilter] = useState<LeaveRequestStatus | 'all'>('all')
  const [searchTerm, setSearchTerm] = useState('')

  const loadLeaveRequests = async () => {
    if (!profile) return

    setLoading(true)
    try {
      const organizationId = profile.organization_id || profile.id
      const requestService = new LeaveRequestService(profile)
      const response = await requestService.getOrgLeaveRequests(organizationId, {
        status: statusFilter !== 'all' ? statusFilter : undefined
      })

      if (response.success && response.data) {
        setLeaveRequests(response.data)
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Error loading leave requests:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to load leave requests',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadLeaveRequests()
  }, [profile, statusFilter])

  const handleApprove = async (requestId: string) => {
    if (!profile) return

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
        const requestService = new LeaveRequestService(profile)
        const response = await requestService.approveLeave(requestId, profile.id)

        if (response.success) {
          await Swal.fire({
            title: 'Approved',
            text: response.message,
            icon: 'success',
            confirmButtonText: 'OK'
          })
          void loadLeaveRequests()
        } else {
          await Swal.fire({
            title: 'Error',
            text: response.message,
            icon: 'error',
            confirmButtonText: 'OK'
          })
        }
      } catch (error) {
        console.error('Error approving leave:', error)
        await Swal.fire({
          title: 'Error',
          text: error instanceof Error ? error.message : 'Failed to approve leave request',
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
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
        'aria-label': 'Enter rejection reason'
      },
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
        const requestService = new LeaveRequestService(profile)
        const response = await requestService.rejectLeave(requestId, profile.id, reason)

        if (response.success) {
          await Swal.fire({
            title: 'Rejected',
            text: response.message,
            icon: 'success',
            confirmButtonText: 'OK'
          })
          void loadLeaveRequests()
        } else {
          await Swal.fire({
            title: 'Error',
            text: response.message,
            icon: 'error',
            confirmButtonText: 'OK'
          })
        }
      } catch (error) {
        console.error('Error rejecting leave:', error)
        await Swal.fire({
          title: 'Error',
          text: error instanceof Error ? error.message : 'Failed to reject leave request',
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    }
  }

  const filteredRequests = leaveRequests.filter((request) => {
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase()
      const employeeName = request.user?.name?.toLowerCase() || ''
      const leaveTypeName = request.leave_type?.name?.toLowerCase() || ''
      return employeeName.includes(searchLower) || leaveTypeName.includes(searchLower)
    }
    return true
  })

  const getStatusColor = (status: LeaveRequestStatus) => {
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

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading leave requests...</p>
        </div>
      </div>
    )
  }

  return (
    <RoleGuard allowedRoles={['organization', 'administrator']}>
      <div className="mx-auto w-full max-w-7xl p-6">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-check-circle text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Leave Approvals</h1>
              <p className="text-neutral-600 text-lg">Review and approve employee leave requests</p>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <label className="block text-sm font-medium text-neutral-700 mb-2">Search</label>
              <div className="relative">
                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by employee name or leave type..."
                  className="w-full pl-10 pr-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
            <div className="md:w-48">
              <label className="block text-sm font-medium text-neutral-700 mb-2">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as LeaveRequestStatus | 'all')}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        {/* Leave Requests Table */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <i className="fas fa-list mr-2 text-neutral-600"></i>
            Leave Requests ({filteredRequests.length})
          </h2>

          {filteredRequests.length === 0 ? (
            <div className="text-center py-12">
              <div className="mx-auto w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                <i className="fas fa-inbox text-neutral-400 text-2xl"></i>
              </div>
              <h3 className="text-lg font-medium text-neutral-900 mb-2">No leave requests found</h3>
              <p className="text-neutral-600 text-sm">All leave requests have been processed</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-neutral-50 border-b border-neutral-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                      Employee
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                      Leave Type
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                      Date Range
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                      Days
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                      Reason
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {filteredRequests.map((request) => (
                    <tr key={request.id} className="hover:bg-neutral-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center">
                          <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-2">
                            <i className="fas fa-user text-primary text-sm"></i>
                          </div>
                          <div>
                            <div className="font-medium text-neutral-900">{request.user?.name || 'Unknown'}</div>
                            <div className="text-xs text-neutral-500">{request.user?.email || ''}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-neutral-700">
                        {request.leave_type?.name || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-neutral-700">
                        <div className="text-sm">
                          <div>{formatDate(new Date(request.start_date))}</div>
                          <div className="text-xs text-neutral-500">to</div>
                          <div>{formatDate(new Date(request.end_date))}</div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm font-medium">
                          {request.total_days} {request.total_days === 1 ? 'day' : 'days'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-neutral-600 max-w-xs truncate" title={request.reason}>
                        {request.reason}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium border ${getStatusColor(request.status)}`}
                        >
                          {request.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {request.status === 'pending' && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => void handleApprove(request.id)}
                              className="px-3 py-1 bg-success text-white rounded text-sm hover:bg-success/90 transition-colors cursor-pointer"
                            >
                              <i className="fas fa-check mr-1"></i>
                              Approve
                            </button>
                            <button
                              onClick={() => void handleReject(request.id)}
                              className="px-3 py-1 bg-error text-white rounded text-sm hover:bg-error/90 transition-colors cursor-pointer"
                            >
                              <i className="fas fa-times mr-1"></i>
                              Reject
                            </button>
                          </div>
                        )}
                        {request.status === 'approved' && request.approver && (
                          <div className="text-xs text-neutral-500">
                            Approved by {request.approver.name}
                            {request.approved_at && (
                              <div className="text-xs text-neutral-400">
                                {formatDate(new Date(request.approved_at))}
                              </div>
                            )}
                          </div>
                        )}
                        {request.status === 'rejected' && request.rejection_reason && (
                          <div className="text-xs text-neutral-500 max-w-xs">
                            <div className="font-medium text-error">Rejected</div>
                            <div className="truncate" title={request.rejection_reason}>
                              {request.rejection_reason}
                            </div>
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
    </RoleGuard>
  )
}

