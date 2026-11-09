import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import Loader from '@shared/components/Loader'
import PageBanner from '@shared/components/ui/PageBanner'
import { StatCard } from '@shared/components/StatCards'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import { BiometricService } from '../../services/biometricService'
import { ShiftService } from '../../services/shiftService'
import { supabase } from '@core/supabase/client'

import FilterSlidebar, {
  type ZohoFilterData,
  type ZohoStyleFilterPanelHandle,
} from '@shared/components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '@shared/components/filters/ActiveFiltersIndicator'
import Swal from 'sweetalert2'
import type { AttendanceRecord, AttendanceSummary, AttendanceStatus, WorkingShift, LeaveRequest } from '../../types/hrms'
import type { CrmUserProfile } from '@shared/types/user'
import { LeaveRequestService } from '../../services/leaveRequestService'
import { usePermissions } from '@core/auth/permissions-context'
import { getItemsPerPageFromSearchParams } from '@shared/utils/pagination'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import {
  filterHrmsRosterEmployees,
  hasPersonalHrmsSelfService,
  isHrmsTeamOnly,
} from '@shared/utils/hrmsTeamOnly'
import { pageAgentsFromUserRows } from '@shared/utils/pageAgentOptions'

// Sub-components
import MyAttendanceView from './attendance/MyAttendanceView'
import AttendanceRecordsTable, { type AttendanceDisplayRecord } from './attendance/AttendanceRecordsTable'
import MonthlyAttendanceSpreadsheet from './attendance/MonthlyAttendanceSpreadsheet'
import EmployeeMonthlyAttendanceView from './attendance/EmployeeMonthlyAttendanceView'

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
  const [_totalEmployees, setTotalEmployees] = useState(0)
  const [_todayPresent, setTodayPresent] = useState(0)
  const [_todayAbsent, setTodayAbsent] = useState(0)
  const [_todayOnLeave, setTodayOnLeave] = useState(0)
  const [todayOnLeaveIds, setTodayOnLeaveIds] = useState<Set<string>>(new Set())
  const [leaveDataLoaded, setLeaveDataLoaded] = useState(false)
  const [_todayLate, setTodayLate] = useState(0)
  const [todayLateIds, setTodayLateIds] = useState<Set<string>>(new Set())
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null)
  const [allApprovedLeaves, setAllApprovedLeaves] = useState<LeaveRequest[]>([])
  const [attendanceViewMode, setAttendanceViewMode] = useState<'sheet' | 'emp_monthly'>('sheet')
  const [selectedEmpIdForMonthlyView, setSelectedEmpIdForMonthlyView] = useState<string>('')

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['present', 'late', 'leave', 'total', 'absent'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_attendance_metrics_order_v2_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['present', 'late', 'leave', 'total', 'absent']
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
      setCardOrder(['present', 'late', 'leave', 'total', 'absent'])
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
      localStorage.setItem(`hrms_attendance_metrics_order_v2_${profile.role}`, JSON.stringify(newOrder))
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
  const isOrgOrAdmin = profile?.role === 'organization' || profile?.role === 'administrator'
  const showMyTeamTabs = isManagerOrSupervisor && !isTeamOnlyHrms && !isOrgOrAdmin

  useEffect(() => {
    if (isTeamOnlyHrms || isOrgOrAdmin) {
      setActiveTab('team')
    }
  }, [isTeamOnlyHrms, isOrgOrAdmin])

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

  // Parse active date range from filters
  const activeDateRange = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return null
    const dateRangeFilter = zohoFilters.fieldFilters.find(f => f.id === 'date_range' && f.active)
    if (dateRangeFilter && dateRangeFilter.value && typeof dateRangeFilter.value === 'object') {
      const { from, to } = dateRangeFilter.value as { from?: string; to?: string }
      if (from || to) {
        return { from: from || null, to: to || null }
      }
    }
    return null
  }, [zohoFilters])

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

    const fromStr = activeDateRange?.from || 'none'
    const toStr = activeDateRange?.to || 'none'
    const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}-${selectedMonth}-${fromStr}-${toStr}`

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

        const [yearStr, monthStr] = selectedMonth.split('-')
        const year = parseInt(yearStr, 10)
        const month = parseInt(monthStr, 10)
        const monthStart = new Date(year, month - 1, 1)
        monthStart.setHours(0, 0, 0, 0)
        const monthEnd = new Date(year, month, 0)
        monthEnd.setHours(23, 59, 59, 999)

        let startToQuery = monthStart
        let endToQuery = monthEnd

        if (profile.role === 'organization' || profile.role === 'hr' || profile.role === 'administrator') {
          // Defaults for Org/HR/Admin bulk history fetch (ensuring selectedMonth + 3 months)
          const threeMonthsAgo = new Date()
          threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3)
          threeMonthsAgo.setDate(1)
          threeMonthsAgo.setHours(0, 0, 0, 0)
          
          startToQuery = monthStart < threeMonthsAgo ? monthStart : threeMonthsAgo
          endToQuery = monthEnd > today ? monthEnd : today
          endToQuery.setHours(23, 59, 59, 999)
        }

        if (activeDateRange) {
          if (activeDateRange.from) {
            startToQuery = new Date(activeDateRange.from)
          } else {
            startToQuery = new Date(0)
          }
          if (activeDateRange.to) {
            endToQuery = new Date(activeDateRange.to)
          } else {
            endToQuery = new Date()
          }
          startToQuery.setHours(0, 0, 0, 0)
          endToQuery.setHours(23, 59, 59, 999)
        }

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

          try {
            const summary = await attendanceService.getAttendanceSummaryByDateRange(
              profile.id,
              startToQuery,
              endToQuery,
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
              startToQuery,
              endToQuery,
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
                startToQuery,
                endToQuery,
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
                startToQuery,
                endToQuery,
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

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(
                empIds,
                startToQuery,
                endToQuery,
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

            try {
              const allRecords = await attendanceService.getBulkAttendanceRecords(
                empIds,
                startToQuery,
                endToQuery,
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

              try {
                const allRecords = await attendanceService.getBulkAttendanceRecords(
                  empIds,
                  startToQuery,
                  endToQuery,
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

        // Load leaves
        if (allEmpIds.length > 0) {
          const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
          try {
            const leaveRequestService = new LeaveRequestService(profile)
            const result = await leaveRequestService.getLeaveRequests({
              organizationId: effectiveOrgId as string,
              status: 'approved',
            })

            if (result.success && result.data) {
              setAllApprovedLeaves(result.data)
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
            } else {
              setAllApprovedLeaves([])
              setLeaveDataLoaded(true)
            }
          } catch (error) {
            console.error('Error loading leaves:', error)
            setAllApprovedLeaves([])
            setLeaveDataLoaded(true)
          }
        } else {
          setAllApprovedLeaves([])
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
  }, [profile, profile?.id, organizationId, profileLoading, organizationLoading, selectedMonth, isTeamOnlyHrms, activeDateRange])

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

  // Construct unified display records list
  const displayRecords = useMemo((): AttendanceDisplayRecord[] => {
    // Parse date range filter if active
    let activeDateRange: { from: string | null; to: string | null } | null = null
    if (zohoFilters?.fieldFilters) {
      const dateRangeFilter = zohoFilters.fieldFilters.find(f => f.id === 'date_range' && f.active)
      if (dateRangeFilter && dateRangeFilter.value && typeof dateRangeFilter.value === 'object') {
        const { from, to } = dateRangeFilter.value as { from?: string; to?: string }
        if (from || to) {
          activeDateRange = { from: from || null, to: to || null }
        }
      }
    }

    const todayStr = new Date().toISOString().split('T')[0]

    if (activeDateRange) {
      // 1. History View: Map over queried attendanceRecords and associate with employee
      const mapped = attendanceRecords.map((record): AttendanceDisplayRecord | null => {
        const employee = employees.find((emp) => emp.id === record.user_id)
        if (!employee) return null

        // Check if late
        const remarks = record.remarks?.toLowerCase() || ''
        const isLateRemark = remarks.includes('late')
        const isEarlyRemark = remarks.includes('early')
        const isOnTimeRemark = remarks.includes('on time') || remarks.includes('on-time')
        let isLate = false

        if (isLateRemark) {
          isLate = true
        } else if (!isEarlyRemark && !isOnTimeRemark && record.check_in_time) {
          const checkInTime = new Date(record.check_in_time)
          const thresholdTime = new Date(checkInTime)
          thresholdTime.setHours(9, 30, 0, 0)
          if (checkInTime > thresholdTime) {
            isLate = true
          }
        }

        return {
          id: record.id,
          employee,
          date: record.date,
          check_in_time: record.check_in_time,
          check_out_time: record.check_out_time,
          total_work_hours: record.total_work_hours,
          status: record.status as AttendanceStatus | 'no_attendance',
          remarks: record.remarks,
          attendance_source: record.attendance_source,
          isLate,
        }
      })

      return mapped.filter((r): r is AttendanceDisplayRecord => r !== null)
    } else {
      // 2. Default Today View: Map over all employees and get today's status
      return employees.map((emp) => {
        const record = employeeTodayAttendance.get(emp.id)
        const isLeave = todayOnLeaveIds.has(emp.id)
        const isLate = todayLateIds.has(emp.id)

        return {
          id: record?.id || `placeholder-${emp.id}`,
          employee: emp,
          date: todayStr,
          check_in_time: record?.check_in_time || null,
          check_out_time: record?.check_out_time || null,
          total_work_hours: record?.total_work_hours || null,
          status: (record?.status || (isLeave ? 'on_leave' : 'no_attendance')) as AttendanceStatus | 'no_attendance',
          remarks: record?.remarks || null,
          attendance_source: record?.attendance_source || null,
          isLate,
        }
      })
    }
  }, [attendanceRecords, employees, employeeTodayAttendance, todayOnLeaveIds, todayLateIds, zohoFilters])

  // Filter display records based on search, shifts, zoho filters (but NOT selectedStatusFilter)
  const recordsBeforeStatusFilter = useMemo(() => {
    let records = [...displayRecords]

    // 1. Search term filter
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase()
      records = records.filter((r) => {
        const name = r.employee?.name?.toLowerCase() || ''
        const email = r.employee?.email?.toLowerCase() || ''
        const status = r.status?.toLowerCase() || ''
        const source = r.attendance_source?.toLowerCase() || ''
        const date = r.date || ''

        return (
          name.includes(searchLower) ||
          email.includes(searchLower) ||
          status.includes(searchLower) ||
          source.includes(searchLower) ||
          date.includes(searchLower)
        )
      })
    }

    // 2. Shift filter from dropdown
    if (selectedShiftIds.length > 0) {
      records = records.filter((r) => {
        const empShiftId = r.employee?.shift_id || null
        if (selectedShiftIds.includes('__unassigned__')) {
          if (!empShiftId) return true
          return selectedShiftIds.filter((id) => id !== '__unassigned__').includes(empShiftId)
        }
        return empShiftId ? selectedShiftIds.includes(empShiftId) : false
      })
    }

    // 3. Zoho Filters from sidebar
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          
          if (filter.field === 'user_id') {
            records = filter.operator === 'include'
              ? records.filter((r) => filterValues.includes(r.employee.id))
              : records.filter((r) => !filterValues.includes(r.employee.id))
          } else if (filter.field === 'status') {
            records = filter.operator === 'include'
              ? records.filter((r) => {
                  if (r.status === 'no_attendance' && filterValues.includes('no_attendance')) return true
                  return filterValues.includes(r.status)
                })
              : records.filter((r) => {
                  if (r.status === 'no_attendance' && filterValues.includes('no_attendance')) return false
                  return !filterValues.includes(r.status)
                })
          }
        }
        // Local fallback for date_range filter
        if (filter.id === 'date_range' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
          const fromDate = filter.value.from ? filter.value.from : null
          const toDate = filter.value.to ? filter.value.to : null
          if (fromDate) {
            records = records.filter((r) => r.date >= fromDate)
          }
          if (toDate) {
            records = records.filter((r) => r.date <= toDate)
          }
        }
      })
    }

    return records
  }, [displayRecords, debouncedSearchTerm, selectedShiftIds, zohoFilters])

  // Apply status filter from cards on top of recordsBeforeStatusFilter to get final display records
  const filteredDisplayRecords = useMemo(() => {
    let records = [...recordsBeforeStatusFilter]

    if (selectedStatusFilter !== 'all') {
      records = records.filter((r) => {
        if (selectedStatusFilter === 'present') {
          return r.status === 'present' || r.status === 'half_day'
        } else if (selectedStatusFilter === 'on_leave') {
          return r.status === 'on_leave'
        } else if (selectedStatusFilter === 'absent') {
          return r.status === 'absent' || r.status === 'no_attendance'
        } else if (selectedStatusFilter === 'late') {
          return r.isLate
        }
        return true
      })
    }

    return records
  }, [recordsBeforeStatusFilter, selectedStatusFilter])

  // Is date range filter active?
  const isDateRangeActive = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return false
    const dateRangeFilter = zohoFilters.fieldFilters.find(f => f.id === 'date_range' && f.active)
    if (dateRangeFilter && dateRangeFilter.value && typeof dateRangeFilter.value === 'object') {
      const { from, to } = dateRangeFilter.value as { from?: string; to?: string }
      return !!(from || to)
    }
    return false
  }, [zohoFilters])

  // Stats computed dynamically based on active filters (excluding selectedStatusFilter)
  const uniqueEmployeesCount = useMemo(() => {
    const ids = new Set(recordsBeforeStatusFilter.map((r) => r.employee.id))
    return ids.size
  }, [recordsBeforeStatusFilter])

  const presentCount = useMemo(() => {
    return recordsBeforeStatusFilter.filter((r) => r.status === 'present' || r.status === 'half_day').length
  }, [recordsBeforeStatusFilter])

  const absentCount = useMemo(() => {
    return recordsBeforeStatusFilter.filter((r) => r.status === 'absent' || r.status === 'no_attendance').length
  }, [recordsBeforeStatusFilter])

  const leaveCount = useMemo(() => {
    return recordsBeforeStatusFilter.filter((r) => r.status === 'on_leave').length
  }, [recordsBeforeStatusFilter])

  const lateCount = useMemo(() => {
    return recordsBeforeStatusFilter.filter((r) => r.isLate).length
  }, [recordsBeforeStatusFilter])

  // Monthly metrics for selectedMonth (used in Monthly Sheet view dashboard cards)
  const monthlyMetrics = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-')
    const y = parseInt(yStr, 10) || new Date().getFullYear()
    const m = parseInt(mStr, 10) || new Date().getMonth() + 1
    const daysInSelectedMonth = new Date(y, m, 0).getDate()

    let workingDays = 0
    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

    let daysPassedWorking = 0
    for (let d = 1; d <= daysInSelectedMonth; d++) {
      const dt = new Date(y, m - 1, d)
      const isSun = dt.getDay() === 0
      if (!isSun) {
        workingDays++
        const dStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
        if (dStr <= todayStr) {
          daysPassedWorking++
        }
      }
    }

    const monthPrefix = `${y}-${String(m).padStart(2, '0')}`
    const recordsInMonth = attendanceRecords.filter((r) => r.date && r.date.startsWith(monthPrefix))

    let monthlyPresentDays = 0
    let monthlyLateDays = 0
    let monthlyHalfDays = 0
    for (const r of recordsInMonth) {
      const st = (r.status || '').toLowerCase()
      if (st === 'present') {
        monthlyPresentDays++
        const rem = (r.remarks || '').toLowerCase()
        if (rem.includes('late')) monthlyLateDays++
      } else if (st === 'half_day') {
        monthlyHalfDays++
        monthlyPresentDays += 0.5
      }
    }

    let monthlyLeaveDays = 0
    for (const l of allApprovedLeaves) {
      if (l.status !== 'approved') continue
      if (l.is_short_leave && l.sl_date && l.sl_date.startsWith(monthPrefix)) {
        monthlyLeaveDays++
      } else if (l.start_date && l.end_date) {
        const cur = new Date(l.start_date)
        const end = new Date(l.end_date)
        while (cur <= end) {
          const s = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`
          if (s === monthPrefix && cur.getDay() !== 0) {
            monthlyLeaveDays++
          }
          cur.setDate(cur.getDate() + 1)
        }
      }
    }

    const totalActiveEmp = employees.length || uniqueEmployeesCount || 1
    const potentialManDays = totalActiveEmp * (daysPassedWorking || workingDays || 1)
    const attendanceRate = potentialManDays > 0
      ? Math.min(100, Math.round(((monthlyPresentDays + monthlyLeaveDays) / potentialManDays) * 100))
      : 0

    const totalPresentAndLeave = monthlyPresentDays + monthlyLeaveDays
    const monthlyAbsentDays = Math.max(0, potentialManDays - totalPresentAndLeave)

    return {
      totalEmployees: employees.length || uniqueEmployeesCount,
      monthlyPresentDays: Math.round(monthlyPresentDays),
      monthlyLeaveDays,
      monthlyAbsentDays: Math.round(monthlyAbsentDays),
      monthlyLateDays,
      attendanceRate: isNaN(attendanceRate) ? 0 : attendanceRate,
    }
  }, [selectedMonth, attendanceRecords, allApprovedLeaves, employees, uniqueEmployeesCount])

  // Pagination
  const totalItems = filteredDisplayRecords.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedRecords = filteredDisplayRecords.slice(startIndex, endIndex)

  const pageAgentOptions = useMemo(
    () => pageAgentsFromUserRows(
      paginatedRecords.map((record) => ({
        user_id: record.employee.id,
        user: { name: record.employee.name },
      }))
    ),
    [paginatedRecords]
  )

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
          <div className="hidden lg:block w-80 flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative">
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
              pageAgentOptions={pageAgentOptions}
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-7xl pt-0 pb-6">
            <PageBanner
              title="Attendance Management"
              subtitle="Track and manage employee attendance"
              icon={<i className="fas fa-calendar-check text-primary"></i>}
              showSearch={true}
              searchValue={searchTerm}
              onSearchChange={setSearchTerm}
              searchPlaceholder="Search attendance by employee, status..."
              showFilterBtn={true}
              onFilterClick={() => setShowFilters(!showFilters)}
              isFilterActive={showFilters}
              activeFiltersCount={activeFilterCount}
              actions={
                import.meta.env.DEV && canManageAttendance ? (
                  <button
                    onClick={() => setShowSyncModal(true)}
                    className="flex items-center gap-1.5 sm:gap-2 border border-neutral-200/90 bg-white hover:bg-neutral-50 active:bg-neutral-100 text-neutral-700 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 shadow-xs cursor-pointer"
                  >
                    <i className="fas fa-sync-alt text-xs text-neutral-500"></i>
                    <span>Sync Logs</span>
                  </button>
                ) : undefined
              }
            >
              {!isEmployeeView && attendanceViewMode === 'sheet' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                  {cardOrder.map((key, index) => {
                    const isSheet = attendanceViewMode === 'sheet'
                    switch (key) {
                      case 'total':
                        return (
                          <StatCard
                            key={key}
                            title={isSheet ? 'Total Employees' : isDateRangeActive ? 'In Scope' : 'Total Employees'}
                            value={isSheet ? monthlyMetrics.totalEmployees : uniqueEmployeesCount}
                            icon="fas fa-users"
                            variant="primary"
                            minimal={true}
                            onClick={() => setSelectedStatusFilter('all')}
                            isActive={selectedStatusFilter === 'all'}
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
                            title={isSheet ? 'Monthly Present' : isDateRangeActive ? 'Present Records' : 'Today Present'}
                            value={isSheet ? `${monthlyMetrics.monthlyPresentDays} Days` : presentCount}
                            icon="fas fa-check-circle"
                            variant="success"
                            minimal={true}
                            onClick={() =>
                              setSelectedStatusFilter(selectedStatusFilter === 'present' ? 'all' : 'present')
                            }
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
                            title={isSheet ? 'Monthly Absent' : isDateRangeActive ? 'Absent Records' : 'Today Absent'}
                            value={isSheet ? `${monthlyMetrics.monthlyAbsentDays} Days` : absentCount}
                            icon="fas fa-times-circle"
                            variant="error"
                            minimal={true}
                            onClick={() =>
                              setSelectedStatusFilter(selectedStatusFilter === 'absent' ? 'all' : 'absent')
                            }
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
                            title={isSheet ? 'Monthly Leaves' : isDateRangeActive ? 'Leave Records' : 'On Leave Today'}
                            value={isSheet ? `${monthlyMetrics.monthlyLeaveDays} Days` : leaveCount}
                            icon="fas fa-calendar-times"
                            variant="warning"
                            minimal={true}
                            onClick={() =>
                              setSelectedStatusFilter(selectedStatusFilter === 'on_leave' ? 'all' : 'on_leave')
                            }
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
                            title={isSheet ? 'Avg Attendance' : isDateRangeActive ? 'Late Records' : 'Today Late'}
                            value={isSheet ? `${monthlyMetrics.attendanceRate}%` : lateCount}
                            icon={isSheet ? 'fas fa-chart-line' : 'fas fa-clock'}
                            variant={isSheet ? 'success' : 'info'}
                            minimal={true}
                            onClick={() =>
                              setSelectedStatusFilter(selectedStatusFilter === 'late' ? 'all' : 'late')
                            }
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
            </PageBanner>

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
              attendanceViewMode === 'sheet' ? (
                <MonthlyAttendanceSpreadsheet
                  employees={employees}
                  attendanceRecords={attendanceRecords}
                  leaves={allApprovedLeaves}
                  selectedMonth={selectedMonth}
                  onMonthChange={setSelectedMonth}
                  monthOptions={monthOptions}
                  shifts={availableShifts}
                  loading={loading}
                  searchTerm={searchTerm}
                  onSearchChange={setSearchTerm}
                  viewMode={attendanceViewMode}
                  onViewModeChange={setAttendanceViewMode}
                  onSelectEmployee={(empId) => {
                    setSelectedEmpIdForMonthlyView(empId)
                    setAttendanceViewMode('emp_monthly')
                  }}
                />
              ) : (
                <EmployeeMonthlyAttendanceView
                  employees={employees}
                  selectedEmployeeId={selectedEmpIdForMonthlyView || (employees[0]?.id || '')}
                  onSelectEmployee={setSelectedEmpIdForMonthlyView}
                  attendanceRecords={attendanceRecords}
                  leaves={allApprovedLeaves}
                  selectedMonth={selectedMonth}
                  onMonthChange={setSelectedMonth}
                  monthOptions={monthOptions}
                  shifts={availableShifts}
                  viewMode={attendanceViewMode}
                  onViewModeChange={setAttendanceViewMode}
                />
              )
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
