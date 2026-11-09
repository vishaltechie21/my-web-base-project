import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import Loader from '@shared/components/Loader'
import PageBanner from '@shared/components/ui/PageBanner'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import { EmployeeService } from '@hrms/employees/api/employeeService'
import { PayrollService } from '../../../../services/payrollService'
import { LeaveRequestService } from '@hrms/leaves/api/leaveRequestService'
import { HrmsTaskService } from '@hrms/performance/api/hrmsTaskService'
import { generatePayslipPDF } from '../../../../utils/payslipGenerator'
import type { CrmUserProfile } from '@shared/types/user'
import type { EmployeeSalaryStructure } from '@hrms/types'
import { StatCard } from '@hrms/dashboard/components/StatCard'

interface TaskStats {
  total: number
  completed: number
  rate: number
}

interface AttendanceSummaryRecord {
  user_id: string
  remarks?: string | null
}

const getMonthKey = (date = new Date()) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

const getMonthRange = (monthKey: string) => {
  const [yearStr, monthStr] = monthKey.split('-')
  const year = parseInt(yearStr ?? '2026', 10)
  const month = parseInt(monthStr ?? '1', 10)
  const start = new Date(year, month - 1, 1)
  const end = new Date(year, month, 0, 23, 59, 59, 999)
  return { start, end }
}

