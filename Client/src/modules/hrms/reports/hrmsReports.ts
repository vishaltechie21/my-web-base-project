/** The reports of HRMS. The names and places are in `shared/utils/reportMenus.ts`. */
import { format, parseISO, subDays } from 'date-fns'
import type { AttendanceRecord, LeaveRequest } from '@hrms/types'
import { hrmsAssetApi } from '@hrms/assets/api/assetService'
import type { HrmsAsset } from '@hrms/assets/types'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import { WorkingDayPlanService } from '@hrms/attendance/api/workingDayPlanService'
import { makeHolidayLookup, makeWorkCalendar, toDateKey, type WorkCalendar } from '@hrms/attendance/utils/attendanceCalendar'
import { approvedLeaveDays, attendanceByDay, countDays, dayStatusOf } from '@hrms/attendance/utils/dayStatus'
import { HolidayService } from '@hrms/leaves/api/holidayService'
import { LeaveRequestService } from '@hrms/leaves/api/leaveRequestService'
import { PayrollRunService } from '@hrms/payroll/api/payrollRunService'
import type { PayrollRunEmployee } from '@hrms/payroll/types'
import { bankRows, esiRows, paidEmployees, pfRows, ptRows } from '@hrms/payroll/utils/statutoryRows'
import { everyPage } from '@shared/api/apiClient'
import { EmployeeService } from '@shared/api/employeeService'
import { defineReport, groupRows, sumOf, words, type ReportColumn, type ReportContent, type ReportList, type ReportRow, type ReportSource } from '@shared/reports'
import type { CrmUserProfile } from '@shared/types/user'

/** User ids that fit in the address of one request. */
const PEOPLE_AT_ONCE = 100
/** A leave that began before the period may still run into it. */
const LONGEST_LEAVE_DAYS = 200

