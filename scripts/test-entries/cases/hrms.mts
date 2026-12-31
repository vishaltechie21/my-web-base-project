import { day, ids, send, unknownId, type Suite } from '../client.mts'

const at = (date: string, time: string) => `${date}T${time}:00+05:30`

export async function hrmsCases({ entry, note }: Suite) {
  // Staff
  const staff = (over: object = {}) => ({ name: 'Ravi Kumar', email: 'ravi@test.example', password: 'Passw0rd!', role: 'other', features: ['personal_hrms'], ...over })
  const add = '/users'
  await entry('Staff', 'add an employee', ['hr', 'POST', add, staff()], 'saved')
  await entry('Staff', 'same email again', ['hr', 'POST', add, staff()], 'refused')
  await entry('Staff', 'same email in capitals', ['hr', 'POST', add, staff({ email: 'RAVI@TEST.EXAMPLE' })], 'refused')
  await entry('Staff', 'no name', ['hr', 'POST', add, staff({ name: '  ', email: 'n1@test.example' })], 'refused')
  await entry('Staff', 'wrong email', ['hr', 'POST', add, staff({ email: 'not-an-email' })], 'refused')
  await entry('Staff', 'short password', ['hr', 'POST', add, staff({ email: 'n2@test.example', password: '123' })], 'refused')
  await entry('Staff', 'unknown role', ['hr', 'POST', add, staff({ email: 'n3@test.example', role: 'king' })], 'refused')
  await entry('Staff', 'a name in Hindi', ['hr', 'POST', add, staff({ name: 'रवि कुमार', email: 'hindi@test.example' })], 'saved')
  await entry('Staff', 'HR makes an administrator', ['hr', 'POST', add, staff({ email: 'n4@test.example', role: 'administrator' })], 'refused')
  await entry('Staff', 'HR adds into another company', ['hr', 'POST', add, staff({ email: 'n5@test.example', organization_id: ids.companyB })], 'refused')
  await entry('Staff', 'an employee adds staff', ['worker', 'POST', add, staff({ email: 'n6@test.example' })], 'refused')
  await entry('Staff', 'nobody is signed in', ['nobody', 'POST', add, staff({ email: 'n7@test.example' })], 'refused')

  // Departments
  const department = await entry('Department', 'add a department', ['hr', 'POST', '/departments', { name: 'Cutting', capacity: 10 }], 'saved')
  await entry('Department', 'same name again', ['hr', 'POST', '/departments', { name: 'cutting' }], 'refused')
  await entry('Department', 'no name', ['hr', 'POST', '/departments', { name: '' }], 'refused')
  await entry('Department', 'capacity below zero', ['hr', 'POST', '/departments', { name: 'Minus', capacity: -5 }], 'refused')
  await entry('Department', 'same name in another company', ['otherCompany', 'POST', '/departments', { name: 'Cutting' }], 'saved')
  await entry('Department', 'another company renames it', ['otherCompany', 'PUT', `/departments/${department.data?.id}`, { name: 'Taken' }], 'refused')
  await entry('Department', 'an employee adds one', ['worker', 'POST', '/departments', { name: 'Mine' }], 'refused')

  // Shifts and working days
  const shift = (over: object = {}) => ({ organization_id: ids.companyA, shift_name: 'General', start_time: '09:00', end_time: '18:00', grace_minutes: 10, created_by: ids.hr, ...over })
  const saved = await entry('Shift', 'add a shift', ['hr', 'POST', '/working-shifts', shift()], 'saved')
  await entry('Shift', 'a night shift', ['hr', 'POST', '/working-shifts', shift({ shift_name: 'Night', start_time: '22:00', end_time: '06:00' })], 'saved')
  await entry('Shift', 'no name', ['hr', 'POST', '/working-shifts', shift({ shift_name: '' })], 'refused')
  await entry('Shift', 'a time that does not exist', ['hr', 'POST', '/working-shifts', shift({ shift_name: 'Bad', start_time: '25:99' })], 'refused')
  await entry('Shift', 'grace below zero', ['hr', 'POST', '/working-shifts', shift({ shift_name: 'Bad grace', grace_minutes: -10 })], 'refused')
  await entry('Shift', 'into another company', ['hr', 'POST', '/working-shifts', shift({ shift_name: 'Theirs', organization_id: ids.companyB })], 'refused')
  await entry('Shift', 'another company changes it', ['otherCompany', 'PUT', `/working-shifts/${saved.data?.id}`, { shift_name: 'Taken' }], 'refused')
  const plan = (over: object = {}) => ({ organization_id: ids.companyA, plan_name: 'Six days', working_days: [1, 2, 3, 4, 5, 6], created_by: ids.hr, ...over })
  await entry('Working days', 'add a plan', ['hr', 'POST', '/working-day-plans', plan()], 'saved')
  await entry('Working days', 'no working day', ['hr', 'POST', '/working-day-plans', plan({ plan_name: 'None', working_days: [] })], 'refused')
  await entry('Working days', 'a day that does not exist', ['hr', 'POST', '/working-day-plans', plan({ plan_name: 'Day 9', working_days: [1, 9] })], 'refused')
  await entry('Working days', 'into another company', ['hr', 'POST', '/working-day-plans', plan({ plan_name: 'Theirs', organization_id: ids.companyB })], 'refused')

  // Holidays
  await entry('Holiday', 'add a holiday', ['hr', 'POST', '/leaves/holidays', { organizationId: ids.companyA, name: 'Founders Day', date: day(40) }], 'saved')
  await entry('Holiday', 'the same day and name again', ['hr', 'POST', '/leaves/holidays', { organizationId: ids.companyA, name: 'Founders Day', date: day(40) }], 'refused')
  await entry('Holiday', 'a date that does not exist', ['hr', 'POST', '/leaves/holidays', { organizationId: ids.companyA, name: 'Bad', date: '2026-02-30' }], 'refused')
  await entry('Holiday', 'no name', ['hr', 'POST', '/leaves/holidays', { organizationId: ids.companyA, name: '', date: day(41) }], 'refused')
  await entry('Holiday', 'into another company', ['hr', 'POST', '/leaves/holidays', { organizationId: ids.companyB, name: 'Theirs', date: day(42) }], 'refused')

  // Leave
  const type = await entry('Leave type', 'add a leave type', ['owner', 'POST', '/leaves/types', { organizationId: ids.companyA, name: 'Casual Leave', max_days_per_year: 12, is_paid: true }], 'saved')
  const leave = (over: object = {}) => ({ leave_type_id: type.data?.id, start_date: day(10), end_date: day(11), reason: 'Family work', ...over })
  const ask = '/leaves/request'
  const request = await entry('Leave', 'ask for two days', ['worker', 'POST', ask, leave()], 'saved')
  note('Leave', 'two days are counted as two', `${day(10)} to ${day(11)}`, '2 days', `${request.data?.total_days} days`, Number(request.data?.total_days) === 2)
  await entry('Leave', 'the same days again', ['worker', 'POST', ask, leave()], 'refused')
  await entry('Leave', 'one day inside a leave already asked for', ['worker', 'POST', ask, leave({ start_date: day(11), end_date: day(12) })], 'refused')
  await entry('Leave', 'the end before the start', ['worker', 'POST', ask, leave({ start_date: day(21), end_date: day(20) })], 'refused')
  await entry('Leave', 'before joining', ['worker', 'POST', ask, leave({ start_date: '2020-01-01', end_date: '2020-01-02' })], 'refused')
  await entry('Leave', 'a date that does not exist', ['worker', 'POST', ask, leave({ start_date: '2027-02-30', end_date: '2027-03-01' })], 'refused')
  await entry('Leave', 'no dates', ['worker', 'POST', ask, leave({ start_date: '', end_date: '' })], 'refused')
  await entry('Leave', 'a leave type that does not exist', ['worker', 'POST', ask, leave({ leave_type_id: unknownId, start_date: day(30), end_date: day(30) })], 'refused')
  await entry('Leave', 'for somebody of another company', ['worker', 'POST', ask, leave({ user_id: ids.workerOfB, start_date: day(33), end_date: day(33) })], 'refused')
  const twice = await Promise.all([1, 2].map(() => send('worker', 'POST', ask, leave({ start_date: day(50), end_date: day(50) }))))
  note('Leave', 'a double click', `two requests at once for ${day(50)}`, 'One leave is saved', `${twice.map(({ status }) => status).join(' and ')}`, twice.filter(({ status }) => status < 300).length === 1)
  await entry('Leave', 'an employee approves their own', ['worker', 'POST', '/leaves/approve', { requestId: request.data?.id, id: request.data?.id }], 'refused')

  // Attendance
  const yesterday = day(-1)
  const mark = '/attendance/check-in'
  const record = await entry('Attendance', 'check in', ['worker', 'POST', mark, { checkInTime: at(yesterday, '09:05'), date: yesterday }], 'saved')
  await entry('Attendance', 'check in twice on one day', ['worker', 'POST', mark, { checkInTime: at(yesterday, '09:10'), date: yesterday }], 'refused')
  await entry('Attendance', 'check out before the check-in', ['worker', 'POST', '/attendance/check-out', { attendanceId: record.data?.id, checkOutTime: at(yesterday, '07:00') }], 'refused')
  await entry('Attendance', 'check in next month', ['worker', 'POST', mark, { checkInTime: at(day(30), '09:00'), date: day(30) }], 'refused')
  await entry('Attendance', 'a time that is not a time', ['worker', 'POST', mark, { checkInTime: 'nine' }], 'refused')
  await entry('Attendance', 'no time', ['worker', 'POST', mark, {}], 'refused')
  await entry('Attendance', 'for somebody of another company', ['worker', 'POST', mark, { userId: ids.workerOfB, checkInTime: at(yesterday, '09:00'), date: yesterday }], 'refused')
  await entry('Attendance correction', 'ask for a correction', ['worker', 'POST', '/ess/regularisations', { date: yesterday, reason: 'Forgot to check out' }], 'saved')
  await entry('Attendance correction', 'for a day that is not here yet', ['worker', 'POST', '/ess/regularisations', { date: day(3), reason: 'Later' }], 'refused')
  await entry('Attendance correction', 'no reason', ['worker', 'POST', '/ess/regularisations', { date: yesterday, reason: ' ' }], 'refused')

  // Assets
  const asset = (over: object = {}) => ({ name: 'Dell laptop', category: 'Laptop', serial_number: 'SN-1', ...over })
  const laptop = await entry('Asset', 'add an asset', ['owner', 'POST', '/hrms/assets', asset({ asset_tag: 'LAP-1' })], 'saved')
  await entry('Asset', 'the same tag again', ['owner', 'POST', '/hrms/assets', asset({ asset_tag: 'LAP-1', serial_number: 'SN-2' })], 'refused')
  await entry('Asset', 'no name', ['owner', 'POST', '/hrms/assets', asset({ name: '' })], 'refused')
  await entry('Asset', 'a price below zero', ['owner', 'POST', '/hrms/assets', asset({ serial_number: 'SN-3', purchase_cost: -500 })], 'refused')
  await entry('Asset', 'another company changes it', ['otherCompany', 'PUT', `/hrms/assets/${laptop.data?.id}`, { name: 'Taken' }], 'refused')
}
