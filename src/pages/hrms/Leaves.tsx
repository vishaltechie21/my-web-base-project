import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { LeaveService } from '../../services/leaveService'
import { EmployeeService } from '../../services/employeeService'
import { LeavePolicyService } from '../../services/leavePolicyService'
import { LeaveBalanceService } from '../../services/leaveBalanceService'
import { HolidayService } from '../../services/holidayService'
import { supabase } from '../../../supabase/lib/supabase'
import type { LeaveRequest, LeaveType, LeaveBalance, LeaveRequestStatus, Holiday, CreateHolidayData } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import Swal from 'sweetalert2'
import { getLeaveBalanceMetrics } from '../../utils/leaveBalanceMetrics'
import Loader from '../../components/Loader'
import { validateInputLength } from '../../utils/inputSanitizers'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../utils/pagination'
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, parseISO, isWithinInterval } from 'date-fns'
import { StatCard } from './dashboard/components/StatCard'

export default function Leaves() {
  const { data: profile } = useProfile()
  const [searchParams, setSearchParams] = useSearchParams()
  const isHr = profile?.role === 'hr'
  const isHrControlMode = isHr && searchParams.get('mode') === 'control'
  const isHrSelfMode = isHr && !isHrControlMode
  const canApproveRequests =
    profile?.role === 'organization' ||
    profile?.role === 'manager' ||
    (profile?.role === 'hr' && isHrControlMode)
  const canManageLeaveTypes =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    (profile?.role === 'hr' && isHrControlMode)
  const canRequestOwnLeave =
    profile?.role === 'agent' ||
    profile?.role === 'manager' ||
    profile?.role === 'other' ||
    (profile?.role === 'hr' && !isHrControlMode)
  const [loading, setLoading] = useState(true)
  const tabFromUrl = searchParams.get('tab') as 'requests' | 'calendar' | 'balance' | 'types' | null;
  const [activeTab, setActiveTab] = useState<'requests' | 'calendar' | 'balance' | 'types'>(tabFromUrl || 'requests');

  // Sub-view inside the combined "All Leaves" tab — controlled by stat cards
  type RequestSubView = 'allLeaves' | 'pendingRequests' | 'approvedRequests' | 'monthLeaves' | 'todayLeaves';
  const subViewFromUrl = searchParams.get('tab');
  const statusFromUrl = searchParams.get('status');
  const getInitialSubView = (): RequestSubView => {
    if (subViewFromUrl === 'monthLeaves') return 'monthLeaves';
    if (subViewFromUrl === 'todayLeaves') return 'todayLeaves';
    if (subViewFromUrl === 'requests' && statusFromUrl === 'pending') return 'pendingRequests';
    if (subViewFromUrl === 'requests' && statusFromUrl === 'approved') return 'approvedRequests';
    return 'allLeaves';
  };
  const [requestSubView, setRequestSubView] = useState<RequestSubView>(getInitialSubView);

  // Remember the last requests sub-view & status filter so switching back to the tab restores them
  const lastRequestSubViewRef = useRef<RequestSubView>(getInitialSubView());
  const lastStatusFilterRef = useRef<string | null>(statusFromUrl);

  // Dynamic tab label based on active sub-view
  const requestsTabLabel = useMemo(() => {
    switch (requestSubView) {
      case 'pendingRequests': return 'Pending Requests';
      case 'approvedRequests': return 'Approved Requests';
      case 'monthLeaves': return 'Leaves This Month';
      case 'todayLeaves': return "Today's Leaves";
      default: return 'All Leaves';
    }
  }, [requestSubView]);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['requests', 'calendar', 'balance', 'types'].includes(tab)) {
      setActiveTab(tab as 'requests' | 'calendar' | 'balance' | 'types');
    }
    // Handle sub-view URLs — map them into the combined tab
    if (tab === 'monthLeaves') {
      setActiveTab('requests');
      setRequestSubView('monthLeaves');
      lastRequestSubViewRef.current = 'monthLeaves';
      lastStatusFilterRef.current = null;
    } else if (tab === 'todayLeaves') {
      setActiveTab('requests');
      setRequestSubView('todayLeaves');
      lastRequestSubViewRef.current = 'todayLeaves';
      lastStatusFilterRef.current = null;
    } else if (tab === 'requests') {
      const status = searchParams.get('status');
      if (status === 'pending') {
        setRequestSubView('pendingRequests');
        lastRequestSubViewRef.current = 'pendingRequests';
        lastStatusFilterRef.current = 'pending';
      } else if (status === 'approved') {
        setRequestSubView('approvedRequests');
        lastRequestSubViewRef.current = 'approvedRequests';
        lastStatusFilterRef.current = 'approved';
      } else {
        // Also sync when user changes status dropdown to 'all' or other values
        lastStatusFilterRef.current = status;
      }
    }
  }, [searchParams]);
  const [filteredTeamMemberId, setFilteredTeamMemberId] = useState<string | null>(null)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>([])
  const initialRequestForm = useMemo(
    () => ({
      leave_type_id: '',
      start_date: '',
      end_date: '',
      reason: '',
      sl_date: '',
      sl_start_time: ''
    }),
    []
  )
  const [showRequestForm, setShowRequestForm] = useState(false)
  const [requestForm, setRequestForm] = useState(initialRequestForm)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [loadingEmployees, setLoadingEmployees] = useState(false)

  const [employeeSearchQuery, setEmployeeSearchQuery] = useState('')
  const [showSearchDropdown, setShowSearchDropdown] = useState(false)
  const searchContainerRef = useRef<HTMLDivElement>(null)

  // Handle click outside search dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowSearchDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  // Sync search input with filtered team member when loaded from URL
  useEffect(() => {
    if (filteredTeamMemberId && employees.length > 0 && employeeSearchQuery === '') {
      const emp = employees.find(e => e.id === filteredTeamMemberId);
      if (emp) {
        setEmployeeSearchQuery(emp.name);
      }
    }
  }, [filteredTeamMemberId, employees, employeeSearchQuery]);

  const [refreshKey, setRefreshKey] = useState(0)

  const currentYear = new Date().getFullYear()

  const displayBalances = useMemo<LeaveBalance[]>(() => {
    if (leaveBalances.length > 0) {
      return leaveBalances
    }

    if (!profile || leaveTypes.length === 0) {
      return []
    }

    // For organization without a selected team member, don't show fallback balances
    if (profile.role === 'organization' && !filteredTeamMemberId) {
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
  }, [leaveBalances, leaveTypes, profile, currentYear, filteredTeamMemberId])

  useEffect(() => {
    // Check for teamMemberId in URL params
    if (isHrSelfMode) {
      setFilteredTeamMemberId(null)
      return
    }

    const teamMemberId = searchParams.get('teamMemberId')
    if (teamMemberId) {
      setFilteredTeamMemberId(teamMemberId)
      // Don't force setActiveTab('requests') here — the tab is already
      // determined by the 'tab' search param and the useEffect above.
      // Forcing it caused every tab switch to snap back to 'requests'
      // whenever teamMemberId was present in the URL.
    }
  }, [searchParams, isHrSelfMode])

  // Fetch employees for filtering (for managers, organizations, and HR)
  useEffect(() => {
    const loadEmployees = async () => {
      if (!profile || (profile.role !== 'manager' && profile.role !== 'organization' && profile.role !== 'hr')) {
        return
      }

      if (profile.role === 'hr' && !isHrControlMode) {
        return
      }

      setLoadingEmployees(true)
      try {
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.organization_id || profile.id

        if (profile.role === 'organization') {
          // Organization sees all employees
          const orgEmployees = await employeeService.getEmployeesByOrganization(organizationId, {
            roles: ['manager', 'agent', 'hr', 'other']
          })
          setEmployees(orgEmployees)
        } else if (profile.role === 'manager') {
          // Manager sees their team members (parent_id or reporting_manager_id)
          const { data: teamData } = await supabase
            .from('users')
            .select('*')
            .or(`parent_id.eq.${profile.id},reporting_manager_id.eq.${profile.id}`)
            .order('name')

          if (teamData) {
            setEmployees([profile, ...(teamData as CrmUserProfile[])])
          } else {
            setEmployees([profile])
          }
        } else if (profile.role === 'hr') {
          // HR sees their assigned employees
          const { data: hrTeam } = await supabase
            .from('users')
            .select('*')
            .eq('hr_manager_id', profile.id)
            .order('name')

          if (hrTeam) {
            setEmployees([profile, ...(hrTeam as CrmUserProfile[])])
          } else {
            setEmployees([profile])
          }
        }
      } catch (error) {
        console.error('Error loading employees for leave management:', error)
      } finally {
        setLoadingEmployees(false)
      }
    }

    void loadEmployees()
  }, [profile, isHrControlMode])

  useEffect(() => {
    if (!profile) return

    // If organization user has balance tab selected, switch to requests tab
    // Commented out to allow organization to view balance tab
    // if (profile.role === 'organization' && activeTab === 'balance') {
    //   setActiveTab('requests')
    // }

    const loadData = async () => {
      setLoading(true)
      try {
        const leaveService = new LeaveService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          // Load all types (including inactive) for organization admins, only active for others
          const includeInactive =
            profile.role === 'organization' ||
            profile.role === 'administrator' ||
            (profile.role === 'hr' && isHrControlMode)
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
            hrManagerId?: string
          } = {}

          // If filtering by specific team member, use userId filter
          if (filteredTeamMemberId && (profile.role === 'manager' || (profile.role === 'hr' && isHrControlMode) || profile.role === 'organization')) {
            requestFilters.userId = filteredTeamMemberId
          } else if (profile.role === 'agent' || profile.role === 'other') {
            requestFilters.userId = profile.id
          } else if (profile.role === 'manager') {
            requestFilters.managerId = profile.id
          } else if (profile.role === 'hr') {
            if (isHrControlMode) {
              requestFilters.hrManagerId = profile.id
            } else {
              requestFilters.userId = profile.id
            }
          } else if (organizationId) {
            requestFilters.organizationId = organizationId
          }

          const requests = await leaveService.getLeaveRequests(requestFilters)
          setLeaveRequests(requests)

          // Load leave balances
          // For organizations without a filtered team member, we skip to avoid creating balances for the org account
          const isOrganizationOwnBalance = profile.role === 'organization' && !filteredTeamMemberId;

          if (!isOrganizationOwnBalance) {
            const balanceService = new LeaveBalanceService(profile)
            const targetUserId = filteredTeamMemberId ?? profile.id
            let balanceResponse = await balanceService.calculateLeaveBalance(targetUserId, currentYear)

            // If no balances found, auto-initialize them based on active leave types
            if (balanceResponse.success && balanceResponse.data) {
              if (balanceResponse.data.length === 0 && organizationId) {
                // No balances exist, initialize them now
                const initResponse = await balanceService.initializeLeaveBalanceForEmployee(
                  targetUserId,
                  organizationId,
                  currentYear
                )

                if (initResponse.success) {
                  // Reload balances after initialization
                  balanceResponse = await balanceService.calculateLeaveBalance(targetUserId, currentYear)
                  if (balanceResponse.success && balanceResponse.data) {
                    setLeaveBalances(balanceResponse.data)
                  } else {
                    setLeaveBalances([])
                  }
                } else {
                  // Initialization failed, but don't block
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
                      .eq('user_id', targetUserId)
                      .eq('leave_type_id', leaveType.id)
                      .eq('year', currentYear)
                      .maybeSingle()

                    if (!existing) {
                      await supabase.from('leave_balances').insert({
                        user_id: targetUserId,
                        leave_type_id: leaveType.id,
                        year: currentYear,
                        allocated_days: leaveType.max_days_per_year || 0,
                        used_days: 0,
                        carried_forward_days: 0
                      })
                    }
                  }

                  // Reload balances after adding missing ones
                  balanceResponse = await balanceService.calculateLeaveBalance(targetUserId, currentYear)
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
                  targetUserId,
                  organizationId,
                  currentYear
                )

                if (initResponse.success) {
                  balanceResponse = await balanceService.calculateLeaveBalance(targetUserId, currentYear)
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
  }, [currentYear, profile, filteredTeamMemberId, refreshKey, isHrControlMode])

  const resetRequestForm = () => {
    setRequestForm(initialRequestForm)
  }

  const isRequestFormDirty = useMemo(() => {
    return (
      requestForm.leave_type_id !== initialRequestForm.leave_type_id ||
      requestForm.start_date !== initialRequestForm.start_date ||
      requestForm.end_date !== initialRequestForm.end_date ||
      requestForm.reason.trim() !== initialRequestForm.reason.trim() ||
      requestForm.sl_date !== initialRequestForm.sl_date ||
      requestForm.sl_start_time !== initialRequestForm.sl_start_time
    )
  }, [requestForm, initialRequestForm])

  const handleRequestLeave = async () => {
    if (!profile) return

    const selectedLeaveType = leaveTypes.find(t => t.id === requestForm.leave_type_id)

    // SHORT LEAVE specific validation
    if (selectedLeaveType?.is_short_leave) {
      if (!requestForm.sl_date) {
        await Swal.fire({ title: 'Validation Error', text: 'Leave date is required for Short Leave', icon: 'error' })
        return
      }
      if (!requestForm.sl_start_time) {
        await Swal.fire({ title: 'Validation Error', text: 'Start time is required for Short Leave', icon: 'error' })
        return
      }
      if (!requestForm.reason.trim()) {
        await Swal.fire({ title: 'Validation Error', text: 'Reason is required for Short Leave', icon: 'error' })
        return
      }
    } else {
      // Regular leave validation
      // Validate end date is not before start date
      if (requestForm.start_date && requestForm.end_date && requestForm.end_date < requestForm.start_date) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'End date must be the same as or after the start date',
          icon: 'error'
        })
        return
      }

      // Validation for Sick Leave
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
    }

    try {
      const leaveService = new LeaveService(profile)
      await leaveService.requestLeave(profile.id, requestForm)
      setShowRequestForm(false)
      setRequestForm({ leave_type_id: '', start_date: '', end_date: '', reason: '', sl_date: '', sl_start_time: '' })

      // Show success message and refresh data
      await Swal.fire({
        title: 'Success',
        text: 'Leave request submitted successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
      setRefreshKey(prev => prev + 1)
      resetRequestForm()
    } catch (error) {
      console.error('Error requesting leave:', error)
      await Swal.fire({
        title: 'Leave Request Failed',
        text: error instanceof Error ? error.message : 'Failed to request leave',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleCloseRequestForm = async () => {
    if (!isRequestFormDirty) {
      setShowRequestForm(false)
      resetRequestForm()
      return
    }

    const result = await Swal.fire({
      title: 'Unsaved changes',
      text: 'You have unsaved changes. Do you want to save before closing?',
      icon: 'warning',
      showDenyButton: true,
      confirmButtonText: 'Save changes',
      denyButtonText: 'Discard',
    })

    if (result.isConfirmed) {
      await handleRequestLeave()
    } else if (result.isDenied) {
      resetRequestForm()
      setShowRequestForm(false)
    }
  }

  const handleApproveLeave = async (requestId: string) => {
    if (!profile || (profile.role !== 'organization' && profile.role !== 'manager' && !(profile.role === 'hr' && isHrControlMode))) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'Only organization, manager, and HR (Leave Control) accounts can approve leave requests.',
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
    if (!profile || (profile.role !== 'organization' && profile.role !== 'manager' && !(profile.role === 'hr' && isHrControlMode))) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'Only organization, manager, and HR (Leave Control) accounts can reject leave requests.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }
    const result = await Swal.fire({
      title: 'Confirm Rejection',
      text: 'Are you sure you want to reject this leave request?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Yes, reject it'
    })

    if (!result.isConfirmed) return

    try {
      const leaveService = new LeaveService(profile)
      await leaveService.rejectLeaveRequest(requestId, profile.id, 'Rejected')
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

  const isSelfLeaveView = profile?.role === 'agent' || profile?.role === 'other' || isHrSelfMode

  const monthlyStats = useMemo(() => {
    const stats = Array(12).fill(0).map((_, i) => ({
      month: format(new Date(currentYear, i, 1), 'MMMM'),
      shortMonth: format(new Date(currentYear, i, 1), 'MMM'),
      days: 0,
      requests: 0
    }))

    leaveRequests
      .filter((r) => (r.status || '').toLowerCase() === 'approved')
      .forEach((request) => {
        if (request.is_short_leave && request.sl_date) {
          const date = parseISO(request.sl_date)
          if (date.getFullYear() === currentYear) {
            stats[date.getMonth()].days += 0.5
            stats[date.getMonth()].requests += 1
          }
        } else if (request.start_date && request.end_date) {
          const start = parseISO(request.start_date)
          const end = parseISO(request.end_date)

          eachDayOfInterval({ start, end }).forEach(day => {
            if (day.getFullYear() === currentYear) {
              stats[day.getMonth()].days += 1
            }
          })
          stats[start.getMonth()].requests += 1
        }
      })
    return stats
  }, [leaveRequests, currentYear])

  const currentMonthLeaves = useMemo(() => {
    const currentMonthIndex = new Date().getMonth()
    return monthlyStats[currentMonthIndex].days
  }, [monthlyStats])

  const todayStr = new Date().toISOString().split('T')[0]
  const totalEmployeesOnLeaveToday = useMemo(() => {
    const onLeaveRequests = leaveRequests.filter(request => {
      if ((request.status || '').toLowerCase() !== 'approved') return false

      if (request.is_short_leave) {
        return request.sl_date === todayStr
      } else {
        return request.start_date && request.end_date &&
          todayStr >= request.start_date && todayStr <= request.end_date
      }
    })
    const uniqueUsersOnLeave = new Set(onLeaveRequests.map(r => r.user_id))
    return uniqueUsersOnLeave.size
  }, [leaveRequests, todayStr])

  if (loading) {
    return <Loader />
  }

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
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">
              {isSelfLeaveView || (profile?.role === 'manager' && !filteredTeamMemberId) ? "My Leaves" : "Leave Management"}
            </h1>
            <p className="text-neutral-600 text-lg">
              {filteredTeamMemberId
                ? 'Viewing team member leaves'
                : isHrSelfMode
                  ? 'Check your leave balance and apply leave'
                  : 'Manage leave requests and balances'}
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-4">
          {(profile?.role === 'organization' || isHrControlMode) && (
            <div className="flex items-center space-x-2">
              <div className="relative" ref={searchContainerRef}>
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <i className="fas fa-search text-neutral-400"></i>
                </div>
                <input
                  type="text"
                  placeholder="Search employee..."
                  value={employeeSearchQuery}
                  onChange={(e) => {
                    setEmployeeSearchQuery(e.target.value)
                    if (e.target.value === '') {
                      setFilteredTeamMemberId(null)
                      setSearchParams(prev => {
                        const next = new URLSearchParams(prev)
                        next.delete('teamMemberId')
                        return next
                      })
                    } else {
                      setShowSearchDropdown(true)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && employeeSearchQuery.trim() !== '') {
                      const matchedEmp = employees.find(emp => emp.id !== profile?.id && emp.name.toLowerCase().includes(employeeSearchQuery.toLowerCase()))
                      if (matchedEmp) {
                        setFilteredTeamMemberId(matchedEmp.id)
                        setSearchParams(prev => {
                          const next = new URLSearchParams(prev)
                          next.set('teamMemberId', matchedEmp.id)
                          return next
                        })
                        setEmployeeSearchQuery(matchedEmp.name)
                        setShowSearchDropdown(false)
                      }
                    }
                  }}
                  onFocus={() => {
                    if (employeeSearchQuery.length > 0) setShowSearchDropdown(true)
                  }}
                  className="pl-10 pr-4 py-2 border border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm w-[250px] lg:w-[300px]"
                />
                {showSearchDropdown && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-neutral-200 rounded-lg shadow-lg max-h-80 overflow-y-auto">
                    {employees.filter(emp => emp.id !== profile?.id && emp.name.toLowerCase().includes(employeeSearchQuery.toLowerCase())).length > 0 ? (
                      employees.filter(emp => emp.id !== profile?.id && emp.name.toLowerCase().includes(employeeSearchQuery.toLowerCase())).map(emp => (
                        <div
                          key={emp.id}
                          className="px-4 py-2 hover:bg-neutral-100 cursor-pointer text-sm"
                          onClick={() => {
                            setFilteredTeamMemberId(emp.id)
                            setSearchParams(prev => {
                              const next = new URLSearchParams(prev)
                              next.set('teamMemberId', emp.id)
                              return next
                            })
                            setEmployeeSearchQuery(emp.name)
                            setShowSearchDropdown(false)
                          }}
                        >
                          <div className="font-medium text-neutral-800">{emp.name}</div>
                          <div className="text-xs text-neutral-500 capitalize">{emp.role}</div>
                        </div>
                      ))
                    ) : (
                      <div className="px-4 py-3 text-sm text-neutral-500 text-center">No employees found</div>
                    )}
                  </div>
                )}
              </div>
              <button
                onClick={() => {
                  if (employeeSearchQuery.trim() !== '') {
                    const matchedEmp = employees.find(emp => emp.id !== profile?.id && emp.name.toLowerCase().includes(employeeSearchQuery.toLowerCase()))
                    if (matchedEmp) {
                      setFilteredTeamMemberId(matchedEmp.id)
                      setSearchParams(prev => {
                        const next = new URLSearchParams(prev)
                        next.set('teamMemberId', matchedEmp.id)
                        return next
                      })
                      setEmployeeSearchQuery(matchedEmp.name)
                      setShowSearchDropdown(false)
                    }
                  }
                }}
                className="px-4 py-2 bg-primary border border-neutral-300 text-white rounded-lg focus:outline-none hover:bg-primary/40 transition-colors cursor-pointer flex-shrink-0 text-sm font-medium shadow-sm"
                title="Search Employee"
              >
                Search
              </button>
              {(filteredTeamMemberId || employeeSearchQuery !== '') && (
                <button
                  onClick={() => {
                    setFilteredTeamMemberId(null)
                    setSearchParams(prev => {
                      const next = new URLSearchParams(prev)
                      next.delete('teamMemberId')
                      return next
                    })
                    setEmployeeSearchQuery('')
                    setShowSearchDropdown(false)
                  }}
                  className="px-4 py-2 bg-white border border-neutral-300 text-neutral-700 rounded-lg focus:outline-none hover:bg-neutral-50 hover:text-error transition-colors cursor-pointer flex-shrink-0 text-sm font-medium shadow-sm flex items-center"
                  title="Clear Filter"
                >
                  <i className="fas fa-times-circle mr-1.5" />
                  Clear
                </button>
              )}
            </div>
          )}
          {canRequestOwnLeave && (
            <button
              onClick={() => setShowRequestForm(true)}
              className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer flex-shrink-0"
            >
              <i className="fas fa-plus mr-2"></i>
              Request Leave
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards for all relevant roles */}
      {(profile?.role === 'administrator' || profile?.role === 'agent' || profile?.role === 'manager' || profile?.role === 'hr' || profile?.role === 'other' || profile?.role === 'organization') && (
        <>
          {/* Main Summary Stats */}
          <div className="mb-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Pending Leave Requests */}
            <StatCard
              title="Pending Requests"
              value={leaveRequests.filter((r) => (r.status || '').toLowerCase() === 'pending').length}
              icon="fas fa-clock"
              subtext={isSelfLeaveView ? 'Your pending requests' : 'Team pending requests'}
              variant="warning"
              isActive={activeTab === 'requests' && requestSubView === 'pendingRequests'}
              onClick={() => {
                // Toggle: clicking active card resets to default
                if (activeTab === 'requests' && requestSubView === 'pendingRequests') {
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', 'requests');
                    sp.delete('status');
                    return sp;
                  }, { replace: true });
                  setRequestSubView('allLeaves');
                  lastRequestSubViewRef.current = 'allLeaves';
                  lastStatusFilterRef.current = null;
                } else {
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', 'requests');
                    sp.set('status', 'pending');
                    return sp;
                  }, { replace: true });
                  setActiveTab('requests');
                  setRequestSubView('pendingRequests');
                  lastRequestSubViewRef.current = 'pendingRequests';
                  lastStatusFilterRef.current = 'pending';
                }
              }}
            />

            {/* Leaves This Month */}
            <StatCard
              title="Leaves This Month"
              value={currentMonthLeaves}
              icon="fas fa-calendar-day"
              subtext={`Approved days in ${format(new Date(), 'MMMM')}`}
              variant="primary"
              isActive={activeTab === 'requests' && requestSubView === 'monthLeaves'}
              onClick={() => {
                if (activeTab === 'requests' && requestSubView === 'monthLeaves') {
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', 'requests');
                    sp.delete('status');
                    return sp;
                  }, { replace: true });
                  setRequestSubView('allLeaves');
                  lastRequestSubViewRef.current = 'allLeaves';
                  lastStatusFilterRef.current = null;
                } else {
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', 'monthLeaves');
                    sp.delete('status');
                    return sp;
                  }, { replace: true });
                  setActiveTab('requests');
                  setRequestSubView('monthLeaves');
                  lastRequestSubViewRef.current = 'monthLeaves';
                  lastStatusFilterRef.current = null;
                }
              }}
            />

            {/* Approved Leaves */}
            <StatCard
              title="Approved"
              value={leaveRequests.filter((r) => (r.status || '').toLowerCase() === 'approved').length}
              icon="fas fa-check-circle"
              subtext={isSelfLeaveView ? 'Your approved leaves' : 'Team approved leaves'}
              variant="success"
              isActive={activeTab === 'requests' && requestSubView === 'approvedRequests'}
              onClick={() => {
                if (activeTab === 'requests' && requestSubView === 'approvedRequests') {
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', 'requests');
                    sp.delete('status');
                    return sp;
                  }, { replace: true });
                  setRequestSubView('allLeaves');
                  lastRequestSubViewRef.current = 'allLeaves';
                  lastStatusFilterRef.current = null;
                } else {
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', 'requests');
                    sp.set('status', 'approved');
                    return sp;
                  }, { replace: true });
                  setActiveTab('requests');
                  setRequestSubView('approvedRequests');
                  lastRequestSubViewRef.current = 'approvedRequests';
                  lastStatusFilterRef.current = 'approved';
                }
              }}
            />

            {/* Today's Leave / Used Days */}
            <StatCard
              title={(profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)) ? 'Today\'s Leaves' : 'My Used Days'}
              value={(profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)) ? totalEmployeesOnLeaveToday : totalUsedDays}
              icon="fas fa-calendar-times"
              subtext={(profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)) ? 'Total employees on leave today' : 'Total days used this year'}
              variant="info"
              isActive={activeTab === 'requests' && requestSubView === 'todayLeaves'}
              onClick={() => {
                if (profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)) {
                  if (activeTab === 'requests' && requestSubView === 'todayLeaves') {
                    setSearchParams(prev => {
                      const sp = new URLSearchParams(prev);
                      sp.set('tab', 'requests');
                      sp.delete('status');
                      return sp;
                    }, { replace: true });
                    setRequestSubView('allLeaves');
                    lastRequestSubViewRef.current = 'allLeaves';
                    lastStatusFilterRef.current = null;
                  } else {
                    setSearchParams(prev => {
                      const sp = new URLSearchParams(prev);
                      sp.set('tab', 'todayLeaves');
                      sp.delete('status');
                      return sp;
                    }, { replace: true });
                    setActiveTab('requests');
                    setRequestSubView('todayLeaves');
                    lastRequestSubViewRef.current = 'todayLeaves';
                    lastStatusFilterRef.current = null;
                  }
                } else {
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', 'balance');
                    return sp;
                  }, { replace: true });
                  setActiveTab('balance');
                }
              }}
            />
          </div>
        </>
      )}

      {/* Tabs */}
      <div className="mb-6 border-b border-neutral-200">
        <div className="flex space-x-1">
          {[
            { id: 'requests', label: requestsTabLabel, icon: 'fas fa-list' },
            // Show Leave Balance tab for everyone (including organizations)
            ...(profile?.role === 'agent' || profile?.role === 'manager' || profile?.role === 'hr' || profile?.role === 'other' || profile?.role === 'organization' ? [{ id: 'balance', label: 'Leave Balance', icon: 'fas fa-chart-pie' }] : []),
            { id: 'calendar', label: 'Calendar', icon: 'fas fa-calendar' },
            ...(canManageLeaveTypes ? [{ id: 'types', label: 'Leave Types', icon: 'fas fa-cog' }] : []),
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                if (tab.id === 'requests') {
                  // Restore the last sub-view & status filter the user had
                  const savedSubView = lastRequestSubViewRef.current;
                  const savedStatus = lastStatusFilterRef.current;
                  setRequestSubView(savedSubView);
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    // Map sub-views that use a different tab key in the URL
                    if (savedSubView === 'monthLeaves') {
                      sp.set('tab', 'monthLeaves');
                    } else if (savedSubView === 'todayLeaves') {
                      sp.set('tab', 'todayLeaves');
                    } else {
                      sp.set('tab', 'requests');
                    }
                    if (savedStatus && savedStatus !== 'all') {
                      sp.set('status', savedStatus);
                    } else {
                      sp.delete('status');
                    }
                    return sp;
                  }, { replace: true });
                } else {
                  // Save current requests state before leaving
                  if (activeTab === 'requests') {
                    lastRequestSubViewRef.current = requestSubView;
                    lastStatusFilterRef.current = searchParams.get('status');
                  }
                  setSearchParams(prev => {
                    const sp = new URLSearchParams(prev);
                    sp.set('tab', tab.id);
                    sp.delete('status');
                    return sp;
                  }, { replace: true });
                }
                setActiveTab(tab.id as 'requests' | 'calendar' | 'balance' | 'types');
              }}
              className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors cursor-pointer ${activeTab === tab.id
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
        {activeTab === 'requests' && (requestSubView === 'allLeaves' || requestSubView === 'pendingRequests' || requestSubView === 'approvedRequests') && (
          <LeaveRequestsTab
            requests={leaveRequests}
            onApprove={handleApproveLeave}
            onReject={handleRejectLeave}
            canApprove={canApproveRequests}
            profile={profile}
            title={requestSubView === 'pendingRequests' ? 'Pending Leave Requests' : requestSubView === 'approvedRequests' ? 'Approved Requests' : 'All Leaves'}
          />
        )}
        {activeTab === 'requests' && requestSubView === 'monthLeaves' && (
          <MonthLeavesTab
            leaveRequests={leaveRequests}
            profile={profile}
            globalSelectedEmployee={filteredTeamMemberId}
            globalEmployees={employees}
          />
        )}
        {activeTab === 'requests' && requestSubView === 'todayLeaves' && (
          <TodayLeavesTab
            leaveRequests={leaveRequests}
            leaveTypes={leaveTypes}
            profile={profile}
            onApprove={handleApproveLeave}
            onReject={handleRejectLeave}
            canApprove={canApproveRequests}
            canManageHolidays={profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)}
            globalSelectedEmployee={filteredTeamMemberId}
            onGlobalEmployeeChange={(id) => {
              setFilteredTeamMemberId(id)
              if (id) {
                setSearchParams({ teamMemberId: id })
              } else {
                setSearchParams({})
              }
            }}
            globalEmployees={employees}
            loadingGlobalEmployees={loadingEmployees}
          />
        )}
        {activeTab === 'balance' && (profile?.role === 'agent' || profile?.role === 'manager' || profile?.role === 'hr' || profile?.role === 'other' || profile?.role === 'organization') && (
          <LeaveBalanceTab balances={displayBalances} year={currentYear} />
        )}
        {activeTab === 'calendar' && (
          <LeaveCalendarTab
            leaveRequests={leaveRequests}
            leaveTypes={leaveTypes}
            profile={profile}
            onApprove={handleApproveLeave}
            onReject={handleRejectLeave}
            canApprove={canApproveRequests}
            canManageHolidays={profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)}
            globalSelectedEmployee={filteredTeamMemberId}
            onGlobalEmployeeChange={(id) => {
              setFilteredTeamMemberId(id)
              if (id) {
                setSearchParams({ teamMemberId: id })
              } else {
                setSearchParams({})
              }
            }}
            globalEmployees={employees}
            loadingGlobalEmployees={loadingEmployees}
          />
        )}
        {activeTab === 'types' && (
          <LeaveTypesTab
            types={leaveTypes}
            profile={profile}
            onReload={async () => {
              if (!profile) return
              const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id
              if (organizationId) {
                const includeInactive =
                  profile.role === 'organization' ||
                  profile.role === 'administrator' ||
                  (profile.role === 'hr' && isHrControlMode)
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
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => void handleCloseRequestForm()}
        >
          <div
            className="bg-white rounded-lg p-6 max-w-md w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-neutral-900">Request Leave</h2>
              <button
                onClick={() => void handleCloseRequestForm()}
                className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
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
                {(() => {
                  const selectedType = leaveTypes.find(t => t.id === requestForm.leave_type_id)
                  if (selectedType?.is_short_leave) {
                    return (
                      <div className="mt-2 flex items-start gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
                        <i className="fas fa-clock mt-0.5 flex-shrink-0"></i>
                        <span>
                          <strong>Short Leave</strong>: Up to <strong>{selectedType.max_hours_per_leave} hour(s)</strong> will be deducted from your shift.
                          Max <strong>{selectedType.max_leaves_per_month}</strong> per month.
                        </span>
                      </div>
                    )
                  }
                  if (selectedType?.max_days_per_month && selectedType.max_days_per_month > 0) {
                    return (
                      <div className="mt-2 flex items-start gap-2 p-2.5 bg-info/5 border border-info/20 rounded-lg text-sm text-info">
                        <i className="fas fa-info-circle mt-0.5 flex-shrink-0"></i>
                        <span>
                          This leave type allows a maximum of <strong>{selectedType.max_days_per_month} day(s)</strong> per month.
                        </span>
                      </div>
                    )
                  }
                  return null
                })()}
              </div>

              {/* Conditional: SL date+time vs Regular date range */}
              {(() => {
                const selectedType = leaveTypes.find(t => t.id === requestForm.leave_type_id)
                if (selectedType?.is_short_leave) {
                  return (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                          Leave Date <span className="text-error">*</span>
                        </label>
                        <input
                          type="date"
                          value={requestForm.sl_date}
                          min={new Date().toISOString().split('T')[0]}
                          onChange={(e) => setRequestForm({ ...requestForm, sl_date: e.target.value, start_date: e.target.value, end_date: e.target.value })}
                          className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                          Start Time <span className="text-error">*</span>
                        </label>
                        <input
                          type="time"
                          value={requestForm.sl_start_time}
                          onChange={(e) => setRequestForm({ ...requestForm, sl_start_time: e.target.value })}
                          className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                        <p className="mt-1 text-xs text-neutral-500">
                          <i className="fas fa-info-circle mr-1"></i>
                          Select the time within your shift when the Short Leave should start.
                        </p>
                      </div>
                    </>
                  )
                }
                return (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">Start Date</label>
                      <input
                        type="date"
                        value={requestForm.start_date}
                        max={leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' ? new Date().toISOString().split('T')[0] : undefined}
                        min={leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() !== 'sick leave' ? new Date().toISOString().split('T')[0] : undefined}
                        onChange={(e) => {
                          const newStartDate = e.target.value
                          const updatedEndDate = requestForm.end_date && requestForm.end_date < newStartDate ? newStartDate : requestForm.end_date
                          setRequestForm({ ...requestForm, start_date: newStartDate, end_date: updatedEndDate })
                        }}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">End Date</label>
                      <input
                        type="date"
                        value={requestForm.end_date}
                        max={leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' ? new Date().toISOString().split('T')[0] : undefined}
                        min={requestForm.start_date || (leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() !== 'sick leave' ? new Date().toISOString().split('T')[0] : undefined)}
                        onChange={(e) => setRequestForm({ ...requestForm, end_date: e.target.value })}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      {requestForm.start_date && requestForm.end_date && requestForm.end_date < requestForm.start_date && (
                        <p className="text-error text-sm mt-1">End date must be the same as or after the start date</p>
                      )}
                    </div>
                  </>
                )
              })()}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Reason
                  {(leaveTypes.find(t => t.id === requestForm.leave_type_id)?.name.toLowerCase() === 'sick leave' ||
                    leaveTypes.find(t => t.id === requestForm.leave_type_id)?.is_short_leave) && <span className="text-red-500 ml-1">*</span>}
                </label>
                <textarea
                  value={requestForm.reason}
                  maxLength={100}
                  placeholder="Enter reason"
                  onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={3}
                />
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-neutral-500">
                    Character count: <span className={`font-semibold ${requestForm.reason.length >= 100 ? 'text-error' : 'text-neutral-700'}`}>
                      {requestForm.reason.length}
                    </span> / 100
                  </span>
                  {validateInputLength(requestForm.reason, 'text', 100) && (
                    <span className="text-error text-xs font-medium">
                      {validateInputLength(requestForm.reason, 'text', 100)}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowRequestForm(false)}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRequestLeave}
                  disabled={(() => {
                    const selectedType = leaveTypes.find(t => t.id === requestForm.leave_type_id)
                    if (!requestForm.leave_type_id) return true
                    if (selectedType?.is_short_leave) {
                      return !requestForm.sl_date || !requestForm.sl_start_time || !requestForm.reason.trim()
                    }
                    if (!requestForm.start_date || !requestForm.end_date) return true
                    if (requestForm.end_date < requestForm.start_date) return true
                    const today = new Date().toISOString().split('T')[0]
                    if (selectedType?.name.toLowerCase() === 'sick leave') {
                      return !requestForm.reason.trim() || requestForm.start_date > today || requestForm.end_date > today
                    }
                    return requestForm.start_date < today || requestForm.end_date < today
                  })()}
                  className={`px-4 py-2 rounded-lg text-white ${(() => {
                    const selectedType = leaveTypes.find(t => t.id === requestForm.leave_type_id)
                    if (!requestForm.leave_type_id) return true
                    if (selectedType?.is_short_leave) {
                      return !requestForm.sl_date || !requestForm.sl_start_time || !requestForm.reason.trim()
                    }
                    if (!requestForm.start_date || !requestForm.end_date) return true
                    if (requestForm.end_date < requestForm.start_date) return true
                    const today = new Date().toISOString().split('T')[0]
                    if (selectedType?.name.toLowerCase() === 'sick leave') {
                      return !requestForm.reason.trim() || requestForm.start_date > today || requestForm.end_date > today
                    }
                    return requestForm.start_date < today || requestForm.end_date < today
                  })()
                    ? 'bg-neutral-400 cursor-not-allowed'
                    : 'bg-primary hover:bg-primary/90 cursor-pointer'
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

function LeaveRequestsTab({ requests, onApprove, onReject, canApprove, profile, title = 'All Leaves' }: { requests: LeaveRequest[]; onApprove: (id: string) => void; onReject: (id: string) => void; canApprove: boolean; profile: CrmUserProfile | null | undefined; title?: string }) {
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

function TodayLeavesTab({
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

function LeaveCalendarTab({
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
  canManageHolidays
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
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month')
  const [currentDate, setCurrentDate] = useState(new Date())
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
  }, [leaveRequests, selectedEmployee, statusFilter, leaveTypeFilter, profile])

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
    return holidays.filter(holiday => holiday.date === dateStr)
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

      {/* Statistics */}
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
            <h3 className="text-lg font-semibold text-neutral-900">
              {format(currentDate, 'MMMM yyyy')}
            </h3>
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

              return (
                <div
                  key={index}
                  className={`min-h-[100px] border border-neutral-200 rounded-lg p-2 ${!isCurrentMonth ? 'bg-neutral-50 opacity-50' : 'bg-white'
                    } ${isToday ? 'ring-2 ring-primary' : ''} ${dayHolidays.length > 0 ? 'bg-purple-50/30' : ''
                    }`}
                >
                  <div
                    className={`text-sm font-medium mb-1 ${isToday
                      ? 'text-primary'
                      : isCurrentMonth
                        ? 'text-neutral-900'
                        : 'text-neutral-400'
                      }`}
                  >
                    {format(day, 'd')}
                  </div>
                  <div className="space-y-1">
                    {/* Show holidays first */}
                    {dayHolidays.map((holiday, holidayIndex) => (
                      <div
                        key={`holiday-${holiday.id}-${holidayIndex}`}
                        onClick={() => {
                          setSelectedHoliday(holiday)
                          setShowHolidayModal(true)
                        }}
                        className="text-xs p-1.5 rounded border cursor-pointer hover:opacity-80 transition-opacity truncate bg-purple-100 border-purple-300 text-purple-800"
                        title={`Holiday: ${holiday.name}${holiday.description ? ` - ${holiday.description}` : ''}`}
                      >
                        <div className="font-medium truncate flex items-center">
                          <i className="fas fa-star mr-1 text-[10px]"></i>
                          {holiday.name}
                        </div>
                      </div>
                    ))}

                    {/* Show leave events */}
                    {dayEvents.slice(0, dayHolidays.length > 0 ? 2 : 3).map((event, eventIndex) => {
                      const leave = event.leave
                      return (
                        <div
                          key={`${leave.id}-${eventIndex}`}
                          onClick={() => handleLeaveClick(leave)}
                          className={`text-xs p-1.5 rounded border cursor-pointer hover:opacity-80 transition-opacity truncate ${getStatusColor(leave.status)}`}
                          title={`${leave.user?.name || 'Employee'}: ${leave.leave_type?.name || 'Leave'} (${leave.status})`}
                        >
                          <div className="font-medium truncate">
                            {profile?.role === 'agent' || profile?.role === 'other'
                              ? leave.leave_type?.name || 'Leave'
                              : leave.user?.name || 'Employee'}
                          </div>
                          {event.isStart && (
                            <div className="text-[10px] opacity-75 truncate">
                              {leave.leave_type?.name || 'Leave'}
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {dayEvents.length + dayHolidays.length > (dayHolidays.length > 0 ? 3 : 4) && (
                      <div className="text-xs text-neutral-500 font-medium px-1">
                        +{dayEvents.length + dayHolidays.length - (dayHolidays.length > 0 ? 3 : 4)} more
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
      <div className="mt-6 flex flex-wrap gap-4 items-center">
        <span className="text-sm font-medium text-neutral-700">Legend:</span>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-purple-100 border border-purple-300 rounded"></div>
          <span className="text-sm text-neutral-600">Holiday</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-success-light border border-success rounded"></div>
          <span className="text-sm text-neutral-600">Approved</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-warning-light border border-warning rounded"></div>
          <span className="text-sm text-neutral-600">Pending</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-error-light border border-error rounded"></div>
          <span className="text-sm text-neutral-600">Rejected</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-neutral-100 border border-neutral-400 rounded"></div>
          <span className="text-sm text-neutral-600">Cancelled</span>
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
    </div>
  )
}

// Leave Details Modal Component
function LeaveDetailsModal({
  leave,
  onClose,
  onApprove,
  onReject
}: {
  leave: LeaveRequest
  onClose: () => void
  onApprove?: () => void
  onReject?: () => void
}) {
  const getStatusColor = (status: LeaveRequestStatus) => {
    switch (status) {
      case 'approved':
        return 'bg-success-light text-success'
      case 'pending':
        return 'bg-warning-light text-warning'
      case 'rejected':
        return 'bg-error-light text-error'
      case 'cancelled':
        return 'bg-neutral-100 text-neutral-600'
      default:
        return 'bg-neutral-100 text-neutral-700'
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-neutral-900">Leave Details</h2>
          <button
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Employee</label>
            <p className="text-neutral-900 font-medium">{leave.user?.name || 'Unknown'}</p>
            {leave.user?.email && (
              <p className="text-sm text-neutral-500">{leave.user.email}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Leave Type</label>
            <p className="text-neutral-900">{leave.leave_type?.name || 'Unknown'}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Dates</label>
            <p className="text-neutral-900">
              {leave.is_short_leave && leave.sl_date
                ? `${format(parseISO(leave.sl_date), 'MMM dd, yyyy')}`
                : `${format(parseISO(leave.start_date), 'MMM dd, yyyy')} - ${format(parseISO(leave.end_date), 'MMM dd, yyyy')}`
              }
            </p>
            <p className="text-sm text-neutral-500">
              {leave.is_short_leave ? `${leave.sl_hours} hour(s)` : `${leave.total_days} day(s)`}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Status</label>
            <span className={`px-3 py-1 rounded-md text-sm font-medium inline-block ${getStatusColor(leave.status)}`}>
              {leave.status.charAt(0).toUpperCase() + leave.status.slice(1)}
            </span>
          </div>

          {leave.reason && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">Reason</label>
              <p className="text-neutral-900 whitespace-pre-wrap">{leave.reason}</p>
            </div>
          )}

          {leave.approved_by && leave.approver && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                {leave.status === 'rejected' ? 'Rejected By' : 'Approved By'}
              </label>
              <p className="text-neutral-900">
                {leave.approver.name} <span className="text-neutral-500 capitalize">({leave.approver.role})</span>
              </p>
              {leave.approved_at && (
                <p className="text-sm text-neutral-500">
                  {format(parseISO(leave.approved_at), 'MMM dd, yyyy HH:mm')}
                </p>
              )}
            </div>
          )}

          {leave.rejection_reason && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Rejection Reason
              </label>
              <p className="text-neutral-900">{leave.rejection_reason}</p>
            </div>
          )}

          {onApprove || onReject ? (
            <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              {onReject && (
                <button
                  onClick={onReject}
                  className="px-4 py-2 bg-error text-white rounded-lg hover:bg-error/90 transition-colors cursor-pointer"
                >
                  Reject
                </button>
              )}
              {onApprove && (
                <button
                  onClick={onApprove}
                  className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success/90 transition-colors cursor-pointer"
                >
                  Approve
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// Holiday Details Modal Component
function HolidayDetailsModal({
  holiday,
  onClose,
  onEdit,
  onDelete
}: {
  holiday: Holiday
  onClose: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-neutral-900">Holiday Details</h2>
          <button
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Holiday Name</label>
            <p className="text-neutral-900 font-medium">{holiday.name}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Date</label>
            <p className="text-neutral-900">
              {format(parseISO(holiday.date), 'MMM dd, yyyy')}
            </p>
            <p className="text-sm text-neutral-500">
              {format(parseISO(holiday.date), 'EEEE')}
            </p>
          </div>

          {holiday.description && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">Description</label>
              <p className="text-neutral-900 whitespace-pre-wrap">{holiday.description}</p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">Recurring</label>
            <span className={`px-3 py-1 rounded-md text-sm font-medium inline-block ${holiday.is_recurring
              ? 'bg-success/10 text-success'
              : 'bg-neutral-100 text-neutral-600'
              }`}>
              {holiday.is_recurring ? 'Yes' : 'No'}
            </span>
          </div>

          {holiday.created_by_user && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">Created By</label>
              <p className="text-neutral-900">{holiday.created_by_user.name}</p>
              <p className="text-sm text-neutral-500">
                {format(parseISO(holiday.created_at), 'MMM dd, yyyy')}
              </p>
            </div>
          )}

          {onEdit || onDelete ? (
            <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              {onDelete && (
                <button
                  onClick={onDelete}
                  className="px-4 py-2 bg-error text-white rounded-lg hover:bg-error/90 transition-colors cursor-pointer"
                >
                  Delete
                </button>
              )}
              {onEdit && (
                <button
                  onClick={onEdit}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer"
                >
                  Edit
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// Holiday Form Modal Component
function HolidayFormModal({
  holiday,
  onClose,
  onSave
}: {
  holiday: Holiday | null
  onClose: () => void
  onSave: (data: CreateHolidayData) => Promise<void>
}) {
  const [formData, setFormData] = useState({
    name: holiday?.name || '',
    date: holiday?.date || new Date().toISOString().split('T')[0],
    description: holiday?.description || '',
    is_recurring: holiday?.is_recurring || false
  })
  const [saving, setSaving] = useState(false)
  const [initialFormData, setInitialFormData] = useState({
    name: holiday?.name || '',
    date: holiday?.date || new Date().toISOString().split('T')[0],
    description: holiday?.description || '',
    is_recurring: holiday?.is_recurring || false
  })

  // Update form data when holiday prop changes (for editing)
  useEffect(() => {
    if (holiday) {
      const initial = {
        name: holiday.name,
        date: holiday.date,
        description: holiday.description || '',
        is_recurring: holiday.is_recurring
      }
      setFormData(initial)
      setInitialFormData(initial)
    } else {
      const initial = {
        name: '',
        date: new Date().toISOString().split('T')[0],
        description: '',
        is_recurring: false
      }
      setFormData(initial)
      setInitialFormData(initial)
    }
  }, [holiday])

  // Check if there are unsaved changes
  const hasUnsavedChanges = useMemo(() => {
    return (
      formData.name.trim() !== initialFormData.name.trim() ||
      formData.date !== initialFormData.date ||
      (formData.description || '').trim() !== (initialFormData.description || '').trim() ||
      formData.is_recurring !== initialFormData.is_recurring
    )
  }, [formData, initialFormData])

  // Handle close with unsaved changes check
  const handleClose = async () => {
    if (!hasUnsavedChanges) {
      onClose()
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
      // Save changes
      if (!formData.name.trim() || !formData.date) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Please fill in all required fields before saving',
          icon: 'error'
        })
        return
      }
      setSaving(true)
      try {
        await onSave({
          name: formData.name.trim(),
          date: formData.date,
          description: formData.description.trim() || undefined,
          is_recurring: formData.is_recurring
        })
        onClose()
      } catch (_error) {
        console.error('Error saving holiday:', _error)
      } finally {
        setSaving(false)
      }
    } else if (result.isDenied) {
      // Discard changes
      onClose()
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.date) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please fill in all required fields',
        icon: 'error'
      })
      return
    }

    setSaving(true)
    try {
      await onSave({
        name: formData.name.trim(),
        date: formData.date,
        description: formData.description.trim() || undefined,
        is_recurring: formData.is_recurring
      })
    } catch (_error) {
      console.error('Error saving holiday:', _error)
    } finally {
      setSaving(false)
    }
  }

  return (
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
            {holiday ? 'Edit Holiday' : 'Add Holiday'}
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
              Holiday Name <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="e.g., New Year, Christmas"
              required
              maxLength={100}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Date <span className="text-error">*</span>
            </label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              rows={3}
              placeholder="Optional description..."
              maxLength={500}
            />
          </div>

          <div className="flex items-center">
            <input
              type="checkbox"
              id="is_recurring"
              checked={formData.is_recurring}
              onChange={(e) => setFormData({ ...formData, is_recurring: e.target.checked })}
              className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
            />
            <label htmlFor="is_recurring" className="ml-2 text-sm text-neutral-700">
              Recurring holiday (applies every year)
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !formData.name.trim() || !formData.date}
              className={`px-4 py-2 rounded-lg text-white transition-colors ${saving || !formData.name.trim() || !formData.date
                ? 'bg-neutral-400 cursor-not-allowed'
                : 'bg-primary hover:bg-primary/90 cursor-pointer'
                }`}
            >
              {saving ? 'Saving...' : holiday ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </div>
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

function MonthLeavesTab({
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