interface Attendance {
  employees: CrmUserProfile[]
  records: AttendanceRecord[]
  leaves: LeaveRequest[]
  calendar: WorkCalendar
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
const numberOf = (employee: { employee_id?: string | null } | undefined) => employee?.employee_id ?? null

/** The days of every person in a month, counted as in the monthly sheet. */
export function attendanceSummary({ employees, records, leaves, calendar }: Attendance, from: string, to: string, today: string): ReportContent {
  const days: string[] = []
  for (const day = parseISO(from); toDateKey(day) <= to; day.setDate(day.getDate() + 1)) days.push(toDateKey(day))
  const known = { attendance: attendanceByDay(records), leaves: approvedLeaveDays(leaves), calendar, today }
  return {
    tables: [{
      columns: [
        { key: 'name', header: 'Employee' },
        { key: 'number', header: 'Employee ID' },
        { key: 'department', header: 'Department' },
        { key: 'present', header: 'Present', type: 'count', total: true },
        { key: 'late', header: 'Late', type: 'count', total: true },
        { key: 'halfDay', header: 'Half days', type: 'count', total: true },
        { key: 'leave', header: 'Leave', type: 'count', total: true },
        { key: 'weeklyOff', header: 'Weekly off and holidays', type: 'count', total: true },
        { key: 'absent', header: 'Absent', type: 'count', total: true },
        { key: 'totalPaidDays', header: 'Paid days', type: 'count', total: true },
      ],
      rows: employees.map((person) => ({
        name: person.name,
        number: numberOf(person),
        department: person.department,
        ...countDays(days.map((day) => dayStatusOf(person, day, known).badge)),
      })),
    }],
    note: 'A late day is also counted as present. Today and later days are counted once they are over.',
  }
}

export function hrmsReports(profile: CrmUserProfile): ReportList {
  const rosterOf = async (organizationId: string | null) =>
    (await new EmployeeService(profile).getEmployeesByOrganization(organizationId!, { for_hrms_roster: true })).filter(({ role }) => role !== 'organization').sort(byName)

  const leavesSince = async (organizationId: string | null, from: string) => {
    const startDate = format(subDays(parseISO(from), LONGEST_LEAVE_DAYS), 'yyyy-MM-dd')
    const { success, message, data } = await new LeaveRequestService(profile).getLeaveRequests({ organizationId: organizationId!, startDate })
    if (!success) throw new Error(message)
    return data ?? []
  }

  const EMPLOYEES: ReportSource<CrmUserProfile[]> = { name: 'employees', period: 'now', load: ({ organizationId }) => rosterOf(organizationId) }

  const LEAVES: ReportSource<LeaveRequest[]> = {
    name: 'leaves',
    period: 'range',
    load: async ({ organizationId, from, to }) =>
      (await leavesSince(organizationId, from)).filter(({ start_date, end_date }) => start_date.slice(0, 10) <= to && end_date.slice(0, 10) >= from),
  }

  const ATTENDANCE: ReportSource<Attendance> = {
    name: 'attendance',
    period: 'month',
    load: async ({ organizationId, from, to }) => {
      const employees = await rosterOf(organizationId)
      const ids = employees.map(({ id }) => id)
      const groups = Array.from({ length: Math.ceil(ids.length / PEOPLE_AT_ONCE) }, (_, index) => ids.slice(index * PEOPLE_AT_ONCE, (index + 1) * PEOPLE_AT_ONCE))
      const service = new AttendanceService(profile)
      const [records, leaves, plans, holidays] = await Promise.all([
        Promise.all(groups.map((group) => service.getBulkAttendanceRecords(group, parseISO(from), parseISO(to)))),
        leavesSince(organizationId, from),
        new WorkingDayPlanService(profile).getPlans(organizationId!),
        new HolidayService(profile).getHolidays(organizationId!),
      ])
      return { employees, records: records.flat(), leaves, calendar: makeWorkCalendar(plans, makeHolidayLookup(holidays)) }
    },
  }

  const PAYROLL: ReportSource<PayrollRunEmployee[]> = {
    name: 'payroll',
    period: 'month',
    load: async ({ organizationId, from }) => {
      const [year, month] = from.split('-').map(Number)
      const run = (await PayrollRunService.getRuns(organizationId!)).find((item) => item.year === year && item.month === month)
      const detail = run && (await PayrollRunService.getRunById(organizationId!, run.id))
      return (detail?.employees ?? []).sort((a, b) => (a.employee?.name ?? '').localeCompare(b.employee?.name ?? ''))
    },
  }

  const ASSETS: ReportSource<HrmsAsset[]> = {
    name: 'assets',
    period: 'now',
    load: ({ organizationId }) => everyPage((page) => hrmsAssetApi.listAssets({ organizationId, page, limit: 100 })),
  }

  const PERSON: ReportColumn[] = [{ key: 'name', header: 'Employee' }, { key: 'number', header: 'Employee ID' }]
  const personOf = ({ employee }: PayrollRunEmployee): ReportRow => ({ name: employee?.name ?? 'No name', number: numberOf(employee) })

  /** A report about a salary run: the same source and the same words when there is no run. */
  const payrollReport = (build: (employees: PayrollRunEmployee[]) => ReportContent) =>
    defineReport({
      source: PAYROLL,
      build: (employees) => {
        const content = build(employees)
        return employees.length > 0 ? content : { ...content, summary: undefined, note: 'The salary of this month has not been calculated yet.' }
      },
    })
  const missing = (count: number, what: string) => (count > 0 ? `${count} ${count === 1 ? 'person is' : 'people are'} not in the list, because the ${what} is missing in the profile.` : undefined)

  return {
    employees: defineReport({
      source: EMPLOYEES,
      build: (employees) => ({
        tables: [{
          columns: [
            ...PERSON,
            { key: 'department', header: 'Department' },
            { key: 'designation', header: 'Designation' },
            { key: 'phone', header: 'Phone' },
            { key: 'email', header: 'Email' },
            { key: 'joined', header: 'Joined', type: 'date' },
            { key: 'status', header: 'Status' },
          ],
          rows: employees.map((person) => ({
            name: person.name, number: numberOf(person), department: person.department, designation: person.designation, phone: person.phone, email: person.email, joined: person.date_of_joining, status: words(person.status),
          })),
        }],
      }),
    }),
    attendance: defineReport({ source: ATTENDANCE, build: (data, { from, to }) => attendanceSummary(data, from, to, toDateKey(new Date())) }),
    leaves: defineReport({
      source: LEAVES,
      build: (leaves) => ({
        tables: [{
          columns: [
            { key: 'name', header: 'Employee' },
            { key: 'type', header: 'Leave' },
            { key: 'from', header: 'From', type: 'date' },
            { key: 'to', header: 'To', type: 'date' },
            { key: 'days', header: 'Days', type: 'count' },
            { key: 'status', header: 'Status' },
            { key: 'reason', header: 'Reason' },
          ],
          rows: [...leaves].sort((a, b) => a.start_date.localeCompare(b.start_date)).map((leave) => ({
            name: leave.user?.name, type: leave.is_short_leave ? `Short leave${leave.sl_hours ? `, ${leave.sl_hours} hours` : ''}` : leave.leave_type?.name, from: leave.start_date, to: leave.end_date, days: Number(leave.total_days), status: words(leave.status), reason: leave.reason,
          })),
        }],
      }),
    }),
    payroll: payrollReport((employees) => ({
      summary: [
        { label: 'Employees', value: employees.length, type: 'count' },
        { label: 'Gross', value: sumOf(employees, ({ gross }) => gross), type: 'money' },
        { label: 'Deductions', value: sumOf(employees, ({ total_deductions }) => total_deductions), type: 'money' },
        { label: 'Net pay', value: sumOf(employees, ({ net_pay }) => net_pay), type: 'money' },
      ],
      tables: [{
        columns: [
          ...PERSON,
          { key: 'department', header: 'Department' },
          { key: 'paid_days', header: 'Paid days', type: 'count' },
          { key: 'lop_days', header: 'Unpaid days', type: 'count' },
          { key: 'gross', header: 'Gross', type: 'money', total: true },
          { key: 'deductions', header: 'Deductions', type: 'money', total: true },
          { key: 'net', header: 'Net pay', type: 'money', total: true },
          { key: 'status', header: 'Status' },
        ],
        rows: employees.map((row) => ({ ...personOf(row), department: row.employee?.department, paid_days: row.paid_days, lop_days: row.lop_days, gross: row.gross, deductions: row.total_deductions, net: row.net_pay, status: words(row.status) })),
      }],
    })),
    departments: payrollReport((employees) => ({
      tables: [{
        columns: [
          { key: 'group', header: 'Department' },
          { key: 'people', header: 'Employees', type: 'count', total: true },
          { key: 'gross', header: 'Gross', type: 'money', total: true },
          { key: 'company', header: 'Paid by the company to PF, ESI', type: 'money', total: true },
          { key: 'net', header: 'Net pay', type: 'money', total: true },
        ],
        rows: groupRows(employees, ({ employee }) => employee?.department, { people: () => 1, gross: ({ gross }) => gross, company: ({ total_contributions }) => total_contributions, net: ({ net_pay }) => net_pay }, 'gross', 'No department'),
      }],
    })),
    pf: payrollReport((employees) => {
      const { rows, missingUanCount } = pfRows(paidEmployees(employees))
      return {
        tables: [{
          columns: [
            ...PERSON,
            { key: 'uan', header: 'UAN' },
            { key: 'wage', header: 'PF wage', type: 'money', total: true },
            { key: 'employee', header: 'Employee share', type: 'money', total: true },
            { key: 'pension', header: 'Pension (EPS)', type: 'money', total: true },
            { key: 'employer', header: 'Employer share', type: 'money', total: true },
            { key: 'days', header: 'Unpaid days', type: 'count' },
          ],
          rows: rows.map(({ row, uan, epfWage, eeShare, epsShare, erEpfDiff, ncpDays }) => ({ ...personOf(row), uan, wage: epfWage, employee: eeShare, pension: epsShare, employer: erEpfDiff, days: ncpDays })),
        }],
        note: missing(missingUanCount, 'UAN'),
      }
    }),
    esi: payrollReport((employees) => {
      const { rows, missingIpCount } = esiRows(paidEmployees(employees))
      return {
        tables: [{
          columns: [
            ...PERSON,
            { key: 'ip', header: 'ESI number' },
            { key: 'days', header: 'Paid days', type: 'count' },
            { key: 'gross', header: 'Wage', type: 'money', total: true },
            { key: 'employee', header: 'Employee share', type: 'money', total: true },
            { key: 'employer', header: 'Employer share', type: 'money', total: true },
          ],
          rows: rows.map(({ row, ipNumber, paidDays, gross, eeEsi, erEsi }) => ({ ...personOf(row), ip: ipNumber, days: paidDays, gross, employee: eeEsi, employer: erEsi })),
        }],
        note: missing(missingIpCount, 'ESI number'),
      }
    }),
    pt: payrollReport((employees) => {
      const { rows, stateBreakdown } = ptRows(paidEmployees(employees))
      return {
        tables: [
          {
            title: 'By state',
            columns: [{ key: 'state', header: 'State' }, { key: 'people', header: 'Employees', type: 'count', total: true }, { key: 'tax', header: 'Tax', type: 'money', total: true }],
            rows: stateBreakdown.map(([state, { count, tax }]) => ({ state, people: count, tax })),
          },
          {
            title: 'By employee',
            columns: [...PERSON, { key: 'state', header: 'State' }, { key: 'gross', header: 'Gross', type: 'money', total: true }, { key: 'tax', header: 'Tax', type: 'money', total: true }],
            rows: rows.filter(({ tax }) => tax > 0).map(({ row, stateName, tax }) => ({ ...personOf(row), state: stateName, gross: row.gross, tax })),
          },
        ],
      }
    }),
    bank: payrollReport((employees) => {
      const { rows, missingBankCount, totalNet } = bankRows(paidEmployees(employees))
      return {
        summary: [
          { label: 'Payments', value: rows.length, type: 'count' },
          { label: 'Total', value: totalNet, type: 'money' },
        ],
        tables: [{
          columns: [
            ...PERSON,
            { key: 'bank', header: 'Bank' },
            { key: 'account', header: 'Account number' },
            { key: 'ifsc', header: 'IFSC' },
            { key: 'net', header: 'Amount', type: 'money', total: true },
          ],
          rows: rows.map((row) => ({ ...personOf(row), bank: row.employee?.bank_name, account: row.employee?.bank_account_number, ifsc: row.employee?.bank_ifsc, net: row.net_pay })),
        }],
        note: missingBankCount > 0 ? `The bank details of ${missingBankCount} ${missingBankCount === 1 ? 'person' : 'people'} are missing in the profile.` : undefined,
      }
    }),
    assets: defineReport({
      source: ASSETS,
      build: (assets) => ({
        tables: [{
          columns: [
            { key: 'tag', header: 'Tag' },
            { key: 'name', header: 'Asset' },
            { key: 'category', header: 'Category' },
            { key: 'serial', header: 'Serial number' },
            { key: 'person', header: 'With' },
            { key: 'status', header: 'Status' },
            { key: 'bought', header: 'Bought', type: 'date' },
            { key: 'cost', header: 'Cost', type: 'money', total: true },
          ],
          rows: assets.map((asset) => ({
            tag: asset.asset_tag, name: asset.name, category: asset.category, serial: asset.serial_number, person: asset.assignee?.name, status: words(asset.status), bought: asset.purchase_date, cost: Number(asset.purchase_cost),
          })),
        }],
      }),
    }),
  }
}
