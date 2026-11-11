import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
  parseISO,
  isWithinInterval,
} from 'date-fns'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { usePermissions } from '@core/auth/permissions-context'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import { LeavePolicyService } from '@hrms/leaves/api/leavePolicyService'
import { HolidayService } from '@hrms/leaves/api/holidayService'
import { EmployeeService } from '@shared/api/employeeService'
import type { LeaveRequest, LeaveRequestStatus, LeaveType, Holiday } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import { hasPermissionSync } from '@shared/utils/permissions'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import { filterHrmsRosterEmployees } from '@shared/utils/hrmsTeamOnly'
import { formatLeaveDate, formatLeaveDateRange } from '@shared/utils/dateFormat'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import { FilterBar, type FilterSelectConfig } from '@shared/components/ui/FilterBar'
import EmployeeCell from '@shared/components/ui/EmployeeCell'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'
import { HolidayDetailsModal, HolidayFormModal, LeaveDetailsModal } from './LeaveModals'

type StatusFilter = LeaveRequestStatus | 'all'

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

const getStatusPillClass = (status: LeaveRequestStatus) => {
  switch (status) {
    case 'approved':
      return 'border-emerald-500 bg-emerald-50 text-emerald-900'
    case 'pending':
      return 'border-amber-500 bg-amber-50 text-amber-900'
    case 'rejected':
      return 'border-rose-500 bg-rose-50 text-rose-900'
    case 'cancelled':
      return 'border-neutral-400 bg-neutral-100 text-neutral-700'
    default:
      return 'border-neutral-400 bg-neutral-100 text-neutral-700'
  }
}

