import type { MonthlyAttendanceAggregate, PayrollSettings } from '../types';

export interface AttendanceRowInput {
  user_id?: string;
  date: string;
  status: string;
  total_work_hours?: number | null;
  remarks?: string | null;
}

export interface LeaveRequestInput {
  user_id?: string;
  start_date: string;
  end_date: string;
  total_days?: number | null;
  leave_type_id?: string | null;
  is_short_leave?: boolean | null;
  sl_date?: string | null;
  status: string;
}

export interface LeaveTypeInput {
  id: string;
  name: string;
  is_paid?: boolean | null;
  is_short_leave?: boolean | null;
}

export interface HolidayInput {
  id?: string;
  name?: string;
  date: string;
  is_recurring?: boolean | null;
}

export interface WorkingDayPlanInput {
  id?: string;
  working_days: number[];
}

export interface EmployeeCalendarContext {
  id: string;
  date_of_joining?: string | null;
  date_of_exit?: string | null;
  working_day_plan_id?: string | null;
}

export interface ComputeMonthlyAttendanceInput {
  month: number; // 1-12
  year: number;
  employee: EmployeeCalendarContext;
  attendanceRecords: AttendanceRowInput[];
  approvedLeaves: LeaveRequestInput[];
  leaveTypesMap: Map<string, LeaveTypeInput>;
  holidays: HolidayInput[];
  workingDayPlan: WorkingDayPlanInput | null;
  settings: Pick<PayrollSettings, 'include_weekly_off_as_paid' | 'lop_from_attendance'>;
  todayDateStr?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function normalizeDateKey(val?: string | null): string {
  if (!val) return '';
  return val.includes('T') ? val.split('T')[0] : val.slice(0, 10);
}

/**
 * Pure calendar aggregator unifying HRMS Attendance, Approved Leaves (paid vs LOP + short leave),
 * Holidays (including recurring annual holidays), Weekly Offs (via WorkingDayPlan),
 * and Joining/Exit date bounds for exact payroll day-basis calculation.
 */
export function computeEmployeeMonthlyAttendance(
  input: ComputeMonthlyAttendanceInput
): MonthlyAttendanceAggregate {
  const {
    month,
    year,
    employee,
    attendanceRecords,
    approvedLeaves,
    leaveTypesMap,
    holidays,
    workingDayPlan,
    settings,
  } = input;

  const daysInMonth = new Date(year, month, 0).getDate();
  const joinDate = normalizeDateKey(employee.date_of_joining) || null;
  const exitDate = normalizeDateKey(employee.date_of_exit) || null;

  const now = new Date();
  const todayDateStr =
    input.todayDateStr ||
    `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

  // Build holiday lookup for this month (exact date match OR recurring MM-DD)
  const holidayDateSet = new Set<string>();
  const mmPrefix = pad2(month);
  for (const h of holidays) {
    const hDate = normalizeDateKey(h.date);
    if (!hDate) continue;
    if (hDate.startsWith(`${year}-${mmPrefix}-`)) {
      holidayDateSet.add(hDate);
    } else if (h.is_recurring && hDate.slice(5, 7) === mmPrefix) {
      holidayDateSet.add(`${year}-${mmPrefix}-${hDate.slice(8, 10)}`);
    }
  }

  // Default working days: Mon-Sat [1,2,3,4,5,6] (Sunday = Weekly Off)
  const workingDaysSet = new Set<number>(
    workingDayPlan?.working_days && workingDayPlan.working_days.length > 0
      ? workingDayPlan.working_days
      : [1, 2, 3, 4, 5, 6]
  );

  // Build attendance lookup by YYYY-MM-DD
  const attMap = new Map<string, AttendanceRowInput>();
  for (const rec of attendanceRecords) {
    const dStr = normalizeDateKey(rec.date);
    if (!dStr) continue;
    attMap.set(dStr, rec);
  }
  const hasAttendanceLogs = attMap.size > 0;

  // Build approved leave lookup by YYYY-MM-DD -> isPaid + isShortLeave
  const leaveByDate = new Map<string, { isPaid: boolean; isShortLeave: boolean }>();
  for (const lr of approvedLeaves) {
    if ((lr.status || '').toLowerCase() !== 'approved') continue;
    const leaveType = lr.leave_type_id ? leaveTypesMap.get(lr.leave_type_id) : undefined;
    const isPaid = leaveType?.is_paid !== undefined && leaveType?.is_paid !== null
      ? Boolean(leaveType.is_paid)
      : true;
    const isShort = Boolean(lr.is_short_leave || leaveType?.is_short_leave);

    if (lr.is_short_leave && lr.sl_date) {
      const sDate = normalizeDateKey(lr.sl_date);
      if (sDate) leaveByDate.set(sDate, { isPaid, isShortLeave: true });
      continue;
    }

    const startKey = normalizeDateKey(lr.start_date);
    const endKey = normalizeDateKey(lr.end_date);
    if (!startKey || !endKey) continue;

    const cur = new Date(`${startKey}T00:00:00Z`);
    const end = new Date(`${endKey}T00:00:00Z`);
    while (cur <= end) {
      const key = `${cur.getUTCFullYear()}-${pad2(cur.getUTCMonth() + 1)}-${pad2(cur.getUTCDate())}`;
      leaveByDate.set(key, { isPaid, isShortLeave: isShort });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  }

  let activeDays = 0;
  let presentDays = 0;
  let lateDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let shortLeaveDays = 0;
  let holidayCount = 0;
  let weeklyOffCount = 0;
  let overtimeHours = 0;
  let upcomingDays = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${mmPrefix}-${pad2(d)}`;
    if (joinDate && dateStr < joinDate) continue;
    if (exitDate && dateStr > exitDate) continue;

    activeDays += 1;
    const dayOfWeek = new Date(year, month - 1, d).getDay();
    const rec = attMap.get(dateStr);
    const leaveInfo = leaveByDate.get(dateStr);
    const isHoliday = holidayDateSet.has(dateStr) || rec?.status?.toLowerCase() === 'holiday';
    const isWeeklyOff = !isHoliday && (!workingDaysSet.has(dayOfWeek) || rec?.status?.toLowerCase() === 'weekly_off');

    if (isHoliday) {
      holidayCount += 1;
      if (rec?.total_work_hours && rec.total_work_hours > 0) {
        overtimeHours += rec.total_work_hours;
      }
      continue;
    }

    if (isWeeklyOff) {
      weeklyOffCount += 1;
      if (rec?.total_work_hours && rec.total_work_hours > 0) {
        overtimeHours += rec.total_work_hours;
      }
      continue;
    }

    if (rec) {
      const statusLower = (rec.status || '').toLowerCase();
      const remarksLower = (rec.remarks || '').toLowerCase();

      if (rec.total_work_hours && rec.total_work_hours > 9) {
        overtimeHours += Number((rec.total_work_hours - 9).toFixed(2));
      }

      if (statusLower === 'present') {
        presentDays += 1;
        if (remarksLower.includes('late')) lateDays += 1;
        continue;
      }

      if (statusLower === 'short_leave') {
        shortLeaveDays += 1;
        if (leaveInfo && !leaveInfo.isPaid) {
          unpaidLeaveDays += 0.5;
          presentDays += 0.5;
        } else {
          presentDays += 1;
        }
        continue;
      }

      if (statusLower === 'half_day') {
        halfDays += 1;
        presentDays += 0.5;
        if (leaveInfo) {
          if (leaveInfo.isPaid) paidLeaveDays += 0.5;
          else unpaidLeaveDays += 0.5;
        } else {
          absentDays += 0.5;
        }
        continue;
      }

      if (statusLower === 'on_leave') {
        if (leaveInfo) {
          if (leaveInfo.isShortLeave) shortLeaveDays += 1;
          if (leaveInfo.isPaid) paidLeaveDays += 1;
          else unpaidLeaveDays += 1;
        } else if (
          remarksLower.includes('unpaid') ||
          remarksLower.includes('lop') ||
          remarksLower.includes('lwp')
        ) {
          unpaidLeaveDays += 1;
        } else {
          paidLeaveDays += 1;
        }
        continue;
      }

      if (statusLower === 'absent') {
        if (leaveInfo) {
          if (leaveInfo.isPaid) paidLeaveDays += 1;
          else unpaidLeaveDays += 1;
        } else {
          absentDays += 1;
        }
        continue;
      }
    }

    // Working day without an explicit attendance row
    if (leaveInfo) {
      if (leaveInfo.isShortLeave) {
        shortLeaveDays += 1;
        if (leaveInfo.isPaid) paidLeaveDays += 1;
        else unpaidLeaveDays += 1;
      } else if (leaveInfo.isPaid) {
        paidLeaveDays += 1;
      } else {
        unpaidLeaveDays += 1;
      }
      continue;
    }

    const isFutureDay = dateStr > todayDateStr;
    if (isFutureDay) {
      upcomingDays += 1;
      // Upcoming scheduled working days in current/future month count as payable baseline unless absent is later recorded
      presentDays += 1;
      continue;
    }

    if (hasAttendanceLogs && settings.lop_from_attendance) {
      // Biometric/attendance is active for this employee, and past working day had neither check-in nor approved leave
      absentDays += 1;
    } else {
      // No daily attendance logs used -> default working day as present unless unpaid leave was taken
      presentDays += 1;
    }
  }

