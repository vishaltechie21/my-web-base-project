import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { LeaveRequestService } from '../../../services/leaveRequestService'
import { LeaveService } from '../../../services/leaveService'
import { LeaveBalanceService } from '../../../services/leaveBalanceService'
import { EmployeeService } from '../../../services/employeeService'
import type { LeaveRequest, LeaveRequestStatus, LeaveType, LeaveBalance } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import { formatDate } from '../../../utils/dateFormat'
import Swal from 'sweetalert2'
import Loader from '../../../components/Loader'
import { hasPermissionSync } from '../../../utils/permissions'
import { usePermissions } from '../../../components/layout/permissions-context'
import { StatCard } from '../dashboard/components/StatCard'
import { hasTeamVisibility } from '../../../utils/teamVisibility'
import { filterHrmsRosterEmployees, isHrmsTeamOnly } from '../../../utils/hrmsTeamOnly'
import {
  LeaveBalanceTab,
  LeaveCalendarTab,
  LeaveTypesTab,
} from './LeaveTabs'

type TeamLeavesTab = 'requests' | 'calendar' | 'balance' | 'types'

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

function TeamLeaveRequestsTable({
  filteredRequests,
  totalCount,
  pendingCount,
  canApproveLeaves,
  onApprove,
  onReject,
  title = 'Leave Requests',
}: {
  filteredRequests: LeaveRequest[]
  totalCount: number
  pendingCount: number
  canApproveLeaves: boolean
  onApprove: (requestId: string) => void
  onReject: (requestId: string) => void
  title?: string
}) {
  return (
    <div className="bg-background-secondary rounded-lg shadow-lg border">
      <div className="p-6 border-b border-neutral-200">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-list-alt mr-2 text-neutral-600"></i>
            {title}
            <span className="ml-2 text-sm font-normal text-neutral-500">
              ({filteredRequests.length}
              {filteredRequests.length !== totalCount ? ` of ${totalCount}` : ''})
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
            {totalCount === 0 ? 'No team leave requests' : 'No results found'}
          </h3>
          <p className="text-sm text-neutral-500">
            {totalCount === 0
              ? 'Your team members have not submitted any leave requests yet'
              : 'Try adjusting your search or filter criteria'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b-2 border-neutral-200 bg-neutral-50">
                <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">Employee</th>
                <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">Leave Type</th>
                <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">Date Range</th>
                <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">Days</th>
                <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">Reason</th>
                <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">Status</th>
                <th className="text-left py-4 px-5 font-semibold text-neutral-700 text-sm whitespace-nowrap">Actions</th>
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
                  <td className="py-4 px-5">
                    <span className="inline-flex items-center px-2.5 py-1 bg-primary/10 text-primary rounded-lg text-sm font-medium">
                      <i className="fas fa-tag mr-1.5 text-xs"></i>
                      {request.leave_type?.name || 'N/A'}
                    </span>
                  </td>
                  <td className="py-4 px-5">
                    <div className="text-sm text-neutral-700">
                      <div className="font-medium">{formatDate(new Date(request.start_date))}</div>
                      <div className="text-xs text-neutral-400 my-0.5">to</div>
                      <div className="font-medium">{formatDate(new Date(request.end_date))}</div>
                    </div>
                  </td>
                  <td className="py-4 px-5">
                    <span className="px-3 py-1.5 bg-primary/10 text-primary rounded-md text-sm font-semibold">
                      {request.total_days} {request.total_days === 1 ? 'day' : 'days'}
                    </span>
                  </td>
                  <td className="py-4 px-5 text-sm text-neutral-600 max-w-[200px]">
                    <span className="truncate block" title={request.reason}>
                      {request.reason || <span className="italic text-neutral-400">No reason provided</span>}
                    </span>
                  </td>
                  <td className="py-4 px-5">
                    <span
                      className={`inline-flex items-center px-3 py-1.5 rounded-md text-xs font-semibold border capitalize ${getStatusBadgeClass(request.status)}`}
                    >
                      <i
                        className={`fas ${
                          request.status === 'approved'
                            ? 'fa-check-circle'
                            : request.status === 'rejected'
                              ? 'fa-times-circle'
                              : request.status === 'cancelled'
                                ? 'fa-ban'
                                : 'fa-clock'
                        } mr-1.5`}
                      ></i>
                      {request.status}
                    </span>
                  </td>
                  <td className="py-4 px-5">
                    {request.status === 'pending' ? (
                      canApproveLeaves ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void onApprove(request.id)}
                            className="inline-flex items-center px-3 py-1.5 bg-success text-white rounded-lg text-xs font-semibold hover:bg-success/90 transition-colors"
                          >
                            <i className="fas fa-check mr-1.5"></i>
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void onReject(request.id)}
                            className="inline-flex items-center px-3 py-1.5 bg-error text-white rounded-lg text-xs font-semibold hover:bg-error/90 transition-colors"
                          >
                            <i className="fas fa-times mr-1.5"></i>
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-neutral-400">View only</span>
                      )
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
  )
}

