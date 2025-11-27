import { useState, useEffect } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { LeaveBalanceService } from '../../../services/leaveBalanceService'
import { LeaveRequestService } from '../../../services/leaveRequestService'
import { RoleGuard } from '../../../components/layout/RoleGuard'
import type { LeaveBalance, LeaveRequest } from '../../../types/hrms'
import { formatDate } from '../../../utils/dateFormat'
import { useNavigate } from 'react-router-dom'

export default function LeaveBalance() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [balances, setBalances] = useState<LeaveBalance[]>([])
  const [recentRequests, setRecentRequests] = useState<LeaveRequest[]>([])
  const [year, setYear] = useState(new Date().getFullYear())

  const loadData = async () => {
    if (!profile) return

    setLoading(true)
    try {
      const balanceService = new LeaveBalanceService(profile)
      const requestService = new LeaveRequestService(profile)

      // Load balances
      const balanceResponse = await balanceService.calculateLeaveBalance(profile.id, year)
      if (balanceResponse.success && balanceResponse.data) {
        setBalances(balanceResponse.data)
      }

      // Load recent requests
      const requestResponse = await requestService.getEmployeeLeaves(profile.id, {
        year
      })
      if (requestResponse.success && requestResponse.data) {
        setRecentRequests(requestResponse.data.slice(0, 5))
      }
    } catch (error) {
      console.error('Error loading leave balance:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [profile, year])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading leave balance...</p>
        </div>
      </div>
    )
  }

  return (
    <RoleGuard allowedRoles={['agent', 'manager', 'organization', 'administrator']}>
      <div className="mx-auto w-full max-w-7xl p-6">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-chart-pie text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Leave Balance</h1>
              <p className="text-neutral-600 text-lg">View your leave balances and recent requests</p>
            </div>
          </div>
          <button
            onClick={() => navigate('/hrms/leaves/apply')}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Apply for Leave
          </button>
        </div>

        {/* Year Selector */}
        <div className="mb-6 bg-background-secondary p-4 rounded-lg shadow-lg border">
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium text-neutral-700">Year:</label>
            <select
              value={year}
              onChange={(e) => setYear(parseInt(e.target.value))}
              className="px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Leave Balances */}
        <div className="mb-8 bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <i className="fas fa-chart-bar mr-2 text-neutral-600"></i>
            Leave Balances ({year})
          </h2>

          {balances.length === 0 ? (
            <div className="text-center py-12">
              <div className="mx-auto w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                <i className="fas fa-calendar-times text-neutral-400 text-2xl"></i>
              </div>
              <h3 className="text-lg font-medium text-neutral-900 mb-2">No leave balances found</h3>
              <p className="text-neutral-600 text-sm">Your leave balances will appear here once they are initialized</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {balances.map((balance) => {
                const utilizationPercent = balance.allocated_days > 0
                  ? (balance.used_days / balance.allocated_days) * 100
                  : 0

                return (
                  <div key={balance.id} className="border border-neutral-200 rounded-lg p-4 bg-white">
                    <div className="flex items-start justify-between mb-3">
                      <h3 className="text-lg font-semibold text-neutral-900">
                        {balance.leave_type?.name || 'Leave'}
                      </h3>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-primary">{balance.available_days}</div>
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
                          className={`h-2 rounded-full transition-all ${
                            utilizationPercent >= 90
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
                        <span className="font-medium text-neutral-900">{balance.allocated_days}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-600">Used:</span>
                        <span className="font-medium text-neutral-900">{balance.used_days}</span>
                      </div>
                      {balance.carried_forward_days > 0 && (
                        <div className="flex justify-between">
                          <span className="text-neutral-600">Carried Forward:</span>
                          <span className="font-medium text-info">{balance.carried_forward_days}</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t border-neutral-200">
                        <span className="font-medium text-neutral-700">Available:</span>
                        <span className={`font-bold ${
                          balance.available_days > 0 ? 'text-success' : 'text-error'
                        }`}>
                          {balance.available_days}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent Requests */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <i className="fas fa-history mr-2 text-neutral-600"></i>
            Recent Leave Requests
          </h2>

          {recentRequests.length === 0 ? (
            <p className="text-neutral-600">No leave requests found</p>
          ) : (
            <div className="space-y-3">
              {recentRequests.map((request) => (
                <div
                  key={request.id}
                  className="border border-neutral-200 rounded-lg p-4 hover:bg-neutral-50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h4 className="font-semibold text-neutral-900">
                          {request.leave_type?.name || 'Leave'}
                        </h4>
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            request.status === 'approved'
                              ? 'bg-success/10 text-success'
                              : request.status === 'rejected'
                              ? 'bg-error/10 text-error'
                              : request.status === 'cancelled'
                              ? 'bg-neutral-200 text-neutral-600'
                              : 'bg-warning/10 text-warning'
                          }`}
                        >
                          {request.status}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-600 mb-1">
                        {formatDate(new Date(request.start_date))} - {formatDate(new Date(request.end_date))}
                      </p>
                      <p className="text-sm text-neutral-600">
                        {request.total_days} {request.total_days === 1 ? 'day' : 'days'} • {request.reason}
                      </p>
                    </div>
                    <div className="text-xs text-neutral-500">
                      {formatDate(new Date(request.created_at))}
                    </div>
                  </div>
                  {request.status === 'rejected' && request.rejection_reason && (
                    <div className="mt-2 p-2 bg-error/10 rounded text-xs text-error">
                      <strong>Rejection Reason:</strong> {request.rejection_reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </RoleGuard>
  )
}

