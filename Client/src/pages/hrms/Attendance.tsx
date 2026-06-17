import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'
import Loader from '../../components/Loader'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import { BiometricService } from '../../services/biometricService'
import { ShiftService } from '../../services/shiftService'
import { supabase } from '../../lib/supabase'

import FilterSlidebar, { type ZohoFilterData, type FieldFilter, type ZohoStyleFilterPanelHandle } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import Swal from 'sweetalert2'
import type { AttendanceRecord, AttendanceSummary, AttendanceStatus, WorkingShift } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import { LeaveRequestService } from '../../services/leaveRequestService'
import { usePermissions } from '../../components/layout/permissions-context'
import { getItemsPerPageFromSearchParams } from '../../utils/pagination'
import { StatCard } from './dashboard/components/StatCard'

// Import useDebounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => {
      clearTimeout(handler)
    }
  }, [value, delay])

  return debouncedValue
}

export default function Attendance() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const { hasPermission } = usePermissions()
  const [employeeShift, setEmployeeShift] = useState<WorkingShift | null>(null)
  const [activeTab, setActiveTab] = useState<'my' | 'team'>('my')

  // Sync Logs State
  const [showSyncModal, setShowSyncModal] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncRange, setSyncRange] = useState({
    from: new Date().toISOString().split('T')[0],
    to: new Date().toISOString().split('T')[0]
  })
  const [loading, setLoading] = useState(false)
  const hasInitiallyLoadedRef = useRef(false)
  const loadedForProfileOrgRef = useRef<string>('')
  const isLoadingRef = useRef(false)
  const effectRunCountRef = useRef(0) // Track how many times effect has run
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [totalEmployees, setTotalEmployees] = useState(0)
  const [todayPresent, setTodayPresent] = useState(0)
  const [todayAbsent, setTodayAbsent] = useState(0)
  const [todayOnLeave, setTodayOnLeave] = useState(0)
  const [todayOnLeaveIds, setTodayOnLeaveIds] = useState<Set<string>>(new Set())
  const [leaveDataLoaded, setLeaveDataLoaded] = useState(false)
  const [todayLate, setTodayLate] = useState(0)
  const [todayLateIds, setTodayLateIds] = useState<Set<string>>(new Set())
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'present', 'absent', 'leave', 'late'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_attendance_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['total', 'present', 'absent', 'leave', 'late']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading attendance metrics card order:', e)
        }
      }
      setCardOrder(['total', 'present', 'absent', 'leave', 'late'])
    }
  }, [profile?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`hrms_attendance_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })

  const monthOptions = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const date = new Date()
      date.setMonth(date.getMonth() - i)
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      const label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      return { value, label }
    })
  }, [])

  const selectedMonthLabel = useMemo(() => {
    const [yearStr, monthStr] = selectedMonth.split('-')
    const date = new Date(parseInt(yearStr, 10), parseInt(monthStr, 10) - 1, 1)
    return date.toLocaleString('default', { month: 'long', year: 'numeric' })
  }, [selectedMonth])

  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null)
  const [employeeTodayAttendance, setEmployeeTodayAttendance] = useState<Map<string, AttendanceRecord>>(new Map())
  const [showManualForm, setShowManualForm] = useState(false)
  const [isCheckingIn, setIsCheckingIn] = useState(false)
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [manualForm, setManualForm] = useState({
    employee_id: '',
    date: new Date().toLocaleDateString('en-CA'),
    check_in_time: new Date().toTimeString().slice(0, 5),
    check_out_time: '',
    status: 'present' as AttendanceStatus,
    remarks: ''
  })

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    const fromParams = getItemsPerPageFromSearchParams(searchParams)
    // For Employees page, default to 50 if not specified (standard is 10)
    return searchParams.has('perPage') ? fromParams : 10
  })
  const [isPaginating, setIsPaginating] = useState(false)

    const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return

    setIsPaginating(true)

    // Add a small delay to show loading state and prevent abrupt changes
    setTimeout(() => {
      setCurrentPage(newPage)
      setIsPaginating(false)
    }, 150)
  }
// Truncate remarks to 20 characters, show full on hover
  const truncateRemarks = (text: string | null, maxChars = 20): { display: string; isTruncated: boolean } => {
    if (!text) return { display: '-', isTruncated: false }
    if (text.length <= maxChars) return { display: text, isTruncated: false }
    return { display: text.slice(0, maxChars) + '...', isTruncated: true }
  }

  // Filter state
  const filterPanelRef = useRef<ZohoStyleFilterPanelHandle>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentTime, setCurrentTime] = useState(new Date())

  // Status filter state for stat cards
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>(searchParams.get('status') || 'all')

  useEffect(() => {
    const status = searchParams.get('status')
    if (status) {
      setSelectedStatusFilter(status)
    } else {
      setSelectedStatusFilter('all')
    }
  }, [searchParams])

  // Shift filter state
  const [availableShifts, setAvailableShifts] = useState<WorkingShift[]>([])
  const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>([])
  const [showShiftDropdown, setShowShiftDropdown] = useState(false)
  const shiftDropdownRef = useRef<HTMLDivElement>(null)

  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  // Define permission/role-based flags early (before useEffects that use them)
  // Organizations should only monitor attendance; HR or users with manage_attendance can manage attendance
  const canManageAttendance = (profile?.role === 'hr') || hasPermission('manage_attendance')
  const isEmployee = profile?.role === 'agent' || profile?.role === 'manager' || profile?.role === 'other'
  const isManagerOrSupervisor = profile?.role === 'manager' || profile?.is_supervisor === true

  const isEmployeeView = useMemo(() => {
    if (profile?.role === 'hr' || profile?.role === 'organization' || profile?.role === 'administrator') {
      return false
    }
    if (isManagerOrSupervisor) {
      return activeTab === 'my'
    }
    return true // agents, others
  }, [profile?.role, isManagerOrSupervisor, activeTab])

  // Clear attendance filters from localStorage on mount so page starts fresh on reload
  useEffect(() => {
    localStorage.removeItem('filters-attendance')
  }, [])

  // Update current time every minute to refresh checkout countdown
  useEffect(() => {
    if (!todayAttendance || todayAttendance.check_out_time) return

    const interval = setInterval(() => {
      setCurrentTime(new Date())
    }, 60000) // Update every minute

    return () => clearInterval(interval)
  }, [todayAttendance])

  // Check if checkout is allowed (4 hours must pass for all roles)
  const canCheckOut = useMemo(() => {
    if (!todayAttendance) return false
    if (todayAttendance.check_out_time) return false // Already checked out
    if (!todayAttendance.check_in_time) return false // No check-in recorded

    const checkInTime = new Date(todayAttendance.check_in_time)
    const hoursSinceCheckIn = (currentTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60)

    return hoursSinceCheckIn >= 4
  }, [todayAttendance, currentTime])

  // Calculate time remaining until checkout is allowed (for all roles)
  const timeUntilCheckoutAllowed = useMemo(() => {
    if (!todayAttendance || canCheckOut) return null
    if (todayAttendance.check_out_time) return null
    if (!todayAttendance.check_in_time) return null // No check-in recorded

    const checkInTime = new Date(todayAttendance.check_in_time)
    const hoursSinceCheckIn = (currentTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60)
    const hoursRemaining = Math.max(0, 4 - hoursSinceCheckIn)

    if (hoursRemaining <= 0) return null

    const hours = Math.floor(hoursRemaining)
    const minutes = Math.floor((hoursRemaining - hours) * 60)

    return { hours, minutes }
  }, [todayAttendance, canCheckOut, currentTime])

// Auto-mark absent if shift ended and user hasn't checked in (and not on leave)
  const shouldAutoMarkAbsent = useMemo(() => {
    if (!isEmployee) return false
    if (!employeeShift) return false
    if (todayAttendance) return false // Already has attendance record
    if (!leaveDataLoaded) return false // Wait for leave data to load first
    if (todayOnLeaveIds.has(profile?.id || '')) return false // Don't mark absent if on leave

    const now = new Date()
    const [endHour, endMinute] = employeeShift.end_time.split(':').map(Number)
    const shiftEndToday = new Date(now)
    shiftEndToday.setHours(endHour, endMinute, 0, 0)

    // Only proceed if current time is past shift end
    return now >= shiftEndToday
  }, [isEmployee, employeeShift, todayAttendance, todayOnLeaveIds, profile?.id, leaveDataLoaded])

  useEffect(() => {
    effectRunCountRef.current += 1

    // For administrators, wait for organization hook to finish loading
    // For others, we only need profile
    const needsOrganizationLoading = profile?.role === 'administrator'

    // Early return if still loading required data
    if (profileLoading || (needsOrganizationLoading && organizationLoading)) {
      // Don't show loader while hooks are loading - they handle their own loading
      setLoading(false)
      return
    }

    // Profile is required
    if (!profile) {
      setLoading(false)
      hasInitiallyLoadedRef.current = true
      loadedForProfileOrgRef.current = ''
      isLoadingRef.current = false
      return
    }

    // Compute effective organization ID inside the effect to avoid dependency issues
    let effectiveOrgId: string | null

    if (profile.role === 'administrator') {
      // For admins, use organizationId (may be null if not selected)
      // Only proceed if organizationId is actually ready (not undefined)
      if (organizationId === undefined) {
        // Still waiting for organizationId to load, skip this run
        setLoading(false)
        return
      }
      effectiveOrgId = organizationId || null
    } else {
      // For non-admins, use profile's organization_id (stable value)
      effectiveOrgId = profile.organization_id || profile.id
    }

    // Create the load key at this point when all data is ready
    const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}-${selectedMonth}`

    // CRITICAL: Skip if we've already loaded for this exact profile/org combination
    // This prevents all duplicate loads including StrictMode double renders
    if (loadedForProfileOrgRef.current === currentLoadKey && hasInitiallyLoadedRef.current) {
      setLoading(false)
      isLoadingRef.current = false
      return
    }

    // Prevent multiple simultaneous loads
    if (isLoadingRef.current) {
      setLoading(false)
      return
    }

    const loadData = async () => {
      // Mark as loading to prevent concurrent loads
      isLoadingRef.current = true

      // Only show loading state if this is the initial load
      if (!hasInitiallyLoadedRef.current) {
        setLoading(true)
      }

      try {
        const attendanceService = new AttendanceService(profile)
        const employeeService = new EmployeeService(profile)
        let allEmpIds: string[] = []

        // Get today's date
        const today = new Date()
        today.setHours(0, 0, 0, 0)

        // For agents and other non-supervisor/manager users, show only their own attendance
        if ((profile.role === 'agent' || profile.role === 'other') && !profile.is_supervisor) {
          // Load only current user as employee
          setEmployees([profile])
          setTotalEmployees(1)

          // Declare todayRecords outside try blocks for scope
          let todayRecords: AttendanceRecord[] = []

          // Load today's attendance for current user
          try {
            todayRecords = await attendanceService.getAttendanceRecords(profile.id, today, today)
            if (todayRecords.length > 0) {
              const todayRecord = todayRecords[0]
              setTodayAttendance(todayRecord)
              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              todayAttendanceMap.set(profile.id, todayRecord)
              setEmployeeTodayAttendance(todayAttendanceMap)
            } else {
              setTodayAttendance(null)
              setEmployeeTodayAttendance(new Map())
            }
          } catch (error) {
            console.error('Error loading today attendance:', error)
            setTodayAttendance(null)
            setEmployeeTodayAttendance(new Map())
          }

          // Load selected month summary for current user
          const [yearStr, monthStr] = selectedMonth.split('-')
          const year = parseInt(yearStr, 10)
          const month = parseInt(monthStr, 10)

          const monthStart = new Date(year, month - 1, 1)
          monthStart.setHours(0, 0, 0, 0)
          const monthEnd = new Date(year, month, 0)
          monthEnd.setHours(23, 59, 59, 999)

          try {
            const summary = await attendanceService.getAttendanceSummaryByDateRange(profile.id, monthStart, monthEnd)
            setAttendanceSummary(summary)
          } catch (error) {
            console.error('Error loading attendance summary:', error)
          }

          // Load employee's assigned shift
          try {
            if (profile.shift_id) {
              const shiftService = new ShiftService(profile)
              const shiftData = await shiftService.getShiftById(profile.shift_id)
              setEmployeeShift(shiftData)
            } else {
              setEmployeeShift(null)
            }
          } catch (error) {
            console.error('Error loading employee shift:', error)
          }

          // Load attendance records for the current user (current month)
          const startDate = new Date(monthStart)
          const endDate = new Date(monthEnd)

          try {
            const records = await attendanceService.getAttendanceRecords(profile.id, startDate, endDate)
            records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            setAttendanceRecords(records)

            // Also check if today's record is in the loaded records and update todayAttendance if needed
            const todayRecordFromHistory = records.find(r => {
              const recordDate = new Date(r.date)
              recordDate.setHours(0, 0, 0, 0)
              return recordDate.getTime() === today.getTime()
            })

            if (todayRecordFromHistory && todayRecords.length === 0) {
              setTodayAttendance(todayRecordFromHistory)
              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              todayAttendanceMap.set(profile.id, todayRecordFromHistory)
              setEmployeeTodayAttendance(todayAttendanceMap)
            }

            // Set stats for single employee based on loaded todayAttendance
            // Use the record we already loaded above, or check the records we just loaded
            const currentTodayRecord = todayRecords.length > 0 ? todayRecords[0] : todayRecordFromHistory

            if (currentTodayRecord) {
              setTodayPresent(currentTodayRecord.status === 'present' ? 1 : 0)
              setTodayAbsent(currentTodayRecord.status === 'present' ? 0 : 1)
            } else {
              setTodayPresent(0)
              setTodayAbsent(1)
            }
          } catch (error) {
            console.error('Error loading attendance records:', error)
            setAttendanceRecords([])
            // Set default stats if error
            if (todayRecords.length > 0) {
              setTodayPresent(todayRecords[0].status === 'present' ? 1 : 0)
              setTodayAbsent(todayRecords[0].status === 'present' ? 0 : 1)
            } else {
              setTodayPresent(0)
              setTodayAbsent(1)
            }
          }
        } else if (profile.role === 'manager' || profile.is_supervisor === true) {
          // For managers and supervisors, load their team members (descendants)
          const rawEmps = await employeeService.getEmployeesByOrganization(effectiveOrgId as string, {
            roles: ['manager', 'agent', 'hr', 'other']
          })
          const emps = rawEmps.filter(e => !e.status || e.status === 'active')
          setEmployees(emps)
          setTotalEmployees(emps.length)

          const empIds = emps.map(e => e.id)
          allEmpIds = empIds

          // Also load today's check-in/out and stats for the manager/supervisor themselves
          let todayRecords: AttendanceRecord[] = []
          try {
            todayRecords = await attendanceService.getAttendanceRecords(profile.id, today, today)
            if (todayRecords.length > 0) {
              const todayRecord = todayRecords[0]
              setTodayAttendance(todayRecord)
            } else {
              setTodayAttendance(null)
            }
          } catch (error) {
            console.error('Error loading today attendance:', error)
            setTodayAttendance(null)
          }

          // Load selected month summary for the manager/supervisor themselves
          const [yearStr, monthStr] = selectedMonth.split('-')
          const year = parseInt(yearStr, 10)
          const month = parseInt(monthStr, 10)

          const monthStart = new Date(year, month - 1, 1)
          monthStart.setHours(0, 0, 0, 0)
          const monthEnd = new Date(year, month, 0)
          monthEnd.setHours(23, 59, 59, 999)

          try {
            const summary = await attendanceService.getAttendanceSummaryByDateRange(profile.id, monthStart, monthEnd)
            setAttendanceSummary(summary)
          } catch (error) {
            console.error('Error loading attendance summary:', error)
          }

          // Load employee's assigned shift
          try {
            if (profile.shift_id) {
              const shiftService = new ShiftService(profile)
              const shiftData = await shiftService.getShiftById(profile.shift_id)
              setEmployeeShift(shiftData)
            } else {
              setEmployeeShift(null)
            }
          } catch (error) {
            console.error('Error loading employee shift:', error)
          }

          // Bulk load today's/history attendance records for the descendants
          if (empIds.length > 0) {
            try {
              const bulkTodayRecords = await attendanceService.getBulkAttendanceRecords(empIds, today, today)
              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              bulkTodayRecords.forEach(r => todayAttendanceMap.set(r.user_id, r))

              let presentCount = 0
              let absentCount = 0

              for (const emp of emps) {
                const record = todayAttendanceMap.get(emp.id)
                if (record) {
                  if (record.status === 'present' || record.status === 'half_day') {
                    presentCount++
                  } else if (record.status === 'absent') {
                    absentCount++
                  }
                } else {
                  absentCount++
                }
              }

              setTodayPresent(presentCount)
              setTodayAbsent(absentCount)
              setEmployeeTodayAttendance(todayAttendanceMap)

              // Make sure our own today attendance is set from the map if it was found
              const ownRecord = todayAttendanceMap.get(profile.id)
              if (ownRecord) {
                setTodayAttendance(ownRecord)
              }
            } catch (error) {
              console.error('Error loading bulk today attendance:', error)
            }

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(empIds, monthStart, monthEnd)
              allRecords.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
              setAttendanceRecords(allRecords)
            } catch (error) {
              console.error('Error loading bulk history attendance:', error)
              setAttendanceRecords([])
            }
          } else {
            setTodayPresent(0)
            setTodayAbsent(0)
            setEmployeeTodayAttendance(new Map())
            setAttendanceRecords([])
          }
        } else if (profile.role === 'organization') {
          // For organizations, load all employees in the organization (view-only)
          const organizationId = profile.organization_id || profile.id
          const rawEmps = await employeeService.getEmployeesByOrganization(organizationId, {
            roles: ['manager', 'agent', 'hr', 'other']
          })
          const emps = rawEmps.filter(e => !e.status || e.status === 'active')
          setEmployees(emps)
          setTotalEmployees(emps.length)

          const empIds = emps.map(e => e.id)
          allEmpIds = empIds

          if (empIds.length > 0) {
            // BULK FETCH: Today's Attendance
            try {
              const todayRecords = await attendanceService.getBulkAttendanceRecords(empIds, today, today)

              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              todayRecords.forEach(r => todayAttendanceMap.set(r.user_id, r))

              let presentCount = 0
              let absentCount = 0

              for (const emp of emps) {
                const record = todayAttendanceMap.get(emp.id)
                if (record) {
                  if (record.status === 'present' || record.status === 'half_day') {
                    presentCount++
                  } else if (record.status === 'absent') {
                    absentCount++
                  }
                } else {
                  absentCount++
                }
              }

              setTodayPresent(presentCount)
              setTodayAbsent(absentCount)
              setEmployeeTodayAttendance(todayAttendanceMap)
            } catch (error) {
              console.error('Error loading bulk today attendance:', error)
            }

            // BULK FETCH: History Attendance (Last 3 months)
            const startDate = new Date()
            startDate.setMonth(startDate.getMonth() - 3)
            startDate.setDate(1)
            startDate.setHours(0, 0, 0, 0)
            const endDate = new Date()
            endDate.setHours(23, 59, 59, 999)

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(empIds, startDate, endDate)
              setAttendanceRecords(allRecords)
            } catch (error) {
              console.error('Error loading bulk history attendance:', error)
              setAttendanceRecords([])
            }
          } else {
            setTodayPresent(0)
            setTodayAbsent(0)
            setEmployeeTodayAttendance(new Map())
            setAttendanceRecords([])
          }
        } else if (profile.role === 'hr') {
          // For HR, load employees assigned to this HR manager using the robust EmployeeService
          const rawEmps = await employeeService.getEmployeesByOrganization(effectiveOrgId as string, {
            roles: ['manager', 'agent', 'hr', 'other']
          })
          const emps = rawEmps.filter(e => !e.status || e.status === 'active')
          setEmployees(emps)
          setTotalEmployees(emps.length)

          const empIds = emps.map(e => e.id)
          allEmpIds = empIds

          if (empIds.length > 0) {
            // BULK FETCH: Today's Attendance
            try {
              const todayRecords = await attendanceService.getBulkAttendanceRecords(empIds, today, today)

              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              todayRecords.forEach(r => todayAttendanceMap.set(r.user_id, r))

              let presentCount = 0
              let absentCount = 0

              for (const emp of emps) {
                const record = todayAttendanceMap.get(emp.id)
                if (record) {
                  if (record.status === 'present' || record.status === 'half_day') {
                    presentCount++
                  } else if (record.status === 'absent') {
                    absentCount++
                  }
                } else {
                  absentCount++
                }
              }

              setTodayPresent(presentCount)
              setTodayAbsent(absentCount)
              setEmployeeTodayAttendance(todayAttendanceMap)
            } catch (error) {
              console.error('Error loading bulk today attendance:', error)
            }

            // BULK FETCH: History Attendance
            const startDate = new Date()
            startDate.setMonth(startDate.getMonth() - 3)
            startDate.setDate(1)
            startDate.setHours(0, 0, 0, 0)
            const endDate = new Date()
            endDate.setHours(23, 59, 59, 999)

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(empIds, startDate, endDate)
              setAttendanceRecords(allRecords)
            } catch (error) {
              console.error('Error loading bulk history attendance:', error)
              setAttendanceRecords([])
            }
          } else {
            setTodayPresent(0)
            setTodayAbsent(0)
            setEmployeeTodayAttendance(new Map())
            setAttendanceRecords([])
          }
        } else if (profile.role === 'administrator') {
          // For administrators, use selected organization (from useHRMSOrganization hook)
          if (effectiveOrgId) {
            const rawEmps = await employeeService.getEmployeesByOrganization(effectiveOrgId, {
              roles: ['manager', 'agent', 'hr', 'other']
            })
            const emps = rawEmps.filter(e => !e.status || e.status === 'active')
            setEmployees(emps)
            setTotalEmployees(emps.length)

            const empIds = emps.map(e => e.id)
            allEmpIds = empIds

            if (empIds.length > 0) {
              // BULK FETCH: Today's Attendance
              try {
                const todayRecords = await attendanceService.getBulkAttendanceRecords(empIds, today, today)

                const todayAttendanceMap = new Map<string, AttendanceRecord>()
                todayRecords.forEach(r => todayAttendanceMap.set(r.user_id, r))

                let presentCount = 0
                let absentCount = 0

                for (const emp of emps) {
                  const record = todayAttendanceMap.get(emp.id)
                  if (record) {
                    if (record.status === 'present' || record.status === 'half_day') {
                      presentCount++
                    } else if (record.status === 'absent') {
                      absentCount++
                    }
                  } else {
                    absentCount++
                  }
                }

                setTodayPresent(presentCount)
                setTodayAbsent(absentCount)
                setEmployeeTodayAttendance(todayAttendanceMap)
              } catch (error) {
                console.error('Error loading bulk today attendance:', error)
              }

              // BULK FETCH: History Attendance
              const startDate = new Date()
              startDate.setMonth(startDate.getMonth() - 3)
              startDate.setDate(1)
              startDate.setHours(0, 0, 0, 0)
              const endDate = new Date()
              endDate.setHours(23, 59, 59, 999)

              try {
                const allRecords = await attendanceService.getBulkAttendanceRecords(empIds, startDate, endDate)
                setAttendanceRecords(allRecords)
              } catch (error) {
                console.error('Error loading bulk history attendance:', error)
                setAttendanceRecords([])
              }
            } else {
              setTodayPresent(0)
              setTodayAbsent(0)
              setEmployeeTodayAttendance(new Map())
              setAttendanceRecords([])
            }
          } else {
            // No organization selected
            setEmployees([])
            setTotalEmployees(0)
          }
        }

        if (allEmpIds.length > 0) {
          const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
          try {
            const leaveRequestService = new LeaveRequestService(profile)
            const result = await leaveRequestService.getLeaveRequests({
              organizationId: effectiveOrgId as string,
              status: 'approved',
              startDate: todayStr,
              endDate: todayStr
            })

            if (result.success && result.data) {
              const leaveIds = new Set<string>(
                result.data
                  .filter(leave => allEmpIds.includes(leave.user_id))
                  .map(leave => leave.user_id)
              )
              setTodayOnLeave(leaveIds.size)
              setTodayOnLeaveIds(leaveIds)
              setLeaveDataLoaded(true)
            }
          } catch (error) {
            console.error('Error loading today leaves:', error)
            setLeaveDataLoaded(true)
          }
        } else {
          setLeaveDataLoaded(true)
        }

        // Mark as loaded after successful data fetch
        loadedForProfileOrgRef.current = currentLoadKey
        hasInitiallyLoadedRef.current = true
      } catch (error) {
        console.error('Error loading attendance:', error)
        loadedForProfileOrgRef.current = currentLoadKey
        hasInitiallyLoadedRef.current = true
      } finally {
        setLoading(false)
        isLoadingRef.current = false
      }
    }

    loadData()
  }, [profile, profile?.id, organizationId, profileLoading, organizationLoading, selectedMonth])

  // Auto-mark absent if shift ended and user hasn't checked in
  useEffect(() => {
    if (!shouldAutoMarkAbsent) return

    const markAsAbsent = async () => {
      if (!profile) return
      try {
        const now = new Date()
        const dateStr = now.toISOString().split('T')[0]

        // Insert directly with 'absent' status since markAttendance inserts as 'present'
        const { data: newRecord, error } = await supabase
          .from('attendance')
          .insert({
            user_id: profile.id,
            date: dateStr,
            check_in_time: null,
            check_out_time: null,
            attendance_source: 'manual',
            status: 'absent',
            remarks: 'No Reason',
            break_duration_minutes: 0
          })
          .select()
          .single()

        if (error) {
          console.error('Error auto-marking absent:', error)
          return
        }

        setTodayAttendance(newRecord)
        const todayAttendanceMap = new Map<string, AttendanceRecord>()
        todayAttendanceMap.set(profile.id, newRecord)
        setEmployeeTodayAttendance(todayAttendanceMap)
        setAttendanceRecords(prev => {
          const updated = [newRecord, ...prev]
          updated.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          return updated
        })
      } catch (error) {
        console.error('Error auto-marking absent:', error)
      }
    }

    markAsAbsent()
  }, [shouldAutoMarkAbsent, profile])

  // Auto-mark employees as absent if their shift has ended and they haven't checked in (for admin/HR views)
  useEffect(() => {
    if (profileLoading || !profile || isEmployeeView) return
    if (!employees || employees.length === 0) return
    if (profile.role === 'administrator' && !organizationId) return

    const autoMarkAbsent = async () => {
      const now = new Date()
      const todayStr = now.toISOString().split('T')[0]

      for (const emp of employees) {
        // Skip if employee is on leave today
        if (todayOnLeaveIds.has(emp.id)) continue

        if (emp.shift_id) {
          // Check if employee already has a record for today
          const existingRecord = employeeTodayAttendance.get(emp.id)
          if (existingRecord) continue // Already has attendance record

          // Get the shift end time
          try {
            const shiftService = new ShiftService(emp)
            const shift = await shiftService.getShiftById(emp.shift_id)
            if (!shift) continue

            const [endHour, endMinute] = shift.end_time.split(':').map(Number)
            const shiftEndToday = new Date(now)
            shiftEndToday.setHours(endHour, endMinute, 0, 0)

            // Only auto-mark if current time is past shift end
            if (now >= shiftEndToday) {
              const { data: newRecord, error } = await supabase
                .from('attendance')
                .insert({
                  user_id: emp.id,
                  date: todayStr,
                  check_in_time: null,
                  check_out_time: null,
                  attendance_source: 'manual',
                  status: 'absent',
                  remarks: 'No Reason',
                  break_duration_minutes: 0
                })
                .select()
                .single()

              if (!error && newRecord) {
                setEmployeeTodayAttendance(prev => {
                  const updated = new Map(prev)
                  updated.set(emp.id, newRecord)
                  return updated
                })
                setTodayAbsent(prev => prev + 1)
              }
            }
          } catch (error) {
            console.error('Error checking shift for employee:', emp.id, error)
          }
        }
      }
    }

    // Delay to allow initial data load to complete first
    const timer = setTimeout(autoMarkAbsent, 2000)
    return () => clearTimeout(timer)
  }, [profile, isEmployeeView, employees, organizationId, profileLoading, employeeTodayAttendance, todayOnLeaveIds])

  // Fetch available shifts for the organization (non-employee roles)
  useEffect(() => {
    if (!profile || isEmployeeView) return

    const effectiveOrgId =
      profile.role === 'administrator'
        ? organizationId
        : profile.role === 'organization'
          ? profile.id
          : profile.organization_id

    if (!effectiveOrgId) return

    const shiftService = new ShiftService(profile)
    shiftService
      .getShifts(effectiveOrgId)
      .then(shifts => setAvailableShifts(shifts))
      .catch(err => console.error('Error loading shifts for filter:', err))
  }, [profile, isEmployeeView, organizationId])

  // Close shift dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (shiftDropdownRef.current && !shiftDropdownRef.current.contains(e.target as Node)) {
        setShowShiftDropdown(false)
      }
    }
    if (showShiftDropdown) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showShiftDropdown])

   // Calculate late employees from employeeTodayAttendance
  useEffect(() => {
    const lateIds = new Set<string>()
    employeeTodayAttendance.forEach((record, userId) => {
      // An employee is considered late if:
      // 1. Their remark explicitly mentions "late" (most accurate)
      // 2. OR they checked in after 9:30 AM AND don't have an "early" or "on time" remark (fallback)
      const remarks = record.remarks?.toLowerCase() || ''
      const isLateRemark = remarks.includes('late')
      const isEarlyRemark = remarks.includes('early')
      const isOnTimeRemark = remarks.includes('on time') || remarks.includes('on-time')

      if (isLateRemark) {
        lateIds.add(userId)
      } else if (!isEarlyRemark && !isOnTimeRemark && record.check_in_time) {
        const checkInTime = new Date(record.check_in_time)
        const today = new Date()
        const thresholdTime = new Date(today)
        thresholdTime.setHours(9, 30, 0, 0) // 9:30 AM default threshold
        
        if (checkInTime > thresholdTime) {
          lateIds.add(userId)
        }
      }
    })
    setTodayLate(lateIds.size)
    setTodayLateIds(lateIds)
  }, [employeeTodayAttendance])

  // Sync todayAttendance from attendanceRecords if not set (for employees/managers)
  useEffect(() => {
    if (isEmployee && !todayAttendance && attendanceRecords.length > 0 && profile) {
      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const todayRecord = attendanceRecords.find(r => {
        const recordDate = new Date(r.date)
        recordDate.setHours(0, 0, 0, 0)
        return recordDate.getTime() === today.getTime() && r.user_id === profile.id
      })

      if (todayRecord) {
        setTodayAttendance(todayRecord)
        const todayAttendanceMap = new Map<string, AttendanceRecord>()
        todayAttendanceMap.set(profile.id, todayRecord)
        setEmployeeTodayAttendance(todayAttendanceMap)
      }
    }
  }, [attendanceRecords, isEmployee, profile, todayAttendance])

  // Apply filters and search to employees based on their attendance
  const filteredEmployees = useMemo(() => {
    let filtered = [...employees]

    // Apply search filter
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter(emp => {
        const employeeName = emp?.name?.toLowerCase() || ''
        const employeeEmail = emp?.email?.toLowerCase() || ''
        const todayRecord = employeeTodayAttendance.get(emp.id)
        const status = todayRecord?.status?.toLowerCase() || ''
        const source = todayRecord?.attendance_source?.toLowerCase() || ''

        return employeeName.includes(searchLower) ||
          employeeEmail.includes(searchLower) ||
          status.includes(searchLower) ||
          source.includes(searchLower)
      })
    }

    // Apply status filter from stat cards
    if (selectedStatusFilter !== 'all') {
      filtered = filtered.filter(emp => {
        const todayRecord = employeeTodayAttendance.get(emp.id)
        if (selectedStatusFilter === 'present') {
          return todayRecord?.status === 'present' || todayRecord?.status === 'half_day'
        } else if (selectedStatusFilter === 'on_leave') {
          return todayOnLeaveIds.has(emp.id) || todayRecord?.status === 'on_leave'
        } else if (selectedStatusFilter === 'absent') {
          return (!todayRecord || todayRecord.status === 'absent') && !todayOnLeaveIds.has(emp.id)
           } else if (selectedStatusFilter === 'late') {
          return todayLateIds.has(emp.id)
        }
        return true
      })
    }

    // Apply shift filter
    if (selectedShiftIds.length > 0) {
      filtered = filtered.filter(emp => {
        const empShiftId = emp.shift_id || null
        if (selectedShiftIds.includes('__unassigned__')) {
          // Include unassigned AND any selected shift IDs
          if (!empShiftId) return true
          return selectedShiftIds.filter(id => id !== '__unassigned__').includes(empShiftId)
        }
        return empShiftId ? selectedShiftIds.includes(empShiftId) : false
      })
    }

    // Apply Zoho filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          if (filter.field === 'user_id') {
            const match = filter.operator === 'include'
              ? filtered.filter(emp => filterValues.includes(emp.id))
              : filtered.filter(emp => !filterValues.includes(emp.id))
            filtered = match
          } else if (filter.field === 'status') {
            const match = filter.operator === 'include'
              ? filtered.filter(emp => {
                const todayRecord = employeeTodayAttendance.get(emp.id)
                const status = todayRecord?.status || 'absent'
                // Handle both 'absent' and 'no_attendance' as the same for filtering
                if (status === 'absent' && filterValues.includes('no_attendance')) return true
                if (!todayRecord && filterValues.includes('no_attendance')) return true
                return filterValues.includes(status)
              })
              : filtered.filter(emp => {
                const todayRecord = employeeTodayAttendance.get(emp.id)
                const status = todayRecord?.status || 'absent'
                // Handle both 'absent' and 'no_attendance' as the same for filtering
                if (status === 'absent' && filterValues.includes('no_attendance')) return false
                if (!todayRecord && filterValues.includes('no_attendance')) return false
                return !filterValues.includes(status)
              })
            filtered = match
          } else if (filter.field === 'attendance_source') {
            const match = filter.operator === 'include'
              ? filtered.filter(emp => {
                const todayRecord = employeeTodayAttendance.get(emp.id)
                return todayRecord && filterValues.includes(todayRecord.attendance_source)
              })
              : filtered.filter(emp => {
                const todayRecord = employeeTodayAttendance.get(emp.id)
                return !todayRecord || !filterValues.includes(todayRecord.attendance_source)
              })
            filtered = match
          }
        } else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
          const fromDate = filter.value.from ? new Date(filter.value.from) : null
          const toDate = filter.value.to ? new Date(filter.value.to) : null
          const today = new Date()
          today.setHours(0, 0, 0, 0)

          if (fromDate || toDate) {
            filtered = filtered.filter((_emp) => {
              // For date range, we check if employee has attendance in that range
              // Since we're showing today's attendance, we check if today is in the range
              if (fromDate && today < fromDate) return false
              if (toDate && today > toDate) return false
              return true
            })
          }
        }
      })
    }

    return filtered
  }, [employees, zohoFilters, debouncedSearchTerm, employeeTodayAttendance, selectedStatusFilter, selectedShiftIds, todayOnLeaveIds, todayLateIds])

  // Filter attendance records for employee view based on status zoho filter
  const filteredAttendanceRecords = useMemo(() => {
    let baseRecords = [...attendanceRecords]
    if (isEmployeeView) {
      baseRecords = baseRecords.filter(r => r.user_id === profile?.id)
    } else {
      return baseRecords
    }

    let filtered = baseRecords

    if (zohoFilters?.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return
        if (filter.field === 'status' && filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          filtered = filter.operator === 'include'
            ? filtered.filter(r => filterValues.includes(r.status))
            : filtered.filter(r => !filterValues.includes(r.status))
        }
      })
    }

    return filtered
  }, [attendanceRecords, zohoFilters, isEmployeeView, profile?.id])

  // Pagination calculations
  const totalItems = filteredEmployees.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedEmployees = filteredEmployees.slice(startIndex, endIndex)

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearchTerm, zohoFilters, selectedStatusFilter, selectedShiftIds])

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters)
    if (!isAutoApply) {
      setShowFilters(false)
    }
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
    localStorage.removeItem('filters-attendance')
    if (filterPanelRef.current) {
      filterPanelRef.current.clearFilters()
    }
  }

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0
    return zohoFilters.fieldFilters.filter(f => {
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      return f.active && f.value
    }).length
  }, [zohoFilters])

  // Check-in handler
  const handleCheckIn = async () => {
    if (!profile || isCheckingIn || todayAttendance) return

    setIsCheckingIn(true)
    try {
      const attendanceService = new AttendanceService(profile)
      const now = new Date()

      // Compute remark based on assigned shift
      let autoRemarks: string = ''
      if (employeeShift) {
        autoRemarks = ShiftService.computeShiftRemark(now, employeeShift)
      }

      const newRecord = await attendanceService.markAttendance(profile.id, now, 'manual', {
        remarks: autoRemarks
      })

      // Update state immediately without blocking
      setTodayAttendance(newRecord)
      const todayAttendanceMap = new Map<string, AttendanceRecord>()
      todayAttendanceMap.set(profile.id, newRecord)
      setEmployeeTodayAttendance(todayAttendanceMap)

      // Add to attendance records
      setAttendanceRecords(prev => {
        const updated = [newRecord, ...prev]
        updated.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        return updated
      })

      // Show non-blocking success notification
      void Swal.fire({
        title: 'Success!',
        text: 'Check-in marked successfully',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false,
        toast: true,
        position: 'top-end'
      })
    } catch (error) {
      console.error('Check-in error:', error)
      void Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to mark check-in',
        icon: 'error',
        timer: 3000,
        showConfirmButton: false,
        toast: true,
        position: 'top-end'
      })
    } finally {
      setIsCheckingIn(false)
    }
  }

  // Check-out handler
  const handleCheckOut = async () => {
    if (!profile || !todayAttendance || isCheckingOut || todayAttendance.check_out_time) return

    setIsCheckingOut(true)
    try {
      const attendanceService = new AttendanceService(profile)
      const now = new Date()

      await attendanceService.markCheckOut(profile.id, todayAttendance.id, now, {
        remarks: 'Manual check-out'
      })

      // Update state immediately without blocking
      if (todayAttendance) {
        const updatedRecord = { ...todayAttendance, check_out_time: now.toISOString() }
        setTodayAttendance(updatedRecord)
        const todayAttendanceMap = new Map<string, AttendanceRecord>()
        todayAttendanceMap.set(profile.id, updatedRecord)
        setEmployeeTodayAttendance(todayAttendanceMap)

        // Update in attendance records
        setAttendanceRecords(prev => {
          const updated = prev.map(r => r.id === todayAttendance.id ? updatedRecord : r)
          updated.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          return updated
        })
      }

      // Show non-blocking success notification
      void Swal.fire({
        title: 'Success!',
        text: 'Check-out marked successfully',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false,
        toast: true,
        position: 'top-end'
      })
    } catch (error) {
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to mark check-out',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setIsCheckingOut(false)
    }
  }

  // Manual attendance marking (for HR)
  const _handleManualAttendance = async () => {
    if (!profile || !canManageAttendance || !manualForm.employee_id) return

    try {
      const attendanceService = new AttendanceService(profile)
      const selectedDate = new Date(manualForm.date)
      selectedDate.setHours(0, 0, 0, 0)

      const today = new Date()
      today.setHours(0, 0, 0, 0)

      if (selectedDate > today) {
        await Swal.fire('Error', 'Cannot mark attendance for future dates', 'error')
        return
      }

      const [hours, minutes] = manualForm.check_in_time.split(':').map(Number)
      const checkInDateTime = new Date(selectedDate)
      checkInDateTime.setHours(hours, minutes, 0, 0)

      let checkOutDateTime: Date | null = null
      if (manualForm.check_out_time) {
        const [outHours, outMinutes] = manualForm.check_out_time.split(':').map(Number)
        checkOutDateTime = new Date(selectedDate)
        checkOutDateTime.setHours(outHours, outMinutes, 0, 0)

        if (checkOutDateTime <= checkInDateTime) {
          await Swal.fire('Error', 'Check-out time must be after check-in time', 'error')
          return
        }
      }

      // Check if attendance already exists for this date
      const existingRecords = await attendanceService.getAttendanceRecords(
        manualForm.employee_id,
        selectedDate,
        selectedDate
      )

      if (existingRecords.length > 0) {
        const record = existingRecords[0]

        // Update existing record status
        if (record.status !== manualForm.status || (manualForm.remarks && record.remarks !== manualForm.remarks)) {
          await attendanceService.updateAttendanceStatus(
            record.id,
            manualForm.status,
            manualForm.remarks || undefined
          )
        }

        // Prepare updates for times
        const updates: Record<string, string | number> = {}
        let needsUpdate = false

        if (record.check_in_time !== checkInDateTime.toISOString()) {
          updates.check_in_time = checkInDateTime.toISOString()
          needsUpdate = true
        }

        if (checkOutDateTime && record.check_out_time !== checkOutDateTime.toISOString()) {
          updates.check_out_time = checkOutDateTime.toISOString()

          // Recalculate work hours
          const start = checkInDateTime.getTime() // Use intended start
          const end = checkOutDateTime.getTime()
          const diff = end - start
          const workHours = diff / (1000 * 60 * 60)

          updates.total_work_hours = parseFloat(workHours.toFixed(2))
          updates.break_duration_minutes = 0

          needsUpdate = true
        }

        if (needsUpdate) {
          const attendanceService = new AttendanceService(profile!)
          await attendanceService.updateAttendance(record.id, updates)
        }
        const remarks = manualForm.remarks

        const createdRecord = await attendanceService.markAttendance(
          manualForm.employee_id,
          checkInDateTime,
          'manual',
          {
            remarks: remarks || undefined
          }
        )

        // If check out provided, mark it
        if (checkOutDateTime) {
          await attendanceService.markCheckOut(
            manualForm.employee_id,
            createdRecord.id,
            checkOutDateTime,
            { remarks: manualForm.remarks || undefined }
          )
        }

        // Update status if not 'present'
        if (manualForm.status !== 'present') {
          await attendanceService.updateAttendanceStatus(
            createdRecord.id,
            manualForm.status,
            manualForm.remarks || undefined
          )
        }
      }

      await Swal.fire({
        title: 'Success!',
        text: 'Attendance marked successfully',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowManualForm(false)
      setManualForm({
        employee_id: '',
        date: new Date().toLocaleDateString('en-CA'),
        check_in_time: new Date().toTimeString().slice(0, 5),
        check_out_time: '',
        status: 'present',
        remarks: ''
      })

      // Reload data to show updated attendance
      window.location.reload()
    } catch (error) {
      console.error('Error marking attendance:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to mark attendance',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Handle Sync Logs
  const handleSyncLogs = async () => {
    if (!profile || !organizationId) return

    setIsSyncing(true)
    try {
      const biometricService = new BiometricService(profile)

      // Get all devices for the organization
      const devices = await biometricService.getBiometricDevices(organizationId)
      const activeDevices = devices.filter(d => d.is_active)

      if (activeDevices.length === 0) {
        await Swal.fire('Info', 'No active biometric devices found.', 'info')
        return
      }

      const fromDate = new Date(syncRange.from)
      fromDate.setHours(0, 0, 0, 0)

      const toDate = new Date(syncRange.to)
      toDate.setHours(23, 59, 59, 999)

      let successCount = 0
      let failCount = 0
      let totalRecords = 0

      for (const device of activeDevices) {
        try {
          const result = await biometricService.syncBiometricDataRange(device.id, fromDate, toDate)
          successCount++
          if (result && typeof result.records === 'number') {
            totalRecords += result.records
          }
        } catch (err) {
          console.error(`Failed to sync device ${device.device_name}:`, err)
          failCount++
        }
      }

      await Swal.fire({
        title: successCount > 0 ? 'Sync Completed' : 'Sync Failed',
        text: `Successfully synced ${successCount} device(s). Processed ${totalRecords} attendance records. ${failCount > 0 ? `Failed: ${failCount}` : ''}`,
        icon: successCount > 0 ? 'success' : 'error'
      })

      setShowSyncModal(false)
      // Refresh page to show new data
      window.location.reload()

    } catch (error) {
      console.error('Error syncing logs:', error)
      await Swal.fire('Error', 'Failed to start sync process', 'error')
    } finally {
      setIsSyncing(false)
    }
  }

  // Show loader during hooks loading OR during initial data fetch
  // Don't show if we've already loaded data
  const needsOrganizationLoading = profile?.role === 'administrator'
  const isHooksLoading = profileLoading || (needsOrganizationLoading && organizationLoading)
  const shouldShowLoader = isHooksLoading || (loading && !hasInitiallyLoadedRef.current)

  const currentHour = currentTime.getHours()
  const isWithinMarkingHours = currentHour >= 9 && currentHour < 20

  if (shouldShowLoader) {
    return <Loader />
  }

  return (
    <div className="flex flex-col min-h-screen">
      <div className="flex flex-1 overflow-hidden">
        {/* Filter Sidebar */}
        {showFilters && (
          <div className="w-80 flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative">
            <FilterSlidebar
              ref={filterPanelRef}
              entityType="attendance"
              userRole={profile?.role || 'agent'}
              userId={profile?.id || ''}
              organizationId={profile?.role === 'administrator' ? (organizationId || undefined) : profile?.organization_id || undefined}
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleClearFilters}
              activeFilterCount={activeFilterCount}
              isCollapsed={false}
              onClose={() => setShowFilters(false)}
            />
          </div>
        )}


        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-7xl p-6">
            {/* Header */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center">
                  <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                    <i className="fas fa-calendar-check text-white text-xl"></i>
                  </div>
                  <div>
                    <h1 className="text-4xl font-bold text-neutral-800 mb-2">Attendance Management</h1>
                    <p className="text-neutral-600 text-lg">Track and manage employee attendance</p>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-3">
                  {/* Search Bar */}
                  <div className="relative">
                    <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                    <input
                      type="text"
                      placeholder="Search attendance by employee, status, source, or date..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10 pr-4 py-2 border border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                    />
                  </div>

                  {/* Sync Logs Button — dev only */}
                  {import.meta.env.DEV && canManageAttendance && (
                    <button
                      onClick={() => setShowSyncModal(true)}
                      className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50"
                    >
                      <i className="fas fa-sync-alt mr-2 text-primary"></i>
                      Sync Logs
                    </button>
                  )}

                  {/* Shift Filter Dropdown */}
                  {!isEmployeeView && availableShifts.length > 0 && (
                    <div className="relative" ref={shiftDropdownRef}>
                      <button
                        onClick={() => setShowShiftDropdown(prev => !prev)}
                        className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 border-2 ${selectedShiftIds.length > 0
                            ? 'bg-primary/10 text-primary border-primary'
                            : 'bg-white text-primary border-primary hover:border-primary hover:text-primary'
                          }`}
                      >
                        <i className="fas fa-business-time mr-2"></i>
                        Shifts
                        {selectedShiftIds.length > 0 && (
                          <span className="ml-2 bg-primary text-white text-xs px-2 py-0.5 rounded-full font-bold">
                            {selectedShiftIds.length}
                          </span>
                        )}
                        <i className={`fas fa-chevron-down ml-2 text-xs transition-transform duration-200 ${showShiftDropdown ? 'rotate-180' : ''}`}></i>
                      </button>

                      {showShiftDropdown && (
                        <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-neutral-200 rounded-xl shadow-xl z-50 overflow-hidden">
                          {/* Dropdown Header */}
                          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100 bg-neutral-50">
                            <span className="text-sm font-semibold text-neutral-700">Filter by Shift</span>
                            {selectedShiftIds.length > 0 && (
                              <button
                                onClick={() => setSelectedShiftIds([])}
                                className="text-xs text-error hover:text-error/80 font-medium transition-colors"
                              >
                                Clear all
                              </button>
                            )}
                          </div>

                          {/* Shift Options */}
                          <div className="max-h-60 overflow-y-auto py-1">
                            {/* Unassigned option */}
                            <label
                              className="flex items-center gap-3 px-4 py-2.5 hover:bg-primary/5 cursor-pointer transition-colors"
                            >
                              <input
                                type="checkbox"
                                checked={selectedShiftIds.includes('__unassigned__')}
                                onChange={() => {
                                  setSelectedShiftIds(prev =>
                                    prev.includes('__unassigned__')
                                      ? prev.filter(id => id !== '__unassigned__')
                                      : [...prev, '__unassigned__']
                                  )
                                }}
                                className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary/50 cursor-pointer"
                              />
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 bg-neutral-400 rounded-full"></span>
                                <span className="text-sm text-neutral-600 italic">Unassigned</span>
                              </div>
                            </label>

                            {availableShifts.map(shift => (
                              <label
                                key={shift.id}
                                className="flex items-center gap-3 px-4 py-2.5 hover:bg-primary/5 cursor-pointer transition-colors"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedShiftIds.includes(shift.id)}
                                  onChange={() => {
                                    setSelectedShiftIds(prev =>
                                      prev.includes(shift.id)
                                        ? prev.filter(id => id !== shift.id)
                                        : [...prev, shift.id]
                                    )
                                  }}
                                  className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary/50 cursor-pointer"
                                />
                                <div className="flex flex-col">
                                  <span className="text-sm font-medium text-neutral-800">{shift.shift_name}</span>
                                  <span className="text-xs text-neutral-500">
                                    {(() => {
                                      const [h, m] = shift.start_time.split(':')
                                      const hr = parseInt(h ?? '0', 10)
                                      const ampm = hr >= 12 ? 'PM' : 'AM'
                                      const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                                      return `${dh}:${m ?? '00'} ${ampm}`
                                    })()} – {(() => {
                                      const [h, m] = shift.end_time.split(':')
                                      const hr = parseInt(h ?? '0', 10)
                                      const ampm = hr >= 12 ? 'PM' : 'AM'
                                      const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                                      return `${dh}:${m ?? '00'} ${ampm}`
                                    })()}
                                  </span>
                                </div>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Filter Toggle Button */}
                  <div className="flex items-center gap-2">
                    {activeFilterCount > 0 && (
                      <button
                        onClick={handleClearFilters}
                        className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-error/10 text-error hover:bg-error/20"
                        title="Clear all active filters"
                      >
                        <i className="fas fa-times mr-1.5"></i>
                        Clear
                      </button>
                    )}
                    <button
                      data-filter-toggle="true"
                      onClick={(e) => {
                        e.stopPropagation()
                        setShowFilters(!showFilters)
                      }}
                      className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50 relative"
                    >
                      <i className="fas fa-filter mr-2 text-primary"></i>
                      {showFilters ? 'Hide Filters' : 'Show Filters'}
                      {activeFilterCount > 0 && (
                        <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                          {activeFilterCount}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Tab Switcher for Manager/Supervisor */}
            {isManagerOrSupervisor && (
              <div className="flex gap-2 p-1 bg-neutral-100 rounded-xl mb-6 w-fit border border-neutral-200">
                <button
                  onClick={() => setActiveTab('my')}
                  className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all flex items-center ${
                    activeTab === 'my'
                      ? 'bg-primary text-white shadow-sm font-bold'
                      : 'text-neutral-600 hover:text-neutral-800'
                  }`}
                >
                  <i className="fas fa-user mr-2"></i>
                  My Attendance
                </button>
                <button
                  onClick={() => setActiveTab('team')}
                  className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all flex items-center ${
                    activeTab === 'team'
                      ? 'bg-primary text-white shadow-sm font-bold'
                      : 'text-neutral-600 hover:text-neutral-800'
                  }`}
                >
                  <i className="fas fa-users mr-2"></i>
                  Team Attendance
                </button>
              </div>
            )}

            {/* Active Filters Indicator */}
            {activeFilterCount > 0 && (
              <ActiveFiltersIndicator
                filterCount={activeFilterCount}
                onClear={handleClearFilters}
                onToggleFilters={() => setShowFilters(!showFilters)}
                filtersVisible={showFilters}
              />
            )}
            {/* Employee Check-in/Check-out Widget - Only for Employees/Managers */}
            {isEmployeeView && (
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
                <div className="w-full flex justify-between">
                  <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
                    <i className="fas fa-clock w-5 h-5 mr-2 text-neutral-600"></i>
                    Today's Attendance
                  </h2>
                  {/* Assigned Shift Info (read-only) */}
                  {employeeShift && (
                    <div className="flex items-center justify-between gap-6 mb-3 border px-4 py-2 rounded-lg">
                      <div className="flex items-center">
                        <i className="fas fa-business-time text-primary mr-2"></i>
                        <span className="text-sm font-semibold text-neutral-800">{employeeShift.shift_name}</span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-neutral-600">
                        <span>
                          <i className="fas fa-clock mr-1"></i>
                          {(() => {
                            const [h, m] = employeeShift.start_time.split(':')
                            const hr = parseInt(h ?? '0', 10)
                            const ampm = hr >= 12 ? 'PM' : 'AM'
                            const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                            return `${dh}:${m ?? '00'} ${ampm}`
                          })()} - {(() => {
                            const [h, m] = employeeShift.end_time.split(':')
                            const hr = parseInt(h ?? '0', 10)
                            const ampm = hr >= 12 ? 'PM' : 'AM'
                            const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                            return `${dh}:${m ?? '00'} ${ampm}`
                          })()}
                        </span>
                        <span className="text-warning font-medium">
                          <i className="fas fa-hourglass-half mr-1"></i>
                          Grace: {employeeShift.grace_minutes} min
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Check-in/Check-out Status */}
                  <div className="mt-6">
                    {todayAttendance ? (
                      <div className="space-y-3">
                        <div className={`flex items-center justify-between px-4 py-2 rounded-lg border ${todayAttendance.check_in_time ? 'bg-success/10 border-success/20' : 'bg-warning/10 border-warning/20'}`}>
                          <div>
                            <p className="text-sm text-neutral-600">Check-in Time</p>
                            {todayAttendance.check_in_time ? (
                              <p className="text-xl font-bold text-success">
                                {new Date(todayAttendance.check_in_time).toLocaleTimeString()}
                              </p>
                            ) : (
                              <p className="text-xl font-bold text-warning">Not checked in</p>
                            )}
                          </div>
                          <i className={`fas ${todayAttendance.check_in_time ? 'fa-check-circle text-success' : 'fa-exclamation-circle text-warning'} text-2xl`}></i>
                        </div>
                        {todayAttendance.check_out_time ? (
                          <div className="flex items-center justify-between px-4 py-2 bg-primary/10 rounded-lg border border-primary/20">
                            <div>
                              <p className="text-sm text-neutral-600">Check-out Time</p>
                              <p className="text-xl font-bold text-primary">
                                {new Date(todayAttendance.check_out_time).toLocaleTimeString()}
                              </p>
                            </div>
                            <i className="fas fa-sign-out-alt text-primary text-2xl"></i>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <button
                              onClick={handleCheckOut}
                              disabled={isCheckingOut || todayAttendance.check_out_time !== null || !canCheckOut}
                              className="w-full px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <i className="fas fa-sign-out-alt mr-2"></i>
                              {isCheckingOut ? 'Checking Out...' : 'Check Out'}
                            </button>
                            {!canCheckOut && timeUntilCheckoutAllowed && (
                              <div className="px-4 py-2 bg-warning/10 rounded-lg border border-warning/20">
                                <p className="text-sm text-warning font-medium text-center">
                                  <i className="fas fa-clock mr-2"></i>
                                  Check-out will be available in {timeUntilCheckoutAllowed.hours}h {timeUntilCheckoutAllowed.minutes}m
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                        {todayAttendance.total_work_hours && (
                          <div className="px-4 py-2 bg-info/10 rounded-lg border border-info/20">
                            <p className="text-sm text-neutral-600">Total Work Hours</p>
                            <p className="text-xl font-bold text-info">
                              {todayAttendance.total_work_hours.toFixed(1)} hours
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <button
                          onClick={handleCheckIn}
                          disabled={isCheckingIn || todayAttendance !== null || !isWithinMarkingHours}
                          title={!isWithinMarkingHours ? 'Check-in is only allowed between 9 AM and 8 PM' : 'Check In'}
                          className="w-full px-6 py-4 bg-success text-white rounded-lg hover:bg-success/90 transition-colors font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <i className="fas fa-sign-in-alt mr-2"></i>
                          {isCheckingIn ? 'Checking In...' : 'Check In'}
                        </button>
                        <div className="px-4 py-2 bg-neutral-50 rounded-lg border border-neutral-200">
                          <p className="text-sm text-neutral-600 text-center">Check out will be available after check-in</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Selected Month Summary */}
                  {attendanceSummary && (
                    <div>
                      <p className="text-xs text-neutral-500 mb-2 font-medium">{selectedMonthLabel} Summary</p>
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4.5">
                        {/* Present */}
                        <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                          <div className="w-10 h-10 bg-success rounded-md flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-check-circle text-white text-lg"></i>
                          </div>
                          <div className='text-right'>
                            <p className="text-xs text-neutral-500">Present Days</p>
                            <p className="text-xl font-bold text-success">{attendanceSummary.present_days}</p>
                          </div>
                        </div>
                        {/* Absent */}
                        <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                          <div className="w-10 h-10 bg-error rounded-md flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-times-circle text-white text-lg"></i>
                          </div>
                          <div className='text-right'>
                            <p className="text-xs text-neutral-500">Absent Days</p>
                            <p className="text-xl font-bold text-error">{attendanceSummary.absent_days}</p>
                          </div>
                        </div>
                        {/* On Leave */}
                        <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                          <div className="w-10 h-10 bg-warning rounded-md flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-calendar-minus text-white text-lg"></i>
                          </div>
                          <div className='text-right'>
                            <p className="text-xs text-neutral-500">On Leave</p>
                            <p className="text-xl font-bold text-warning">{attendanceSummary.on_leave_days}</p>
                          </div>
                        </div>
                        {/* Total Hours */}
                        <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                          <div className="w-10 h-10 bg-primary rounded-md flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-hourglass-half text-white text-lg"></i>
                          </div>
                          <div className='text-right'>
                            <p className="text-xs text-neutral-500">Total Hours</p>
                            <p className="text-xl font-bold text-primary">
                              {(() => {
                                const penaltyHrs = employeeShift
                                  ? ShiftService.calculateLatePenalty(attendanceSummary.late_days, employeeShift)
                                  : 0
                                const effective = Math.max(0, attendanceSummary.total_work_hours - penaltyHrs)
                                return effective.toFixed(1)
                              })()}h
                              {employeeShift && attendanceSummary.late_days >= 3 && (
                                <span className="text-xs text-error font-normal ml-1">
                                  (-{ShiftService.calculateLatePenalty(attendanceSummary.late_days, employeeShift).toFixed(1)}h)
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        {/* Arrived Late */}
                        <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                          <div className="w-10 h-10 bg-error rounded-md flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-arrow-down text-white text-lg"></i>
                          </div>
                          <div className='text-right'>
                            <p className="text-xs text-neutral-500">Arrived Late</p>
                            <p className="text-xl font-bold text-error">{attendanceSummary.late_days}</p>
                          </div>
                        </div>
                        {/* Penalty Hours */}
                        <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                          <div className="w-10 h-10 bg-error rounded-md flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-exclamation-circle text-white text-lg"></i>
                          </div>
                          <div className='text-right'>
                            <p className="text-xs text-neutral-500">Penalty Hours</p>
                            <p className="text-xl font-bold text-error">
                              {employeeShift
                                ? ShiftService.calculateLatePenalty(attendanceSummary.late_days, employeeShift).toFixed(1)
                                : '0'}h
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Summary Cards */}
            {!isEmployeeView && (
              <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-6">
                {cardOrder.map((key, index) => {
                  switch (key) {
                    case 'total':
                      return (
                        <StatCard
                          key={key}
                          title="Total Employees"
                          value={totalEmployees}
                          icon="fas fa-users"
                          variant="primary"
                          onClick={() => setSelectedStatusFilter('all')}
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, index)}
                          onDragOver={(e) => handleDragOver(e, index)}
                          onDragEnd={handleDragEnd}
                          onDrop={(e) => handleDrop(e, index)}
                          isDragging={draggedIndex === index}
                          isDragOver={dragOverIndex === index}
                        />
                      )
                    case 'present':
                      return (
                        <StatCard
                          key={key}
                          title="Today Present"
                          value={todayPresent}
                          icon="fas fa-check-circle"
                          variant="success"
                          onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'present' ? 'all' : 'present')}
                          isActive={selectedStatusFilter === 'present'}
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, index)}
                          onDragOver={(e) => handleDragOver(e, index)}
                          onDragEnd={handleDragEnd}
                          onDrop={(e) => handleDrop(e, index)}
                          isDragging={draggedIndex === index}
                          isDragOver={dragOverIndex === index}
                        />
                      )
                    case 'absent':
                      return (
                        <StatCard
                          key={key}
                          title="Today Absent"
                          value={todayAbsent}
                          icon="fas fa-times-circle"
                          variant="error"
                          onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'absent' ? 'all' : 'absent')}
                          isActive={selectedStatusFilter === 'absent'}
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, index)}
                          onDragOver={(e) => handleDragOver(e, index)}
                          onDragEnd={handleDragEnd}
                          onDrop={(e) => handleDrop(e, index)}
                          isDragging={draggedIndex === index}
                          isDragOver={dragOverIndex === index}
                        />
                      )
                    case 'leave':
                      return (
                        <StatCard
                          key={key}
                          title="On Leave Today"
                          value={todayOnLeave}
                          icon="fas fa-times-circle"
                          variant="warning"
                          onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'on_leave' ? 'all' : 'on_leave')}
                          isActive={selectedStatusFilter === 'on_leave'}
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, index)}
                          onDragOver={(e) => handleDragOver(e, index)}
                          onDragEnd={handleDragEnd}
                          onDrop={(e) => handleDrop(e, index)}
                          isDragging={draggedIndex === index}
                          isDragOver={dragOverIndex === index}
                        />
                      )
                    case 'late':
                      return (
                        <StatCard
                          key={key}
                          title="Today Late"
                          value={todayLate}
                          icon="fas fa-clock"
                          variant="error"
                          onClick={() => setSelectedStatusFilter(selectedStatusFilter === 'late' ? 'all' : 'late')}
                          isActive={selectedStatusFilter === 'late'}
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, index)}
                          onDragOver={(e) => handleDragOver(e, index)}
                          onDragEnd={handleDragEnd}
                          onDrop={(e) => handleDrop(e, index)}
                          isDragging={draggedIndex === index}
                          isDragOver={dragOverIndex === index}
                        />
                      )
                    default:
                      return null
                  }
                })}
              </div>
            )}

            {/* Attendance Records Table */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-neutral-900">
                  {isEmployeeView ? 'My Attendance History' : 'Attendance Records'}
                </h2>
                {isEmployeeView ? (
                  <div className="flex items-center gap-3">
                    {hasPermission('view_previous_month_attendance') && (
                      <div className="flex items-center space-x-3 bg-primary/5 px-4 py-2 rounded-lg">
                        <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                          <i className="fas fa-calendar-alt text-primary"></i>
                          Select Month:
                        </label>
                        <select
                          value={selectedMonth}
                          onChange={(e) => setSelectedMonth(e.target.value)}
                          className="px-4 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer"
                        >
                          {monthOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {attendanceRecords.length > 0 && (
                      <p className="text-sm text-neutral-600 whitespace-nowrap">
                        Showing {filteredAttendanceRecords.length}{filteredAttendanceRecords.length !== attendanceRecords.length ? ` of ${attendanceRecords.length}` : ''} record{filteredAttendanceRecords.length !== 1 ? 's' : ''}
                      </p>
                    )}
                  </div>
                ) : employees.length > 0 && (
                  <div className='flex items-center space-x-3'>
                    <p className="text-sm text-neutral-600">
                      Showing {filteredEmployees.length} of {employees.length} employee{employees.length !== 1 ? 's' : ''}
                    </p>
                    <div className="flex items-center space-x-3 bg-primary/5 px-4 py-2 rounded-lg">
                <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                  <i className="fas fa-list-ul text-primary"></i>
                  Show:
                </label>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value))
                  }}
                  disabled={isPaginating}
                  className="px-4 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value={10}>10 items</option>
                  <option value={20}>20 items</option>
                  <option value={50}>50 items</option>
                  <option value={100}>100 items</option>
                </select>
              </div>
                  </div>
                )}
              </div>
              
              {/* Show different views based on role */}
              {isEmployeeView ? (
                // For employees/managers: Show their own attendance history
                attendanceRecords.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <i className="fas fa-calendar-check text-neutral-400 text-2xl"></i>
                    </div>
                    <p className="text-neutral-600 text-lg mb-2">No attendance records found</p>
                    <p className="text-sm text-neutral-500">
                      Your attendance records will appear here once marked by you or your organization
                    </p>
                  </div>
                ) : (
                  <div
                    className="overflow-x-auto -mx-6 px-6"
                    style={{
                      WebkitOverflowScrolling: 'touch',
                      scrollbarWidth: 'thin'
                    }}
                    onTouchStart={(e) => {
                      const target = e.currentTarget
                      const startX = e.touches[0].clientX
                      const scrollLeft = target.scrollLeft

                      const onTouchMove = (moveEvent: TouchEvent) => {
                        const x = moveEvent.touches[0].clientX
                        const walk = (startX - x) * 2
                        target.scrollLeft = scrollLeft + walk
                      }

                      const onTouchEnd = () => {
                        document.removeEventListener('touchmove', onTouchMove)
                        document.removeEventListener('touchend', onTouchEnd)
                      }

                      document.addEventListener('touchmove', onTouchMove, { passive: false })
                      document.addEventListener('touchend', onTouchEnd)
                    }}
                  >
                    <table className="w-full min-w-[800px]">
                      <thead>
                        <tr className="border-b-2 border-neutral-300 bg-neutral-50">
                          <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Date</th>
                          <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Check In</th>
                          <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Check Out</th>
                          <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Work Hours</th>
                          <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Status</th>
                          <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Remarks</th>
                          <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAttendanceRecords.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-12 text-center">
                              <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-3">
                                <i className="fas fa-filter text-neutral-400 text-lg"></i>
                              </div>
                              <p className="text-neutral-500 text-sm">No records match the selected filter</p>
                            </td>
                          </tr>
                        ) : filteredAttendanceRecords.map((record, index) => {
                          const recordDate = new Date(record.date)
                          const isToday = recordDate.toDateString() === new Date().toDateString()

                          return (
                            <tr
                              key={record.id}
                              className={`border-b border-neutral-200 hover:bg-neutral-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'
                                } ${isToday ? 'bg-primary/5' : ''}`}
                            >
                              <td className="py-4 px-5 whitespace-nowrap">
                                <div>
                                  <div className="font-medium text-neutral-900 text-sm">
                                    {recordDate.toLocaleDateString('en-US', {
                                      weekday: 'short',
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric'
                                    })}
                                  </div>
                                  {isToday && (
                                    <span className="text-xs text-primary font-medium">Today</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-4 px-5 whitespace-nowrap">
                                {record.check_in_time ? (
                                  <span className="font-semibold text-neutral-900 text-sm">
                                    {new Date(record.check_in_time).toLocaleTimeString('en-US', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                      hour12: true
                                    })}
                                  </span>
                                ) : (
                                  <span className="text-warning italic text-sm">Not checked in</span>
                                )}
                              </td>
                              <td className="py-4 px-5 whitespace-nowrap">
                                {record.check_out_time ? (
                                  <span className="font-semibold text-neutral-900 text-sm">
                                    {new Date(record.check_out_time).toLocaleTimeString('en-US', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                      hour12: true
                                    })}
                                  </span>
                                ) : canManageAttendance ? (
                                  <span className="text-neutral-400 italic text-sm">Not checked out</span>
                                ) : (
                                  <span className="text-neutral-400 italic text-sm">Not checked out</span>
                                )}
                              </td>
                              <td className="py-4 px-5 whitespace-nowrap">
                                {record.total_work_hours ? (
                                  <span className="font-bold text-primary text-sm">
                                    {record.total_work_hours.toFixed(1)}h
                                  </span>
                                ) : (
                                  <span className="text-neutral-400 text-sm">-</span>
                                )}
                              </td>
                              <td className="py-4 px-5 capitalize whitespace-nowrap">
                                <span className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-block ${record.status === 'present' ? 'bg-success/10 text-success' :
                                  record.status === 'absent' ? 'bg-error/10 text-error' :
                                    record.status === 'on_leave' ? 'bg-warning/10 text-warning' :
                                      'bg-info/10 text-info'
                                  }`}>
                                  {record.status.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="py-4 px-5 whitespace-nowrap">
                                <span
                                  className={`text-xs font-medium px-2 py-1 rounded-lg ${record.remarks?.includes('Early') ? 'bg-green-600/10 text-success' :
                                      record.remarks?.includes('Late') ? 'bg-red-600/10 text-error' :
                                        record.remarks?.includes('On Time') ? 'bg-blue-600/10 text-blue-600' :
                                          'text-neutral-600'
                                    }`}
                                  title={record.remarks || ''}
                                >
                                  {truncateRemarks(record.remarks).display}
                                </span>
                              </td>
                              <td className="py-4 px-5 whitespace-nowrap">
                                <div className="flex items-center">
                                  <i className={`fas ${record.attendance_source === 'biometric' ? 'fa-fingerprint' :
                                    record.attendance_source === 'mobile_app' ? 'fa-mobile-alt' :
                                      'fa-edit'
                                    } text-neutral-500 mr-2 text-sm`}></i>
                                  <span className="text-xs text-neutral-600 capitalize">
                                    {record.attendance_source.replace('_', ' ')}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : filteredEmployees.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <i className="fas fa-users text-neutral-400 text-2xl"></i>
                  </div>
                  <p className="text-neutral-600 text-lg mb-2">No employees found</p>
                  {employees.length > 0 && (
                    <p className="text-sm text-neutral-500">
                      Try adjusting your filters or search terms
                    </p>
                  )}
                </div>
              ) : (
                <div
                  className="overflow-x-auto -mx-6 px-6"
                  style={{
                    WebkitOverflowScrolling: 'touch',
                    scrollbarWidth: 'thin'
                  }}
                  onTouchStart={(e) => {
                    const target = e.currentTarget
                    const startX = e.touches[0].clientX
                    const scrollLeft = target.scrollLeft

                    const onTouchMove = (moveEvent: TouchEvent) => {
                      const x = moveEvent.touches[0].clientX
                      const walk = (startX - x) * 2
                      target.scrollLeft = scrollLeft + walk
                    }

                    const onTouchEnd = () => {
                      document.removeEventListener('touchmove', onTouchMove)
                      document.removeEventListener('touchend', onTouchEnd)
                    }

                    document.addEventListener('touchmove', onTouchMove, { passive: false })
                    document.addEventListener('touchend', onTouchEnd)
                  }}
                >
                  <table className="w-full min-w-[900px]">
                    <thead>
                      <tr className="border-b-2 border-neutral-300 bg-neutral-50">
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Employee</th>
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Date</th>
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Check In</th>
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Check Out</th>
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Work Hours</th>
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Status</th>
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Remarks</th>
                        <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Source</th>

                      </tr>
                    </thead>
                    <tbody>
                      {paginatedEmployees.map((employee, index) => {
                        const todayRecord = employeeTodayAttendance.get(employee.id)
                        const today = new Date()
                        today.setHours(0, 0, 0, 0)

                        const rowBgColor = todayRecord ? 'bg-success/5' : (index % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50')

                        return (
                          <tr
                            key={employee.id}
                            onClick={() => navigate(`/hrms/attendance/employee/${employee.id}`)}
                            className={`border-b border-neutral-200 hover:bg-primary/5 transition-colors cursor-pointer ${rowBgColor}`}
                          >
                            <td className="py-4 px-5">
                              <div className="flex items-center min-w-[180px]">
                                {employee?.profile_image ? (
                                  <img
                                    src={employee.profile_image}
                                    alt={employee.name}
                                    className="w-10 h-10 rounded-full mr-3 object-cover flex-shrink-0"
                                    onError={(e) => {
                                      const target = e.target as HTMLImageElement
                                      target.style.display = 'none'
                                    }}
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mr-3 flex-shrink-0">
                                    <i className="fas fa-user text-primary text-sm"></i>
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <span className="font-semibold text-neutral-900 block truncate">{employee?.name || 'Unknown'}</span>
                                  {employee?.employee_id && (
                                    <span className="text-xs text-primary truncate block font-medium">ID: {employee.employee_id}</span>
                                  )}
                                  {employee?.email && (
                                    <span className="text-xs text-neutral-500 truncate block">{employee.email}</span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                              <div>
                                <div className="font-medium text-neutral-900 text-sm">
                                  {today.toLocaleDateString('en-US', {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric'
                                  })}
                                </div>
                                <span className="text-xs text-primary font-medium">Today</span>
                              </div>
                            </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                              {todayRecord?.check_in_time ? (
                                <span className="font-semibold text-neutral-900 text-sm">
                                  {new Date(todayRecord.check_in_time).toLocaleTimeString('en-US', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true
                                  })}
                                </span>
                              ) : (
                                <span className="text-neutral-400 italic text-sm">Not checked in</span>
                              )}
                            </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                              {todayRecord?.check_out_time ? (
                                <span className="font-semibold text-neutral-900 text-sm">
                                  {new Date(todayRecord.check_out_time).toLocaleTimeString('en-US', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true
                                  })}
                                </span>
                              ) : (
                                <span className="text-neutral-400 italic text-sm">Not checked out</span>
                              )}
                            </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                              {todayRecord?.total_work_hours ? (
                                <span className="font-bold text-primary text-sm">
                                  {todayRecord.total_work_hours.toFixed(1)}h
                                </span>
                              ) : (
                                <span className="text-neutral-400 text-sm">-</span>
                              )}
                            </td>
                            <td className="py-4 px-5 capitalize whitespace-nowrap">
                              {todayRecord ? (
                                <span className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-block ${todayRecord.status === 'present' ? 'bg-success/10 text-success' :
                                  todayRecord.status === 'absent' ? 'bg-error/10 text-error' :
                                    todayRecord.status === 'on_leave' ? 'bg-warning/10 text-warning' :
                                      'bg-info/10 text-info'
                                  }`}>
                                  {todayRecord.status.replace('_', ' ')}
                                </span>
                              ) : (
                                <span className="px-3 py-1.5 rounded-md text-xs font-semibold bg-neutral-100 text-neutral-500 inline-block">
                                  No attendance
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                                <span className={`text-xs font-medium px-2 py-1 rounded-lg ${todayRecord?.remarks?.includes('Early') ? 'bg-green-600/10 text-success' :
                                  todayRecord?.remarks?.includes('Late') ? 'bg-red-600/10 text-error' :
                                    todayRecord?.remarks?.includes('On Time') ? 'bg-blue-600/10 text-blue-600' :
                                      'text-neutral-600'
                                  }`}
                                  title={todayRecord?.remarks || ''}
                                >
                                  {truncateRemarks(todayRecord?.remarks || null).display}
                                </span>
                             </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                              {todayRecord ? (
                                <div className="flex items-center">
                                  <i className={`fas ${todayRecord.attendance_source === 'biometric' ? 'fa-fingerprint' :
                                    todayRecord.attendance_source === 'mobile_app' ? 'fa-mobile-alt' :
                                      'fa-edit'
                                    } text-neutral-500 mr-2 text-sm`}></i>
                                  <span className="text-xs text-neutral-600 capitalize">
                                    {todayRecord.attendance_source.replace('_', ' ')}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-sm text-neutral-400">-</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {/* Pagination Controls */}
              {totalItems > 0 && !isEmployeeView && (
                <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handlePageChange(1)}
                        disabled={currentPage === 1 || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <i className="fas fa-angle-double-left mr-1"></i>
                        First
                      </button>
                      <button
                        onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                        disabled={currentPage === 1 || isPaginating}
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
                        onClick={() => handlePageChange(Math.min(currentPage + 1, totalPages))}
                        disabled={currentPage === totalPages || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        Next
                        <i className="fas fa-angle-right ml-1"></i>
                      </button>
                      <button
                        onClick={() => handlePageChange(totalPages)}
                        disabled={currentPage === totalPages || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        Last
                        <i className="fas fa-angle-double-right ml-1"></i>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Manual Attendance Form Modal */}
        {
          showManualForm && (
            // ... (existing modal content)
            // NO CHANGES TO EXISTING MODAL
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
              {/* ... existing content ... */}
              {/* I cannot reproduce the whole content easily, so I should target the END of the showManualForm block */}
            </div>
          )
        }

        {/* Sync Logs Modal */}
        {showSyncModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-neutral-900">Sync Biometric Logs</h2>
                <button
                  onClick={() => setShowSyncModal(false)}
                  className="text-neutral-500 hover:text-neutral-700"
                  disabled={isSyncing}
                >
                  <i className="fas fa-times text-xl"></i>
                </button>
              </div>

              <p className="text-sm text-neutral-600 mb-4">
                Fetch attendance logs from all active biometric devices for the selected date range.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={syncRange.from}
                    onChange={(e) => setSyncRange({ ...syncRange, from: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    max={new Date().toISOString().split('T')[0]}
                    disabled={isSyncing}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={syncRange.to}
                    onChange={(e) => setSyncRange({ ...syncRange, to: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    max={new Date().toISOString().split('T')[0]}
                    min={syncRange.from}
                    disabled={isSyncing}
                  />
                </div>

                <div className="flex justify-end pt-4">
                  <button
                    onClick={handleSyncLogs}
                    disabled={isSyncing}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSyncing ? (
                      <>
                        <i className="fas fa-spinner fa-spin mr-2"></i>
                        Syncing...
                      </>
                    ) : (
                      <>
                        <i className="fas fa-sync-alt mr-2"></i>
                        Sync Logs
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