  const rawLop = settings.lop_from_attendance
    ? absentDays + unpaidLeaveDays
    : unpaidLeaveDays;

  const weeklyOffCredit = settings.include_weekly_off_as_paid ? weeklyOffCount : 0;
  const holidayCredit = holidayCount;
  const computedPaidDays = presentDays + paidLeaveDays + holidayCredit + weeklyOffCredit;
  const clampedPaidDays = Math.max(0, Math.min(activeDays, Number(computedPaidDays.toFixed(2))));

  const lopDays = Math.max(
    0,
    Number(
      (settings.include_weekly_off_as_paid
        ? Math.min(activeDays, rawLop)
        : rawLop
      ).toFixed(2)
    )
  );

  return {
    daysInMonth,
    activeDays,
    paidDays: clampedPaidDays,
    lopDays,
    presentDays: Number(presentDays.toFixed(2)),
    leaveDays: Number((paidLeaveDays + unpaidLeaveDays).toFixed(2)),
    holidays: holidayCount,
    weeklyOffs: weeklyOffCount,
    overtimeHours: Number(overtimeHours.toFixed(2)),
    joinDate,
    exitDate,
    lateDays,
    halfDays,
    paidLeaveDays: Number(paidLeaveDays.toFixed(2)),
    unpaidLeaveDays: Number(unpaidLeaveDays.toFixed(2)),
    absentDays: Number(absentDays.toFixed(2)),
    shortLeaveDays,
    hasAttendanceLogs,
    isPartialMonth: upcomingDays > 0 && upcomingDays < activeDays,
    upcomingDays,
  };
}
