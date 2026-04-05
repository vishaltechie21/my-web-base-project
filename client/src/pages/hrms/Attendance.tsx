import { useState, useEffect, useMemo, useRef } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'
import Loader from '../../components/Loader'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import { BiometricService } from '../../services/biometricService'

import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import NavbarActionsPortal from '../../components/layout/NavbarActionsPortal'
import Swal from 'sweetalert2'
import type { AttendanceRecord, AttendanceSummary, AttendanceStatus } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import { usePermissions } from '../../components/layout/permissions-context'
import { StatCard } from '../../components/StatCard'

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
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const { hasPermission } = usePermissions()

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
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null)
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

  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [isFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentTime, setCurrentTime] = useState(new Date())

  // Status filter state for stat cards
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all')

  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  // Define permission/role-based flags early (before useEffects that use them)
  // Organizations should only monitor attendance; HR or users with manage_attendance can manage attendance
  const canManageAttendance = (profile?.role === 'hr') || hasPermission('manage_attendance')
  const isEmployee = profile?.role === 'agent' || profile?.role === 'manager' || profile?.role === 'other'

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

    const checkInTime = new Date(todayAttendance.check_in_time)
    const hoursSinceCheckIn = (currentTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60)

    return hoursSinceCheckIn >= 4
  }, [todayAttendance, currentTime])

  // Calculate time remaining until checkout is allowed (for all roles)
  const timeUntilCheckoutAllowed = useMemo(() => {
    if (!todayAttendance || canCheckOut) return null
    if (todayAttendance.check_out_time) return null

    const checkInTime = new Date(todayAttendance.check_in_time)
    const hoursSinceCheckIn = (currentTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60)
    const hoursRemaining = Math.max(0, 4 - hoursSinceCheckIn)

    if (hoursRemaining <= 0) return null

    const hours = Math.floor(hoursRemaining)
    const minutes = Math.floor((hoursRemaining - hours) * 60)

    return { hours, minutes }
  }, [todayAttendance, canCheckOut, currentTime])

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
    const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}`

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
        const attendanceService = new AttendanceService(profile!)
        const employeeService = new EmployeeService(profile!)

        // Get today's date
        const today = new Date()
        today.setHours(0, 0, 0, 0)

        // For agents, managers, and other role users, show only their own attendance
        if (profile.role === 'agent' || profile.role === 'manager' || profile.role === 'other') {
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

          // Load monthly summary for current user
          try {
            const now = new Date()
            const summary = await attendanceService.getAttendanceSummary(profile.id, now.getMonth() + 1, now.getFullYear())
            setAttendanceSummary(summary)
          } catch (error) {
            console.error('Error loading attendance summary:', error)
          }

          // Load all attendance records for the current user (last 3 months)
          const startDate = new Date()
          startDate.setMonth(startDate.getMonth() - 3)
          startDate.setDate(1)
          startDate.setHours(0, 0, 0, 0)
          const endDate = new Date()
          endDate.setHours(23, 59, 59, 999)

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
          // For HR, load only employees assigned to this HR (hr_manager_id)
          const { data: hrEmployees, error } = await import('../../lib/supabase').then(({ supabase }) =>
            supabase
              .from('users')
              .select('*')
              .eq('hr_manager_id', profile.id)
              .in('role', ['manager', 'agent'])
          )

          if (error) {
            console.error('Error loading HR employees:', error)
            setEmployees([])
            setTotalEmployees(0)
          } else {
            const rawEmps = (hrEmployees || []) as unknown as CrmUserProfile[]
            const emps = rawEmps.filter(e => !e.status || e.status === 'active')
            setEmployees(emps)
            setTotalEmployees(emps.length)

            const empIds = emps.map(e => e.id)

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

              // Note: HR Logic was seemingly only fetching today's attendance in original code loop?
              // Wait, original code strictly didn't have the history fetch block for HR?
              // Looking at lines 357-405, it only had today's loop.
              // But generally users want to see the table.
              // I will Add the history bulk fetch here too for consistency, unless it wasn't there for a reason. 
              // The table relies on `attendanceRecords`. If I don't set it, the table is empty for HR.
              // Assuming it's desired:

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
  }, [profile, profile?.id, organizationId, profileLoading, organizationLoading])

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
          return todayRecord?.status === 'present'
        } else if (selectedStatusFilter === 'absent') {
          return !todayRecord || todayRecord.status === 'absent'
        }
        return true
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
  }, [employees, zohoFilters, debouncedSearchTerm, employeeTodayAttendance, selectedStatusFilter])

  const handleApplyFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    setShowFilters(false)
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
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
      const hours = now.getHours()
      const minutes = now.getMinutes()
      const isEarly = hours < 9 || (hours === 9 && minutes < 40)
      const autoRemarks = isEarly ? 'Early came' : 'Late came'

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
          const { supabase } = await import('../../lib/supabase')
          const { error } = await supabase
            .from('attendance')
            .update(updates)
            .eq('id', record.id)

          if (error) throw error
        }
      } else {
        // Determine early/late remarks if none provided
        let remarks = manualForm.remarks
        if (!remarks) {
          const hours = checkInDateTime.getHours()
          const minutes = checkInDateTime.getMinutes()
          const isEarly = hours < 9 || (hours === 9 && minutes < 40)
          remarks = isEarly ? 'Early came' : 'Late came'
        }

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
    <div className="flex min-h-full bg-neutral-50">
      {/* Filter Sidebar */}
      {showFilters && (
        <div
          className={`${(isFilterCollapsed && !isFilterHovered) ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <FilterSlidebar
            entityType="attendance"
            userRole={profile?.role || 'agent'}
            userId={profile?.id || ''}
            organizationId={profile?.role === 'administrator' ? (organizationId || undefined) : profile?.organization_id || undefined}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            activeFilterCount={activeFilterCount}
            isCollapsed={isFilterCollapsed && !isFilterHovered}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1">
        <div className="mx-auto w-full max-w-7xl p-6">
          
          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-calendar-check text-white text-xl"></i>
                </div>
                <h1 className="text-4xl font-bold text-neutral-800">Attendance Management</h1>
              </div>

              
              <div className="flex items-center gap-3">
                
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search attendance by employee, status, source, or date..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                
                {canManageAttendance && (
                  <button
                    onClick={() => setShowSyncModal(true)}
                    className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50"
                  >
                    <i className="fas fa-sync-alt mr-2 text-primary"></i>
                    Sync Logs
                  </button>
                )}


