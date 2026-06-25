import { useState, useEffect, useMemo, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { LeaveRequest, LeaveType, LeaveBalance, LeaveRequestStatus, Holiday } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import { HolidayService } from '../../../services/holidayService'
import { LeavePolicyService } from '../../../services/leavePolicyService'
import Swal from 'sweetalert2'
import { getLeaveBalanceMetrics } from '../../../utils/leaveBalanceMetrics'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../../utils/pagination'
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, parseISO, isWithinInterval } from 'date-fns'
import { LeaveDetailsModal, HolidayDetailsModal, HolidayFormModal } from './LeaveModals'

export function LeaveRequestsTab({ requests, onApprove, onReject, canApprove, profile, title = 'All Leaves' }: { requests: LeaveRequest[]; onApprove: (id: string) => void; onReject: (id: string) => void; canApprove: boolean; profile: CrmUserProfile | null | undefined; title?: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || 'all';

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requests;
    return requests.filter(r => (r.status || '').toLowerCase() === statusFilter);
  }, [requests, statusFilter]);

  const [itemsPerPage, setItemsPerPage] = useState(() => {
    const fromParams = getItemsPerPageFromSearchParams(searchParams)
    return searchParams.has('perPage') ? fromParams : 5
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const totalPages = Math.ceil(filteredRequests.length / itemsPerPage);

  // Reset to page 1 if requests list length changes
  useEffect(() => {
    setCurrentPage(1);
  }, [filteredRequests.length, itemsPerPage]);

  const currentRequests = filteredRequests.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
        <div className="flex gap-2">
          <select
            value={itemsPerPage}
            onChange={(e) => {
              const nextValue = Number(e.target.value)
              setItemsPerPage(nextValue)
              const nextSearchParams = withItemsPerPageInSearchParams(searchParams, nextValue)
              if (nextSearchParams.toString() !== searchParams.toString()) {
                setSearchParams(nextSearchParams, { replace: true })
              }
            }}
            className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
          >
            <option value={5}>5 items</option>
            <option value={10}>10 items</option>
            <option value={20}>20 items</option>
            <option value={50}>50 items</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setSearchParams(prev => {
              const sp = new URLSearchParams(prev);
              sp.set('status', e.target.value);
              return sp;
            })}
            className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
          >
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>
      {filteredRequests.length === 0 ? (
        <p className="text-neutral-600">No {statusFilter !== 'all' ? statusFilter : ''} leave requests found</p>
      ) : (
        <>
          <div className="space-y-4">
            {currentRequests.map((request) => {
              return (
                <div
                  key={request.id}
                  onClick={() => {
                    setSelectedLeave(request);
                    setShowLeaveModal(true);
                  }}
                  className={`border rounded-lg p-4 transition-all cursor-pointer hover:bg-neutral-50 hover:shadow-sm`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-neutral-900 flex items-center gap-1.5">
                          {request.leave_type?.name || 'Leave'}
                          {request.is_short_leave && (
                            <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold uppercase">SL</span>
                          )}
                        </h3>
                      </div>
                      <p className="text-sm text-neutral-600">
                        {request.user?.name} •{' '}
                        {request.is_short_leave && request.sl_date
                          ? `${format(parseISO(request.sl_date), 'dd/MM/yyyy')} at ${request.sl_start_time || ''} (${request.sl_hours || 0} hr(s))`
                          : `${format(parseISO(request.start_date), 'dd/MM/yyyy')} - ${format(parseISO(request.end_date), 'dd/MM/yyyy')}`
                        }
                      </p>
                      <p className="text-neutral-700 mt-2 break-words">{request.reason}</p>
                    </div>
                    {request.status !== 'pending' && request.approver && (
                      <div className="flex-shrink-0 flex items-center gap-1.5 px-4">
                        <i className={`fas ${request.status === 'approved' ? 'fa-check-circle text-success' : 'fa-times-circle text-error'} text-base`}></i>
                        <span className="text-sm text-neutral-600">
                          {request.status === 'approved' ? 'Approved' : 'Rejected'} by{' '}
                          <span className="font-semibold text-neutral-800">{request.approver.name}</span>
                          {' '}<span className="text-neutral-400 capitalize">({request.approver.role})</span>
                        </span>
                      </div>
                    )}
                    <div className="flex items-center space-x-2 flex-shrink-0">
                      <span className={`px-2 py-1 rounded text-sm ${request.status === 'approved' ? 'bg-success-light text-success' :
                        request.status === 'rejected' ? 'bg-error-light text-error' :
                          'bg-warning-light text-warning'
                        }`}>
                        {request.status}
                      </span>
                      {canApprove && request.status === 'pending' && (() => {
                        // For managers and HR: disable approve/reject for their own leave requests
                        const isOwnRequest = (profile?.role === 'manager' || profile?.role === 'hr') && request.user_id === profile.id
                        return (
                          <>
                            <button
                              onClick={(e) => { e.stopPropagation(); onApprove(request.id); }}
                              disabled={isOwnRequest}
                              className={`px-3 py-1 rounded text-sm ${isOwnRequest
                                ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                                : 'bg-success text-white hover:bg-success/90 cursor-pointer'
                                }`}
                              title={isOwnRequest ? 'You cannot approve your own leave requests' : 'Approve leave request'}
                            >
                              Approve
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); onReject(request.id); }}
                              disabled={isOwnRequest}
                              className={`px-3 py-1 rounded text-sm ${isOwnRequest
                                ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                                : 'bg-error text-white hover:bg-error/90 cursor-pointer'
                                }`}
                              title={isOwnRequest ? 'You cannot reject your own leave requests' : 'Reject leave request'}
                            >
                              Reject
                            </button>
                          </>
                        )
                      })()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <i className="fas fa-angle-double-left mr-1"></i>
                    First
                  </button>
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <i className="fas fa-angle-left mr-1"></i>
                    Previous
                  </button>
                </div>

                <div className="flex items-center space-x-2">
                  <span className="text-sm text-neutral-600">
                    Page {currentPage} of {totalPages}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Next
                    <i className="fas fa-angle-right ml-1"></i>
                  </button>
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Last
                    <i className="fas fa-angle-double-right ml-1"></i>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Leave Details Modal */}
      {showLeaveModal && selectedLeave && (
        <LeaveDetailsModal
          leave={selectedLeave}
          onClose={() => {
            setShowLeaveModal(false);
            setSelectedLeave(null);
          }}
          onApprove={
            canApprove && selectedLeave.status === 'pending' && !((profile?.role === 'manager' || profile?.role === 'hr') && selectedLeave.user_id === profile?.id)
              ? () => {
                  onApprove(selectedLeave.id);
                  setShowLeaveModal(false);
                  setSelectedLeave(null);
                }
              : undefined
          }
          onReject={
            canApprove && selectedLeave.status === 'pending' && !((profile?.role === 'manager' || profile?.role === 'hr') && selectedLeave.user_id === profile?.id)
              ? () => {
                  onReject(selectedLeave.id);
                  setShowLeaveModal(false);
                  setSelectedLeave(null);
                }
              : undefined
          }
        />
      )}
    </div>
  )
}

export function LeaveBalanceTab({ balances, year }: { balances: LeaveBalance[]; year: number }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
        <i className="fas fa-chart-pie mr-2 text-neutral-600"></i>
        Leave Balance ({year})
      </h2>
      {balances.length === 0 ? (
        <div className="text-center py-12">
          <div className="mx-auto w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
            <i className="fas fa-calendar-times text-neutral-400 text-2xl"></i>
          </div>
          <h3 className="text-lg font-medium text-neutral-900 mb-2">No leave balances found</h3>
          <p className="text-neutral-600 text-sm">
            Please Search and select an employee by name to view their leave balance.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {balances.map((balance) => {
            const metrics = getLeaveBalanceMetrics(balance)
            const availableDays = metrics.available
            const utilizationPercent = metrics.utilizationPercent

            return (
              <div key={balance.id} className={`border rounded-lg p-4 bg-white ${balance.leave_type?.is_short_leave ? 'border-amber-200' : 'border-neutral-200'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-lg font-semibold text-neutral-900">
                      {balance.leave_type?.name || 'Leave'}
                    </h3>
                    {balance.leave_type?.is_short_leave && (
                      <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold uppercase">SL</span>
                    )}
                  </div>
                  <div className="text-right">
                    <div className={`text-2xl font-bold ${balance.leave_type?.is_short_leave ? 'text-amber-600' : 'text-primary'}`}>{availableDays}</div>
                    <div className="text-xs text-neutral-500">Available</div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mb-3">
                  <div className="flex justify-between text-xs text-neutral-600 mb-1">
                    <span>Utilization</span>
                    <span>{utilizationPercent.toFixed(1)}%</span>
                  </div>
                  <div className="w-full bg-neutral-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all ${utilizationPercent >= 90
                        ? 'bg-error'
                        : utilizationPercent >= 70
                          ? 'bg-warning'
                          : 'bg-success'
                        }`}
                      style={{ width: `${Math.min(utilizationPercent, 100)}%` }}
                    ></div>
                  </div>
                </div>

                {/* Balance Details */}
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Allocated:</span>
                    <span className="font-medium text-neutral-900">{metrics.allocated}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Used:</span>
                    <span className="font-medium text-neutral-900">{metrics.used}</span>
                  </div>
                  {balance.carried_forward_days > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neutral-600">Carried Forward:</span>
                      <span className="font-medium text-info">{balance.carried_forward_days}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-neutral-200">
                    <span className="font-medium text-neutral-700">Available:</span>
                    <span className={`font-bold ${availableDays > 0 ? 'text-success' : 'text-error'
                      }`}>
                      {availableDays}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function TodayLeavesTab({
  leaveRequests,
  globalSelectedEmployee,
  globalEmployees,
  profile,
  onApprove,
  onReject,
  canApprove,
}: {
  leaveRequests: LeaveRequest[]
  leaveTypes: LeaveType[]
  profile: CrmUserProfile | null | undefined
  onApprove?: (id: string) => void
  onReject?: (id: string) => void
  canApprove?: boolean
  globalSelectedEmployee?: string | null
  onGlobalEmployeeChange?: (id: string | null) => void
  globalEmployees?: CrmUserProfile[]
  loadingGlobalEmployees?: boolean
  canManageHolidays?: boolean
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    const fromParams = getItemsPerPageFromSearchParams(searchParams)
    return searchParams.has('perPage') ? fromParams : 5
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null);
  const [showLeaveModal, setShowLeaveModal] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];

  const todayLeaveRequests = useMemo(() => {
    return leaveRequests.filter((request) => {
      const isCurrentlyOnLeave =
        request.status === 'approved' &&
        (request.is_short_leave
          ? request.sl_date === todayStr
          : (todayStr >= request.start_date && todayStr <= request.end_date));

      if (!isCurrentlyOnLeave) return false;

      // Also filter by globalSelectedEmployee (the search field at the top)
      if (globalSelectedEmployee && request.user_id !== globalSelectedEmployee) {
        return false;
      }

      return true;
    });
  }, [leaveRequests, todayStr, globalSelectedEmployee]);

  const totalPages = Math.ceil(todayLeaveRequests.length / itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [todayLeaveRequests.length, itemsPerPage]);

  const currentRequests = todayLeaveRequests.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-neutral-900">Employees On Leave Today</h2>
        <select
          value={itemsPerPage}
          onChange={(e) => {
            const nextValue = Number(e.target.value)
            setItemsPerPage(nextValue)
            const nextSearchParams = withItemsPerPageInSearchParams(searchParams, nextValue)
            if (nextSearchParams.toString() !== searchParams.toString()) {
              setSearchParams(nextSearchParams, { replace: true })
            }
          }}
          className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
        >
          <option value={5}>5 items</option>
          <option value={10}>10 items</option>
          <option value={20}>20 items</option>
          <option value={50}>50 items</option>
        </select>
      </div>
      {todayLeaveRequests.length === 0 ? (
        <p className="text-neutral-600">No employees are on leave today</p>
      ) : (
        <>
          <div className='grid grid-cols-1 md:grid-cols-5 items-center px-6 py-2'>
            <h2 className='w-[20%] text-neutral-600 text-sm whitespace-nowrap font-semibold'>Employee Name</h2>
            <h2 className='w-[15%] text-neutral-600 text-sm whitespace-nowrap font-semibold'>Role</h2>
            <h2 className='w-[20%] text-neutral-600 text-sm whitespace-nowrap font-semibold'>Type</h2>
            <h2 className='w-[20%] text-neutral-600 text-sm whitespace-nowrap font-semibold'>Date</h2>
            <h2 className='w-[25%] text-neutral-600 text-sm whitespace-nowrap font-semibold'>Approved By</h2>
          </div>
          <div className="space-y-4">
            {currentRequests.map((request) => {
              const userProfile = globalEmployees?.find(emp => emp.id === request.user_id);
              const employeeRole = userProfile?.role || 'Employee';
              const dateString = request.is_short_leave && request.sl_date
                ? `${format(parseISO(request.sl_date), 'dd MMM yyyy')} (${request.sl_start_time || ''})`
                : `${format(parseISO(request.start_date), 'dd MMM yyyy')}`;

              return (
                <div
                  key={request.id}
                  onClick={() => {
                    setSelectedLeave(request);
                    setShowLeaveModal(true);
                  }}
                  className="bg-white border border-neutral-200 rounded-lg p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer hover:bg-neutral-50"
                >
                  <div className="grid grid-cols-1 md:grid-cols-5 items-center">
                    <div className='pl-1'>
                      <p className="font-medium text-neutral-900">{request.user?.name || 'Unknown User'}</p>
                    </div>
                    <div>
                      <p className="text-neutral-700 capitalize">{employeeRole}</p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-primary text-sm bg-info-light px-2 py-1 rounded-md font-bold">{request.leave_type?.name || 'Leave'}</span>
                        {request.is_short_leave && (
                          <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold uppercase">SL</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-neutral-700 font-semibold">{dateString}</p>
                    </div>
                    <div>
                      {request.approver ? (
                        <p className="text-xs text-neutral-600 flex items-center gap-1">
                          <i className="fas fa-check-circle text-success"></i>
                          <span className="font-semibold text-neutral-700">{request.approver.name}</span>
                          <span className="text-neutral-400">({request.approver.role})</span>
                        </p>
                      ) : (
                        <span className="text-xs text-neutral-400 italic">—</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-double-left mr-1"></i>
                  First
                </button>
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-left mr-1"></i>
                  Previous
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-sm text-neutral-600">
                  Page {currentPage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                  <i className="fas fa-angle-right ml-1"></i>
                </button>
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Last
                  <i className="fas fa-angle-double-right ml-1"></i>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Leave Details Modal */}
      {showLeaveModal && selectedLeave && (
        <LeaveDetailsModal
          leave={selectedLeave}
          onClose={() => {
            setShowLeaveModal(false);
            setSelectedLeave(null);
          }}
          onApprove={
            canApprove && selectedLeave.status === 'pending' && onApprove && !((profile?.role === 'manager' || profile?.role === 'hr') && selectedLeave.user_id === profile?.id)
              ? () => {
                  onApprove(selectedLeave.id);
                  setShowLeaveModal(false);
                  setSelectedLeave(null);
                }
              : undefined
          }
          onReject={
            canApprove && selectedLeave.status === 'pending' && onReject && !((profile?.role === 'manager' || profile?.role === 'hr') && selectedLeave.user_id === profile?.id)
              ? () => {
                  onReject(selectedLeave.id);
                  setShowLeaveModal(false);
                  setSelectedLeave(null);
                }
              : undefined
          }
        />
      )}
    </div>
  )
}

const getInitials = (name?: string | null) => {
  if (!name) return '??'
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

const getFirstName = (name?: string | null) => {
  if (!name) return ''
  return name.trim().split(/\s+/)[0]
}

export function LeaveCalendarTab({
  leaveRequests,
  leaveTypes,
  profile,
  onApprove,
  onReject,
  canApprove,
  globalSelectedEmployee,
  onGlobalEmployeeChange,
  globalEmployees,
  loadingGlobalEmployees,
  canManageHolidays,
  hideLocalFilters = false,
  filterDate = null
}: {
  leaveRequests: LeaveRequest[]
  leaveTypes: LeaveType[]
  profile: CrmUserProfile | null | undefined
  onApprove?: (id: string) => void
  onReject?: (id: string) => void
  canApprove?: boolean
  globalSelectedEmployee?: string | null
  onGlobalEmployeeChange?: (id: string | null) => void
  globalEmployees?: CrmUserProfile[]
  loadingGlobalEmployees?: boolean
  canManageHolidays?: boolean
  hideLocalFilters?: boolean
  filterDate?: Date | null
}) {
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month')
  const [currentDate, setCurrentDate] = useState(new Date())
  const [showMonthYearModal, setShowMonthYearModal] = useState(false)
  const [tempYear, setTempYear] = useState(new Date().getFullYear())
  const [selectedEmployee, setSelectedEmployee] = useState<string | 'all'>(globalSelectedEmployee || 'all')
  const [statusFilter, setStatusFilter] = useState<LeaveRequestStatus | 'all'>('all')
  const [leaveTypeFilter, setLeaveTypeFilter] = useState<string | 'all'>('all')
  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null)
  const [showLeaveModal, setShowLeaveModal] = useState(false)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [showHolidayModal, setShowHolidayModal] = useState(false)
  const [selectedHoliday, setSelectedHoliday] = useState<Holiday | null>(null)
  const [showHolidayForm, setShowHolidayForm] = useState(false)

  const buildFixedHolidaysForYear = useCallback((year: number, organizationId: string): Holiday[] => {
    const fixedHolidayDefinitions = [
      { name: 'Republic Day', month: 1, day: 26 },
      { name: 'Independence Day', month: 8, day: 15 },
      { name: 'Gandhi Jayanti', month: 10, day: 2 }
    ]

    return fixedHolidayDefinitions.map((holiday) => {
      const month = String(holiday.month).padStart(2, '0')
      const day = String(holiday.day).padStart(2, '0')
      const date = `${year}-${month}-${day}`

      return {
        id: `fixed-${organizationId}-${date}`,
        organization_id: organizationId,
        name: holiday.name,
        date,
        description: 'All employees',
        is_recurring: true,
        created_by: 'system-fixed',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    })
  }, [])

  // Sync internal selection with global selection
  useEffect(() => {
    setSelectedEmployee(globalSelectedEmployee || 'all')
  }, [globalSelectedEmployee])

  // Sync currentDate with filterDate when filterDate changes
  useEffect(() => {
    if (filterDate && !isNaN(filterDate.getTime())) {
      setCurrentDate(filterDate)
    }
  }, [filterDate])

  // Fetch holidays
  useEffect(() => {
    const loadHolidays = async () => {
      if (!profile) return

      try {
        const holidayService = new HolidayService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          // Fetch holidays for current month + 1 month buffer
          const monthStart = startOfMonth(currentDate)
          const monthEnd = endOfMonth(addMonths(currentDate, 1))
          const orgHolidays = await holidayService.getHolidays(organizationId, monthStart, monthEnd)

          // Add fixed national holidays to calendar for all employees.
          const yearsInView = new Set<number>([
            monthStart.getFullYear(),
            monthEnd.getFullYear()
          ])
          const fixedHolidays = Array.from(yearsInView).flatMap((year) =>
            buildFixedHolidaysForYear(year, organizationId)
          )

          // Do not duplicate when organization already has a holiday on the same date.
          const orgHolidayDates = new Set(orgHolidays.map((holiday) => holiday.date))
          const merged = [
            ...orgHolidays,
            ...fixedHolidays.filter((holiday) => !orgHolidayDates.has(holiday.date))
          ].sort((a, b) => a.date.localeCompare(b.date))

          setHolidays(merged)
        }
      } catch (error) {
        console.error('Error loading holidays:', error)
      }
    }

    loadHolidays()
  }, [profile, currentDate, buildFixedHolidaysForYear])

  // Filter leave requests based on filters
  const filteredLeaves = useMemo(() => {
    if (hideLocalFilters) {
      return leaveRequests
    }
    let filtered = [...leaveRequests]

    // Filter by employee
    if (selectedEmployee !== 'all' && profile) {
      if (profile.role === 'agent' || profile.role === 'other') {
        filtered = filtered.filter(l => l.user_id === profile.id)
      } else {
        filtered = filtered.filter(l => l.user_id === selectedEmployee)
      }
    } else if (profile && (profile.role === 'agent' || profile.role === 'other')) {
      // Agents always see only their own leaves
      filtered = filtered.filter(l => l.user_id === profile.id)
    }

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(l => l.status === statusFilter)
    }

    // Filter by leave type
    if (leaveTypeFilter !== 'all') {
      filtered = filtered.filter(l => l.leave_type_id === leaveTypeFilter)
    }

    return filtered
  }, [leaveRequests, selectedEmployee, statusFilter, leaveTypeFilter, profile, hideLocalFilters])

  // Transform leaves to calendar events
  const calendarEvents = useMemo(() => {
    const events: Array<{
      leave: LeaveRequest
      date: Date
      isStart: boolean
      isEnd: boolean
    }> = []

    filteredLeaves.forEach(leave => {
      const startDate = parseISO(leave.start_date)
      const endDate = parseISO(leave.end_date)
      const days = eachDayOfInterval({ start: startDate, end: endDate })

      days.forEach((day, index) => {
        events.push({
          leave,
          date: day,
          isStart: index === 0,
          isEnd: index === days.length - 1
        })
      })
    })

    return events
  }, [filteredLeaves])

  // Get events for a specific date
  const getEventsForDate = (date: Date) => {
    return calendarEvents.filter(event => isSameDay(event.date, date))
  }

  // Get holidays for a specific date
  const getHolidaysForDate = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd')
    return holidays.filter(holiday => holiday.date === dateStr || holiday.date.startsWith(dateStr))
  }

  // Get calendar grid days
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentDate)
    const monthEnd = endOfMonth(currentDate)
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 })
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 })

    return eachDayOfInterval({ start: calendarStart, end: calendarEnd })
  }, [currentDate])

  // Navigation handlers
  const handlePrevMonth = () => {
    setCurrentDate(prev => subMonths(prev, 1))
  }

  const handleNextMonth = () => {
    setCurrentDate(prev => addMonths(prev, 1))
  }

  const handleToday = () => {
    setCurrentDate(new Date())
  }

  const handleOpenMonthYearModal = () => {
    setTempYear(currentDate.getFullYear())
    setShowMonthYearModal(true)
  }

  const handleSelectMonth = (monthIndex: number) => {
    setCurrentDate(new Date(tempYear, monthIndex, 1))
    setShowMonthYearModal(false)
  }

  // Handle leave click
  const handleLeaveClick = (leave: LeaveRequest) => {
    setSelectedLeave(leave)
    setShowLeaveModal(true)
  }

  // Get color for leave status
  const getStatusColor = (status: LeaveRequestStatus) => {
    switch (status) {
      case 'approved':
        return 'bg-success-light border-success text-success'
      case 'pending':
        return 'bg-warning-light border-warning text-warning'
      case 'rejected':
        return 'bg-error-light border-error text-error'
      case 'cancelled':
        return 'bg-neutral-100 border-neutral-400 text-neutral-600'
      default:
        return 'bg-neutral-200 border-neutral-300 text-neutral-700'
    }
  }

  // Statistics
  const stats = useMemo(() => {
    const monthStart = startOfMonth(currentDate)
    const monthEnd = endOfMonth(currentDate)
    const monthLeaves = filteredLeaves.filter(leave => {
      const startDate = parseISO(leave.start_date)
      const endDate = parseISO(leave.end_date)
      return (
        isWithinInterval(startDate, { start: monthStart, end: monthEnd }) ||
        isWithinInterval(endDate, { start: monthStart, end: monthEnd }) ||
        (startDate <= monthStart && endDate >= monthEnd)
      )
    })

    return {
      total: monthLeaves.length,
      pending: monthLeaves.filter(l => l.status === 'pending').length,
      approved: monthLeaves.filter(l => l.status === 'approved').length,
      rejected: monthLeaves.filter(l => l.status === 'rejected').length
    }
  }, [filteredLeaves, currentDate])

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
          <i className="fas fa-calendar mr-2 text-neutral-600"></i>
          Leave Calendar
        </h2>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {canManageHolidays && (
            <button
              onClick={() => {
                setSelectedHoliday(null)
                setShowHolidayForm(true)
              }}
              className="px-4 py-2 bg-info text-white rounded-lg hover:bg-info/90 transition-colors cursor-pointer flex items-center"
            >
              <i className="fas fa-plus mr-2"></i>
              Add Holiday
            </button>
          )}
          <button
            onClick={() => setViewMode('month')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${viewMode === 'month'
              ? 'bg-primary text-white'
              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
          >
            Month
          </button>
        </div>
      </div>

      {/* Filters */}
      {!hideLocalFilters && (
        <div className="mb-6 space-y-4">
          {/* Employee Filter (for managers/orgs) */}
          {(profile?.role === 'manager' || profile?.role === 'organization' || profile?.role === 'hr') && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Employee
              </label>
              <select
                value={selectedEmployee}
                onChange={(e) => {
                  const val = e.target.value
                  setSelectedEmployee(val)
                  onGlobalEmployeeChange?.(val === 'all' ? null : val)
                }}
                className="px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary shadow-sm"
                disabled={loadingGlobalEmployees}
              >
                <option value="all">All Employees</option>
                {(globalEmployees || []).map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Status and Leave Type Filters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Status Filter */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Status
              </label>
              <div className="flex flex-wrap gap-2">
                {(['all', 'pending', 'approved', 'rejected', 'cancelled'] as const).map(status => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${statusFilter === status
                      ? 'bg-primary text-white'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                      }`}
                  >
                    {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Leave Type Filter */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Leave Type
              </label>
              <select
                value={leaveTypeFilter}
                onChange={(e) => setLeaveTypeFilter(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="all">All Leave Types</option>
                {leaveTypes.map(type => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Statistics */}
      {!hideLocalFilters && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg border">
            <p className="text-sm text-neutral-600 mb-1">Total Leaves</p>
            <p className="text-2xl font-bold text-neutral-900">{stats.total}</p>
          </div>
          <div className="bg-warning/10 p-4 rounded-lg border border-warning/20">
            <p className="text-sm text-neutral-600 mb-1">Pending</p>
            <p className="text-2xl font-bold text-warning">{stats.pending}</p>
          </div>
          <div className="bg-success/10 p-4 rounded-lg border border-success/20">
            <p className="text-sm text-neutral-600 mb-1">Approved</p>
            <p className="text-2xl font-bold text-success">{stats.approved}</p>
          </div>
          <div className="bg-error/10 p-4 rounded-lg border border-error/20">
            <p className="text-sm text-neutral-600 mb-1">Rejected</p>
            <p className="text-2xl font-bold text-error">{stats.rejected}</p>
          </div>
        </div>
      )}

      {/* Calendar */}
      <div className="bg-white rounded-lg border border-neutral-200 overflow-hidden">
        {/* Calendar Header */}
        <div className="flex items-center justify-between p-4 border-b border-neutral-200">
          <button
            onClick={handlePrevMonth}
            className="p-2 hover:bg-neutral-100 rounded-lg transition-colors"
          >
            <i className="fas fa-chevron-left text-neutral-600"></i>
          </button>
          <div className="flex items-center gap-4">
            <button
              onClick={handleOpenMonthYearModal}
              className="text-lg font-bold text-neutral-800 hover:bg-neutral-100 hover:text-primary px-3 py-1.5 rounded-lg transition-colors flex items-center gap-2 cursor-pointer border-none"
              title="Click to select month and year"
            >
              {format(currentDate, 'MMMM yyyy')}
              <i className="fas fa-caret-down text-neutral-500 text-xs"></i>
            </button>
            <button
              onClick={handleToday}
              className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 rounded-lg text-sm font-medium text-neutral-700 transition-colors"
            >
              Today
            </button>
          </div>
          <button
            onClick={handleNextMonth}
            className="p-2 hover:bg-neutral-100 rounded-lg transition-colors"
          >
            <i className="fas fa-chevron-right text-neutral-600"></i>
          </button>
        </div>

        {/* Calendar Grid */}
        <div className="p-4">
          {/* Day Headers */}
          <div className="grid grid-cols-7 gap-2 mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <div
                key={day}
                className="text-center text-sm font-semibold text-neutral-600 py-2"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Days */}
          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((day, index) => {
              const isCurrentMonth = isSameMonth(day, currentDate)
              const isToday = isSameDay(day, new Date())
              const dayEvents = getEventsForDate(day)
              const dayHolidays = getHolidaysForDate(day)
              const isWeekend = day.getDay() === 0 || day.getDay() === 6

              return (
                <div
                  key={index}
                  className={`min-h-[120px] border border-neutral-200 p-2 flex flex-col justify-between transition-colors ${
                    !isCurrentMonth
                      ? 'bg-neutral-50/30 opacity-40'
                      : isWeekend
                      ? 'bg-neutral-50/60'
                      : 'bg-white'
                  }`}
                >
                  {/* Date label top-left */}
                  <div className="flex items-start justify-start">
                    {isToday ? (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-white font-bold text-xs shadow-sm">
                        {format(day, 'd')}
                      </span>
                    ) : (
                      <span className={`text-xs font-semibold ${isCurrentMonth ? 'text-neutral-700' : 'text-neutral-400'}`}>
                        {format(day, 'd')}
                      </span>
                    )}
                  </div>

                  {/* Stacked leave chips */}
                  <div className="flex-1 flex flex-col gap-1 overflow-hidden mt-2 justify-end">
                    {/* Show holidays first */}
                    {dayHolidays.map((holiday, holidayIndex) => (
                      <div
                        key={`holiday-${holiday.id}-${holidayIndex}`}
                        onClick={() => {
                          setSelectedHoliday(holiday)
                          setShowHolidayModal(true)
                        }}
                        className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold rounded-none truncate select-none shadow-sm border-l-4 cursor-pointer hover:opacity-85 transition-opacity"
                        style={{
                          borderLeftColor: 'var(--color-chart-purple)',
                          backgroundColor: 'color-mix(in srgb, var(--color-chart-purple) 8%, transparent)',
                          color: 'var(--color-chart-purple)',
                        }}
                        title={`Holiday: ${holiday.name}${holiday.description ? ` - ${holiday.description}` : ''}`}
                      >
                        <div className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-extrabold bg-white text-neutral-600 border border-neutral-200 flex-shrink-0">
                          H
                        </div>
                        <span className="truncate">{holiday.name}</span>
                      </div>
                    ))}

                    {/* Show leave events */}
                    {dayEvents.slice(0, dayHolidays.length > 0 ? 1 : 2).map((event, eventIndex) => {
                      const leave = event.leave
                      const empName = leave.user?.name || 'Employee'
                      const status = (leave.status || '').toLowerCase()
                      const initials = getInitials(empName)
                      const firstName = getFirstName(empName)

                      let borderClass = 'border-l-4'
                      if (status === 'approved') {
                        borderClass += ' border-success bg-success-light text-success-dark'
                      } else if (status === 'pending') {
                        borderClass += ' border-warning bg-warning-light text-warning-dark'
                      } else if (status === 'rejected') {
                        borderClass += ' border-error bg-error-light text-error-dark'
                      } else {
                        borderClass += ' border-neutral-400 bg-neutral-100 text-neutral-600'
                      }

                      return (
                        <div
                          key={`${leave.id}-${eventIndex}`}
                          onClick={() => handleLeaveClick(leave)}
                          className={`flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold rounded-none truncate select-none shadow-sm cursor-pointer hover:opacity-85 transition-opacity ${borderClass}`}
                          title={`${empName}: ${leave.leave_type?.name || 'Leave'} (${leave.status})`}
                        >
                          <div className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-extrabold bg-white text-neutral-600 border border-neutral-200 flex-shrink-0">
                            {initials}
                          </div>
                          <span className="truncate">{firstName}</span>
                        </div>
                      )
                    })}
                    
                    {dayEvents.length + dayHolidays.length > (dayHolidays.length > 0 ? 2 : 2) && (
                      <div className="text-[9px] text-neutral-400 font-bold px-1 select-none">
                        +{dayEvents.length + dayHolidays.length - (dayHolidays.length > 0 ? 2 : 2)} more
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-neutral-500 px-6 py-4 border-t border-neutral-200 bg-neutral-50/50 mt-6 rounded-b-xl">
        <span className="text-neutral-600 font-bold">Legend:</span>
        <div className="flex items-center gap-2">
          <div className="w-3.5 h-3.5 border-l-4 rounded-none shadow-sm" style={{ borderLeftColor: 'var(--color-chart-purple)', backgroundColor: 'color-mix(in srgb, var(--color-chart-purple) 10%, transparent)' }}></div>
          <span>Holiday</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3.5 h-3.5 border-l-4 border-success bg-success-light rounded-none shadow-sm"></div>
          <span>Approved</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3.5 h-3.5 border-l-4 border-warning bg-warning-light rounded-none shadow-sm"></div>
          <span>Pending</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3.5 h-3.5 border-l-4 border-error bg-error-light rounded-none shadow-sm"></div>
          <span>Rejected</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3.5 h-3.5 border-l-4 border-neutral-400 bg-neutral-100 rounded-none shadow-sm"></div>
          <span>Cancelled</span>
        </div>
      </div>

      {/* Leave Details Modal */}
      {showLeaveModal && selectedLeave && (() => {
        // For managers: prevent approving their own leave requests
        const isOwnRequest = profile?.role === 'manager' && selectedLeave.user_id === profile.id
        const canApproveThisRequest = canApprove && selectedLeave.status === 'pending' && !isOwnRequest
        return (
          <LeaveDetailsModal
            leave={selectedLeave}
            onClose={() => {
              setShowLeaveModal(false)
              setSelectedLeave(null)
            }}
            onApprove={
              canApproveThisRequest && onApprove
                ? () => {
                  onApprove(selectedLeave.id)
                  setShowLeaveModal(false)
                  setSelectedLeave(null)
                }
                : undefined
            }
            onReject={
              canApproveThisRequest && onReject
                ? async () => {
                  setShowLeaveModal(false)
                  onReject(selectedLeave.id)
                  setSelectedLeave(null)
                }
                : undefined
            }
          />
        )
      })()}

      {/* Holiday Details Modal */}
      {showHolidayModal && selectedHoliday && (
        <HolidayDetailsModal
          holiday={selectedHoliday}
          onClose={() => {
            setShowHolidayModal(false)
            setSelectedHoliday(null)
          }}
          onEdit={
            canManageHolidays && !selectedHoliday.id.startsWith('fixed-')
              ? () => {
                setShowHolidayModal(false)
                setShowHolidayForm(true)
              }
              : undefined
          }
          onDelete={
            canManageHolidays && !selectedHoliday.id.startsWith('fixed-')
              ? async () => {
                if (!profile) return
                const result = await Swal.fire({
                  title: 'Delete Holiday?',
                  text: `Are you sure you want to delete "${selectedHoliday.name}"?`,
                  icon: 'warning',
                  showCancelButton: true,
                  confirmButtonColor: '#ef4444',
                  cancelButtonColor: '#6b7280',
                  confirmButtonText: 'Yes, delete it'
                })

                if (result.isConfirmed) {
                  try {
                    const holidayService = new HolidayService(profile)
                    await holidayService.deleteHoliday(selectedHoliday.id)
                    await Swal.fire('Deleted!', 'Holiday has been deleted.', 'success')
                    setHolidays(prev => prev.filter(h => h.id !== selectedHoliday.id))
                    setShowHolidayModal(false)
                    setSelectedHoliday(null)
                  } catch (error) {
                    await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to delete holiday', 'error')
                  }
                }
              }
              : undefined
          }
        />
      )}

      {/* Holiday Form Modal */}
      {showHolidayForm && (
        <HolidayFormModal
          holiday={selectedHoliday}
          onClose={() => {
            setShowHolidayForm(false)
            setSelectedHoliday(null)
          }}
          onSave={async (data) => {
            if (!profile) return
            try {
              const holidayService = new HolidayService(profile)
              const organizationId = profile.organization_id || profile.id

              if (selectedHoliday) {
                // Update existing holiday
                const updated = await holidayService.updateHoliday(selectedHoliday.id, data)
                setHolidays(prev => prev.map(h => h.id === updated.id ? updated : h))
                await Swal.fire('Success!', 'Holiday updated successfully', 'success')
              } else {
                // Create new holiday
                const created = await holidayService.createHoliday(organizationId, data)
                setHolidays(prev => [...prev, created])
                await Swal.fire('Success!', 'Holiday created successfully', 'success')
              }

              setShowHolidayForm(false)
              setSelectedHoliday(null)
            } catch (error) {
              await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to save holiday', 'error')
            }
          }}
        />
      )}

      {/* Month & Year Selection Modal */}
      {showMonthYearModal && (
        <div className="fixed inset-0 bg-neutral-900/50 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl shadow-2xl border border-neutral-200 p-6 w-[360px] max-w-full transform scale-100 transition-all duration-300">
            {/* Modal Header */}
            <div className="flex items-center justify-between mb-6 pb-3 border-b border-neutral-100">
              <h3 className="text-lg font-bold text-neutral-800 flex items-center">
                <i className="fas fa-calendar-alt text-primary mr-2"></i>
                Select Month & Year
              </h3>
              <button
                type="button"
                onClick={() => setShowMonthYearModal(false)}
                className="p-1.5 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Year Selector */}
            <div className="flex items-center justify-between bg-neutral-50 p-2.5 rounded-lg border border-neutral-200 mb-6">
              <button
                type="button"
                onClick={() => setTempYear(prev => prev - 1)}
                className="w-8 h-8 flex items-center justify-center bg-white rounded-md border border-neutral-200 hover:bg-neutral-100 transition-colors text-neutral-600 shadow-sm cursor-pointer animate-none"
              >
                <i className="fas fa-chevron-left text-sm"></i>
              </button>
              
              <div className="flex items-center gap-2">
                <span className="text-xl font-extrabold text-neutral-800 min-w-[60px] text-center select-none">
                  {tempYear}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setTempYear(prev => prev + 1)}
                className="w-8 h-8 flex items-center justify-center bg-white rounded-md border border-neutral-200 hover:bg-neutral-100 transition-colors text-neutral-600 shadow-sm cursor-pointer animate-none"
              >
                <i className="fas fa-chevron-right text-sm"></i>
              </button>
            </div>

            {/* Months Grid */}
            <div className="grid grid-cols-3 gap-2 mb-6">
              {[
                'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
              ].map((monthAbbr, idx) => {
                const isSelected = tempYear === currentDate.getFullYear() && idx === currentDate.getMonth()
                return (
                  <button
                    key={monthAbbr}
                    type="button"
                    onClick={() => handleSelectMonth(idx)}
                    className={`py-2 px-3 rounded-lg text-sm font-semibold transition-all duration-200 cursor-pointer text-center border ${
                      isSelected
                        ? 'bg-primary text-white border-primary shadow-md hover:bg-primary/95'
                        : 'bg-white hover:bg-neutral-50 hover:border-neutral-300 text-neutral-700 border-neutral-200'
                    }`}
                  >
                    {monthAbbr}
                  </button>
                )
              })}
            </div>

            {/* Footer buttons */}
            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setShowMonthYearModal(false)}
                className="px-4 py-2 border border-neutral-300 rounded-lg text-sm font-semibold text-neutral-700 bg-white hover:bg-neutral-50 hover:text-neutral-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function LeaveTypesTab({
  types,
  profile,
  onReload
}: {
  types: LeaveType[]
  profile: CrmUserProfile | null | undefined
  onReload: () => void
}) {
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingType, setEditingType] = useState<LeaveType | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    max_days_per_year: '' as number | '',
    max_days_per_month: '' as number | '' | null,
    carry_forward_allowed: false,
    max_carry_forward_days: '' as number | '' | null,
    is_encashable: false,
    probation_eligible: true,
    probation_months_required: 0 as number,
    requires_approval: true,
    is_short_leave: false,
    max_hours_per_leave: '' as number | '' | null,
    max_leaves_per_month: '' as number | '' | null
  })
  const [maxDaysPerMonthError, setMaxDaysPerMonthError] = useState<string | null>(null)
  const [maxDaysError, setMaxDaysError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const MAX_DAYS_LIMIT = 365
  const MAX_NAME_LENGTH = 50
  const isOrgAdmin = profile?.role === 'organization' || profile?.role === 'administrator' || profile?.role === 'hr'

  // Check if there are unsaved changes
  const hasUnsavedChanges = useMemo(() => {
    if (editingType) {
      // For editing: compare with original leave type
      const currentMonthly = typeof formData.max_days_per_month === 'number' ? formData.max_days_per_month : null
      const originalMonthly = editingType.max_days_per_month ?? null
      return (
        formData.name.trim() !== editingType.name.trim() ||
        (typeof formData.max_days_per_year === 'number'
          ? formData.max_days_per_year
          : 0) !== (editingType.max_days_per_year ?? 0) ||
        currentMonthly !== originalMonthly ||
        formData.carry_forward_allowed !== editingType.carry_forward_allowed ||
        (typeof formData.max_carry_forward_days === 'number' ? formData.max_carry_forward_days : null) !== (editingType.max_carry_forward_days ?? null) ||
        formData.is_encashable !== (editingType.is_encashable ?? false) ||
        formData.probation_eligible !== (editingType.probation_eligible ?? true) ||
        formData.probation_months_required !== (editingType.probation_months_required ?? 0) ||
        formData.requires_approval !== editingType.requires_approval ||
        formData.is_short_leave !== (editingType.is_short_leave ?? false) ||
        (typeof formData.max_hours_per_leave === 'number' ? formData.max_hours_per_leave : null) !== (editingType.max_hours_per_leave ?? null) ||
        (typeof formData.max_leaves_per_month === 'number' ? formData.max_leaves_per_month : null) !== (editingType.max_leaves_per_month ?? null)
      )
    } else {
      // For new: check if any field has been filled
      return (
        formData.name.trim() !== '' ||
        formData.max_days_per_year !== '' ||
        (formData.max_days_per_month !== '' && formData.max_days_per_month !== null) ||
        formData.carry_forward_allowed !== false ||
        (formData.max_carry_forward_days !== '' && formData.max_carry_forward_days !== null) ||
        formData.is_encashable !== false ||
        formData.probation_eligible !== true ||
        formData.probation_months_required !== 0 ||
        formData.requires_approval !== true ||
        formData.is_short_leave !== false ||
        (formData.max_hours_per_leave !== '' && formData.max_hours_per_leave !== null) ||
        (formData.max_leaves_per_month !== '' && formData.max_leaves_per_month !== null)
      )
    }
  }, [formData, editingType])

  const hasFormChanges = editingType
    ? formData.name.trim() !== editingType.name.trim() ||
    (typeof formData.max_days_per_year === 'number'
      ? formData.max_days_per_year
      : 0) !== (editingType.max_days_per_year ?? 0) ||
    (typeof formData.max_days_per_month === 'number' ? formData.max_days_per_month : null) !== (editingType.max_days_per_month ?? null) ||
    formData.carry_forward_allowed !== editingType.carry_forward_allowed ||
    (typeof formData.max_carry_forward_days === 'number' ? formData.max_carry_forward_days : null) !== (editingType.max_carry_forward_days ?? null) ||
    formData.is_encashable !== (editingType.is_encashable ?? false) ||
    formData.probation_eligible !== (editingType.probation_eligible ?? true) ||
    formData.probation_months_required !== (editingType.probation_months_required ?? 0) ||
    formData.requires_approval !== editingType.requires_approval ||
    formData.is_short_leave !== (editingType.is_short_leave ?? false) ||
    (typeof formData.max_hours_per_leave === 'number' ? formData.max_hours_per_leave : null) !== (editingType.max_hours_per_leave ?? null) ||
    (typeof formData.max_leaves_per_month === 'number' ? formData.max_leaves_per_month : null) !== (editingType.max_leaves_per_month ?? null)
    : true

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || !isOrgAdmin) return

    // Validate leave type name
    if (!formData.name.trim()) {
      setNameError('Leave Type Name is required')
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please enter a Leave Type Name',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    if (formData.name.length > MAX_NAME_LENGTH) {
      setNameError(`Leave Type Name cannot exceed ${MAX_NAME_LENGTH} characters`)
      await Swal.fire({
        title: 'Validation Error',
        text: `Leave Type Name cannot exceed ${MAX_NAME_LENGTH} characters`,
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    // Check for digits in name
    if (/\d/.test(formData.name)) {
      setNameError('Leave Type Name cannot contain digits')
      await Swal.fire({
        title: 'Validation Error',
        text: 'Leave Type Name cannot contain digits. Please use only letters and spaces.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    // Validate max_days_per_year
    const maxDays = typeof formData.max_days_per_year === 'string'
      ? (formData.max_days_per_year === '' ? 0 : parseInt(formData.max_days_per_year))
      : formData.max_days_per_year

    if (!maxDays || maxDays <= 0) {
      setMaxDaysError('Please enter a valid number greater than 0 for Max Days Per Year')
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please enter a valid number greater than 0 for Max Days Per Year',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    if (maxDays > MAX_DAYS_LIMIT) {
      setMaxDaysError(`Max Days Per Year cannot exceed ${MAX_DAYS_LIMIT} days`)
      await Swal.fire({
        title: 'Validation Error',
        text: `Max Days Per Year cannot exceed ${MAX_DAYS_LIMIT} days`,
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    // Validate max_days_per_month vs max_days_per_year
    const maxMonthly = typeof formData.max_days_per_month === 'number' ? formData.max_days_per_month : null
    if (maxMonthly !== null && maxMonthly > 0 && maxDays < maxMonthly * 12) {
      setMaxDaysPerMonthError(`Max Days Per Year must be at least ${maxMonthly * 12} (${maxMonthly} × 12 months) when monthly limit is ${maxMonthly}`)
      await Swal.fire({
        title: 'Validation Error',
        text: `Max Days Per Year must be at least ${maxMonthly * 12} when monthly limit is ${maxMonthly} day(s). Currently set to ${maxDays}.`,
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    try {
      const organizationId = profile.role === 'hr' ? profile.organization_id : (profile.organization_id || profile.id)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }
      const policyService = new LeavePolicyService(profile)

      // Convert to number for submission
      const submitData = {
        ...formData,
        max_days_per_year: maxDays,
        max_days_per_month: maxMonthly,
        max_carry_forward_days: typeof formData.max_carry_forward_days === 'number' ? formData.max_carry_forward_days : null,
        is_short_leave: formData.is_short_leave,
        max_hours_per_leave: typeof formData.max_hours_per_leave === 'number' ? formData.max_hours_per_leave : null,
        max_leaves_per_month: typeof formData.max_leaves_per_month === 'number' ? formData.max_leaves_per_month : null
      }

      let response

      if (editingType) {
        response = await policyService.updateLeaveType(editingType.id, submitData)
      } else {
        response = await policyService.createLeaveType(organizationId, submitData)
      }

      if (response.success) {
        await Swal.fire({
          title: 'Success',
          text: response.message,
          icon: 'success',
          confirmButtonText: 'OK'
        })
        const resetData = {
          name: '',
          max_days_per_year: '' as number | '',
          max_days_per_month: '' as number | '' | null,
          carry_forward_allowed: false,
          max_carry_forward_days: '' as number | '' | null,
          is_encashable: false,
          probation_eligible: true,
          probation_months_required: 0 as number,
          requires_approval: true,
          is_short_leave: false,
          max_hours_per_leave: '' as number | '' | null,
          max_leaves_per_month: '' as number | '' | null
        }
        setShowCreateForm(false)
        setEditingType(null)
        setFormData(resetData)
        setMaxDaysError(null)
        setMaxDaysPerMonthError(null)
        setNameError(null)
        onReload()
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Error saving leave type:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to save leave type',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Handle close with unsaved changes check
  const handleClose = async () => {
    if (!hasUnsavedChanges) {
      const resetData = {
        name: '',
        max_days_per_year: '' as number | '',
        max_days_per_month: '' as number | '' | null,
        carry_forward_allowed: false,
        max_carry_forward_days: '' as number | '' | null,
        is_encashable: false,
        probation_eligible: true,
        probation_months_required: 0 as number,
        requires_approval: true,
        is_short_leave: false,
        max_hours_per_leave: '' as number | '' | null,
        max_leaves_per_month: '' as number | '' | null
      }
      setShowCreateForm(false)
      setEditingType(null)
      setFormData(resetData)
      setMaxDaysError(null)
      setMaxDaysPerMonthError(null)
      setNameError(null)
      return
    }

    const result = await Swal.fire({
      title: 'Unsaved Changes',
      text: 'You have unsaved changes. What would you like to do?',
      icon: 'warning',
      showDenyButton: true,
      denyButtonText: 'Discard',
      confirmButtonText: 'Save Changes',
      confirmButtonColor: '#3085d6',
      denyButtonColor: '#6c757d'
    })

    if (result.isConfirmed) {
      // Save changes by submitting the form
      const formElement = document.querySelector('form') as HTMLFormElement | null
      if (formElement) {
        formElement.requestSubmit()
      }
      // Note: The form submission will handle closing the modal on success
    } else if (result.isDenied) {
      // Discard changes
      const resetData = {
        name: '',
        max_days_per_year: '' as number | '',
        max_days_per_month: '' as number | '' | null,
        carry_forward_allowed: false,
        max_carry_forward_days: '' as number | '' | null,
        is_encashable: false,
        probation_eligible: true,
        probation_months_required: 0 as number,
        requires_approval: true,
        is_short_leave: false,
        max_hours_per_leave: '' as number | '' | null,
        max_leaves_per_month: '' as number | '' | null
      }
      setShowCreateForm(false)
      setEditingType(null)
      setFormData(resetData)
      setMaxDaysError(null)
      setNameError(null)
    }
  }

  const handleEdit = (leaveType: LeaveType) => {
    setEditingType(leaveType)
    const initial = {
      name: leaveType.name,
      max_days_per_year: leaveType.max_days_per_year as number,
      max_days_per_month: (leaveType.max_days_per_month ?? '') as number | '' | null,
      carry_forward_allowed: leaveType.carry_forward_allowed,
      max_carry_forward_days: (leaveType.max_carry_forward_days ?? '') as number | '' | null,
      is_encashable: leaveType.is_encashable ?? false,
      probation_eligible: leaveType.probation_eligible ?? true,
      probation_months_required: leaveType.probation_months_required ?? 0,
      requires_approval: leaveType.requires_approval,
      is_short_leave: leaveType.is_short_leave ?? false,
      max_hours_per_leave: (leaveType.max_hours_per_leave ?? '') as number | '' | null,
      max_leaves_per_month: (leaveType.max_leaves_per_month ?? '') as number | '' | null
    }
    setFormData(initial)
    setShowCreateForm(true)
  }

  const handleDeactivate = async (leaveTypeId: string) => {
    if (!profile || !isOrgAdmin) return

    const result = await Swal.fire({
      title: 'Deactivate Leave Type?',
      text: 'This will prevent new leave requests from using this leave type. Existing requests will not be affected.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, deactivate',
      cancelButtonText: 'Cancel'
    })

    if (result.isConfirmed) {
      try {
        const policyService = new LeavePolicyService(profile)
        const response = await policyService.deactivateLeaveType(leaveTypeId)

        if (response.success) {
          await Swal.fire({
            title: 'Deactivated',
            text: response.message,
            icon: 'success',
            confirmButtonText: 'OK'
          })
          onReload()
        } else {
          await Swal.fire({
            title: 'Error',
            text: response.message,
            icon: 'error',
            confirmButtonText: 'OK'
          })
        }
      } catch (error) {
        console.error('Error deactivating leave type:', error)
        await Swal.fire({
          title: 'Error',
          text: 'Failed to deactivate leave type',
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    }
  }

  const handleActivate = async (leaveTypeId: string) => {
    if (!profile || !isOrgAdmin) return

    try {
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.updateLeaveType(leaveTypeId, { is_active: true })

      if (response.success) {
        await Swal.fire({
          title: 'Activated',
          text: 'Leave type activated successfully',
          icon: 'success',
          confirmButtonText: 'OK'
        })
        onReload()
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Error activating leave type:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to activate leave type',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleDelete = async (leaveTypeId: string, leaveTypeName: string) => {
    if (!profile || !isOrgAdmin) return

    const result = await Swal.fire({
      title: 'Delete Leave Type?',
      html: `<p>Are you sure you want to permanently delete <strong>"${leaveTypeName}"</strong>?</p><p class="mt-2 text-sm" style="color: #dc2626;">This will delete <strong>all</strong> associated leave requests and leave balances for every employee. This action <strong>cannot be undone</strong>.</p>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete permanently',
      cancelButtonText: 'Cancel'
    })

    if (result.isConfirmed) {
      try {
        const policyService = new LeavePolicyService(profile)
        const response = await policyService.deleteLeaveType(leaveTypeId)

        if (response.success) {
          await Swal.fire({
            title: 'Deleted',
            text: response.message,
            icon: 'success',
            confirmButtonText: 'OK'
          })
          onReload()
        } else {
          await Swal.fire({
            title: 'Error',
            text: response.message,
            icon: 'error',
            confirmButtonText: 'OK'
          })
        }
      } catch (error) {
        console.error('Error deleting leave type:', error)
        await Swal.fire({
          title: 'Error',
          text: 'Failed to delete leave type',
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
          <i className="fas fa-list mr-2 text-neutral-600"></i>
          Leave Types
        </h2>
        {isOrgAdmin && (
          <button
            onClick={() => {
              setEditingType(null)
              const initial = {
                name: '',
                max_days_per_year: '' as number | '',
                max_days_per_month: '' as number | '' | null,
                carry_forward_allowed: false,
                max_carry_forward_days: '' as number | '' | null,
                is_encashable: false,
                probation_eligible: true,
                probation_months_required: 0 as number,
                requires_approval: true,
                is_short_leave: false,
                max_hours_per_leave: '' as number | '' | null,
                max_leaves_per_month: '' as number | '' | null
              }
              setFormData(initial)
              setMaxDaysError(null)
              setNameError(null)
              setShowCreateForm(true)
            }}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Create Leave Type
          </button>
        )}
      </div>

      {types.length === 0 ? (
        <div className="text-center py-12">
          <div className="mx-auto w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
            <i className="fas fa-calendar-times text-neutral-400 text-2xl"></i>
          </div>
          <h3 className="text-lg font-medium text-neutral-900 mb-2">No leave types found</h3>
          <p className="text-neutral-600 text-sm">
            {isOrgAdmin ? 'Create your first leave type to get started' : 'No leave types have been configured yet'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {types.map((type) => (
            <div
              key={type.id}
              className={`group relative border-1 border-neutral-200 rounded-xl p-5`}
            >
              {/* Header Section */}
              <div className="flex items-start justify-between mb-4">
                <div className="overflow-hidden">
                  <h3 className="text-lg font-bold text-neutral-900 truncate" title={type.name}>
                    {type.name}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs text-neutral-500 uppercase tracking-wider font-semibold">Leave Type</p>
                    {type.is_short_leave && (
                      <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold uppercase">SL</span>
                    )}
                  </div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-tight ${type.is_active ? 'bg-success/10 text-success' : 'bg-neutral-200 text-neutral-600'
                  }`}>
                  {type.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              {/* Days/Hours Stats Grid */}
              <div className="grid grid-cols-2 gap-3 mb-5">
                {type.is_short_leave ? (
                  <>
                    <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-100">
                      <p className="text-[10px] text-amber-600 uppercase font-bold">Max Hour(s) / Leave</p>
                      <p className="text-xl font-black text-amber-800">{type.max_hours_per_leave ?? '-'}</p>
                    </div>
                    <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-100">
                      <p className="text-[10px] text-amber-600 uppercase font-bold">Leaves / Month</p>
                      <p className="text-xl font-black text-amber-800">{type.max_leaves_per_month ?? '-'}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="bg-neutral-50 p-2.5 rounded-lg border border-neutral-100">
                      <p className="text-[10px] text-neutral-500 uppercase font-bold">Max / Year</p>
                      <p className="text-xl font-black text-neutral-800">{type.max_days_per_year}</p>
                    </div>
                    {(type.max_days_per_month ?? 0) > 0 && (
                      <div className="bg-primary/5 p-2.5 rounded-lg border border-primary/10">
                        <p className="text-[10px] text-primary/70 uppercase font-bold">Max / Month</p>
                        <p className="text-xl font-black text-primary">{type.max_days_per_month}</p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Feature Tags Area */}
              <div className="flex flex-wrap gap-2 mb-6 min-h-[60px]">
                {/* Carry Forward */}
                {type.carry_forward_allowed && (
                  <div className="flex items-center text-[11px] font-medium bg-emerald-50 text-emerald-700 px-2 py-1 rounded-md border border-emerald-100">
                    <i className="fas fa-redo-alt mr-1.5 opacity-70"></i>
                    CF: {type.max_carry_forward_days || '∞'} days
                  </div>
                )}

                {/* Encashable */}
                <div className={`flex items-center text-[11px] font-medium px-2 py-1 rounded-md border ${type.is_encashable
                  ? 'bg-blue-50 text-blue-700 border-blue-100'
                  : 'bg-neutral-100 text-neutral-500 border-neutral-200'
                  }`}>
                  <i className={`fas ${type.is_encashable ? 'fa-wallet' : 'fa-minus-circle'} mr-1.5 opacity-70`}></i>
                  {type.is_encashable ? 'Encashable' : 'Non-encashable'}
                </div>

                {/* Probation */}
                <div className={`flex items-center text-[11px] font-medium px-2 py-1 rounded-md border ${type.probation_eligible !== false
                  ? 'bg-purple-50 text-purple-700 border-purple-100'
                  : 'bg-amber-50 text-amber-700 border-amber-100'
                  }`}>
                  <i className={`fas ${type.probation_eligible !== false ? 'fa-users' : 'fa-user-clock'} mr-1.5 opacity-70`}></i>
                  {type.probation_eligible !== false ? 'Everyone' : `After ${type.probation_months_required || 3}m`}
                </div>

                {/* Approval */}
                {type.requires_approval && (
                  <div className="flex items-center text-[11px] font-medium bg-amber-50 px-2 py-1 rounded-md border border-amber-100">
                    <i className="fas fa-lock mr-1.5 opacity-70"></i>
                    Requires Approval
                  </div>
                )}
              </div>

              {/* Admin Actions */}
              {isOrgAdmin && (
                <div className="flex gap-2 pt-4 border-t border-neutral-100">
                  <div className="flex gap-1.5 w-1/2">
                    <button
                      onClick={() => handleEdit(type)}
                      className="flex-1 h-9 bg-white border border-neutral-200 text-neutral-600 rounded-lg hover:bg-neutral-50 hover:text-primary transition-all flex items-center justify-center text-sm shadow-sm"
                      title="Edit Details"
                    >
                      <i className="fas fa-pen text-[12px]"></i>
                    </button>

                    {type.is_active ? (
                      <button
                        onClick={() => void handleDeactivate(type.id)}
                        className="flex-1 h-9 border border-red-200 text-red-500 rounded-lg hover:bg-red-50 transition-all flex items-center justify-center text-sm shadow-sm"
                        title="Deactivate"
                      >
                        <i className="fas fa-power-off text-[12px]"></i>
                      </button>
                    ) : (
                      <button
                        onClick={() => void handleActivate(type.id)}
                        className="flex-1 h-9 bg-success text-white rounded-lg hover:shadow-lg hover:shadow-success/20 transition-all flex items-center justify-center text-sm"
                        title="Activate"
                      >
                        <i className="fas fa-check text-[12px]"></i>
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => void handleDelete(type.id, type.name)}
                    className="w-1/2 h-9 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all flex items-center justify-center text-sm font-semibold shadow-sm"
                  >
                    <i className="fas fa-trash-alt mr-2 text-[12px]"></i>
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Form Modal */}
      {showCreateForm && isOrgAdmin && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={handleClose}
        >
          <div
            className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-neutral-900">
                {editingType ? 'Edit Leave Type' : 'Create Leave Type'}
              </h2>
              <button
                onClick={handleClose}
                className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Leave Type Name <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  maxLength={MAX_NAME_LENGTH}
                  value={formData.name}
                  onChange={(e) => {
                    const value = e.target.value
                    setFormData({ ...formData, name: value })

                    // Clear error when user starts typing
                    if (nameError) {
                      setNameError(null)
                    }

                    // Validate in real-time
                    if (value.length > MAX_NAME_LENGTH) {
                      setNameError(`Leave Type Name cannot exceed ${MAX_NAME_LENGTH} characters`)
                    } else if (/\d/.test(value)) {
                      setNameError('Leave Type Name cannot contain digits')
                    } else {
                      setNameError(null)
                    }
                  }}
                  onBlur={(e) => {
                    const value = e.target.value.trim()
                    if (value.length > MAX_NAME_LENGTH) {
                      setNameError(`Leave Type Name cannot exceed ${MAX_NAME_LENGTH} characters`)
                    } else if (/\d/.test(value)) {
                      setNameError('Leave Type Name cannot contain digits')
                    } else {
                      setNameError(null)
                    }
                  }}
                  placeholder="e.g., Sick Leave, Casual Leave"
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${nameError
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-primary'
                    }`}
                  required
                />
                {nameError && (
                  <p className="mt-1 text-sm text-error flex items-center">
                    <i className="fas fa-exclamation-circle mr-1"></i>
                    {nameError}
                  </p>
                )}
                <p className="mt-1 text-xs text-neutral-500">
                  {formData.name.length} / {MAX_NAME_LENGTH} characters
                </p>
              </div>

              {/* Short Leave Checkbox */}
              <div className="flex items-center p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <input
                  type="checkbox"
                  id="is_short_leave"
                  checked={formData.is_short_leave}
                  onChange={(e) => {
                    const isShort = e.target.checked
                    setFormData({
                      ...formData,
                      is_short_leave: isShort,
                      // Auto-set SL defaults
                      ...(isShort ? {
                        carry_forward_allowed: false,
                        max_carry_forward_days: '' as number | '' | null,
                        is_encashable: false,
                        requires_approval: true,
                        probation_eligible: false,
                        probation_months_required: 3,
                        max_days_per_year: 0 as number | '',
                        max_days_per_month: '' as number | '' | null,
                        max_hours_per_leave: '' as number | '' | null,
                        max_leaves_per_month: '' as number | '' | null
                      } : {
                        max_hours_per_leave: '' as number | '' | null,
                        max_leaves_per_month: '' as number | '' | null,
                        max_days_per_year: '' as number | '',
                        max_days_per_month: '' as number | '' | null
                      })
                    })
                    setMaxDaysError(null)
                    setMaxDaysPerMonthError(null)
                  }}
                  className="w-4 h-4 text-amber-600 border-amber-300 rounded focus:ring-amber-500"
                />
                <label htmlFor="is_short_leave" className="ml-2 text-sm font-medium text-amber-800">
                  <i className="fas fa-clock mr-1"></i>
                  Short Leave (Hour-based)
                </label>
                {formData.is_short_leave && (
                  <span className="ml-auto text-[10px] bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full font-semibold uppercase">
                    SL Mode
                  </span>
                )}
              </div>

              {/* SL Mode: Max Hours Per Leave + Max Leaves Per Month */}
              {formData.is_short_leave ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Max Hours Per Leave <span className="text-error">*</span>
                    </label>
                    <input
                      type="number"
                      min="0.5"
                      max="12"
                      step="0.5"
                      value={formData.max_hours_per_leave === '' || formData.max_hours_per_leave === null ? '' : formData.max_hours_per_leave}
                      onChange={(e) => {
                        const inputValue = e.target.value
                        if (inputValue === '') {
                          setFormData({ ...formData, max_hours_per_leave: '' })
                          return
                        }
                        const value = parseFloat(inputValue)
                        if (isNaN(value)) return
                        if (value > 12) return
                        setFormData({ ...formData, max_hours_per_leave: value })
                      }}
                      placeholder="e.g., 2"
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      required
                    />
                    <p className="mt-1 text-xs text-neutral-500">
                      <i className="fas fa-info-circle mr-1"></i>
                      Maximum hours an employee can take per Short Leave instance (capped to remaining shift time).
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Max Leaves Per Month <span className="text-error">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={formData.max_leaves_per_month === '' || formData.max_leaves_per_month === null ? '' : formData.max_leaves_per_month}
                      onChange={(e) => {
                        const inputValue = e.target.value
                        if (inputValue === '') {
                          setFormData({ ...formData, max_leaves_per_month: '', max_days_per_year: 0 })
                          return
                        }
                        const value = parseInt(inputValue)
                        if (isNaN(value)) return
                        if (value > 30) return
                        // Auto-set max_days_per_year = leaves_per_month * 12 for balance tracking
                        setFormData({ ...formData, max_leaves_per_month: value, max_days_per_year: value * 12 })
                      }}
                      placeholder="e.g., 3"
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      required
                    />
                    <p className="mt-1 text-xs text-neutral-500">
                      <i className="fas fa-info-circle mr-1"></i>
                      Maximum number of Short Leaves allowed per calendar month.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Max Days Per Year <span className="text-error">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={MAX_DAYS_LIMIT}
                      maxLength={3}
                      value={formData.max_days_per_year === '' ? '' : formData.max_days_per_year}
                      onChange={(e) => {
                        // Limit input to 3 digits (max 365)
                        const inputValue = e.target.value
                        if (inputValue.length > 3) {
                          return
                        }
                        const value = inputValue === '' ? '' : parseInt(inputValue) || ''
                        setFormData({ ...formData, max_days_per_year: value })

                        // Clear error when user starts typing
                        if (maxDaysError) {
                          setMaxDaysError(null)
                        }

                        // Validate max length in real-time
                        if (typeof value === 'number' && value > MAX_DAYS_LIMIT) {
                          setMaxDaysError(`Max Days Per Year cannot exceed ${MAX_DAYS_LIMIT} days`)
                        } else if (typeof value === 'number' && value <= 0) {
                          setMaxDaysError('Max Days Per Year must be greater than 0')
                        } else {
                          setMaxDaysError(null)
                        }
                      }}
                      onBlur={(e) => {
                        const value = e.target.value === '' ? '' : parseInt(e.target.value) || ''
                        if (typeof value === 'number' && value > MAX_DAYS_LIMIT) {
                          setMaxDaysError(`Max Days Per Year cannot exceed ${MAX_DAYS_LIMIT} days`)
                        } else if (typeof value === 'number' && value <= 0) {
                          setMaxDaysError('Max Days Per Year must be greater than 0')
                        } else {
                          setMaxDaysError(null)
                        }
                      }}
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${maxDaysError
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-primary'
                        }`}
                      required
                    />
                    {maxDaysError && (
                      <p className="mt-1 text-sm text-error flex items-center">
                        <i className="fas fa-exclamation-circle mr-1"></i>
                        {maxDaysError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Max Days Per Month <span className="text-neutral-400 text-xs">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={formData.max_days_per_month === '' || formData.max_days_per_month === null ? '' : formData.max_days_per_month}
                      onChange={(e) => {
                        const inputValue = e.target.value
                        if (inputValue === '') {
                          setFormData({ ...formData, max_days_per_month: '' })
                          setMaxDaysPerMonthError(null)
                          return
                        }
                        const value = parseInt(inputValue)
                        if (isNaN(value)) return
                        if (value > 31) return

                        setFormData(prev => {
                          const updated = { ...prev, max_days_per_month: value }
                          // Auto-fill yearly if not manually set or if current yearly is less than required minimum
                          const minYearly = value * 12
                          const currentYearly = typeof prev.max_days_per_year === 'number' ? prev.max_days_per_year : 0
                          if (currentYearly < minYearly) {
                            updated.max_days_per_year = minYearly
                          }
                          return updated
                        })

                        if (maxDaysPerMonthError) {
                          setMaxDaysPerMonthError(null)
                        }
                        if (maxDaysError) {
                          setMaxDaysError(null)
                        }
                      }}
                      placeholder="e.g., 1"
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${maxDaysPerMonthError
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-primary'
                        }`}
                    />
                    {maxDaysPerMonthError && (
                      <p className="mt-1 text-sm text-error flex items-center">
                        <i className="fas fa-exclamation-circle mr-1"></i>
                        {maxDaysPerMonthError}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-neutral-500">
                      <i className="fas fa-info-circle mr-1"></i>
                      Leave blank for no monthly limit. If set, employees can only use this many days of this leave type per month.
                      {typeof formData.max_days_per_month === 'number' && formData.max_days_per_month > 0 && (
                        <span className="block mt-1 text-primary font-medium">
                          Min yearly quota needed: {formData.max_days_per_month * 12} days ({formData.max_days_per_month} × 12 months)
                        </span>
                      )}
                    </p>
                  </div>
                </>
              )}

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="carry_forward"
                  checked={formData.carry_forward_allowed}
                  disabled={formData.is_short_leave}
                  onChange={(e) => setFormData({ ...formData, carry_forward_allowed: e.target.checked, max_carry_forward_days: e.target.checked ? formData.max_carry_forward_days : '' })}
                  className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                />
                <label htmlFor="carry_forward" className="ml-2 text-sm text-neutral-700">
                  Allow carry forward to next year
                  {formData.is_short_leave && <span className="text-xs text-amber-600 ml-1">(N/A for Short Leave)</span>}
                </label>
              </div>

              {formData.carry_forward_allowed && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Max Carry Forward Days
                    <span className="text-neutral-500 font-normal ml-1">(optional)</span>
                  </label>
                  <input
                    type="number"
                    value={formData.max_carry_forward_days === null ? '' : formData.max_carry_forward_days}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === '') {
                        setFormData({ ...formData, max_carry_forward_days: '' })
                      } else {
                        const num = parseInt(val)
                        if (!isNaN(num) && num >= 0) {
                          setFormData({ ...formData, max_carry_forward_days: num })
                        }
                      }
                    }}
                    placeholder="e.g., 30 (leave blank for unlimited)"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  <p className="mt-1 text-xs text-neutral-500">
                    <i className="fas fa-info-circle mr-1"></i>
                    Maximum days that can be carried forward. Leave blank for no limit.
                  </p>
                </div>
              )}

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="is_encashable"
                  checked={formData.is_encashable}
                  disabled={formData.is_short_leave}
                  onChange={(e) => setFormData({ ...formData, is_encashable: e.target.checked })}
                  className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                />
                <label htmlFor="is_encashable" className="ml-2 text-sm text-neutral-700">
                  Encashable (unused leave can be cashed out)
                  {formData.is_short_leave && <span className="text-xs text-amber-600 ml-1">(N/A for Short Leave)</span>}
                </label>
              </div>

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="probation_eligible"
                  checked={formData.probation_eligible}
                  disabled={formData.is_short_leave}
                  onChange={(e) => setFormData({ ...formData, probation_eligible: e.target.checked, probation_months_required: e.target.checked ? 0 : (formData.probation_months_required || 3) })}
                  className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                />
                <label htmlFor="probation_eligible" className="ml-2 text-sm text-neutral-700">
                  Available during probation
                  {formData.is_short_leave && <span className="text-xs text-amber-600 ml-1">(3 months required for SL)</span>}
                </label>
              </div>

              {!formData.probation_eligible && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Months of Service Required
                  </label>
                  <input
                    type="number"
                    readOnly
                    value={formData.probation_months_required}
                    onChange={(e) => {
                      const val = parseInt(e.target.value)
                      if (!isNaN(val) && val >= 0) {
                        setFormData({ ...formData, probation_months_required: val })
                      }
                    }}
                    min="0"
                    max="24"
                    placeholder="e.g., 3"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  <p className="mt-1 text-xs text-neutral-500">
                    <i className="fas fa-info-circle mr-1"></i>
                    Employees must complete this many months of service before they can use this leave type.
                  </p>
                </div>
              )}

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="requires_approval"
                  checked={formData.requires_approval}
                  disabled={formData.is_short_leave}
                  onChange={(e) => setFormData({ ...formData, requires_approval: e.target.checked })}
                  className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                />
                <label htmlFor="requires_approval" className="ml-2 text-sm text-neutral-700">
                  Requires approval
                  {formData.is_short_leave && <span className="text-xs text-amber-600 ml-1">(Always required for SL)</span>}
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    !formData.name.trim() ||
                    !!nameError ||
                    !!maxDaysError ||
                    (editingType !== null && !hasFormChanges) ||
                    (formData.is_short_leave
                      ? (formData.max_hours_per_leave === '' || formData.max_hours_per_leave === null || (typeof formData.max_hours_per_leave === 'number' && formData.max_hours_per_leave <= 0) ||
                        formData.max_leaves_per_month === '' || formData.max_leaves_per_month === null || (typeof formData.max_leaves_per_month === 'number' && formData.max_leaves_per_month <= 0))
                      : (formData.max_days_per_year === '' || typeof formData.max_days_per_year !== 'number' || formData.max_days_per_year <= 0)
                    )
                  }
                  className={`px-4 py-2 rounded-lg transition-colors ${!formData.name.trim() ||
                      !!nameError ||
                      !!maxDaysError ||
                      (editingType !== null && !hasFormChanges) ||
                      (formData.is_short_leave
                        ? (formData.max_hours_per_leave === '' || formData.max_hours_per_leave === null || (typeof formData.max_hours_per_leave === 'number' && formData.max_hours_per_leave <= 0) ||
                          formData.max_leaves_per_month === '' || formData.max_leaves_per_month === null || (typeof formData.max_leaves_per_month === 'number' && formData.max_leaves_per_month <= 0))
                        : (formData.max_days_per_year === '' || typeof formData.max_days_per_year !== 'number' || formData.max_days_per_year <= 0)
                      )
                      ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                      : 'bg-primary text-white hover:bg-primary/90 cursor-pointer'
                    }`}
                >
                  {editingType ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export function MonthLeavesTab({
  leaveRequests,
  globalSelectedEmployee,
  globalEmployees,
}: {
  leaveRequests: LeaveRequest[]
  profile: CrmUserProfile | null | undefined
  globalSelectedEmployee?: string | null
  globalEmployees?: CrmUserProfile[]
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    const fromParams = getItemsPerPageFromSearchParams(searchParams)
    return searchParams.has('perPage') ? fromParams : 5
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null);
  const [showLeaveModal, setShowLeaveModal] = useState(false);

  const today = new Date();
  const currentMonthStart = format(startOfMonth(today), 'yyyy-MM-dd');
  const currentMonthEnd = format(endOfMonth(today), 'yyyy-MM-dd');

  const monthLeaveRequests = useMemo(() => {
    return leaveRequests.filter((request) => {
      if ((request.status || '').toLowerCase() !== 'approved') return false;

      let isInMonth = false;
      if (request.is_short_leave) {
        isInMonth = !!(request.sl_date && request.sl_date >= currentMonthStart && request.sl_date <= currentMonthEnd);
      } else {
        // Leave overlaps with current month if start is before end of month AND end is after start of month
        isInMonth = !!(request.start_date && request.end_date &&
          request.start_date <= currentMonthEnd && request.end_date >= currentMonthStart);
      }

      if (!isInMonth) return false;

      // Filter by globalSelectedEmployee
      if (globalSelectedEmployee && request.user_id !== globalSelectedEmployee) {
        return false;
      }

      return true;
    });
  }, [leaveRequests, currentMonthStart, currentMonthEnd, globalSelectedEmployee]);

  const totalPages = Math.ceil(monthLeaveRequests.length / itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [monthLeaveRequests.length, itemsPerPage]);

  const currentRequests = monthLeaveRequests.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-neutral-900">Leaves This Month</h2>
        <div className="flex items-center gap-2">
          <span className="text-sm text-neutral-600">Show</span>
          <select
            value={itemsPerPage}
            onChange={(e) => {
              const nextValue = Number(e.target.value)
              setItemsPerPage(nextValue)
              const nextSearchParams = withItemsPerPageInSearchParams(searchParams, nextValue)
              if (nextSearchParams.toString() !== searchParams.toString()) {
                setSearchParams(nextSearchParams, { replace: true })
              }
            }}
            className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
          >
            <option value={5}>5 items</option>
            <option value={10}>10 items</option>
            <option value={20}>20 items</option>
            <option value={50}>50 items</option>
          </select>
        </div>
      </div>

      {monthLeaveRequests.length === 0 ? (
        <p className="text-neutral-600">No employees have approved leaves this month</p>
      ) : (
        <>
          <div className='grid grid-cols-1 md:grid-cols-5 items-center px-6 py-2 gap-5 bg-neutral-50 rounded-t-lg border-b border-neutral-200'>
            <h2 className='text-neutral-600 text-sm font-semibold'>Employee Name</h2>
            <h2 className='text-neutral-600 text-sm font-semibold'>Type</h2>
            <h2 className='text-neutral-600 text-sm font-semibold'>Date Start</h2>
            <h2 className='text-neutral-600 text-sm font-semibold'>Date End</h2>
            <h2 className='text-neutral-600 text-sm font-semibold'>Approved By</h2>
          </div>
          <div className="space-y-4 mt-4">
            {currentRequests.map((request) => {
              const userProfile = globalEmployees?.find(emp => emp.id === request.user_id);
              const employeeRole = userProfile?.role || 'Employee';
              const dateStartString = request.is_short_leave && request.sl_date
                ? `${format(parseISO(request.sl_date), 'dd MMM yyyy')}`
                : `${format(parseISO(request.start_date), 'dd MMM yyyy')}`;
              const dateEndString = request.is_short_leave && request.sl_date
                ? `${format(parseISO(request.sl_date), 'dd MMM yyyy')} (${request.sl_start_time || ''})`
                : `${format(parseISO(request.end_date), 'dd MMM yyyy')}`;

              return (
                <div
                  key={request.id}
                  onClick={() => {
                    setSelectedLeave(request);
                    setShowLeaveModal(true);
                  }}
                  className="bg-white border border-neutral-200 rounded-lg p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer hover:bg-neutral-50"
                >
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-center">
                    <div className='pl-1'>
                      <p className="font-medium text-neutral-900">{request.user?.name || 'Unknown User'}</p>
                      <p className="text-xs text-neutral-500 capitalize mt-0.5">{employeeRole}</p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-sm px-2 py-1 rounded-md font-bold ${request.is_short_leave ? 'bg-amber-100 text-amber-800' : 'bg-info-light text-primary'}`}>{request.leave_type?.name || 'Leave'}</span>
                      </div>
                    </div>
                    <div>
                      <p className="text-neutral-700 font-medium">{dateStartString}</p>
                    </div>
                    <div>
                      <p className="text-neutral-700 font-medium">{dateEndString}</p>
                    </div>
                    <div>
                      {request.approver ? (
                        <p className="text-sm text-neutral-600 flex items-center gap-1.5">
                          <i className="fas fa-check-circle text-success text-base"></i>
                          <span>
                            <span className="font-semibold text-neutral-800">{request.approver.name}</span>
                            <span className="text-neutral-500 capitalize whitespace-nowrap ml-1">({request.approver.role})</span>
                          </span>
                        </p>
                      ) : (
                        <span className="text-sm text-neutral-400 italic">—</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-double-left mr-1"></i>
                  First
                </button>
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <i className="fas fa-angle-left mr-1"></i>
                  Previous
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-sm text-neutral-600">
                  Page {currentPage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                  <i className="fas fa-angle-right ml-1"></i>
                </button>
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Last
                  <i className="fas fa-angle-double-right ml-1"></i>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Leave Details Modal */}
      {showLeaveModal && selectedLeave && (
        <LeaveDetailsModal
          leave={selectedLeave}
          onClose={() => {
            setShowLeaveModal(false);
            setSelectedLeave(null);
          }}
        />
      )}
    </div>
  )
}

