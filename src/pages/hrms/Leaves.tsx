import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { LeaveService } from '../../services/leaveService'
import { EmployeeService } from '../../services/employeeService'
import { LeavePolicyService } from '../../services/leavePolicyService'
import { LeaveBalanceService } from '../../services/leaveBalanceService'
import { supabase } from '../../../supabase/lib/supabase'
import type { LeaveRequest, LeaveType, LeaveBalance } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import Swal from 'sweetalert2'
import { getLeaveBalanceMetrics } from '../../utils/leaveBalanceMetrics'
import Loader from '../../components/Loader'

export default function Leaves() {
  const { data: profile } = useProfile()
  const [searchParams, setSearchParams] = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'requests' | 'calendar' | 'balance' | 'types'>('requests')
  const [filteredTeamMemberId, setFilteredTeamMemberId] = useState<string | null>(null)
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

  const [refreshKey, setRefreshKey] = useState(0)

  const currentYear = new Date().getFullYear()

  const displayBalances = useMemo<LeaveBalance[]>(() => {
    if (leaveBalances.length > 0) {
      return leaveBalances
    }

    if (!profile || leaveTypes.length === 0) {
      return []
    }

    const fallbackTimestamp = new Date().toISOString()

    return leaveTypes.map((type) => ({
      id: `fallback-${type.id}`,
      user_id: profile.id,
      leave_type_id: type.id,
      year: currentYear,
      allocated_days: type.max_days_per_year ?? 0,
      used_days: 0,
      carried_forward_days: 0,
      available_days: type.max_days_per_year ?? 0,
      updated_at: fallbackTimestamp,
      leave_type: type
    }))
  }, [leaveBalances, leaveTypes, profile, currentYear])

  useEffect(() => {
    // Check for teamMemberId in URL params
    const teamMemberId = searchParams.get('teamMemberId')
    if (teamMemberId) {
      setFilteredTeamMemberId(teamMemberId)
      setActiveTab('requests')
    }
  }, [searchParams])

  useEffect(() => {
    if (!profile) return

    // If organization user has balance tab selected, switch to requests tab
    if (profile.role === 'organization' && activeTab === 'balance') {
      setActiveTab('requests')
    }

    const loadData = async () => {
      setLoading(true)
      try {
        const leaveService = new LeaveService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          // Load all types (including inactive) for organization admins, only active for others
          const includeInactive = profile.role === 'organization' || profile.role === 'administrator'
          let types: LeaveType[]
          if (includeInactive) {
            const policyService = new LeavePolicyService(profile)
            const response = await policyService.getLeaveTypesByOrg(organizationId, true)
            types = response.success && response.data ? response.data : []
          } else {
            types = await leaveService.getLeaveTypes(organizationId)
          }
          setLeaveTypes(types)

          const requestFilters: {
            userId?: string
            managerId?: string
            organizationId?: string
          } = {}

          // If filtering by specific team member, use userId filter
          if (filteredTeamMemberId && profile.role === 'manager') {
            requestFilters.userId = filteredTeamMemberId
          } else if (profile.role === 'agent' || profile.role === 'other') {
            requestFilters.userId = profile.id
          } else if (profile.role === 'manager') {
            requestFilters.managerId = profile.id
          } else if (organizationId) {
            requestFilters.organizationId = organizationId
          }

          const requests = await leaveService.getLeaveRequests(requestFilters)
          setLeaveRequests(requests)

          // Load leave balances only for employees (agents, managers, and other role users), not for organizations
          // Organizations manage leaves but don't have their own leave balances
          if (profile.role === 'agent' || profile.role === 'manager' || profile.role === 'other') {
            const balanceService = new LeaveBalanceService(profile)
            let balanceResponse = await balanceService.calculateLeaveBalance(profile.id, currentYear)

            // If no balances found, auto-initialize them based on active leave types
            if (balanceResponse.success && balanceResponse.data) {
              if (balanceResponse.data.length === 0 && organizationId) {
                // No balances exist, initialize them now
                const initResponse = await balanceService.initializeLeaveBalanceForEmployee(
                  profile.id,
                  organizationId,
                  currentYear
                )

                if (initResponse.success) {
                  // Reload balances after initialization
                  balanceResponse = await balanceService.calculateLeaveBalance(profile.id, currentYear)
                  if (balanceResponse.success && balanceResponse.data) {
                    setLeaveBalances(balanceResponse.data)
                  } else {
                    setLeaveBalances([])
                  }
                } else {
                  // Initialization failed, but don't block - maybe no leave types exist yet
                  console.warn('Failed to initialize leave balances:', initResponse.message)
                  setLeaveBalances([])
                }
              } else {
                // Balances exist, check if we need to add balances for new leave types
                const activeLeaveTypes = types.filter((lt) => lt.is_active)
                const balanceTypeIds = new Set(balanceResponse.data.map((b) => b.leave_type_id))
                const missingTypes = activeLeaveTypes.filter((lt) => !balanceTypeIds.has(lt.id))

                // If there are new leave types without balances, initialize them
                if (missingTypes.length > 0 && organizationId) {
                  // Create balances for missing leave types
                  for (const leaveType of missingTypes) {
                    const { data: existing } = await supabase
                      .from('leave_balances')
                      .select('id')
                      .eq('user_id', profile.id)
                      .eq('leave_type_id', leaveType.id)
                      .eq('year', currentYear)
                      .single()

                    if (!existing) {
                      await supabase.from('leave_balances').insert({
                        user_id: profile.id,
                        leave_type_id: leaveType.id,
                        year: currentYear,
                        allocated_days: leaveType.max_days_per_year || 0,
                        used_days: 0,
                        carried_forward_days: 0
                      })
                    }
                  }

                  // Reload balances after adding missing ones
                  balanceResponse = await balanceService.calculateLeaveBalance(profile.id, currentYear)
                  if (balanceResponse.success && balanceResponse.data) {
                    setLeaveBalances(balanceResponse.data)
                  }
                } else {
                  setLeaveBalances(balanceResponse.data)
                }
              }
            } else {
              // Calculation failed, try initialization
              if (organizationId) {
                const initResponse = await balanceService.initializeLeaveBalanceForEmployee(
                  profile.id,
                  organizationId,
                  currentYear
                )

                if (initResponse.success) {
                  balanceResponse = await balanceService.calculateLeaveBalance(profile.id, currentYear)
                  if (balanceResponse.success && balanceResponse.data) {
                    setLeaveBalances(balanceResponse.data)
                  } else {
                    setLeaveBalances([])
                  }
                } else {
                  setLeaveBalances([])
                }
              } else {
                setLeaveBalances([])
              }
            }
          } else {
            // Organizations don't have leave balances
            setLeaveBalances([])
          }
        }
      } catch (error) {
        console.error('Error loading leave data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [currentYear, profile, filteredTeamMemberId, refreshKey])

  const handleRequestLeave = async () => {
    if (!profile) return

    // Validation for Sick Leave
    const selectedLeaveType = leaveTypes.find(t => t.id === requestForm.leave_type_id)
    if (selectedLeaveType?.name.toLowerCase() === 'sick leave') {
      if (!requestForm.reason.trim()) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Reason is required for Sick Leave',
          icon: 'error'
        })
        return
      }
      const today = new Date().toISOString().split('T')[0]
      if (requestForm.start_date > today || requestForm.end_date > today) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Future dates are not allowed for Sick Leave',
          icon: 'error'
        })
        return
      }
    } else if (selectedLeaveType) {
      // For other leave types, validation for past dates
      const today = new Date().toISOString().split('T')[0]
      if (requestForm.start_date < today || requestForm.end_date < today) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Past dates are not allowed for this leave type',
          icon: 'error'
        })
        return
      }
    }

    try {
      const leaveService = new LeaveService(profile)
      await leaveService.requestLeave(profile.id, requestForm)
      setShowRequestForm(false)
      setRequestForm({ leave_type_id: '', start_date: '', end_date: '', reason: '' })

      // Show success message and refresh data
      await Swal.fire({
        title: 'Success',
        text: 'Leave request submitted successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
      setRefreshKey(prev => prev + 1)
    } catch (error) {
      console.error('Error requesting leave:', error)
      alert(error instanceof Error ? error.message : 'Failed to request leave')
    }
  }

  const handleApproveLeave = async (requestId: string) => {
    if (!profile || (profile.role !== 'organization' && profile.role !== 'manager')) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'Only organization and manager accounts can approve leave requests.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }
    try {
      const leaveService = new LeaveService(profile)
      await leaveService.approveLeaveRequest(requestId, profile.id)
      // Show success message and refresh data
      await Swal.fire({
        title: 'Success',
        text: 'Leave request approved successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
      setRefreshKey(prev => prev + 1)
    } catch (error) {
      console.error('Error approving leave:', error)
      alert('Failed to approve leave')
    }
  }

  const handleRejectLeave = async (requestId: string) => {
    if (!profile || (profile.role !== 'organization' && profile.role !== 'manager')) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'Only organization and manager accounts can reject leave requests.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }
    const reason = prompt('Enter rejection reason:')
    if (!reason) return
    try {
      const leaveService = new LeaveService(profile)
      await leaveService.rejectLeaveRequest(requestId, profile.id, reason)
      // Show success message and refresh data
      await Swal.fire({
        title: 'Success',
        text: 'Leave request rejected successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
      setRefreshKey(prev => prev + 1)
    } catch (error) {
      console.error('Error rejecting leave:', error)
      alert('Failed to reject leave')
    }
  }

  if (loading) {
    return <Loader />
  }

  const totalAvailableDays = displayBalances.reduce((sum, balance) => {
    return sum + getLeaveBalanceMetrics(balance).available
  }, 0)

  const totalUsedDays = displayBalances.reduce((sum, balance) => {
    return sum + getLeaveBalanceMetrics(balance).used
  }, 0)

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
            <p className="text-neutral-600 text-lg">
              {filteredTeamMemberId
                ? 'Viewing team member leaves'
                : 'Manage leave requests and balances'}
            </p>
            {filteredTeamMemberId && (
              <button
                onClick={() => {
                  setFilteredTeamMemberId(null)
                  setSearchParams({})
                }}
                className="mt-2 text-sm text-primary hover:text-primary/80 flex items-center"
              >
                <i className="fas fa-times-circle mr-1" />
                Clear filter
              </button>
            )}
          </div>
        </div>
        {(profile?.role === 'agent' || profile?.role === 'manager') && (
          <button
            onClick={() => setShowRequestForm(true)}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer"
          >
            <i className="fas fa-plus mr-2"></i>
            Request Leave
          </button>
        )}
      </div>

      {/* Summary Cards for Managers and Agents */}
      {(profile?.role === 'agent' || profile?.role === 'manager') && (
        <>
          {/* Main Summary Stats */}
          <div className="mb-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Pending Leave Requests */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border cursor-pointer hover:shadow-xl transition-shadow" onClick={() => setActiveTab('requests')}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-neutral-600 mb-1">Pending Requests</p>
                  <p className="text-3xl font-bold text-warning">
                    {leaveRequests.filter((r) => r.status === 'pending').length}
                  </p>
                </div>
                <div className="w-12 h-12 bg-warning/10 rounded-xl flex items-center justify-center">
                  <i className="fas fa-clock text-warning text-xl"></i>
                </div>
              </div>
              <p className="text-xs text-neutral-500 mt-2">
                {profile?.role === 'agent' ? 'Your pending requests' : 'Team pending requests'}
              </p>
            </div>

            {/* Total Available Leave Days */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border cursor-pointer hover:shadow-xl transition-shadow" onClick={() => setActiveTab('balance')}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-neutral-600 mb-1">Available Days</p>
                  <p className="text-3xl font-bold text-success">{totalAvailableDays}</p>
                </div>
                <div className="w-12 h-12 bg-success/10 rounded-xl flex items-center justify-center">
                  <i className="fas fa-calendar-check text-success text-xl"></i>
                </div>
              </div>
              <p className="text-xs text-neutral-500 mt-2">Total across all leave types</p>
            </div>

            {/* Approved Leaves */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-neutral-600 mb-1">Approved</p>
                  <p className="text-3xl font-bold text-success">
                    {leaveRequests.filter((r) => r.status === 'approved').length}
                  </p>
                </div>
                <div className="w-12 h-12 bg-success/10 rounded-xl flex items-center justify-center">
                  <i className="fas fa-check-circle text-success text-xl"></i>
                </div>
              </div>
              <p className="text-xs text-neutral-500 mt-2">
                {profile?.role === 'agent' ? 'Your approved leaves' : 'Team approved leaves'}
              </p>
            </div>

            {/* Used Leave Days */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-neutral-600 mb-1">Used Days</p>
                  <p className="text-3xl font-bold text-info">
                    {totalUsedDays}
                  </p>
                </div>
                <div className="w-12 h-12 bg-info/10 rounded-xl flex items-center justify-center">
                  <i className="fas fa-calendar-times text-info text-xl"></i>
                </div>
              </div>
              <p className="text-xs text-neutral-500 mt-2">Total days used this year</p>
            </div>
          </div>

          {/* Leave Balance by Type Cards */}
          {displayBalances.length > 0 && (
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
                <i className="fas fa-chart-pie mr-2 text-neutral-600"></i>
                Quick Balance Overview
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayBalances.map((balance) => {
                  const metrics = getLeaveBalanceMetrics(balance)

                  return (
                    <div
                      key={balance.id}
                      className="bg-background-secondary p-4 rounded-lg shadow-lg border cursor-pointer hover:shadow-xl transition-shadow"
                      onClick={() => setActiveTab('balance')}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="font-semibold text-neutral-900">
                          {balance.leave_type?.name || 'Leave'}
                        </h3>
                        <span className="text-2xl font-bold text-primary">
                          {metrics.available}
                        </span>
                      </div>
                      <div className="text-xs text-neutral-600 mb-2">
                        <div className="flex justify-between">
                          <span>Available:</span>
                          <span className="font-medium text-success">{metrics.available} days</span>
                        </div>
                      </div>
                      <div className="w-full bg-neutral-200 rounded-full h-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-all ${metrics.utilizationPercent >= 90
                            ? 'bg-error'
                            : metrics.utilizationPercent >= 70
                              ? 'bg-warning'
                              : 'bg-success'
                            }`}
                          style={{ width: `${Math.min(metrics.utilizationPercent, 100)}%` }}
                        ></div>
                      </div>
                      <div className="flex justify-between text-xs text-neutral-500 mt-1">
                        <span>Used: {metrics.used}/{metrics.allocated}</span>
                        <span>{metrics.utilizationPercent.toFixed(0)}%</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Tabs */}
      <div className="mb-6 border-b border-neutral-200">
        <div className="flex space-x-1">
          {[
            { id: 'requests', label: 'Leave Requests', icon: 'fas fa-list' },
            // Only show Leave Balance tab for employees (agents and managers), not for organizations
            ...(profile?.role === 'agent' || profile?.role === 'manager' ? [{ id: 'balance', label: 'Leave Balance', icon: 'fas fa-chart-pie' }] : []),
            { id: 'calendar', label: 'Calendar', icon: 'fas fa-calendar' },
            ...(profile?.role === 'administrator' || profile?.role === 'organization' ? [{ id: 'types', label: 'Leave Types', icon: 'fas fa-cog' }] : [])
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${activeTab === tab.id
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
            canApprove={profile?.role === 'organization' || profile?.role === 'manager'}
          />
        )}
        {activeTab === 'balance' && (profile?.role === 'agent' || profile?.role === 'manager') && (
          <LeaveBalanceTab balances={displayBalances} year={currentYear} />
        )}
        {activeTab === 'calendar' && <LeaveCalendarTab />}
        {activeTab === 'types' && (
          <LeaveTypesTab
            types={leaveTypes}
            profile={profile}
            onReload={async () => {
              if (!profile) return
              const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id
              if (organizationId) {
                const includeInactive = profile.role === 'organization' || profile.role === 'administrator'
                if (includeInactive) {
                  const policyService = new LeavePolicyService(profile)
                  const response = await policyService.getLeaveTypesByOrg(organizationId, true)
                  if (response.success && response.data) {
                    setLeaveTypes(response.data)
                  }
                } else {
                  const leaveService = new LeaveService(profile)
                  const types = await leaveService.getLeaveTypes(organizationId)
                  setLeaveTypes(types)
                }
              }
            }}
          />
        )}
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
                  max={leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' ? new Date().toISOString().split('T')[0] : undefined}
                  min={leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() !== 'sick leave' ? new Date().toISOString().split('T')[0] : undefined}
                  onChange={(e) => setRequestForm({ ...requestForm, start_date: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">End Date</label>
                <input
                  type="date"
                  value={requestForm.end_date}
                  max={leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' ? new Date().toISOString().split('T')[0] : undefined}
                  min={leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() !== 'sick leave' ? new Date().toISOString().split('T')[0] : undefined}
                  onChange={(e) => setRequestForm({ ...requestForm, end_date: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Reason
                  {leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' && <span className="text-red-500 ml-1">*</span>}
                </label>
                <textarea
                  value={requestForm.reason}
                  maxLength={40}
                  placeholder="Enter reason"                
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
                  disabled={
                    !requestForm.leave_type_id ||
                    !requestForm.start_date ||
                    !requestForm.end_date ||
                    (leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' &&
                      (!requestForm.reason.trim() ||
                        requestForm.start_date > new Date().toISOString().split('T')[0] ||
                        requestForm.end_date > new Date().toISOString().split('T')[0])) ||
                    (leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() !== 'sick leave' &&
                      (requestForm.start_date < new Date().toISOString().split('T')[0] ||
                        requestForm.end_date < new Date().toISOString().split('T')[0]))
                  }
                  className={`px-4 py-2 rounded-lg text-white ${!requestForm.leave_type_id ||
                    !requestForm.start_date ||
                    !requestForm.end_date ||
                    (leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' &&
                      (!requestForm.reason.trim() ||
                        requestForm.start_date > new Date().toISOString().split('T')[0] ||
                        requestForm.end_date > new Date().toISOString().split('T')[0])) ||
                    (leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() !== 'sick leave' &&
                      (requestForm.start_date < new Date().toISOString().split('T')[0] ||
                        requestForm.end_date < new Date().toISOString().split('T')[0]))
                    ? 'bg-neutral-400 cursor-not-allowed'
                    : 'bg-primary hover:bg-primary/90'
                    }`}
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
                  <span className={`px-2 py-1 rounded text-sm ${request.status === 'approved' ? 'bg-success/10 text-success' :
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

function LeaveBalanceTab({ balances, year }: { balances: LeaveBalance[]; year: number }) {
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
            Your leave balances will appear here once they are initialized. Please contact your HR administrator if you need leave balances set up.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {balances.map((balance) => {
            const metrics = getLeaveBalanceMetrics(balance)
            const availableDays = metrics.available
            const utilizationPercent = metrics.utilizationPercent

            return (
              <div key={balance.id} className="border border-neutral-200 rounded-lg p-4 bg-white">
                <div className="flex items-start justify-between mb-3">
                  <h3 className="text-lg font-semibold text-neutral-900">
                    {balance.leave_type?.name || 'Leave'}
                  </h3>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-primary">{availableDays}</div>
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

function LeaveCalendarTab() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Leave Calendar</h2>
      <p className="text-neutral-600">Calendar view coming soon...</p>
    </div>
  )
}

function LeaveTypesTab({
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
    carry_forward_allowed: false,
    requires_approval: true
  })
  const [maxDaysError, setMaxDaysError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const MAX_DAYS_LIMIT = 365
  const MAX_NAME_LENGTH = 50
  const isOrgAdmin = profile?.role === 'organization' || profile?.role === 'administrator'

  const hasFormChanges = editingType
    ? formData.name.trim() !== editingType.name.trim() ||
    (typeof formData.max_days_per_year === 'number'
      ? formData.max_days_per_year
      : 0) !== (editingType.max_days_per_year ?? 0) ||
    formData.carry_forward_allowed !== editingType.carry_forward_allowed ||
    formData.requires_approval !== editingType.requires_approval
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

    try {
      const organizationId = profile.organization_id || profile.id
      const policyService = new LeavePolicyService(profile)

      // Convert to number for submission
      const submitData = {
        ...formData,
        max_days_per_year: maxDays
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
        setShowCreateForm(false)
        setEditingType(null)
        setFormData({
          name: '',
          max_days_per_year: '',
          carry_forward_allowed: false,
          requires_approval: true
        })
        setMaxDaysError(null)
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

  const handleEdit = (leaveType: LeaveType) => {
    setEditingType(leaveType)
    setFormData({
      name: leaveType.name,
      max_days_per_year: leaveType.max_days_per_year as number,
      carry_forward_allowed: leaveType.carry_forward_allowed,
      requires_approval: leaveType.requires_approval
    })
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
              setFormData({
                name: '',
                max_days_per_year: '',
                carry_forward_allowed: false,
                requires_approval: true
              })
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
              className={`border rounded-lg p-4 ${type.is_active ? 'border-neutral-200 bg-white' : 'border-neutral-300 bg-neutral-50'
                }`}
            >
              <div className="flex items-start justify-between mb-3">
                <h3
                  className="text-lg font-semibold text-neutral-900 truncate max-w-xs"
                  title={type.name}
                >
                  {type.name}
                </h3>
                <span
                  className={`px-2 py-1 rounded text-xs font-medium ${type.is_active
                    ? 'bg-success/10 text-success'
                    : 'bg-neutral-200 text-neutral-600'
                    }`}
                >
                  {type.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="space-y-2 text-sm text-neutral-600 mb-4">
                <div className="flex justify-between">
                  <span>Max Days/Year:</span>
                  <span className="font-medium text-neutral-900">{type.max_days_per_year}</span>
                </div>
                {type.carry_forward_allowed && (
                  <div className="flex items-center text-success">
                    <i className="fas fa-check-circle mr-2"></i>
                    <span>Carry forward allowed</span>
                  </div>
                )}
                {type.requires_approval && (
                  <div className="flex items-center text-info">
                    <i className="fas fa-check-circle mr-2"></i>
                    <span>Requires approval</span>
                  </div>
                )}
              </div>

              {isOrgAdmin && (
                <div className="flex gap-2">
                  <button
                    onClick={() => handleEdit(type)}
                    className="flex-1 px-3 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors cursor-pointer text-sm font-medium"
                  >
                    <i className="fas fa-edit mr-1"></i>
                    Edit
                  </button>
                  {type.is_active ? (
                    <button
                      onClick={() => void handleDeactivate(type.id)}
                      className="flex-1 px-3 py-2 bg-error/10 text-error rounded-lg hover:bg-error/20 transition-colors cursor-pointer text-sm font-medium"
                    >
                      <i className="fas fa-ban mr-1"></i>
                      Deactivate
                    </button>
                  ) : (
                    <button
                      onClick={() => void handleActivate(type.id)}
                      className="flex-1 px-3 py-2 bg-success/10 text-success rounded-lg hover:bg-success/20 transition-colors cursor-pointer text-sm font-medium"
                    >
                      <i className="fas fa-check mr-1"></i>
                      Activate
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Form Modal */}
      {showCreateForm && isOrgAdmin && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-neutral-900">
                {editingType ? 'Edit Leave Type' : 'Create Leave Type'}
              </h2>
              <button
                onClick={() => {
                  setShowCreateForm(false)
                  setEditingType(null)
                  setFormData({
                    name: '',
                    max_days_per_year: '',
                    carry_forward_allowed: false,
                    requires_approval: true
                  })
                  setMaxDaysError(null)
                  setNameError(null)
                }}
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

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="carry_forward"
                  checked={formData.carry_forward_allowed}
                  onChange={(e) => setFormData({ ...formData, carry_forward_allowed: e.target.checked })}
                  className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                />
                <label htmlFor="carry_forward" className="ml-2 text-sm text-neutral-700">
                  Allow carry forward to next year
                </label>
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="requires_approval"
                  checked={formData.requires_approval}
                  onChange={(e) => setFormData({ ...formData, requires_approval: e.target.checked })}
                  className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                />
                <label htmlFor="requires_approval" className="ml-2 text-sm text-neutral-700">
                  Requires approval
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false)
                    setEditingType(null)
                    setFormData({
                      name: '',
                      max_days_per_year: '',
                      carry_forward_allowed: false,
                      requires_approval: true
                    })
                    setMaxDaysError(null)
                    setNameError(null)
                  }}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    !formData.name.trim() ||
                    formData.max_days_per_year === '' ||
                    typeof formData.max_days_per_year !== 'number' ||
                    formData.max_days_per_year <= 0 ||
                    !!nameError ||
                    !!maxDaysError ||
                    (editingType !== null && !hasFormChanges)
                  }
                  className={`px-4 py-2 rounded-lg transition-colors ${!formData.name.trim() ||
                    formData.max_days_per_year === '' ||
                    typeof formData.max_days_per_year !== 'number' ||
                    formData.max_days_per_year <= 0 ||
                    !!nameError ||
                    !!maxDaysError ||
                    (editingType !== null && !hasFormChanges)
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

