import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'
import Loader from '../../components/Loader'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import { BiometricService } from '../../services/biometricService'
import { ShiftService } from '../../services/shiftService'
import { supabase } from '../../lib/supabase'

import FilterSlidebar, {
  type ZohoFilterData,
  type FieldFilter,
  type ZohoStyleFilterPanelHandle,
} from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import Swal from 'sweetalert2'
import type { AttendanceRecord, AttendanceSummary, AttendanceStatus, WorkingShift } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import { LeaveRequestService } from '../../services/leaveRequestService'
import { usePermissions } from '../../components/layout/permissions-context'
import { getItemsPerPageFromSearchParams } from '../../utils/pagination'
import { hasTeamVisibility } from '../../utils/teamVisibility'
import {
  filterHrmsRosterEmployees,
  hasPersonalHrmsSelfService,
  isHrmsTeamOnly,
} from '../../utils/hrmsTeamOnly'

// Sub-components
import MyAttendanceView from './attendance/MyAttendanceView'
import AttendanceRecordsTable from './attendance/AttendanceRecordsTable'

// Debounce hook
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
    to: new Date().toISOString().split('T')[0],
  })

  const [loading, setLoading] = useState(false)
  const hasInitiallyLoadedRef = useRef(false)
  const loadedForProfileOrgRef = useRef<string>('')
  const isLoadingRef = useRef(false)
  const effectRunCountRef = useRef(0)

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

  // Load card order from localStorage
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_attendance_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['total', 'present', 'absent', 'leave', 'late']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every((key) => defaultOrder.includes(key))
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
  const [employeeTodayAttendance, setEmployeeTodayAttendance] = useState<Map<string, AttendanceRecord>>(
    new Map(),
  )
  const [isCheckingIn, setIsCheckingIn] = useState(false)
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [manualForm] = useState({
    employee_id: '',
    date: new Date().toLocaleDateString('en-CA'),
    check_in_time: new Date().toTimeString().slice(0, 5),
    check_out_time: '',
    status: 'present' as AttendanceStatus,
    remarks: '',
  })

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    const fromParams = getItemsPerPageFromSearchParams(searchParams)
    return searchParams.has('perPage') ? fromParams : 10
  })
  const [isPaginating, setIsPaginating] = useState(false)

  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return
    setIsPaginating(true)
    setTimeout(() => {
      setCurrentPage(newPage)
      setIsPaginating(false)
    }, 150)
  }

  // Filter state
  const filterPanelRef = useRef<ZohoStyleFilterPanelHandle>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentTime, setCurrentTime] = useState(new Date())

  // Status filter state for stat cards
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>(
    searchParams.get('status') || 'all',
  )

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

  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  // Permission / role flags
  const canManageAttendance = profile?.role === 'hr' || hasPermission('manage_attendance')
  const isEmployee =
    profile?.role === 'agent' || profile?.role === 'manager' || profile?.role === 'other'
  const isManagerOrSupervisor = profile?.role === 'manager' || hasTeamVisibility(profile)
  const isTeamOnlyHrms = isHrmsTeamOnly(profile)
  const showMyTeamTabs = isManagerOrSupervisor && !isTeamOnlyHrms

  useEffect(() => {
    if (isTeamOnlyHrms) {
      setActiveTab('team')
    }
  }, [isTeamOnlyHrms])

  const isEmployeeView = useMemo(() => {
    if (profile?.role === 'organization' || profile?.role === 'administrator') {
      return false
    }
    if (isTeamOnlyHrms) {
      return false
    }
    // Users with My/Team tabs (managers, grant-based supervisors, HR with team visibility)
    if (showMyTeamTabs) {
      return activeTab === 'my'
    }
    if (profile?.role === 'hr') {
      return false
    }
    return hasPersonalHrmsSelfService(profile)
  }, [profile, showMyTeamTabs, activeTab, isTeamOnlyHrms])

  // Clear attendance filters from localStorage on mount
  useEffect(() => {
    localStorage.removeItem('filters-attendance')
  }, [])

  // Update current time every minute to refresh checkout countdown
  useEffect(() => {
    if (!todayAttendance || todayAttendance.check_out_time) return
    const interval = setInterval(() => {
      setCurrentTime(new Date())
    }, 60000)
    return () => clearInterval(interval)
  }, [todayAttendance])

  // Check if checkout is allowed (4 hours must pass)
  const canCheckOut = useMemo(() => {
    if (!todayAttendance) return false
    if (todayAttendance.check_out_time) return false
    if (!todayAttendance.check_in_time) return false
    const checkInTime = new Date(todayAttendance.check_in_time)
    const hoursSinceCheckIn = (currentTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60)
    return hoursSinceCheckIn >= 4
  }, [todayAttendance, currentTime])

  const timeUntilCheckoutAllowed = useMemo(() => {
    if (!todayAttendance || canCheckOut) return null
    if (todayAttendance.check_out_time) return null
    if (!todayAttendance.check_in_time) return null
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
    if (!isEmployee || isTeamOnlyHrms) return false
    if (!employeeShift) return false
    if (todayAttendance) return false
    if (!leaveDataLoaded) return false
    if (todayOnLeaveIds.has(profile?.id || '')) return false

    const now = new Date()
    const [endHour, endMinute] = employeeShift.end_time.split(':').map(Number)
    const shiftEndToday = new Date(now)
    shiftEndToday.setHours(endHour, endMinute, 0, 0)
    return now >= shiftEndToday
  }, [isEmployee, isTeamOnlyHrms, employeeShift, todayAttendance, todayOnLeaveIds, profile?.id, leaveDataLoaded])

  // Main data loading effect
  useEffect(() => {
    effectRunCountRef.current += 1

    const needsOrganizationLoading = profile?.role === 'administrator'

    if (profileLoading || (needsOrganizationLoading && organizationLoading)) {
      setLoading(false)
      return
    }

    if (!profile) {
      setLoading(false)
      hasInitiallyLoadedRef.current = true
      loadedForProfileOrgRef.current = ''
      isLoadingRef.current = false
      return
    }

    let effectiveOrgId: string | null

    if (profile.role === 'administrator') {
      if (organizationId === undefined) {
        setLoading(false)
        return
      }
      effectiveOrgId = organizationId || null
    } else {
      effectiveOrgId = profile.organization_id || profile.id
    }

    const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}-${selectedMonth}`

    if (loadedForProfileOrgRef.current === currentLoadKey && hasInitiallyLoadedRef.current) {
      setLoading(false)
      isLoadingRef.current = false
      return
    }

    if (isLoadingRef.current) {
      setLoading(false)
      return
    }

    const loadData = async () => {
      isLoadingRef.current = true

      if (!hasInitiallyLoadedRef.current) {
        setLoading(true)
      }

      try {
        const attendanceService = new AttendanceService(profile)
        const employeeService = new EmployeeService(profile)
        let allEmpIds: string[] = []

        const today = new Date()
        today.setHours(0, 0, 0, 0)

        if ((profile.role === 'agent' || profile.role === 'other') && !hasTeamVisibility(profile)) {
          // Agent-only view
          setEmployees([profile])
          setTotalEmployees(1)

          let todayRecords: AttendanceRecord[] = []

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

          const [yearStr, monthStr] = selectedMonth.split('-')
          const year = parseInt(yearStr, 10)
          const month = parseInt(monthStr, 10)
          const monthStart = new Date(year, month - 1, 1)
          monthStart.setHours(0, 0, 0, 0)
          const monthEnd = new Date(year, month, 0)
          monthEnd.setHours(23, 59, 59, 999)

          try {
            const summary = await attendanceService.getAttendanceSummaryByDateRange(
              profile.id,
              monthStart,
              monthEnd,
            )
            setAttendanceSummary(summary)
          } catch (error) {
            console.error('Error loading attendance summary:', error)
          }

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

          try {
            const records = await attendanceService.getAttendanceRecords(
              profile.id,
              monthStart,
              monthEnd,
            )
            records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            setAttendanceRecords(records)

            const todayRecordFromHistory = records.find((r) => {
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
            setTodayPresent(0)
            setTodayAbsent(1)
          }
        } else if (profile.role === 'manager' || hasTeamVisibility(profile)) {
          // Manager / Supervisor view
          const rawEmps = await employeeService.getEmployeesByOrganization(
            effectiveOrgId as string,
            { roles: ['manager', 'agent', 'hr', 'other'], for_hrms_roster: true },
          )
          const emps = filterHrmsRosterEmployees(
            rawEmps.filter((e) => !e.status || e.status === 'active'),
          )
          setEmployees(emps)
          setTotalEmployees(emps.length)

          const empIds = emps.map((e) => e.id)
          allEmpIds = empIds

          const [yearStr, monthStr] = selectedMonth.split('-')
          const year = parseInt(yearStr, 10)
          const month = parseInt(monthStr, 10)
          const monthStart = new Date(year, month - 1, 1)
          monthStart.setHours(0, 0, 0, 0)
          const monthEnd = new Date(year, month, 0)
          monthEnd.setHours(23, 59, 59, 999)

          if (!isTeamOnlyHrms) {
            try {
              const todayRecords = await attendanceService.getAttendanceRecords(profile.id, today, today)
              setTodayAttendance(todayRecords.length > 0 ? todayRecords[0] : null)
            } catch (error) {
              console.error('Error loading today attendance:', error)
              setTodayAttendance(null)
            }

            try {
              const summary = await attendanceService.getAttendanceSummaryByDateRange(
                profile.id,
                monthStart,
                monthEnd,
              )
              setAttendanceSummary(summary)
            } catch (error) {
              console.error('Error loading attendance summary:', error)
            }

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
          } else {
            setTodayAttendance(null)
            setAttendanceSummary(null)
            setEmployeeShift(null)
          }

          if (empIds.length > 0) {
            try {
              const bulkTodayRecords = await attendanceService.getBulkAttendanceRecords(
                empIds,
                today,
                today,
              )
              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              bulkTodayRecords.forEach((r) => todayAttendanceMap.set(r.user_id, r))

              let presentCount = 0
              let absentCount = 0

              for (const emp of emps) {
                const record = todayAttendanceMap.get(emp.id)
                if (record) {
                  if (record.status === 'present' || record.status === 'half_day') presentCount++
                  else if (record.status === 'absent') absentCount++
                } else {
                  absentCount++
                }
              }

              setTodayPresent(presentCount)
              setTodayAbsent(absentCount)
              setEmployeeTodayAttendance(todayAttendanceMap)

              if (!isTeamOnlyHrms) {
                const ownRecord = todayAttendanceMap.get(profile.id)
                if (ownRecord) setTodayAttendance(ownRecord)
              }
            } catch (error) {
              console.error('Error loading bulk today attendance:', error)
            }

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(
                empIds,
                monthStart,
                monthEnd,
              )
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
          const organizationIdForOrg = profile.organization_id || profile.id
          const rawEmps = await employeeService.getEmployeesByOrganization(organizationIdForOrg, {
            roles: ['manager', 'agent', 'hr', 'other'],
            for_hrms_roster: true,
          })
          const emps = filterHrmsRosterEmployees(
            rawEmps.filter((e) => !e.status || e.status === 'active'),
          )
          setEmployees(emps)
          setTotalEmployees(emps.length)

          const empIds = emps.map((e) => e.id)
          allEmpIds = empIds

          if (empIds.length > 0) {
            try {
              const todayRecords = await attendanceService.getBulkAttendanceRecords(empIds, today, today)
              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              todayRecords.forEach((r) => todayAttendanceMap.set(r.user_id, r))

              let presentCount = 0
              let absentCount = 0
              for (const emp of emps) {
                const record = todayAttendanceMap.get(emp.id)
                if (record) {
                  if (record.status === 'present' || record.status === 'half_day') presentCount++
                  else if (record.status === 'absent') absentCount++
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

            const startDate = new Date()
            startDate.setMonth(startDate.getMonth() - 3)
            startDate.setDate(1)
            startDate.setHours(0, 0, 0, 0)
            const endDate = new Date()
            endDate.setHours(23, 59, 59, 999)

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(
                empIds,
                startDate,
                endDate,
              )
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
          const rawEmps = await employeeService.getEmployeesByOrganization(
            effectiveOrgId as string,
            { roles: ['manager', 'agent', 'hr', 'other'], for_hrms_roster: true },
          )
          const emps = filterHrmsRosterEmployees(
            rawEmps.filter((e) => !e.status || e.status === 'active'),
          )
          setEmployees(emps)
          setTotalEmployees(emps.length)

          const empIds = emps.map((e) => e.id)
          allEmpIds = empIds

          if (empIds.length > 0) {
            try {
              const todayRecords = await attendanceService.getBulkAttendanceRecords(empIds, today, today)
              const todayAttendanceMap = new Map<string, AttendanceRecord>()
              todayRecords.forEach((r) => todayAttendanceMap.set(r.user_id, r))

              let presentCount = 0
              let absentCount = 0
              for (const emp of emps) {
                const record = todayAttendanceMap.get(emp.id)
                if (record) {
                  if (record.status === 'present' || record.status === 'half_day') presentCount++
                  else if (record.status === 'absent') absentCount++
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

            const startDate = new Date()
            startDate.setMonth(startDate.getMonth() - 3)
            startDate.setDate(1)
            startDate.setHours(0, 0, 0, 0)
            const endDate = new Date()
            endDate.setHours(23, 59, 59, 999)

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(
                empIds,
                startDate,
                endDate,
              )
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
          if (effectiveOrgId) {
            const rawEmps = await employeeService.getEmployeesByOrganization(effectiveOrgId, {
              roles: ['manager', 'agent', 'hr', 'other'],
              for_hrms_roster: true,
            })
            const emps = filterHrmsRosterEmployees(
              rawEmps.filter((e) => !e.status || e.status === 'active'),
            )
            setEmployees(emps)
            setTotalEmployees(emps.length)

            const empIds = emps.map((e) => e.id)
            allEmpIds = empIds

            if (empIds.length > 0) {
              try {
                const todayRecords = await attendanceService.getBulkAttendanceRecords(
                  empIds,
                  today,
                  today,
                )
                const todayAttendanceMap = new Map<string, AttendanceRecord>()
                todayRecords.forEach((r) => todayAttendanceMap.set(r.user_id, r))

                let presentCount = 0
                let absentCount = 0
                for (const emp of emps) {
                  const record = todayAttendanceMap.get(emp.id)
                  if (record) {
                    if (record.status === 'present' || record.status === 'half_day') presentCount++
                    else if (record.status === 'absent') absentCount++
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

              const startDate = new Date()
              startDate.setMonth(startDate.getMonth() - 3)
              startDate.setDate(1)
              startDate.setHours(0, 0, 0, 0)
              const endDate = new Date()
              endDate.setHours(23, 59, 59, 999)

              try {
                const allRecords = await attendanceService.getBulkAttendanceRecords(
                  empIds,
                  startDate,
                  endDate,
                )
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
            setEmployees([])
            setTotalEmployees(0)
          }
        }

        // Load leaves for today
        if (allEmpIds.length > 0) {
          const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
          try {
            const leaveRequestService = new LeaveRequestService(profile)
            const result = await leaveRequestService.getLeaveRequests({
              organizationId: effectiveOrgId as string,
              status: 'approved',
            })

            if (result.success && result.data) {
              const activeLeaves = result.data.filter((leave) => {
                if (!allEmpIds.includes(leave.user_id)) return false

                if (leave.is_short_leave) {
                  return leave.sl_date === todayStr
                } else {
                  return (
                    leave.start_date &&
                    leave.end_date &&
                    todayStr >= leave.start_date &&
                    todayStr <= leave.end_date
                  )
                }
              })

              const leaveIds = new Set<string>(activeLeaves.map((leave) => leave.user_id))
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
  }, [profile, profile?.id, organizationId, profileLoading, organizationLoading, selectedMonth, isTeamOnlyHrms])

  // Auto-mark absent for current employee if shift ended
  useEffect(() => {
    if (!shouldAutoMarkAbsent) return

    const markAsAbsent = async () => {
      if (!profile) return
      try {
        const now = new Date()
        const dateStr = now.toISOString().split('T')[0]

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
            break_duration_minutes: 0,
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
        setAttendanceRecords((prev) => {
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

  // Auto-mark employees absent for admin/HR views
  useEffect(() => {
    if (profileLoading || !profile || isEmployeeView) return
    if (!employees || employees.length === 0) return
    if (profile.role === 'administrator' && !organizationId) return

    const autoMarkAbsent = async () => {
      const now = new Date()
      const todayStr = now.toISOString().split('T')[0]

      for (const emp of employees) {
        if (todayOnLeaveIds.has(emp.id)) continue

        if (emp.shift_id) {
          const existingRecord = employeeTodayAttendance.get(emp.id)
          if (existingRecord) continue

          try {
            const shiftService = new ShiftService(emp)
            const shift = await shiftService.getShiftById(emp.shift_id)
            if (!shift) continue

            const [endHour, endMinute] = shift.end_time.split(':').map(Number)
            const shiftEndToday = new Date(now)
            shiftEndToday.setHours(endHour, endMinute, 0, 0)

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
                  break_duration_minutes: 0,
                })
                .select()
                .single()

              if (!error && newRecord) {
                setEmployeeTodayAttendance((prev) => {
                  const updated = new Map(prev)
                  updated.set(emp.id, newRecord)
                  return updated
                })
                setTodayAbsent((prev) => prev + 1)
              }
            }
          } catch (error) {
            console.error('Error checking shift for employee:', emp.id, error)
          }
        }
      }
    }

    const timer = setTimeout(autoMarkAbsent, 2000)
    return () => clearTimeout(timer)
  }, [profile, isEmployeeView, employees, organizationId, profileLoading, employeeTodayAttendance, todayOnLeaveIds])

  // Fetch available shifts for organization (non-employee roles)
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
      .then((shifts) => setAvailableShifts(shifts))
      .catch((err) => console.error('Error loading shifts for filter:', err))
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

  // Calculate late employees
  useEffect(() => {
    const lateIds = new Set<string>()
    employeeTodayAttendance.forEach((record, userId) => {
      const remarks = record.remarks?.toLowerCase() || ''
      const isLateRemark = remarks.includes('late')
      const isEarlyRemark = remarks.includes('early')
      const isOnTimeRemark = remarks.includes('on time') || remarks.includes('on-time')

      if (isLateRemark) {
        lateIds.add(userId)
      } else if (!isEarlyRemark && !isOnTimeRemark && record.check_in_time) {
        const checkInTime = new Date(record.check_in_time)
        const todayNow = new Date()
        const thresholdTime = new Date(todayNow)
        thresholdTime.setHours(9, 30, 0, 0)

        if (checkInTime > thresholdTime) {
          lateIds.add(userId)
        }
      }
    })
    setTodayLate(lateIds.size)
    setTodayLateIds(lateIds)
  }, [employeeTodayAttendance])

  // Sync todayAttendance from attendanceRecords if not set
  useEffect(() => {
    if (isEmployee && !todayAttendance && attendanceRecords.length > 0 && profile) {
      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const todayRecord = attendanceRecords.find((r) => {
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

  // Filter employees based on search, status, shifts, zoho filters
  const filteredEmployees = useMemo(() => {
    let filtered = filterHrmsRosterEmployees([...employees])

    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter((emp) => {
        const employeeName = emp?.name?.toLowerCase() || ''
        const employeeEmail = emp?.email?.toLowerCase() || ''
        const todayRecord = employeeTodayAttendance.get(emp.id)
        const status = todayRecord?.status?.toLowerCase() || ''
        const source = todayRecord?.attendance_source?.toLowerCase() || ''

        return (
          employeeName.includes(searchLower) ||
          employeeEmail.includes(searchLower) ||
          status.includes(searchLower) ||
          source.includes(searchLower)
        )
      })
    }

    if (selectedStatusFilter !== 'all') {
      filtered = filtered.filter((emp) => {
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

    if (selectedShiftIds.length > 0) {
      filtered = filtered.filter((emp) => {
        const empShiftId = emp.shift_id || null
        if (selectedShiftIds.includes('__unassigned__')) {
          if (!empShiftId) return true
          return selectedShiftIds.filter((id) => id !== '__unassigned__').includes(empShiftId)
        }
        return empShiftId ? selectedShiftIds.includes(empShiftId) : false
      })
    }

    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          if (filter.field === 'user_id') {
            filtered =
              filter.operator === 'include'
                ? filtered.filter((emp) => filterValues.includes(emp.id))
                : filtered.filter((emp) => !filterValues.includes(emp.id))
          } else if (filter.field === 'status') {
            filtered =
              filter.operator === 'include'
                ? filtered.filter((emp) => {
                    const todayRecord = employeeTodayAttendance.get(emp.id)
                    const status = todayRecord?.status || 'absent'
                    if (status === 'absent' && filterValues.includes('no_attendance')) return true
                    if (!todayRecord && filterValues.includes('no_attendance')) return true
                    return filterValues.includes(status)
                  })
                : filtered.filter((emp) => {
                    const todayRecord = employeeTodayAttendance.get(emp.id)
                    const status = todayRecord?.status || 'absent'
                    if (status === 'absent' && filterValues.includes('no_attendance')) return false
                    if (!todayRecord && filterValues.includes('no_attendance')) return false
                    return !filterValues.includes(status)
                  })
          } else if (filter.field === 'attendance_source') {
            filtered =
              filter.operator === 'include'
                ? filtered.filter((emp) => {
                    const todayRecord = employeeTodayAttendance.get(emp.id)
                    return todayRecord && filterValues.includes(todayRecord.attendance_source)
                  })
                : filtered.filter((emp) => {
                    const todayRecord = employeeTodayAttendance.get(emp.id)
                    return !todayRecord || !filterValues.includes(todayRecord.attendance_source)
                  })
          }
        } else if (
          filter.type === 'daterange' &&
          filter.value &&
          typeof filter.value === 'object' &&
          'from' in filter.value &&
          'to' in filter.value
        ) {
          const fromDate = filter.value.from ? new Date(filter.value.from) : null
          const toDate = filter.value.to ? new Date(filter.value.to) : null
          const today = new Date()
          today.setHours(0, 0, 0, 0)

          if (fromDate || toDate) {
            filtered = filtered.filter((_emp) => {
              if (fromDate && today < fromDate) return false
              if (toDate && today > toDate) return false
              return true
            })
          }
        }
      })
    }

    return filtered
  }, [
    employees,
    zohoFilters,
    debouncedSearchTerm,
    employeeTodayAttendance,
    selectedStatusFilter,
    selectedShiftIds,
    todayOnLeaveIds,
    todayLateIds,
  ])

  // Pagination
  const totalItems = filteredEmployees.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedEmployees = filteredEmployees.slice(startIndex, endIndex)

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
    return zohoFilters.fieldFilters.filter((f) => {
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      if (
        f.type === 'daterange' &&
        f.value &&
        typeof f.value === 'object' &&
        'from' in f.value &&
        'to' in f.value
      ) {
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

      let autoRemarks: string = ''
      if (employeeShift) {
        autoRemarks = ShiftService.computeShiftRemark(now, employeeShift)
      }

      const newRecord = await attendanceService.markAttendance(profile.id, now, 'manual', {
        remarks: autoRemarks,
      })

      setTodayAttendance(newRecord)
      const todayAttendanceMap = new Map<string, AttendanceRecord>()
      todayAttendanceMap.set(profile.id, newRecord)
      setEmployeeTodayAttendance(todayAttendanceMap)

      setAttendanceRecords((prev) => {
        const updated = [newRecord, ...prev]
        updated.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        return updated
      })

      void Swal.fire({
        title: 'Success!',
        text: 'Check-in marked successfully',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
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
        position: 'top-end',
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
        remarks: 'Manual check-out',
      })

      const updatedRecord = { ...todayAttendance, check_out_time: now.toISOString() }
      setTodayAttendance(updatedRecord)
      const todayAttendanceMap = new Map<string, AttendanceRecord>()
      todayAttendanceMap.set(profile.id, updatedRecord)
      setEmployeeTodayAttendance(todayAttendanceMap)

      setAttendanceRecords((prev) => {
        const updated = prev.map((r) => (r.id === todayAttendance.id ? updatedRecord : r))
        updated.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        return updated
      })

      void Swal.fire({
        title: 'Success!',
        text: 'Check-out marked successfully',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      })
    } catch (error) {
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to mark check-out',
        icon: 'error',
        confirmButtonText: 'OK',
      })
    } finally {
      setIsCheckingOut(false)
    }
  }

  // Sync Logs handler
  const handleSyncLogs = async () => {
    if (!profile || !organizationId) return

    setIsSyncing(true)
    try {
      const biometricService = new BiometricService(profile)
      const devices = await biometricService.getBiometricDevices(organizationId)
      const activeDevices = devices.filter((d) => d.is_active)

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
        icon: successCount > 0 ? 'success' : 'error',
      })

      setShowSyncModal(false)
      window.location.reload()
    } catch (error) {
      console.error('Error syncing logs:', error)
      await Swal.fire('Error', 'Failed to start sync process', 'error')
    } finally {
      setIsSyncing(false)
    }
  }

  // Loading guard
  const needsOrganizationLoading = profile?.role === 'administrator'
  const isHooksLoading = profileLoading || (needsOrganizationLoading && organizationLoading)
  const shouldShowLoader = isHooksLoading || (loading && !hasInitiallyLoadedRef.current)

  const currentHour = currentTime.getHours()
  const isWithinMarkingHours = currentHour >= 9 && currentHour < 20

  // Unused reference to keep manualForm accessible in component scope for future use
  void manualForm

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
              organizationId={
                profile?.role === 'administrator'
                  ? organizationId || undefined
                  : profile?.organization_id || undefined
              }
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
                    <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                      Attendance Management
                    </h1>
                    <p className="text-neutral-600 text-lg">
                      Track and manage employee attendance
                    </p>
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
            {showMyTeamTabs && (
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

            {/* Personal View (Employee / Manager "My" tab) */}
            {isEmployeeView && (
              <MyAttendanceView
                todayAttendance={todayAttendance}
                attendanceRecords={attendanceRecords.filter(
                  (r) => r.user_id === profile?.id,
                )}
                attendanceSummary={attendanceSummary}
                employeeShift={employeeShift}
                selectedMonth={selectedMonth}
                selectedMonthLabel={selectedMonthLabel}
                monthOptions={monthOptions}
                isCheckingIn={isCheckingIn}
                isCheckingOut={isCheckingOut}
                canCheckOut={canCheckOut}
                timeUntilCheckoutAllowed={timeUntilCheckoutAllowed}
                isWithinMarkingHours={isWithinMarkingHours}
                canViewPreviousMonth={hasPermission('view_previous_month_attendance')}
                canManageAttendance={canManageAttendance}
                zohoFilters={zohoFilters}
                onCheckIn={handleCheckIn}
                onCheckOut={handleCheckOut}
                onMonthChange={setSelectedMonth}
              />
            )}

            {/* Team / HR / Org View */}
            {!isEmployeeView && (
              <AttendanceRecordsTable
                employees={employees}
                paginatedEmployees={paginatedEmployees}
                filteredEmployees={filteredEmployees}
                employeeTodayAttendance={employeeTodayAttendance}
                todayOnLeaveIds={todayOnLeaveIds}
                todayLateIds={todayLateIds}
                totalEmployees={totalEmployees}
                todayPresent={todayPresent}
                todayAbsent={todayAbsent}
                todayOnLeave={todayOnLeave}
                todayLate={todayLate}
                cardOrder={cardOrder}
                draggedIndex={draggedIndex}
                dragOverIndex={dragOverIndex}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
                onDrop={handleDrop}
                selectedStatusFilter={selectedStatusFilter}
                onStatusFilterChange={setSelectedStatusFilter}
                itemsPerPage={itemsPerPage}
                isPaginating={isPaginating}
                onItemsPerPageChange={setItemsPerPage}
                availableShifts={availableShifts}
                selectedShiftIds={selectedShiftIds}
                showShiftDropdown={showShiftDropdown}
                shiftDropdownRef={shiftDropdownRef}
                onShiftFilterToggle={() => setShowShiftDropdown((prev) => !prev)}
                onShiftSelect={(shiftId) =>
                  setSelectedShiftIds((prev) =>
                    prev.includes(shiftId) ? prev.filter((id) => id !== shiftId) : [...prev, shiftId],
                  )
                }
                onShiftClear={() => setSelectedShiftIds([])}
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                onPageChange={handlePageChange}
              />
            )}
          </div>
        </div>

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
                  <label className="block text-sm font-medium text-neutral-700 mb-1">From Date</label>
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
                  <label className="block text-sm font-medium text-neutral-700 mb-1">To Date</label>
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
  )
}