export default function LeaveCalendarPage() {
  const { data: profile } = useProfile()
  const { organizationId: effectiveOrgId } = useHRMSOrganization()
  const { permissions: contextPermissions } = usePermissions()
  const [searchParams, setSearchParams] = useSearchParams()
  const outTodayRef = useRef<HTMLDivElement | null>(null)

  const highlightTodayOut = searchParams.get('today') === '1'
  const urlTeamMemberId = searchParams.get('teamMemberId')

  const [currentDate, setCurrentDate] = useState(new Date())
  const [showMonthYearModal, setShowMonthYearModal] = useState(false)
  const [tempYear, setTempYear] = useState(new Date().getFullYear())

  const [loading, setLoading] = useState(true)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [holidays, setHolidays] = useState<Holiday[]>([])

  const [selectedEmployee, setSelectedEmployee] = useState<string>(urlTeamMemberId || 'all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [leaveTypeFilter, setLeaveTypeFilter] = useState<string>('all')

  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null)
  const [selectedHoliday, setSelectedHoliday] = useState<Holiday | null>(null)
  const [showHolidayForm, setShowHolidayForm] = useState(false)

  useEffect(() => {
    setSelectedEmployee(urlTeamMemberId || 'all')
  }, [urlTeamMemberId])

  const canSelectOrgEmployee = useMemo(() => {
    if (!profile) return false
    return (
      profile.role === 'organization' ||
      profile.role === 'administrator' ||
      profile.role === 'hr' ||
      profile.role === 'manager' ||
      hasTeamVisibility(profile)
    )
  }, [profile])

  const canManageHolidays = useMemo(() => {
    if (!profile) return false
    return (
      profile.role === 'organization' ||
      profile.role === 'administrator' ||
      profile.role === 'hr'
    )
  }, [profile])

  const canApproveRequests = useMemo(() => {
    if (!profile) return false
    return (
      profile.role === 'administrator' ||
      profile.role === 'organization' ||
      hasPermissionSync(profile, 'accept_leave_request', contextPermissions) ||
      hasPermissionSync(profile, 'approve_leaves', contextPermissions)
    )
  }, [profile, contextPermissions])

  const targetOrgId = useMemo(() => {
    if (!profile) return ''
    if (profile.role === 'administrator') {
      return effectiveOrgId || ''
    }
    return profile.organization_id || effectiveOrgId || profile.id
  }, [profile, effectiveOrgId])

  const loadCalendarData = useCallback(async () => {
    if (!profile) return
    if (!targetOrgId) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const leaveService = new LeaveService(profile)
      const policyService = new LeavePolicyService(profile)

      const requestFilters: { userId?: string; organizationId?: string } =
        profile.role === 'agent' || profile.role === 'other'
          ? { userId: profile.id }
          : { organizationId: targetOrgId }

      const [requests, typesRes] = await Promise.all([
        leaveService.getLeaveRequests(requestFilters),
        policyService.getLeaveTypesByOrg(targetOrgId, true),
      ])

      setLeaveRequests(requests)
      setLeaveTypes(typesRes.success && typesRes.data ? typesRes.data : [])

      if (canSelectOrgEmployee) {
        const employeeService = new EmployeeService(profile)
        const roster = await employeeService.getEmployeesByOrganization(targetOrgId, {
          for_hrms_roster: true,
        })
        setEmployees(
          filterHrmsRosterEmployees(roster).filter(
            (e) => e.role !== 'organization' && e.role !== 'administrator'
          )
        )
      }
    } catch (error) {
      console.error('Error loading calendar data:', error)
    } finally {
      setLoading(false)
    }
  }, [profile, targetOrgId, canSelectOrgEmployee])

  useEffect(() => {
    void loadCalendarData()
  }, [loadCalendarData])

  const loadHolidays = useCallback(async () => {
    if (!profile || !targetOrgId) return
    try {
      const holidayService = new HolidayService(profile)
      const monthStart = startOfMonth(currentDate)
      const monthEnd = endOfMonth(addMonths(currentDate, 1))
      const orgHolidays = await holidayService.getHolidays(targetOrgId, monthStart, monthEnd)
      const merged = HolidayService.mergeWithFixedHolidays(
        orgHolidays,
        [monthStart.getFullYear(), monthEnd.getFullYear()],
        targetOrgId
      )
      setHolidays(merged)
    } catch (error) {
      console.error('Error loading holidays for calendar:', error)
    }
  }, [profile, targetOrgId, currentDate])

  useEffect(() => {
    void loadHolidays()
  }, [loadHolidays])

  useEffect(() => {
    if (highlightTodayOut && outTodayRef.current) {
      outTodayRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [highlightTodayOut])

  const handleEmployeeChange = (memberId: string) => {
    setSelectedEmployee(memberId)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (memberId && memberId !== 'all') {
        next.set('teamMemberId', memberId)
      } else {
        next.delete('teamMemberId')
      }
      return next
    }, { replace: true })
  }

  const filteredWithoutStatus = useMemo(() => {
    let filtered = [...leaveRequests]

    if (profile && (profile.role === 'agent' || profile.role === 'other') && !hasTeamVisibility(profile)) {
      filtered = filtered.filter((l) => l.user_id === profile.id)
    } else if (selectedEmployee !== 'all') {
      filtered = filtered.filter((l) => l.user_id === selectedEmployee)
    }

    if (leaveTypeFilter !== 'all') {
      filtered = filtered.filter((l) => l.leave_type_id === leaveTypeFilter)
    }

    return filtered
  }, [leaveRequests, profile, selectedEmployee, leaveTypeFilter])

  const filteredLeaves = useMemo(() => {
    if (statusFilter === 'all') return filteredWithoutStatus
    return filteredWithoutStatus.filter((l) => l.status === statusFilter)
  }, [filteredWithoutStatus, statusFilter])

  const calendarEvents = useMemo(() => {
    const events: Array<{ leave: LeaveRequest; date: Date }> = []

    filteredLeaves.forEach((leave) => {
      if (leave.is_short_leave && leave.sl_date) {
        const d = parseISO(leave.sl_date)
        if (!Number.isNaN(d.getTime())) {
          events.push({ leave, date: d })
        }
        return
      }
      if (!leave.start_date || !leave.end_date) return
      const start = parseISO(leave.start_date)
      const end = parseISO(leave.end_date)
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return
      const days = eachDayOfInterval({ start, end })
      days.forEach((day) => {
        events.push({ leave, date: day })
      })
    })

    return events
  }, [filteredLeaves])

  const getEventsForDate = (date: Date) =>
    calendarEvents.filter((event) => isSameDay(event.date, date))

  const getHolidaysForDate = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd')
    return holidays.filter((h) => h.date === dateStr || h.date.startsWith(dateStr))
  }

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentDate)
    const monthEnd = endOfMonth(currentDate)
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 })
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 })
    return eachDayOfInterval({ start: calendarStart, end: calendarEnd })
  }, [currentDate])

  const todayStr = format(new Date(), 'yyyy-MM-dd')

  const whoIsOutToday = useMemo(() => {
    return filteredWithoutStatus.filter((leave) => {
      if (leave.status !== 'approved') return false
      if (leave.is_short_leave) {
        return leave.sl_date === todayStr
      }
      return Boolean(
        leave.start_date &&
          leave.end_date &&
          todayStr >= leave.start_date &&
          todayStr <= leave.end_date
      )
    })
  }, [filteredWithoutStatus, todayStr])

  const monthStats = useMemo(() => {
    const monthStart = startOfMonth(currentDate)
    const monthEnd = endOfMonth(currentDate)
    const inMonth = filteredWithoutStatus.filter((leave) => {
      const start = parseISO(leave.is_short_leave && leave.sl_date ? leave.sl_date : leave.start_date)
      const end = parseISO(leave.is_short_leave && leave.sl_date ? leave.sl_date : leave.end_date)
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false
      return (
        isWithinInterval(start, { start: monthStart, end: monthEnd }) ||
        isWithinInterval(end, { start: monthStart, end: monthEnd }) ||
        (start <= monthStart && end >= monthEnd)
      )
    })
    return {
      total: inMonth.length,
      pending: inMonth.filter((l) => l.status === 'pending').length,
      approved: inMonth.filter((l) => l.status === 'approved').length,
    }
  }, [filteredWithoutStatus, currentDate])

  const handleApproveLeave = async (requestId: string) => {
    if (!profile) return
    try {
      const leaveService = new LeaveService(profile)
      await leaveService.approveLeaveRequest(requestId, profile.id)
      window.dispatchEvent(new Event('hrms-leaves-updated'))
      void Swal.fire({
        title: 'Approved',
        text: 'Leave request approved successfully.',
        icon: 'success',
        timer: 1800,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      })
      void loadCalendarData()
    } catch (error) {
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to approve leave request',
        icon: 'error',
      })
    }
  }

  const handleRejectLeave = async (requestId: string) => {
    if (!profile) return
    const { value: reason } = await Swal.fire({
      title: 'Reject Leave Request',
      input: 'textarea',
      inputLabel: 'Rejection Reason',
      inputPlaceholder: 'Enter reason for rejection...',
      inputAttributes: { 'aria-label': 'Enter rejection reason' },
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Reject',
      inputValidator: (v) => (!v || !v.trim() ? 'Rejection reason is required' : null),
    })
    if (!reason) return

    try {
      const leaveService = new LeaveService(profile)
      await leaveService.rejectLeaveRequest(requestId, profile.id, reason.trim())
      window.dispatchEvent(new Event('hrms-leaves-updated'))
      void Swal.fire({
        title: 'Rejected',
        text: 'Leave request rejected.',
        icon: 'success',
        timer: 1800,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      })
      void loadCalendarData()
    } catch (error) {
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to reject leave request',
        icon: 'error',
      })
    }
  }

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'month-total',
        title: format(currentDate, 'MMM yyyy') + ' Requests',
        value: monthStats.total,
        icon: 'fas fa-calendar-alt',
        variant: 'primary',
        isActive: statusFilter === 'all',
        onClick: () => setStatusFilter('all'),
      },
      {
        key: 'pending',
        title: 'Pending',
        value: monthStats.pending,
        icon: 'fas fa-clock',
        variant: 'warning',
        isActive: statusFilter === 'pending',
        onClick: () => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending'),
      },
      {
        key: 'approved',
        title: 'Approved',
        value: monthStats.approved,
        icon: 'fas fa-check-circle',
        variant: 'success',
        isActive: statusFilter === 'approved',
        onClick: () => setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved'),
      },
      {
        key: 'out-today',
        title: 'Out Today',
        value: whoIsOutToday.length,
        icon: 'fas fa-user-clock',
        variant: 'info',
        onClick: () => {
          setCurrentDate(new Date())
          outTodayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        },
        ariaLabel: 'Jump to today and view who is out today',
      },
    ],
    [currentDate, monthStats, whoIsOutToday.length, statusFilter]
  )

  const selectFilters = useMemo<FilterSelectConfig[]>(() => {
    const configs: FilterSelectConfig[] = [
      {
        id: 'leave_type_id',
        label: 'Leave Type',
        value: leaveTypeFilter,
        onChange: setLeaveTypeFilter,
        options: leaveTypes.filter((t) => Boolean(t.name)).map((t) => ({ value: t.id, label: t.name })),
        allLabel: 'All Leave Types',
      },
    ]

    if (canSelectOrgEmployee && employees.length > 0) {
      configs.push({
        id: 'employee_id',
        label: 'Employee',
        value: selectedEmployee,
        onChange: handleEmployeeChange,
        options: [...employees]
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
          .map((emp) => ({ value: emp.id, label: emp.name || emp.email || 'Unknown' })),
        allLabel: 'All Employees',
      })
    }

    return configs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaveTypes, leaveTypeFilter, canSelectOrgEmployee, employees, selectedEmployee])

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Leave Calendar"
        titleSize="lg"
        subtitle="Monthly leave schedule, public holidays, and who is out today"
        icon={<i className="fas fa-calendar-alt" aria-hidden="true" />}
        showRefreshBtn={true}
        onRefreshClick={() => {
          void loadCalendarData()
          void loadHolidays()
        }}
        isRefreshing={loading}
        actions={
          canManageHolidays ? (
            <button
              type="button"
              onClick={() => {
                setSelectedHoliday(null)
                setShowHolidayForm(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shadow-xs"
            >
              <i className="fas fa-plus text-[10px]" aria-hidden="true" />
              <span>Add Holiday</span>
            </button>
          ) : undefined
        }
      >
        <StatCardRow items={statItems} columns={4} loading={loading && leaveRequests.length === 0} />
      </PageBanner>

      <FilterBar
        statusValue={statusFilter}
        onStatusChange={(val) => setStatusFilter(val as StatusFilter)}
        selectFilters={selectFilters}
        hasActiveFilters={
          statusFilter !== 'all' || leaveTypeFilter !== 'all' || selectedEmployee !== 'all'
        }
        onReset={() => {
          setStatusFilter('all')
          setLeaveTypeFilter('all')
          handleEmployeeChange('all')
        }}
      />

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
        {/* Calendar Main Area */}
        <div className="xl:col-span-3 bg-white rounded-xl border border-neutral-200 shadow-2xs overflow-hidden">
          {/* Calendar Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 bg-neutral-50/70">
            <button
              type="button"
              onClick={() => setCurrentDate((prev) => subMonths(prev, 1))}
              aria-label="Previous month"
              className="p-2 hover:bg-neutral-200/70 rounded-lg transition-colors cursor-pointer text-neutral-700"
            >
              <i className="fas fa-chevron-left text-xs" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setTempYear(currentDate.getFullYear())
                  setShowMonthYearModal(true)
                }}
                className="text-base font-semibold text-neutral-900 hover:bg-neutral-100 hover:text-[#0D9488] px-3 py-1 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Select month and year"
              >
                <span>{format(currentDate, 'MMMM yyyy')}</span>
                <i className="fas fa-caret-down text-neutral-500 text-xs" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date())}
                className="px-2.5 py-1 bg-white border border-neutral-200 hover:bg-neutral-100 rounded-lg text-xs font-medium text-neutral-700 transition-colors cursor-pointer"
              >
                Today
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCurrentDate((prev) => addMonths(prev, 1))}
              aria-label="Next month"
              className="p-2 hover:bg-neutral-200/70 rounded-lg transition-colors cursor-pointer text-neutral-700"
            >
              <i className="fas fa-chevron-right text-xs" aria-hidden="true" />
            </button>
          </div>

          {/* Grid */}
          <div className="p-3 sm:p-4">
            <div className="grid grid-cols-7 gap-1.5 mb-1.5">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <div
                  key={day}
                  className="text-center text-xs font-semibold text-neutral-600 py-1.5"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((day, index) => {
                const isCurrentMonth = isSameMonth(day, currentDate)
                const isToday = isSameDay(day, new Date())
                const dayEvents = getEventsForDate(day)
                const dayHolidays = getHolidaysForDate(day)
                const isWeekend = day.getDay() === 0 || day.getDay() === 6
                const visibleEventsCount = dayHolidays.length > 0 ? 1 : 2
                const totalItems = dayEvents.length + dayHolidays.length
                const overflowCount = Math.max(
                  0,
                  totalItems - (dayHolidays.length + Math.min(dayEvents.length, visibleEventsCount))
                )

                return (
                  <div
                    key={index}
                    className={`min-h-[108px] border border-neutral-200 rounded-lg p-1.5 flex flex-col justify-between transition-colors ${
                      !isCurrentMonth
                        ? 'bg-neutral-50/40 opacity-45'
                        : isWeekend
                          ? 'bg-neutral-50/70'
                          : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      {isToday ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0D9488] text-white font-bold text-xs shadow-2xs">
                          {format(day, 'd')}
                        </span>
                      ) : (
                        <span
                          className={`text-xs font-semibold px-1 ${
                            isCurrentMonth ? 'text-neutral-700' : 'text-neutral-400'
                          }`}
                        >
                          {format(day, 'd')}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 flex flex-col gap-1 overflow-hidden mt-1.5 justify-end">
                      {dayHolidays.slice(0, 1).map((holiday, hIdx) => (
                        <button
                          key={`holiday-${holiday.id}-${hIdx}`}
                          type="button"
                          onClick={() => setSelectedHoliday(holiday)}
                          className="w-full text-left flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border-l-3 border-purple-600 bg-purple-50 text-purple-900 truncate cursor-pointer hover:opacity-85 transition-opacity"
                          title={`Holiday: ${holiday.name}${holiday.description ? ` — ${holiday.description}` : ''}`}
                        >
                          <span className="truncate">{holiday.name}</span>
                        </button>
                      ))}

                      {dayEvents.slice(0, visibleEventsCount).map((event, eIdx) => {
                        const leave = event.leave
                        const empName = leave.user?.name || 'Employee'
                        return (
                          <button
                            key={`${leave.id}-${eIdx}`}
                            type="button"
                            onClick={() => setSelectedLeave(leave)}
                            className={`w-full text-left flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border-l-3 truncate cursor-pointer hover:opacity-85 transition-opacity ${getStatusPillClass(
                              leave.status
                            )}`}
                            title={`${empName}: ${leave.leave_type?.name || 'Leave'} (${leave.status})`}
                          >
                            <span className="w-3.5 h-3.5 rounded-full bg-white text-neutral-700 border border-neutral-200 inline-flex items-center justify-center text-[8px] font-bold shrink-0">
                              {getInitials(empName)}
                            </span>
                            <span className="truncate">{getFirstName(empName)}</span>
                          </button>
                        )
                      })}

                      {overflowCount > 0 && (
                        <span className="text-[10px] text-neutral-500 font-semibold px-1">
                          +{overflowCount} more
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-neutral-600 px-4 py-3 border-t border-neutral-200 bg-neutral-50/70">
            <span className="font-semibold text-neutral-700">Legend:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border-l-3 border-purple-600 bg-purple-100" />
              Holiday
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border-l-3 border-emerald-500 bg-emerald-100" />
              Approved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border-l-3 border-amber-500 bg-amber-100" />
              Pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border-l-3 border-rose-500 bg-rose-100" />
              Rejected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border-l-3 border-neutral-400 bg-neutral-200" />
              Cancelled
            </span>
          </div>
        </div>

        {/* Who is Out Today Side Panel */}
        <aside
          ref={outTodayRef}
          className={`bg-white rounded-xl border p-4 shadow-2xs space-y-4 ${
            highlightTodayOut ? 'border-[#0D9488] ring-2 ring-[#0D9488]/20' : 'border-neutral-200'
          }`}
          aria-label="Who is out today"
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">Who Is Out Today</h2>
              <p className="text-[11px] text-neutral-500">{formatLeaveDate(new Date())}</p>
            </div>
            <span className="inline-flex items-center justify-center min-w-[24px] px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200 tabular-nums">
              {whoIsOutToday.length}
            </span>
          </div>

          {whoIsOutToday.length === 0 ? (
            <div className="py-6 text-center">
              <div className="w-10 h-10 rounded-full bg-neutral-100 text-neutral-400 flex items-center justify-center mx-auto mb-2">
                <i className="fas fa-user-check text-sm" aria-hidden="true" />
              </div>
              <p className="text-xs font-medium text-neutral-700">Everyone is in today</p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                No approved leaves active on {formatLeaveDate(new Date())}.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
              {whoIsOutToday.map((leave) => (
                <button
                  key={leave.id}
                  type="button"
                  onClick={() => setSelectedLeave(leave)}
                  className="w-full text-left rounded-lg border border-neutral-200 p-2.5 hover:bg-neutral-50 transition-colors cursor-pointer space-y-2"
                >
                  <EmployeeCell
                    name={leave.user?.name || 'Employee'}
                    email={leave.user?.email}
                    imageSrc={leave.user?.profileimage}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <LeaveTypeChip
                      name={leave.leave_type?.name || 'Leave'}
                      isShortLeave={leave.is_short_leave}
                    />
                    <span className="text-[11px] text-neutral-600 font-medium whitespace-nowrap">
                      {leave.is_short_leave
                        ? `${leave.sl_start_time || ''} · ${leave.sl_hours ?? 0}h`
                        : formatLeaveDateRange(leave.start_date, leave.end_date)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Month Holidays Quick List */}
          <div className="pt-3 border-t border-neutral-100">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-2">
              Holidays in {format(currentDate, 'MMM yyyy')}
            </h3>
            {(() => {
              const monthKey = format(currentDate, 'yyyy-MM')
              const monthHolidays = holidays.filter((h) => h.date.startsWith(monthKey))
              if (monthHolidays.length === 0) {
                return <p className="text-xs text-neutral-500">No holidays this month.</p>
              }
              return (
                <div className="space-y-1.5">
                  {monthHolidays.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setSelectedHoliday(h)}
                      className="w-full flex items-center justify-between text-left rounded-lg border border-purple-200 bg-purple-50/70 px-2.5 py-1.5 text-xs hover:bg-purple-50 cursor-pointer"
                    >
                      <span className="font-medium text-purple-900 truncate pr-2">{h.name}</span>
                      <span className="text-[11px] text-purple-700 shrink-0 tabular-nums">
                        {formatLeaveDate(h.date)}
                      </span>
                    </button>
                  ))}
                </div>
              )
            })()}
          </div>
        </aside>
      </div>

      {/* Modals */}
      {selectedLeave && (() => {
        const isOwnRestricted =
          (profile?.role === 'manager' || profile?.role === 'hr') &&
          selectedLeave.user_id === profile?.id
        const canAct = canApproveRequests && selectedLeave.status === 'pending' && !isOwnRestricted
        return (
          <LeaveDetailsModal
            leave={selectedLeave}
            onClose={() => setSelectedLeave(null)}
            onApprove={
              canAct
                ? () => {
                    const id = selectedLeave.id
                    setSelectedLeave(null)
                    void handleApproveLeave(id)
                  }
                : undefined
            }
            onReject={
              canAct
                ? () => {
                    const id = selectedLeave.id
                    setSelectedLeave(null)
                    void handleRejectLeave(id)
                  }
                : undefined
            }
          />
        )
      })()}

      {selectedHoliday && !showHolidayForm && (
        <HolidayDetailsModal
          holiday={selectedHoliday}
          onClose={() => setSelectedHoliday(null)}
          onEdit={
            canManageHolidays && !selectedHoliday.id.startsWith('fixed-')
              ? () => setShowHolidayForm(true)
              : undefined
          }
          onDelete={
            canManageHolidays && !selectedHoliday.id.startsWith('fixed-')
              ? async () => {
                  if (!profile) return
                  const target = selectedHoliday
                  const confirm = await Swal.fire({
                    title: 'Delete Holiday?',
                    text: `Are you sure you want to delete "${target.name}"?`,
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonColor: '#e11d48',
                    cancelButtonColor: '#6b7280',
                    confirmButtonText: 'Yes, delete it',
                  })
                  if (!confirm.isConfirmed) return
                  try {
                    const holidayService = new HolidayService(profile)
                    await holidayService.deleteHoliday(target.id)
                    setHolidays((prev) => prev.filter((h) => h.id !== target.id))
                    setSelectedHoliday(null)
                    void Swal.fire('Deleted', 'Holiday deleted successfully.', 'success')
                  } catch (error) {
                    await Swal.fire(
                      'Error',
                      error instanceof Error ? error.message : 'Failed to delete holiday',
                      'error'
                    )
                  }
                }
              : undefined
          }
        />
      )}

      {showHolidayForm && (
        <HolidayFormModal
          holiday={selectedHoliday}
          onClose={() => {
            setShowHolidayForm(false)
            setSelectedHoliday(null)
          }}
          onSave={async (data) => {
            if (!profile || !targetOrgId) return
            try {
              const holidayService = new HolidayService(profile)
              if (selectedHoliday) {
                await holidayService.updateHoliday(selectedHoliday.id, data)
                await Swal.fire('Success', 'Holiday updated successfully', 'success')
              } else {
                await holidayService.createHoliday(targetOrgId, data)
                await Swal.fire('Success', 'Holiday created successfully', 'success')
              }
              setShowHolidayForm(false)
              setSelectedHoliday(null)
              await loadHolidays()
            } catch (error) {
              await Swal.fire(
                'Error',
                error instanceof Error ? error.message : 'Failed to save holiday',
                'error'
              )
            }
          }}
        />
      )}

      {showMonthYearModal && (
        <div
          className="fixed inset-0 bg-neutral-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={() => setShowMonthYearModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-month-picker-title"
        >
          <div
            className="bg-white rounded-xl shadow-xl border border-neutral-200 p-5 w-[340px] max-w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 pb-2.5 border-b border-neutral-100">
              <h3 id="calendar-month-picker-title" className="text-base font-semibold text-neutral-900">
                Select Month & Year
              </h3>
              <button
                type="button"
                onClick={() => setShowMonthYearModal(false)}
                aria-label="Close modal"
                className="p-1.5 text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg cursor-pointer"
              >
                <i className="fas fa-times" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-between bg-neutral-50 p-2 rounded-lg border border-neutral-200 mb-4">
              <button
                type="button"
                onClick={() => setTempYear((prev) => prev - 1)}
                aria-label="Previous year"
                className="w-8 h-8 flex items-center justify-center bg-white rounded-md border border-neutral-200 hover:bg-neutral-100 text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-chevron-left text-xs" aria-hidden="true" />
              </button>
              <span className="text-lg font-bold text-neutral-900 tabular-nums">{tempYear}</span>
              <button
                type="button"
                onClick={() => setTempYear((prev) => prev + 1)}
                aria-label="Next year"
                className="w-8 h-8 flex items-center justify-center bg-white rounded-md border border-neutral-200 hover:bg-neutral-100 text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-chevron-right text-xs" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4">
              {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
                (abbr, idx) => {
                  const isSelected =
                    tempYear === currentDate.getFullYear() && idx === currentDate.getMonth()
                  return (
                    <button
                      key={abbr}
                      type="button"
                      onClick={() => {
                        setCurrentDate(new Date(tempYear, idx, 1))
                        setShowMonthYearModal(false)
                      }}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                        isSelected
                          ? 'bg-[#0D9488] text-white border-[#0D9488]'
                          : 'bg-white hover:bg-neutral-50 text-neutral-700 border-neutral-200'
                      }`}
                    >
                      {abbr}
                    </button>
                  )
                }
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setShowMonthYearModal(false)}
                className="px-3.5 py-1.5 border border-neutral-300 rounded-lg text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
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
