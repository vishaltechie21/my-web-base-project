import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { LeaveService } from '../../services/leaveService'
import { EmployeeService } from '../../services/employeeService'
import type { LeaveRequest, LeaveType, LeaveBalance } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'

export default function Leaves() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'requests' | 'calendar' | 'balance' | 'types'>('requests')
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>([])
  const [showRequestForm, setShowRequestForm] = useState(false)
  const [requestForm, setRequestForm] = useState({
    leave_type_id: '',
    start_date: '',
    end_date: '',
    reason: ''
  })

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const leaveService = new LeaveService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const types = await leaveService.getLeaveTypes(organizationId)
          setLeaveTypes(types)

          const requests = await leaveService.getLeaveRequests({
            organizationId,
            userId: profile.role === 'agent' ? profile.id : undefined
          })
          setLeaveRequests(requests)

          const currentYear = new Date().getFullYear()
          const balances = await leaveService.getAllLeaveBalances(profile.id, currentYear)
          setLeaveBalances(balances)
        }
      } catch (error) {
        console.error('Error loading leave data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  const handleRequestLeave = async () => {
    if (!profile) return
    try {
      const leaveService = new LeaveService(profile)
      await leaveService.requestLeave(profile.id, requestForm)
      setShowRequestForm(false)
      setRequestForm({ leave_type_id: '', start_date: '', end_date: '', reason: '' })
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error requesting leave:', error)
      alert(error instanceof Error ? error.message : 'Failed to request leave')
    }
  }

  const handleApproveLeave = async (requestId: string) => {
    if (!profile) return
    try {
      const leaveService = new LeaveService(profile)
      await leaveService.approveLeaveRequest(requestId, profile.id)
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error approving leave:', error)
      alert('Failed to approve leave')
    }
  }

  const handleRejectLeave = async (requestId: string) => {
    if (!profile) return
    const reason = prompt('Enter rejection reason:')
    if (!reason) return
    try {
      const leaveService = new LeaveService(profile)
      await leaveService.rejectLeaveRequest(requestId, profile.id, reason)
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error rejecting leave:', error)
      alert('Failed to reject leave')
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading leave data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-calendar-times text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Leave Management</h1>
            <p className="text-neutral-600 text-lg">Manage leave requests and balances</p>
          </div>
        </div>
        {profile?.role !== 'administrator' && (
          <button
            onClick={() => setShowRequestForm(true)}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
          >
            <i className="fas fa-plus mr-2"></i>
            Request Leave
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-neutral-200">
        <div className="flex space-x-1">
          {[
            { id: 'requests', label: 'Leave Requests', icon: 'fas fa-list' },
            { id: 'balance', label: 'Leave Balance', icon: 'fas fa-chart-pie' },
            { id: 'calendar', label: 'Calendar', icon: 'fas fa-calendar' },
            ...(profile?.role === 'administrator' || profile?.role === 'organization' ? [{ id: 'types', label: 'Leave Types', icon: 'fas fa-cog' }] : [])
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${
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

      {/* Tab Content */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {activeTab === 'requests' && (
          <LeaveRequestsTab
            requests={leaveRequests}
            onApprove={handleApproveLeave}
            onReject={handleRejectLeave}
            canApprove={profile?.role !== 'agent'}
          />
        )}
        {activeTab === 'balance' && <LeaveBalanceTab balances={leaveBalances} />}
        {activeTab === 'calendar' && <LeaveCalendarTab />}
        {activeTab === 'types' && <LeaveTypesTab types={leaveTypes} />}
      </div>

      {/* Request Form Modal */}
      {showRequestForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h2 className="text-2xl font-bold text-neutral-900 mb-4">Request Leave</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Leave Type</label>
                <select
                  value={requestForm.leave_type_id}
                  onChange={(e) => setRequestForm({ ...requestForm, leave_type_id: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select leave type</option>
                  {leaveTypes.map((type) => (
                    <option key={type.id} value={type.id}>{type.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Start Date</label>
                <input
                  type="date"
                  value={requestForm.start_date}
                  onChange={(e) => setRequestForm({ ...requestForm, start_date: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">End Date</label>
                <input
                  type="date"
                  value={requestForm.end_date}
                  onChange={(e) => setRequestForm({ ...requestForm, end_date: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Reason</label>
                <textarea
                  value={requestForm.reason}
                  onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={3}
                />
              </div>
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowRequestForm(false)}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRequestLeave}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90"
                >
                  Submit Request
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function LeaveRequestsTab({ requests, onApprove, onReject, canApprove }: { requests: LeaveRequest[]; onApprove: (id: string) => void; onReject: (id: string) => void; canApprove: boolean }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Leave Requests</h2>
      {requests.length === 0 ? (
        <p className="text-neutral-600">No leave requests found</p>
      ) : (
        <div className="space-y-4">
          {requests.map((request) => (
            <div key={request.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="font-semibold text-neutral-900">{request.leave_type?.name || 'Leave'}</h3>
                  <p className="text-sm text-neutral-600">
                    {request.user?.name} • {new Date(request.start_date).toLocaleDateString()} - {new Date(request.end_date).toLocaleDateString()}
                  </p>
                  <p className="text-neutral-700 mt-2">{request.reason}</p>
                </div>
                <div className="flex items-center space-x-2">
                  <span className={`px-2 py-1 rounded text-sm ${
                    request.status === 'approved' ? 'bg-success/10 text-success' :
                    request.status === 'rejected' ? 'bg-error/10 text-error' :
                    'bg-warning/10 text-warning'
                  }`}>
                    {request.status}
                  </span>
                  {canApprove && request.status === 'pending' && (
                    <>
                      <button
                        onClick={() => onApprove(request.id)}
                        className="px-3 py-1 bg-success text-white rounded text-sm hover:bg-success/90"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => onReject(request.id)}
                        className="px-3 py-1 bg-error text-white rounded text-sm hover:bg-error/90"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function LeaveBalanceTab({ balances }: { balances: LeaveBalance[] }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Leave Balance</h2>
      {balances.length === 0 ? (
        <p className="text-neutral-600">No leave balances found</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {balances.map((balance) => (
            <div key={balance.id} className="border border-neutral-200 rounded-lg p-4">
              <h3 className="font-semibold text-neutral-900 mb-2">{balance.leave_type?.name || 'Leave'}</h3>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Allocated:</span>
                  <span className="font-medium">{balance.allocated_days}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Used:</span>
                  <span className="font-medium">{balance.used_days}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Available:</span>
                  <span className="font-bold text-primary">{balance.available_days}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function LeaveCalendarTab() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Leave Calendar</h2>
      <p className="text-neutral-600">Calendar view coming soon...</p>
    </div>
  )
}

function LeaveTypesTab({ types }: { types: LeaveType[] }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Leave Types</h2>
      {types.length === 0 ? (
        <p className="text-neutral-600">No leave types found</p>
      ) : (
        <div className="space-y-4">
          {types.map((type) => (
            <div key={type.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-semibold text-neutral-900">{type.name}</h3>
                  <p className="text-sm text-neutral-600 mt-1">
                    Max {type.max_days_per_year} days per year
                    {type.carry_forward_allowed && ' • Carry forward allowed'}
                    {type.requires_approval && ' • Requires approval'}
                  </p>
                </div>
                <span className={`px-2 py-1 rounded text-sm ${type.is_active ? 'bg-success/10 text-success' : 'bg-neutral-200 text-neutral-600'}`}>
                  {type.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

