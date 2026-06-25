import { useState, useEffect, useMemo, useRef, type DragEvent } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { LeaveService } from '../../services/leaveService'
import { EmployeeService } from '../../services/employeeService'
import { LeavePolicyService } from '../../services/leavePolicyService'
import { LeaveBalanceService } from '../../services/leaveBalanceService'
import type { LeaveRequest, LeaveType, LeaveBalance } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import Swal from 'sweetalert2'
import { getLeaveBalanceMetrics } from '../../utils/leaveBalanceMetrics'
import Loader from '../../components/Loader'
import { validateInputLength } from '../../utils/inputSanitizers'
import { format, eachDayOfInterval, parseISO } from 'date-fns'
import { StatCard } from './dashboard/components/StatCard'
import { hasTeamVisibility } from '../../utils/teamVisibility'
import { filterHrmsRosterEmployees, isHrmsTeamOnly } from '../../utils/hrmsTeamOnly'
import { hasPermissionSync } from '../../utils/permissions'
import { LeaveRequestsTab, LeaveBalanceTab, TodayLeavesTab, LeaveCalendarTab, LeaveTypesTab, MonthLeavesTab } from './leaves/LeaveTabs'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'

export default function Leaves() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const isTeamOnlyHrms = isHrmsTeamOnly(profile)
  const { organizationId } = useHRMSOrganization()
  const [searchParams, setSearchParams] = useSearchParams()
  const isHr = profile?.role === 'hr'
  const isHrControlMode = isHr && searchParams.get('mode') === 'control'
  const isHrSelfMode = isHr && !isHrControlMode
  const canApproveRequests = hasPermissionSync(profile, 'accept_leave_request')
  const canManageLeaveTypes =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    (profile?.role === 'hr' && isHrControlMode)
  const canRequestOwnLeave =
    !isTeamOnlyHrms &&
    (profile?.role === 'agent' ||
      profile?.role === 'manager' ||
      profile?.role === 'other' ||
      (profile?.role === 'hr' && !isHrControlMode))

  useEffect(() => {
    if (isTeamOnlyHrms && profile) {
      navigate('/hrms/leaves/team', { replace: true })
    }
  }, [isTeamOnlyHrms, profile, navigate])
  const [loading, setLoading] = useState(true)
  const tabFromUrl = searchParams.get('tab') as 'requests' | 'calendar' | 'balance' | 'types' | null;
  const [activeTab, setActiveTab] = useState<'requests' | 'calendar' | 'balance' | 'types'>(tabFromUrl || 'requests');

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['pendingRequests', 'monthLeaves', 'approvedRequests', 'todayLeaves'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_leaves_page_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['pendingRequests', 'monthLeaves', 'approvedRequests', 'todayLeaves']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading leaves page metrics card order:', e)
        }
      }
      setCardOrder(['pendingRequests', 'monthLeaves', 'approvedRequests', 'todayLeaves'])
    }
  }, [profile?.role])

  const handleDragStart = (e: DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`hrms_leaves_page_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Sub-view inside the combined "All Leaves" tab — controlled by stat cards
  type RequestSubView = 'allLeaves' | 'pendingRequests' | 'approvedRequests' | 'rejectedRequests' | 'monthLeaves' | 'todayLeaves';
  const subViewFromUrl = searchParams.get('tab');
  const statusFromUrl = searchParams.get('status');
  const getInitialSubView = (): RequestSubView => {
    if (subViewFromUrl === 'monthLeaves') return 'monthLeaves';
    if (subViewFromUrl === 'todayLeaves') return 'todayLeaves';
    if (subViewFromUrl === 'requests' && statusFromUrl === 'pending') return 'pendingRequests';
    if (subViewFromUrl === 'requests' && statusFromUrl === 'approved') return 'approvedRequests';
    if (subViewFromUrl === 'requests' && statusFromUrl === 'rejected') return 'rejectedRequests';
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
      case 'rejectedRequests': return 'Rejected Requests';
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
      } else if (status === 'rejected') {
        setRequestSubView('rejectedRequests');
        lastRequestSubViewRef.current = 'rejectedRequests';
        lastStatusFilterRef.current = 'rejected';
      } else {
        // Fallback for 'all' or empty status
        setRequestSubView('allLeaves');
        lastRequestSubViewRef.current = 'allLeaves';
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

  const isSelfLeaveView = useMemo(() => {
    if (!profile) return true
    if (profile.role === 'organization' || profile.role === 'administrator') return false
    if (profile.role === 'hr' && isHrControlMode) return false
    return !filteredTeamMemberId
  }, [profile, filteredTeamMemberId, isHrControlMode])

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

  // Fetch employees for filtering (for managers, organizations, HR, and administrator)
  useEffect(() => {
    const loadEmployees = async () => {
      const isManagerOrSupervisor = profile?.role === 'manager' || hasTeamVisibility(profile)
      if (!profile || (!isManagerOrSupervisor && profile.role !== 'organization' && profile.role !== 'hr' && profile.role !== 'administrator')) {
        return
      }

      if (profile.role === 'hr' && !isHrControlMode) {
        return
      }

      const targetOrgId = profile.role === 'administrator' ? organizationId : (profile.organization_id || profile.id)
      if (!targetOrgId) return

      setLoadingEmployees(true)
      try {
        const employeeService = new EmployeeService(profile)

        if (profile.role === 'organization' || profile.role === 'administrator') {
          // Organization sees all employees
          const orgEmployees = await employeeService.getEmployeesByOrganization(targetOrgId, {
            roles: ['manager', 'agent', 'hr', 'other'],
            for_hrms_roster: true,
          })
          setEmployees(filterHrmsRosterEmployees(orgEmployees))
        } else if (isManagerOrSupervisor) {
          const teamData = await employeeService.getEmployeesByOrganization(targetOrgId, {
            for_hrms_roster: true,
          })
          setEmployees(filterHrmsRosterEmployees(teamData))
        } else if (profile.role === 'hr') {
          const hrTeam = await employeeService.getEmployeesByOrganization(targetOrgId, {
            hr_manager_id: profile.id,
            for_hrms_roster: true,
          })
          setEmployees(filterHrmsRosterEmployees([profile, ...hrTeam]))
        }
      } catch (error) {
        console.error('Error loading employees for leave management:', error)
      } finally {
        setLoadingEmployees(false)
      }
    }

    void loadEmployees()
  }, [profile, isHrControlMode, organizationId])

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
        const targetOrgId = profile.role === 'administrator' ? organizationId : profile.organization_id || profile.id

        if (targetOrgId) {
          // Load all types (including inactive) for organization admins, only active for others
          const includeInactive =
            profile.role === 'organization' ||
            profile.role === 'administrator' ||
            (profile.role === 'hr' && isHrControlMode)
          let types: LeaveType[]
          if (includeInactive) {
            const policyService = new LeavePolicyService(profile)
            const response = await policyService.getLeaveTypesByOrg(targetOrgId, true)
            types = response.success && response.data ? response.data : []
          } else {
            types = await leaveService.getLeaveTypes(targetOrgId)
          }
          setLeaveTypes(types)

          const requestFilters: {
            userId?: string
            managerId?: string
            organizationId?: string
            hrManagerId?: string
          } = {}

          // If filtering by specific team member, use userId filter
          if (filteredTeamMemberId && (profile.role === 'manager' || hasTeamVisibility(profile) || (profile.role === 'hr' && isHrControlMode) || profile.role === 'organization' || profile.role === 'administrator')) {
            requestFilters.userId = filteredTeamMemberId
          } else if (isSelfLeaveView) {
            requestFilters.userId = profile.id
          } else if (profile.role === 'manager' || hasTeamVisibility(profile)) {
            requestFilters.managerId = profile.id
          } else if (profile.role === 'hr') {
            if (isHrControlMode) {
              requestFilters.hrManagerId = profile.id
            } else {
              requestFilters.userId = profile.id
            }
          } else if (targetOrgId) {
            requestFilters.organizationId = targetOrgId
          }

          const requests = await leaveService.getLeaveRequests(requestFilters)
          setLeaveRequests(requests)

          // Load leave balances
          // For organizations without a filtered team member, we skip to avoid creating balances for the org account
          const isOrganizationOwnBalance = (profile.role === 'organization' || profile.role === 'administrator') && !filteredTeamMemberId;

          if (!isOrganizationOwnBalance) {
            const balanceService = new LeaveBalanceService(profile)
            const targetUserId = filteredTeamMemberId ?? profile.id

            // Initialize/Update balances (backend handles adding missing types)
            if (targetOrgId) {
              await balanceService.initializeLeaveBalanceForEmployee(
                targetUserId,
                targetOrgId,
                currentYear
              )
            }

            let balanceResponse = await balanceService.calculateLeaveBalance(targetUserId, currentYear)
            if (balanceResponse.success && balanceResponse.data) {
              if (balanceResponse.data.length === 0 && targetOrgId) {
                // No balances exist, initialize them now
                const initResponse = await balanceService.initializeLeaveBalanceForEmployee(
                  targetUserId,
                  targetOrgId,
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
                  setLeaveBalances([])
                }
              } else {
                // Balances exist, check if we need to add balances for new leave types
                const activeLeaveTypes = types.filter((lt) => lt.is_active)
                const balanceTypeIds = new Set(balanceResponse.data.map((b) => b.leave_type_id))
                const missingTypes = activeLeaveTypes.filter((lt) => !balanceTypeIds.has(lt.id))

                // If there are new leave types without balances, initialize them via backend API
                if (missingTypes.length > 0 && targetOrgId) {
                  // Use the backend API to create balances for missing leave types
                  // The backend service handles this securely (server-side supabase call)
                  const initResponse = await balanceService.initializeLeaveBalanceForEmployee(
                    targetUserId,
                    targetOrgId,
                    currentYear
                  )

                  // Reload balances after adding missing ones
                  if (initResponse.success) {
                    balanceResponse = await balanceService.calculateLeaveBalance(targetUserId, currentYear)
                    if (balanceResponse.success && balanceResponse.data) {
                      setLeaveBalances(balanceResponse.data)
                    }
                  } else {
                    setLeaveBalances(balanceResponse.data)
                  }
                } else {
                  setLeaveBalances(balanceResponse.data)
                }
              }


            } else {
              setLeaveBalances([])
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
  }, [currentYear, profile, filteredTeamMemberId, refreshKey, isHrControlMode, organizationId, isSelfLeaveView])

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
    if (!profile || (profile.role !== 'organization' && profile.role !== 'administrator' && profile.role !== 'manager' && !hasTeamVisibility(profile) && !(profile.role === 'hr' && isHrControlMode))) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'Only organization, administrator, manager, and HR (Leave Control) accounts can approve leave requests.',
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
    if (!profile || (profile.role !== 'organization' && profile.role !== 'administrator' && profile.role !== 'manager' && !hasTeamVisibility(profile) && !(profile.role === 'hr' && isHrControlMode))) {
      await Swal.fire({
        title: 'Permission Denied',
        text: 'Only organization, administrator, manager, and HR (Leave Control) accounts can reject leave requests.',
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
              {isSelfLeaveView ? "My Leaves" : "Leave Management"}
            </h1>
            <p className="text-neutral-600 text-lg">
              {filteredTeamMemberId
                ? 'Viewing team member leaves'
                : isSelfLeaveView
                  ? 'Check your leave balance and apply leave'
                  : 'Manage leave requests and balances'}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          {(profile?.role === 'organization' || profile?.role === 'administrator' || isHrControlMode || profile?.role === 'manager' || hasTeamVisibility(profile)) && (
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
                  className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm w-[250px] lg:w-[300px]"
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
      {(profile?.role === 'administrator' || profile?.role === 'agent' || profile?.role === 'manager' || hasTeamVisibility(profile) || profile?.role === 'hr' || profile?.role === 'other' || profile?.role === 'organization') && (
        <>
          <div className="mb-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {cardOrder.map((key, index) => {
              switch (key) {
                case 'pendingRequests':
                  return (
                    <StatCard
                      key={key}
                      title="Pending Requests"
                      value={leaveRequests.filter((r) => (r.status || '').toLowerCase() === 'pending').length}
                      icon="fas fa-clock"
                      subtext={isSelfLeaveView ? 'Your pending requests' : 'Team pending requests'}
                      variant="warning"
                      isActive={activeTab === 'requests' && requestSubView === 'pendingRequests'}
                      draggable={true}
                      onDragStart={(e: DragEvent) => handleDragStart(e, index)}
                      onDragOver={(e: DragEvent) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e: DragEvent) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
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
                  )
                case 'monthLeaves':
                  return (
                    <StatCard
                      key={key}
                      title="Leaves This Month"
                      value={currentMonthLeaves}
                      icon="fas fa-calendar-day"
                      subtext={`Approved days in ${format(new Date(), 'MMMM')}`}
                      variant="primary"
                      isActive={activeTab === 'requests' && requestSubView === 'monthLeaves'}
                      draggable={true}
                      onDragStart={(e: DragEvent) => handleDragStart(e, index)}
                      onDragOver={(e: DragEvent) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e: DragEvent) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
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
                  )
                case 'approvedRequests':
                  return (
                    <StatCard
                      key={key}
                      title="Approved"
                      value={leaveRequests.filter((r) => (r.status || '').toLowerCase() === 'approved').length}
                      icon="fas fa-check-circle"
                      subtext={isSelfLeaveView ? 'Your approved leaves' : 'Team approved leaves'}
                      variant="success"
                      isActive={activeTab === 'requests' && requestSubView === 'approvedRequests'}
                      draggable={true}
                      onDragStart={(e: DragEvent) => handleDragStart(e, index)}
                      onDragOver={(e: DragEvent) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e: DragEvent) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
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
                  )
                case 'todayLeaves':
                  return (
                    <StatCard
                      key={key}
                      title={(profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)) ? 'Today\'s Leaves' : 'My Used Days'}
                      value={(profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)) ? totalEmployeesOnLeaveToday : totalUsedDays}
                      icon="fas fa-calendar-times"
                      subtext={(profile?.role === 'administrator' || profile?.role === 'organization' || (profile?.role === 'hr' && isHrControlMode)) ? 'Total employees on leave today' : 'Total days used this year'}
                      variant="info"
                      isActive={activeTab === 'requests' && requestSubView === 'todayLeaves' || activeTab == 'balance'}
                      draggable={true}
                      onDragStart={(e: DragEvent) => handleDragStart(e, index)}
                      onDragOver={(e: DragEvent) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDrop={(e: DragEvent) => handleDrop(e, index)}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index}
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
                          if (activeTab == 'balance') {
                            setSearchParams(prev => {
                              const sp = new URLSearchParams(prev);
                              sp.set('tab', 'requests');
                              sp.delete('status');
                              return sp;
                            }, { replace: true });
                            setRequestSubView('allLeaves');
                            lastRequestSubViewRef.current = 'allLeaves';
                            lastStatusFilterRef.current = null;
                          }
                        }
                      }}
                    />
                  )
                default:
                  return null
              }
            })}
          </div>
        </>
      )}

      
      <div className="mb-6 border-b border-neutral-200">
        <div className="flex space-x-1">
          {[
            { id: 'requests', label: requestsTabLabel, icon: 'fas fa-list' },
            // Show Leave Balance tab for everyone (including organizations and administrators)
            ...(profile?.role === 'agent' || profile?.role === 'manager' || hasTeamVisibility(profile) || profile?.role === 'hr' || profile?.role === 'other' || profile?.role === 'organization' || profile?.role === 'administrator' ? [{ id: 'balance', label: 'Leave Balance', icon: 'fas fa-chart-pie' }] : []),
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

      
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {activeTab === 'requests' && (requestSubView === 'allLeaves' || requestSubView === 'pendingRequests' || requestSubView === 'approvedRequests' || requestSubView === 'rejectedRequests') && (
          <LeaveRequestsTab
            requests={leaveRequests}
            onApprove={handleApproveLeave}
            onReject={handleRejectLeave}
            canApprove={canApproveRequests}
            profile={profile}
            title={requestSubView === 'pendingRequests' ? 'Pending Leave Requests' : requestSubView === 'approvedRequests' ? 'Approved Requests' : requestSubView === 'rejectedRequests' ? 'Rejected Requests' : 'All Leaves'}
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
        {activeTab === 'balance' && (profile?.role === 'agent' || profile?.role === 'manager' || hasTeamVisibility(profile) || profile?.role === 'hr' || profile?.role === 'other' || profile?.role === 'organization' || profile?.role === 'administrator') && (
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
                setSearchParams()
              }
            }}
            globalEmployees={employees}
            loadingGlobalEmployees={loadingEmployees}
            hideLocalFilters={true}
          />
        )}
        {activeTab === 'types' && (
          <LeaveTypesTab
            types={leaveTypes}
            profile={profile}
            onReload={async () => {
              if (!profile) return
              const targetOrgId = profile.role === 'administrator' ? organizationId : profile.organization_id || profile.id
              if (targetOrgId) {
                const includeInactive =
                  profile.role === 'organization' ||
                  profile.role === 'administrator' ||
                  (profile.role === 'hr' && isHrControlMode)
                if (includeInactive) {
                  const policyService = new LeavePolicyService(profile)
                  const response = await policyService.getLeaveTypesByOrg(targetOrgId, true)
                  if (response.success && response.data) {
                    setLeaveTypes(response.data)
                  }
                } else {
                  const leaveService = new LeaveService(profile)
                  const types = await leaveService.getLeaveTypes(targetOrgId)
                  setLeaveTypes(types)
                }
              }
            }}
          />
        )}
      </div>

      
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
                  {leaveTypes
                    .filter(type => type.name && type.name.toLowerCase() !== 'select leave type')
                    .map((type) => (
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