const formatDateKey = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function TodayAttendanceManagement() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data: profile } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()

  const [loading, setLoading] = useState(true)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey())
  const [attendanceCountMap, setAttendanceCountMap] = useState<Record<string, number>>({})
  const [lateCountMap, setLateCountMap] = useState<Record<string, number>>({})
  const [leaveDaysMap, setLeaveDaysMap] = useState<Record<string, number>>({})
  const [taskStatsMap, setTaskStatsMap] = useState<Record<string, TaskStats>>({})
  const [manualDaysMap, setManualDaysMap] = useState<Record<string, { attendance: number; total: number }>>({})

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['salary', 'entries', 'late', 'leaves', 'taskRate'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_today_attendance_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['salary', 'entries', 'late', 'leaves', 'taskRate']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading today attendance metrics card order:', e)
        }
      }
      setCardOrder(['salary', 'entries', 'late', 'leaves', 'taskRate'])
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
      localStorage.setItem(`hrms_today_attendance_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  const selectedEmployeeId = searchParams.get('employeeId')
  const canManage =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr'

  const monthOptions = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const date = new Date()
      date.setMonth(date.getMonth() - i)
      const value = getMonthKey(date)
      const label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      return { value, label }
    })
  }, [])

  const selectedMonthLabel = useMemo(() => {
    const option = monthOptions.find((item) => item.value === selectedMonth)
    return option?.label || selectedMonth
  }, [monthOptions, selectedMonth])

  const payrollService = useMemo(() => profile ? new PayrollService(profile) : null, [profile])
  const loadRequestIdRef = useRef(0)

  const loadData = useCallback(async () => {
    if (!profile || !organizationId) return

    const requestId = ++loadRequestIdRef.current
    setLoading(true)
    try {
      const orgId = profile.organization_id || profile.id
      const { start: monthStart, end: monthEnd } = getMonthRange(selectedMonth)
      const monthStartKey = formatDateKey(monthStart)
      const monthEndKey = formatDateKey(monthEnd)

      const employeeService = new EmployeeService(profile)
      const attendanceService = new AttendanceService(profile)
      const employeeList = await employeeService.getEmployeesByOrganization(orgId, {
        roles: ['manager', 'agent', 'other']
      })

      if (loadRequestIdRef.current !== requestId) return

      const scopedEmployees = selectedEmployeeId
        ? employeeList.filter((employee) => employee.id === selectedEmployeeId)
        : employeeList
      setEmployees(scopedEmployees)

      // Reset to first page when new data is loaded
      setCurrentPage(1)

      const employeeIds = scopedEmployees.map((employee) => employee.id)

      const monthlyAttendance = employeeIds.length > 0
        ? await attendanceService.getBulkAttendanceRecords(employeeIds, monthStart, monthEnd)
        : []
      if (loadRequestIdRef.current !== requestId) return

      const attendanceMap = monthlyAttendance.reduce<Record<string, number>>((acc: Record<string, number>, record: AttendanceSummaryRecord) => {
        acc[record.user_id] = (acc[record.user_id] || 0) + 1
        return acc
      }, {})
      setAttendanceCountMap(attendanceMap)

      const lateMap = monthlyAttendance.reduce<Record<string, number>>((acc: Record<string, number>, record: AttendanceSummaryRecord) => {
        const isLate = typeof record.remarks === 'string' && record.remarks.toLowerCase().includes('late')
        if (isLate) {
          acc[record.user_id] = (acc[record.user_id] || 0) + 1
        }
        return acc
      }, {})
      setLateCountMap(lateMap)

      let monthlyLeaves: { user_id: string; total_days: number }[] = []
      if (employeeIds.length > 0) {
        try {
          const leaveRequestService = new LeaveRequestService(profile)
          const { data, success: leaveSuccess } = await leaveRequestService.getLeaveRequests({
            ...(selectedEmployeeId ? { userId: selectedEmployeeId } : { organizationId: orgId }),
            status: 'approved',
            startDate: monthStartKey,
            endDate: monthEndKey
          })
          if (leaveSuccess && Array.isArray(data)) {
            monthlyLeaves = data as { user_id: string; total_days: number }[]
          } else {
            console.warn('Could not load leave requests for monthly summary')
          }
        } catch (leaveError) {
          console.warn('Error fetching leave requests for monthly summary:', leaveError)
        }
      }
      if (loadRequestIdRef.current !== requestId) return

      const leaveMap = monthlyLeaves.reduce<Record<string, number>>((acc: Record<string, number>, leave) => {
        const userId = leave.user_id as string
        const totalDays = Number(leave.total_days || 0)
        acc[userId] = (acc[userId] || 0) + totalDays
        return acc
      }, {})
      setLeaveDaysMap(leaveMap)

      let monthlyTasks: { assigned_to: string; status: string }[] = []
      if (employeeIds.length > 0) {
        try {
          const nextMonthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1)
          const hrmsTaskService = new HrmsTaskService(profile)
          monthlyTasks = (await hrmsTaskService.getTasks({
            ...(selectedEmployeeId ? { assignedTo: selectedEmployeeId } : { organizationId: orgId }),
            startDate: monthStart.toISOString(),
            endDate: nextMonthStart.toISOString()
          })) || []
        } catch (taskError) {
          console.warn('Error fetching tasks for monthly summary:', taskError)
        }
      }
      if (loadRequestIdRef.current !== requestId) return

      const taskMap = monthlyTasks.reduce<Record<string, TaskStats>>((acc: Record<string, TaskStats>, task) => {
        const userId = task.assigned_to as string
        if (!acc[userId]) {
          acc[userId] = { total: 0, completed: 0, rate: 0 }
        }

        acc[userId].total += 1
        if (task.status === 'completed') {
          acc[userId].completed += 1
        }
        acc[userId].rate = acc[userId].total > 0
          ? (acc[userId].completed / acc[userId].total) * 100
          : 0

        return acc
      }, {})

      setTaskStatsMap(taskMap)
    } catch (error) {
      if (loadRequestIdRef.current !== requestId) return
      console.error('Error loading monthly attendance management data:', error)
      await Swal.fire('Error', 'Failed to load monthly employee summary', 'error')
    } finally {
      if (loadRequestIdRef.current === requestId) {
        setLoading(false)
      }
    }
  }, [organizationId, profile, selectedEmployeeId, selectedMonth])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleEditSalaryStructure = async (userId: string, userName: string) => {
    if (!payrollService) return;

    try {
      setLoading(true);
      const structure: EmployeeSalaryStructure = await payrollService.getEmployeeSalaryStructure(userId);
      setLoading(false);

      const { value: formValues } = await Swal.fire({
        title: `Manage Salary Structure: ${userName}`,
        html: `
          <div style="text-align:left; line-height:1.6; font-size:14px;">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px; margin-bottom:15px;">
              <div>
                <label style="display:block; font-weight:bold; margin-bottom:5px;">Monthly Base Salary</label>
                <input id="swal-base-salary" type="number" value="${structure?.base_salary || 0}" class="swal2-input" style="margin:0; width:100%;" />
              </div>
              <div>
                <label style="display:block; font-weight:bold; margin-bottom:5px;">Overtime Rate (per hr)</label>
                <input id="swal-ot-rate" type="number" value="${structure?.overtime_rate || 0}" class="swal2-input" style="margin:0; width:100%;" />
              </div>
            </div>
            
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px; margin-bottom:15px;">
              <div>
                <label style="display:block; font-weight:bold; margin-bottom:5px;">Late Penalty (per day)</label>
                <input id="swal-late-penalty" type="number" value="${structure?.deduction_per_late || 0}" class="swal2-input" style="margin:0; width:100%;" />
              </div>
              <div>
                <label style="display:block; font-weight:bold; margin-bottom:5px;">Late Count</label>
                <input id="swal-late-count" type="number" value="${structure?.late_count || 0}" class="swal2-input" style="margin:0; width:100%;" />
              </div>
            </div>

            <div style="border-top:1px solid #eee; padding-top:15px; margin-top:15px;">
              <h4 style="margin:0 0 10px 0;">Statutory (PF/ESI)</h4>
              <div style="display:flex; gap:20px; align-items:center; margin-bottom:10px;">
                <label style="display:flex; align-items:center; gap:5px; cursor:pointer;">
                  <input id="swal-pf-enabled" type="checkbox" ${structure?.pf_enabled ? 'checked' : ''} /> Enable PF
                </label>
                <label style="display:flex; align-items:center; gap:5px; cursor:pointer;">
                  <input id="swal-esi-enabled" type="checkbox" ${structure?.esi_enabled ? 'checked' : ''} /> Enable ESI
                </label>
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px;">
                <div>
                  <label style="display:block; font-size:12px; margin-bottom:3px;">PF Amount</label>
                  <input id="swal-pf-amount" type="number" value="${structure?.pf_amount || 0}" class="swal2-input" style="margin:0; width:100%;" />
                </div>
                <div>
                  <label style="display:block; font-size:12px; margin-bottom:3px;">ESI Amount</label>
                  <input id="swal-esi-amount" type="number" value="${structure?.esi_amount || 0}" class="swal2-input" style="margin:0; width:100%;" />
                </div>
              </div>
            </div>
          </div>
        `,
        width: '600px',
        showCancelButton: true,
        confirmButtonText: 'Save Structure',
        preConfirm: () => {
          const baseSalary = Number((document.getElementById('swal-base-salary') as HTMLInputElement).value);
          const otRate = Number((document.getElementById('swal-ot-rate') as HTMLInputElement).value);
          const latePenalty = Number((document.getElementById('swal-late-penalty') as HTMLInputElement).value);
          const lateCount = Number((document.getElementById('swal-late-count') as HTMLInputElement).value);
          const pfEnabled = (document.getElementById('swal-pf-enabled') as HTMLInputElement).checked;
          const esiEnabled = (document.getElementById('swal-esi-enabled') as HTMLInputElement).checked;
          const pfAmount = Number((document.getElementById('swal-pf-amount') as HTMLInputElement).value);
          const esiAmount = Number((document.getElementById('swal-esi-amount') as HTMLInputElement).value);

          return {
            base_salary: baseSalary,
            per_day_salary: baseSalary / 30,
            overtime_rate: otRate,
            deduction_per_late: latePenalty,
            late_count: lateCount,
            pf_enabled: pfEnabled,
            esi_enabled: esiEnabled,
            pf_amount: pfAmount,
            esi_amount: esiAmount
          };
        }
      });

      if (formValues) {
        setLoading(true);
        await payrollService.updateEmployeeSalaryStructure(userId, formValues);
        await loadData();
        Swal.fire('Updated', 'Salary structure has been updated successfully', 'success');
      }
    } catch (error) {
      console.error('Error managing salary structure:', error);
      Swal.fire('Error', 'Failed to manage salary structure', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleEditDays = async (userId: string, userName: string, currentAttendance: number, currentTotal: number) => {
    const { value: formValues } = await Swal.fire({
      title: `Edit Days: ${userName}`,
      html: `
        <div style="text-align:left; line-height:1.6; font-size:14px;">
          <div style="margin-bottom:15px;">
            <label style="display:block; font-weight:bold; margin-bottom:5px;">Attendance Days (Present)</label>
            <input id="swal-attendance" type="number" step="0.5" value="${manualDaysMap[userId]?.attendance ?? currentAttendance}" class="swal2-input" style="margin:0; width:100%;" />
          </div>
          <div>
            <label style="display:block; font-weight:bold; margin-bottom:5px;">Total Days</label>
            <input id="swal-total" type="number" value="${manualDaysMap[userId]?.total ?? currentTotal}" class="swal2-input" style="margin:0; width:100%;" />
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Apply Override',
      preConfirm: () => {
        const attendance = Number((document.getElementById('swal-attendance') as HTMLInputElement).value);
        const total = Number((document.getElementById('swal-total') as HTMLInputElement).value);
        if (isNaN(attendance) || isNaN(total) || total <= 0) {
          Swal.showValidationMessage('Please enter valid positive numbers');
          return false;
        }
        return { attendance, total };
      }
    });

    if (formValues) {
      setManualDaysMap({
        ...manualDaysMap,
        [userId]: formValues
      });
    }
  };

  const handleDownloadSlip = async (employee: CrmUserProfile, attendanceCount: number, totalDays: number, leaveDays: number, baseSalary: number, generatedSalary: number) => {
    try {
      setLoading(true);
      let pfAmount = 0;
      let esiAmount = 0;

      // Fetch full profile for bank details, PAN etc.
      const employeeService = new EmployeeService(profile!);
      const fullProfile = await employeeService.getEmployeeProfile(employee.id);
      
      const mergedEmployee: CrmUserProfile = { ...employee, ...(fullProfile ?? {}) };

      if (payrollService) {
        const structure = await payrollService.getEmployeeSalaryStructure(employee.id);
        if (structure) {
          if (structure.pf_enabled) pfAmount = structure.pf_amount || 0;
          if (structure.esi_enabled) esiAmount = structure.esi_amount || 0;
        }
      }

      const monthLabel = selectedMonthLabel.split(' ')[0]
      const yearLabel = parseInt(selectedMonthLabel.split(' ')[1])
      
      const doc = await generatePayslipPDF({
        employee: mergedEmployee,
        month: monthLabel,
        year: yearLabel,
        workingDays: attendanceCount,
        totalDays,
        leaveDays,
        baseSalary,
        generatedSalary,
        pfAmount,
        esiAmount
      })
      
      doc.save(`Payslip_${employee.name?.replace(/\s+/g, '_')}_${monthLabel}_${yearLabel}.pdf`)
      setLoading(false);
      Swal.fire('Success', 'Salary slip downloaded successfully', 'success')
    } catch (error) {
      console.error('Error generating payslip:', error)
      setLoading(false);
      Swal.fire('Error', 'Failed to generate salary slip', 'error')
    }
  }

  const handleViewSlip = async (employee: CrmUserProfile, attendanceCount: number, totalDays: number, leaveDays: number, baseSalary: number, generatedSalary: number) => {
    try {
      setLoading(true);
      let pfAmount = 0;
      let esiAmount = 0;

      // Fetch full profile for bank details, PAN etc.
      const employeeService = new EmployeeService(profile!);
      const fullProfile = await employeeService.getEmployeeProfile(employee.id);
      
      const mergedEmployee: CrmUserProfile = { ...employee, ...(fullProfile ?? {}) };

      if (payrollService) {
        const structure = await payrollService.getEmployeeSalaryStructure(employee.id);
        if (structure) {
          if (structure.pf_enabled) pfAmount = structure.pf_amount || 0;
          if (structure.esi_enabled) esiAmount = structure.esi_amount || 0;
        }
      }

      const monthLabel = selectedMonthLabel.split(' ')[0]
      const yearLabel = parseInt(selectedMonthLabel.split(' ')[1])
      
      const doc = await generatePayslipPDF({
        employee: mergedEmployee,
        month: monthLabel,
        year: yearLabel,
        workingDays: attendanceCount,
        totalDays,
        leaveDays,
        baseSalary,
        generatedSalary,
        pfAmount,
        esiAmount
      })
      
      const blob = doc.output('bloburl')
      setLoading(false);
      window.open(blob, '_blank')
    } catch (error) {
      console.error('Error viewing payslip:', error)
      setLoading(false);
      Swal.fire('Error', 'Failed to view salary slip', 'error')
    }
  }

  if (profile === undefined || organizationLoading) {
    return <Loader />
  }

  if (!profile) {
    return null
  }

  if (!canManage) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error/10">
            <i className="fas fa-lock text-2xl text-error"></i>
          </div>
          <h1 className="mb-2 text-2xl font-bold text-neutral-900">Access Denied</h1>
          <p className="text-neutral-600">You do not have permission to view monthly attendance insights.</p>
        </div>
      </div>
    )
  }

  const totalAttendance = employees.reduce((sum, employee) => sum + (attendanceCountMap[employee.id] || 0), 0)
  const totalLateCount = employees.reduce((sum, employee) => sum + (lateCountMap[employee.id] || 0), 0)
  const totalLeaves = employees.reduce((sum, employee) => sum + (leaveDaysMap[employee.id] || 0), 0)
  const avgTaskRate = employees.length > 0
    ? employees.reduce((sum, employee) => sum + (taskStatsMap[employee.id]?.rate || 0), 0) / employees.length
    : 0
  
  const { end: monthEnd } = getMonthRange(selectedMonth)
  const totalDaysInMonth = monthEnd.getDate()

  const totalSalary = employees.reduce((sum, employee) => {
    const baseSalary = employee.salary || 0
    const attendanceCount = manualDaysMap[employee.id]?.attendance ?? (attendanceCountMap[employee.id] || 0)
    const totalDays = manualDaysMap[employee.id]?.total ?? totalDaysInMonth
    const leaveDays = leaveDaysMap[employee.id] || 0
    const workingDays = attendanceCount + leaveDays
    const generatedSalary = (baseSalary / totalDays) * workingDays
    return sum + (generatedSalary || 0)
  }, 0)

  return (
    <div className="mx-auto w-full max-w-7xl pt-0 pb-6">
      <PageBanner
        title="Monthly Attendance Summary"
        subtitle={`Employee attendance, leaves, and task submission for ${selectedMonthLabel}`}
        icon={<i className="fas fa-calendar-check text-primary"></i>}
        actions={
          <div className="flex items-center gap-2">
            <select
              value={selectedMonth}
              onChange={(event) => setSelectedMonth(event.target.value)}
              className="pl-3 pr-8 py-1.5 sm:py-2 bg-white hover:bg-neutral-50 focus:bg-white border border-neutral-200/90 focus:border-primary rounded-xl text-xs sm:text-sm text-neutral-800 appearance-none cursor-pointer focus:outline-none shadow-xs"
            >
              {monthOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadData()}
              className="flex items-center gap-1.5 border border-neutral-200/90 bg-white hover:bg-neutral-50 active:bg-neutral-100 text-neutral-700 px-3 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 shadow-xs cursor-pointer"
            >
              <i className="fas fa-rotate-right text-xs text-neutral-500"></i>
              <span>Refresh</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-5 md:gap-4">
          {cardOrder.map((key, index) => {
            switch (key) {
              case 'salary':
                return (
                  <StatCard
                    key={key}
                    title="Total Salary"
                    value={`₹${totalSalary.toLocaleString()}`}
                    icon="fas fa-indian-rupee-sign"
                    variant="primary"
                    minimal={true}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'entries':
                return (
                  <StatCard
                    key={key}
                    title="Attendance Entries"
                    value={totalAttendance.toString()}
                    icon="fas fa-clipboard-check"
                    variant="success"
                    minimal={true}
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
                    title="Late Count"
                    value={totalLateCount.toString()}
                    icon="fas fa-clock"
                    variant="error"
                    minimal={true}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'leaves':
                return (
                  <StatCard
                    key={key}
                    title="Approved Leaves"
                    value={totalLeaves.toFixed(1)}
                    icon="fas fa-calendar-minus"
                    variant="warning"
                    minimal={true}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'taskRate':
                return (
                  <StatCard
                    key={key}
                    title="Avg Task Rate"
                    value={`${avgTaskRate.toFixed(1)}%`}
                    icon="fas fa-list-check"
                    variant="info"
                    minimal={true}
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
      </PageBanner>

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">Employee Monthly Overview</h2>
            <p className="text-sm text-neutral-500">Name-wise attendance count, leave days, and task submission rate for the selected month.</p>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-sm text-neutral-600">Show:</span>
            <select
                value={itemsPerPage}
                onChange={(e) => {
                    setItemsPerPage(Number(e.target.value))
                    setCurrentPage(1)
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

        {loading ? (
          <div className="py-14 text-center text-neutral-500">
            <Loader embedded label="Loading employee summary..." />
          </div>
        ) : employees.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-6 py-12 text-center">
            <i className="fas fa-users-slash mb-3 text-3xl text-neutral-400"></i>
            <p className="text-base font-medium text-neutral-800">No employee data found for this selection.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px]">
              <thead>
                <tr className="border-b-2 border-neutral-200 text-left">
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900">Employee Name</th>
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900">Employee ID</th>
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900">Base Salary</th>
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900">Working / Total Days</th>
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900">Leave Days</th>
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900">Generated Salary</th>
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900">Task Rate</th>
                  <th className="px-4 py-3 text-sm font-semibold text-neutral-900 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const paginatedEmployees = employees.slice(
                    (currentPage - 1) * itemsPerPage,
                    currentPage * itemsPerPage
                  )

                  return paginatedEmployees.map((employee) => {
                    const attendanceCount = manualDaysMap[employee.id]?.attendance ?? (attendanceCountMap[employee.id] || 0)
                    const totalDays = manualDaysMap[employee.id]?.total ?? totalDaysInMonth
                    const leaveDays = leaveDaysMap[employee.id] || 0
                    const taskStats = taskStatsMap[employee.id] || { total: 0, completed: 0, rate: 0 }
                    const baseSalary = employee.salary || 0
                    const workingDays = attendanceCount + leaveDays
                    const generatedSalary = (baseSalary / totalDays) * workingDays

                    return (
                      <tr key={employee.id} className="border-b border-neutral-100 hover:bg-neutral-50">
                        <td className="px-4 py-4">
                          <div className="font-semibold text-neutral-900">{employee.name || 'Unknown Employee'}</div>
                          <div className="text-xs text-neutral-500">{employee.email}</div>
                          <div className="text-xs text-neutral-500">{employee.designation || employee.role || 'Team Member'}</div>
                        </td>
                        <td className="px-4 py-4 text-sm text-neutral-700">{employee.employee_id || 'No employee ID'}</td>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-neutral-700">₹{baseSalary.toLocaleString()}</span>
                            <button
                              onClick={() => handleEditSalaryStructure(employee.id, employee.name || 'Employee')}
                              className="text-primary hover:text-primary/80 transition-colors"
                              title="Edit Salary Structure"
                            >
                              <i className="fas fa-edit text-xs"></i>
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <div className="text-sm font-semibold text-primary">{attendanceCount} / {totalDays} days</div>
                            <button
                              onClick={() => handleEditDays(employee.id, employee.name || 'Employee', attendanceCount, totalDays)}
                              className="text-primary hover:text-primary/80 transition-colors"
                              title="Edit Days"
                            >
                              <i className="fas fa-edit text-xs"></i>
                            </button>
                          </div>
                          <div className="text-[10px] text-neutral-400">
                            {manualDaysMap[employee.id] ? (
                              <span className="text-warning font-medium italic">Manual Override Active</span>
                            ) : (
                              'Actual present / Total days'
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-sm font-semibold text-warning">{leaveDays.toFixed(1)} day{leaveDays !== 1 ? 's' : ''}</td>
                        <td className="px-4 py-4">
                          <div className="text-sm font-bold text-success">₹{generatedSalary.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                          <div className="text-[10px] text-neutral-400">Based on present + leaves</div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="text-sm font-semibold text-neutral-700">{taskStats.rate.toFixed(1)}%</div>
                          <div className="text-[10px] text-neutral-500">{taskStats.completed} / {taskStats.total} tasks</div>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => handleViewSlip(employee, attendanceCount, totalDays, leaveDays, baseSalary, generatedSalary)}
                              className="p-2 text-primary hover:bg-primary/5 rounded-lg transition-colors"
                              title="View Salary Slip"
                            >
                              <i className="fas fa-eye"></i>
                            </button>
                            <button
                              onClick={() => handleDownloadSlip(employee, attendanceCount, totalDays, leaveDays, baseSalary, generatedSalary)}
                              className="p-2 text-success hover:bg-success/5 rounded-lg transition-colors"
                              title="Download PDF"
                            >
                              <i className="fas fa-download"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                })()}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        {Math.ceil(employees.length / itemsPerPage) > 0 && (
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
                            Page {currentPage} of {Math.ceil(employees.length / itemsPerPage)}
                        </span>
                    </div>

                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => setCurrentPage(p => Math.min(Math.ceil(employees.length / itemsPerPage), p + 1))}
                            disabled={currentPage === Math.ceil(employees.length / itemsPerPage) || Math.ceil(employees.length / itemsPerPage) === 0}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            Next
                            <i className="fas fa-angle-right ml-1"></i>
                        </button>
                        <button
                            onClick={() => setCurrentPage(Math.ceil(employees.length / itemsPerPage))}
                            disabled={currentPage === Math.ceil(employees.length / itemsPerPage) || Math.ceil(employees.length / itemsPerPage) === 0}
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
  )
}