/**
 * Team Leaves page — visible to managers/supervisors who have `approve_leaves` permission.
 * Shows all leave requests from the team members, and allows approve/reject.
 */
export default function TeamLeaves() {
  const { data: profile } = useProfile()
  const { permissions: contextPermissions } = usePermissions()
  const [searchParams, setSearchParams] = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const isTeamOnlyHrms = isHrmsTeamOnly(profile)
  const tabFromUrl = searchParams.get('tab') as TeamLeavesTab | null
  const [activeTab, setActiveTab] = useState<TeamLeavesTab>(
    tabFromUrl && ['requests', 'calendar', 'balance', 'types'].includes(tabFromUrl)
      ? tabFromUrl
      : 'requests'
  )
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>([])
  const [filteredTeamMemberId, setFilteredTeamMemberId] = useState<string | null>(
    searchParams.get('teamMemberId')
  )
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState('')
  const [showSearchDropdown, setShowSearchDropdown] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const searchContainerRef = useRef<HTMLDivElement>(null)
  const currentYear = new Date().getFullYear()

  /**
   * Permission gate: only managers/supervisors with `approve_leaves`
   * OR organization/admin/hr can access this page.
   */
  const canViewTeamLeaves = useMemo(() => {
    if (!profile) return false
    if (
      profile.role === 'administrator' ||
      profile.role === 'organization' ||
      profile.role === 'hr'
    ) return true
    return profile.role === 'manager' || hasTeamVisibility(profile)
  }, [profile])

  const canApproveLeaves = useMemo(() => {
    if (!profile || !canViewTeamLeaves) return false
    return hasPermissionSync(profile, 'accept_leave_request', contextPermissions)
  }, [profile, contextPermissions, canViewTeamLeaves])

  useEffect(() => {
    const tab = searchParams.get('tab') as TeamLeavesTab | null
    if (tab && ['requests', 'calendar', 'balance', 'types'].includes(tab)) {
      setActiveTab(tab)
    }
  }, [searchParams])

  useEffect(() => {
    const teamMemberId = searchParams.get('teamMemberId')
    if (teamMemberId) {
      setFilteredTeamMemberId(teamMemberId)
    }
  }, [searchParams])

  useEffect(() => {
    if (filteredTeamMemberId && teamMembers.length > 0 && employeeSearchQuery === '') {
      const emp = teamMembers.find((member) => member.id === filteredTeamMemberId)
      if (emp) {
        setEmployeeSearchQuery(emp.name)
      }
    }
  }, [filteredTeamMemberId, teamMembers, employeeSearchQuery])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowSearchDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const displayBalances = useMemo<LeaveBalance[]>(() => {
    if (leaveBalances.length > 0) {
      return leaveBalances
    }
    if (!filteredTeamMemberId || leaveTypes.length === 0) {
      return []
    }
    const fallbackTimestamp = new Date().toISOString()
    return leaveTypes.map((type) => ({
      id: `fallback-${type.id}`,
      user_id: filteredTeamMemberId,
      leave_type_id: type.id,
      year: currentYear,
      allocated_days: type.max_days_per_year ?? 0,
      used_days: 0,
      carried_forward_days: 0,
      available_days: type.max_days_per_year ?? 0,
      updated_at: fallbackTimestamp,
      leave_type: type,
    }))
  }, [leaveBalances, leaveTypes, filteredTeamMemberId, currentYear])

  const loadTeamLeaves = useCallback(async () => {
    if (!profile || !canViewTeamLeaves) return

    setLoading(true)
    try {
      const employeeService = new EmployeeService(profile)
      const leaveRequestService = new LeaveRequestService(profile)
      const organizationId = profile.organization_id || profile.id

      const rawMembers = await employeeService.getEmployeesByOrganization(organizationId, {
        for_hrms_roster: true,
      })
      const members = filterHrmsRosterEmployees(rawMembers).filter((m) => m.id !== profile.id)
      setTeamMembers(members)

      if (members.length === 0) {
        setLeaveRequests([])
        return
      }

      const memberIds = members.map(m => m.id)
      const response = await leaveRequestService.getLeaveRequests({
        userIds: memberIds,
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
  }, [profile, canViewTeamLeaves])

  const loadTeamOnlyExtras = useCallback(async () => {
    if (!profile || !isTeamOnlyHrms) return

    const organizationId = profile.organization_id || profile.id
    if (!organizationId) return

    try {
      const leaveService = new LeaveService(profile)
      const types = await leaveService.getLeaveTypes(organizationId)
      setLeaveTypes(types)

      if (filteredTeamMemberId) {
        const balanceService = new LeaveBalanceService(profile)
        await balanceService.initializeLeaveBalanceForEmployee(
          filteredTeamMemberId,
          organizationId,
          currentYear
        )
        const balanceResponse = await balanceService.calculateLeaveBalance(
          filteredTeamMemberId,
          currentYear
        )
        setLeaveBalances(balanceResponse.success && balanceResponse.data ? balanceResponse.data : [])
      } else {
        setLeaveBalances([])
      }
    } catch (error) {
      console.error('Error loading team leave extras:', error)
      setLeaveBalances([])
    }
  }, [profile, isTeamOnlyHrms, filteredTeamMemberId, currentYear])

  useEffect(() => {
    void loadTeamLeaves()
  }, [loadTeamLeaves, refreshKey])

  useEffect(() => {
    if (isTeamOnlyHrms) {
      void loadTeamOnlyExtras()
    }
  }, [isTeamOnlyHrms, loadTeamOnlyExtras, refreshKey])

  const reloadAll = useCallback(() => {
    setRefreshKey((prev) => prev + 1)
  }, [])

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
          reloadAll()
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
          reloadAll()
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
    return leaveRequests.filter((request) => {
      if (filteredTeamMemberId && request.user_id !== filteredTeamMemberId) {
        return false
      }

      // 1. Status Filter
      if (statusFilter !== 'all' && request.status !== statusFilter) {
        return false
      }

      // 2. Search Term Filter
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase()
        const name = request.user?.name?.toLowerCase() || ''
        const email = request.user?.email?.toLowerCase() || ''
        const leaveType = request.leave_type?.name?.toLowerCase() || ''
        return name.includes(searchLower) || email.includes(searchLower) || leaveType.includes(searchLower)
      }

      return true
    })
  }, [leaveRequests, searchTerm, statusFilter, filteredTeamMemberId])

  const pendingCount = leaveRequests.filter(r => r.status === 'pending').length
  const approvedCount = leaveRequests.filter(r => r.status === 'approved').length
  const rejectedCount = leaveRequests.filter(r => r.status === 'rejected').length

  const handleTabApprove = async (requestId: string) => {
    if (!profile || !canApproveLeaves) return
    try {
      const leaveService = new LeaveService(profile)
      await leaveService.approveLeaveRequest(requestId, profile.id)
      await Swal.fire({
        title: 'Success',
        text: 'Leave request approved successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false,
      })
      reloadAll()
    } catch (error) {
      console.error('Error approving leave:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to approve leave request',
        icon: 'error',
      })
    }
  }

  const handleTabReject = async (requestId: string) => {
    if (!profile || !canApproveLeaves) return
    const result = await Swal.fire({
      title: 'Confirm Rejection',
      text: 'Are you sure you want to reject this leave request?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Yes, reject it',
    })
    if (!result.isConfirmed) return

    try {
      const leaveService = new LeaveService(profile)
      await leaveService.rejectLeaveRequest(requestId, profile.id, 'Rejected')
      await Swal.fire({
        title: 'Success',
        text: 'Leave request rejected',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false,
      })
      reloadAll()
    } catch (error) {
      console.error('Error rejecting leave:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to reject leave request',
        icon: 'error',
      })
    }
  }

  const handleEmployeeSelect = (member: CrmUserProfile) => {
    setFilteredTeamMemberId(member.id)
    setEmployeeSearchQuery(member.name)
    setShowSearchDropdown(false)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('teamMemberId', member.id)
      return next
    })
  }

  const clearEmployeeFilter = () => {
    setFilteredTeamMemberId(null)
    setEmployeeSearchQuery('')
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('teamMemberId')
      return next
    })
  }

  if (!profile) return <Loader />

  // Access denied
  if (!canViewTeamLeaves) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="flex flex-col items-center justify-center py-24">
          <div className="w-20 h-20 bg-error/10 rounded-full flex items-center justify-center mb-6">
            <i className="fas fa-lock text-error text-3xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-800 mb-2">Access Restricted</h2>
          <p className="text-neutral-500 text-center max-w-md">
            You do not have visibility into any team leave requests.
            Please contact your administrator if you need delegated team access.
          </p>
        </div>
      </div>
    )
  }

  if (loading) return <Loader />

  if (isTeamOnlyHrms) {
    const teamOnlyTabs: Array<{ id: TeamLeavesTab; label: string; icon: string }> = [
      { id: 'requests', label: 'All Leaves', icon: 'fas fa-list' },
      { id: 'balance', label: 'Leave Balance', icon: 'fas fa-chart-pie' },
      { id: 'calendar', label: 'Calendar', icon: 'fas fa-calendar' },
      { id: 'types', label: 'Leave Types', icon: 'fas fa-cog' },
    ]

    const filteredTeamMembers = teamMembers.filter((member) => {
      if (!employeeSearchQuery.trim()) return true
      const query = employeeSearchQuery.toLowerCase()
      return (
        member.name.toLowerCase().includes(query) ||
        member.email.toLowerCase().includes(query)
      )
    })

    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center">
            <div className="mr-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary shadow-lg">
              <i className="fas fa-users-cog text-xl text-white"></i>
            </div>
            <div>
              <h1 className="mb-2 text-4xl font-bold text-neutral-800">Team Leaves</h1>
              <p className="text-lg text-neutral-600">
                Manage team leave requests, balances, and calendar ({teamMembers.length} members)
              </p>
            </div>
          </div>

          <div className="relative w-full md:w-[300px]" ref={searchContainerRef}>
            <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
            <input
              type="text"
              placeholder="Search team member..."
              value={employeeSearchQuery}
              onChange={(e) => {
                setEmployeeSearchQuery(e.target.value)
                if (e.target.value === '') {
                  clearEmployeeFilter()
                } else {
                  setShowSearchDropdown(true)
                }
              }}
              onFocus={() => {
                if (employeeSearchQuery.length > 0) setShowSearchDropdown(true)
              }}
              className="w-full rounded-lg border border-neutral-300 py-2 pl-10 pr-10 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {employeeSearchQuery && (
              <button
                type="button"
                onClick={clearEmployeeFilter}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-neutral-400 hover:text-neutral-600"
              >
                <i className="fas fa-times-circle text-xs"></i>
              </button>
            )}
            {showSearchDropdown && filteredTeamMembers.length > 0 && (
              <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-neutral-200 bg-white shadow-lg">
                {filteredTeamMembers.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => handleEmployeeSelect(member)}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-neutral-50"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                      <i className="fas fa-user text-xs text-primary"></i>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-neutral-900">{member.name}</div>
                      <div className="truncate text-xs text-neutral-500">{member.email}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Team Members" value={teamMembers.length} icon="fas fa-users" variant="primary" />
          <StatCard title="Pending Requests" value={pendingCount} icon="fas fa-clock" variant="warning" />
          <StatCard title="Approved" value={approvedCount} icon="fas fa-check-circle" variant="success" />
          <StatCard title="Rejected" value={rejectedCount} icon="fas fa-times-circle" variant="error" />
        </div>

        <div className="mb-6 border-b border-neutral-200">
          <div className="flex space-x-1">
            {teamOnlyTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id)
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev)
                    next.set('tab', tab.id)
                    if (tab.id !== 'requests') {
                      next.delete('status')
                    }
                    return next
                  })
                }}
                className={`cursor-pointer border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <i className={`${tab.icon} mr-2`}></i>
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border bg-background-secondary p-6 shadow-lg">
          {activeTab === 'requests' && (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="relative w-64">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search team leaves by employee or type..."
                    className="w-full rounded-lg border border-neutral-300 py-2 pl-10 pr-10 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute inset-y-0 right-0 flex items-center pr-3 text-neutral-400 hover:text-neutral-600"
                    >
                      <i className="fas fa-times-circle text-xs"></i>
                    </button>
                  )}
                </div>
                <div className="relative min-w-[150px]">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className="w-full cursor-pointer appearance-none rounded-lg border border-neutral-300 bg-white py-2 pl-3 pr-10 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-neutral-400">
                    <i className="fas fa-chevron-down text-xs"></i>
                  </div>
                </div>
                {(statusFilter !== 'all' || searchTerm) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all')
                      setSearchTerm('')
                    }}
                    className="inline-flex items-center justify-center rounded-lg border border-error/20 bg-error/10 px-3 py-2 text-sm font-semibold text-error transition-all duration-200 hover:bg-error/20"
                    title="Clear Filters"
                  >
                    <i className="fas fa-times-circle"></i>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => reloadAll()}
                  disabled={loading}
                  className="inline-flex items-center rounded-lg border-2 border-primary bg-white px-4 py-2 text-sm font-semibold text-primary transition-all duration-200 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <i className={`fas fa-sync-alt ${loading ? 'fa-spin' : ''}`}></i>
                  <span className="ml-2 hidden sm:inline">Refresh</span>
                </button>
              </div>
              <TeamLeaveRequestsTable
                filteredRequests={filteredRequests}
                totalCount={leaveRequests.length}
                pendingCount={pendingCount}
                canApproveLeaves={canApproveLeaves}
                onApprove={handleApprove}
                onReject={handleReject}
                title="All Leaves"
              />
            </>
          )}
          {activeTab === 'balance' && (
            <>
              {!filteredTeamMemberId && (
                <p className="mb-4 text-sm text-neutral-500">
                  Search and select a team member above to view their leave balance.
                </p>
              )}
              <LeaveBalanceTab balances={displayBalances} year={currentYear} />
            </>
          )}
          {activeTab === 'calendar' && (
            <LeaveCalendarTab
              leaveRequests={leaveRequests}
              leaveTypes={leaveTypes}
              profile={profile}
              onApprove={(id) => void handleTabApprove(id)}
              onReject={(id) => void handleTabReject(id)}
              canApprove={canApproveLeaves}
              globalSelectedEmployee={filteredTeamMemberId}
              onGlobalEmployeeChange={(id) => {
                if (id) {
                  const member = teamMembers.find((m) => m.id === id)
                  if (member) {
                    handleEmployeeSelect(member)
                  }
                } else {
                  clearEmployeeFilter()
                }
              }}
              globalEmployees={teamMembers}
              loadingGlobalEmployees={loading}
            />
          )}
          {activeTab === 'types' && (
            <LeaveTypesTab
              types={leaveTypes}
              profile={profile}
              onReload={() => reloadAll()}
            />
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Page Header */}
      <div className="mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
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

          {/* Top Right Filters */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Search Bar */}
            <div className="relative w-64">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
              <input
                id="team-leaves-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search team leaves by employee or type..."
                className="w-full pl-10 pr-10 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                >
                  <i className="fas fa-times-circle text-xs"></i>
                </button>
              )}
            </div>

            {/* Status Select */}
            <div className="relative min-w-[150px]">
              <select
                id="team-leaves-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="w-full pl-3 pr-10 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm bg-white appearance-none cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-neutral-400">
                <i className="fas fa-chevron-down text-xs"></i>
              </div>
            </div>

            {/* Clear Filters Button */}
            {(statusFilter !== 'all' || searchTerm) && (
              <button
                onClick={() => { setStatusFilter('all'); setSearchTerm('') }}
                className="inline-flex items-center justify-center px-3 py-2 text-sm font-semibold rounded-lg bg-error/10 text-error border border-error/20 hover:bg-error/20 transition-all duration-200"
                title="Clear Filters"
              >
                <i className="fas fa-times-circle"></i>
              </button>
            )}

            {/* Refresh button */}
            <button
              onClick={() => void loadTeamLeaves()}
              disabled={loading}
              className="inline-flex items-center px-4 py-2 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary/5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i className={`fas fa-sync-alt ${loading ? 'fa-spin' : ''}`}></i>
              <span className="hidden sm:inline ml-2">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Team Members"
          value={teamMembers.length}
          icon="fas fa-users"
          variant="primary"
          onClick={() => {
            setStatusFilter('all')
          }}
          isActive={statusFilter === 'all'}
        />

        <StatCard
          title="Pending Requests"
          value={pendingCount}
          icon="fas fa-clock"
          variant="warning"
          onClick={() => {
            setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')
          }}
          isActive={statusFilter === 'pending'}
        />

        <StatCard
          title="Approved"
          value={approvedCount}
          icon="fas fa-check-circle"
          variant="success"
          onClick={() => {
            setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved')
          }}
          isActive={statusFilter === 'approved'}
        />

        <StatCard
          title="Rejected"
          value={rejectedCount}
          icon="fas fa-times-circle"
          variant="error"
          onClick={() => {
            setStatusFilter(statusFilter === 'rejected' ? 'all' : 'rejected')
          }}
          isActive={statusFilter === 'rejected'}
        />
      </div>

      {/* Leave Requests Table */}
      <TeamLeaveRequestsTable
        filteredRequests={filteredRequests}
        totalCount={leaveRequests.length}
        pendingCount={pendingCount}
        canApproveLeaves={canApproveLeaves}
        onApprove={handleApprove}
        onReject={handleReject}
      />
    </div>
  )
}
