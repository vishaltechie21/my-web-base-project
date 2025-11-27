import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import type { AttendanceRecord, AttendanceSummary } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'

export default function Attendance() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [summary, setSummary] = useState<AttendanceSummary | null>(null)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const attendanceService = new AttendanceService(profile)
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const emps = await employeeService.getEmployeesByOrganization(organizationId)
          setEmployees(emps)
        }

        const userId = selectedEmployee || profile.id
        const startDate = new Date(selectedYear, selectedMonth - 1, 1)
        const endDate = new Date(selectedYear, selectedMonth, 0)

        const records = await attendanceService.getAttendanceRecords(userId, startDate, endDate)
        setAttendanceRecords(records)

        const attendanceSummary = await attendanceService.getAttendanceSummary(userId, selectedMonth, selectedYear)
        setSummary(attendanceSummary)
      } catch (error) {
        console.error('Error loading attendance:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, selectedMonth, selectedYear, selectedEmployee])

  const handleMarkAttendance = async () => {
    if (!profile) return
    try {
      const attendanceService = new AttendanceService(profile)
      await attendanceService.markAttendance(profile.id, new Date(), 'manual')
      // Reload data
      window.location.reload()
    } catch (error) {
      console.error('Error marking attendance:', error)
      alert('Failed to mark attendance')
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading attendance...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-calendar-check text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Attendance Management</h1>
            <p className="text-neutral-600 text-lg">Track and manage employee attendance</p>
          </div>
        </div>
        <button
          onClick={handleMarkAttendance}
          className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
        >
          <i className="fas fa-check-circle mr-2"></i>
          Mark Attendance
        </button>
      </div>

      {/* Filters */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {employees.length > 0 && (profile?.role === 'administrator' || profile?.role === 'organization') && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">Employee</label>
              <select
                value={selectedEmployee || ''}
                onChange={(e) => setSelectedEmployee(e.target.value || null)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">All Employees</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Month</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
                <option key={month} value={month}>
                  {new Date(2000, month - 1).toLocaleString('default', { month: 'long' })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Year</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Summary */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          <StatCard title="Total Days" value={summary.total_days} icon="fas fa-calendar" />
          <StatCard title="Present" value={summary.present_days} icon="fas fa-check-circle" color="success" />
          <StatCard title="Absent" value={summary.absent_days} icon="fas fa-times-circle" color="error" />
          <StatCard title="Total Hours" value={summary.total_work_hours.toFixed(1)} icon="fas fa-clock" />
        </div>
      )}

      {/* Attendance Records */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Attendance Records</h2>
        {attendanceRecords.length === 0 ? (
          <p className="text-neutral-600">No attendance records found</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="text-left py-3 px-4 font-semibold text-neutral-900">Date</th>
                  <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check In</th>
                  <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check Out</th>
                  <th className="text-left py-3 px-4 font-semibold text-neutral-900">Hours</th>
                  <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
                  <th className="text-left py-3 px-4 font-semibold text-neutral-900">Source</th>
                </tr>
              </thead>
              <tbody>
                {attendanceRecords.map((record) => (
                  <tr key={record.id} className="border-b border-neutral-200 hover:bg-neutral-50">
                    <td className="py-3 px-4">{new Date(record.date).toLocaleDateString()}</td>
                    <td className="py-3 px-4">{new Date(record.check_in_time).toLocaleTimeString()}</td>
                    <td className="py-3 px-4">{record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString() : '-'}</td>
                    <td className="py-3 px-4">{record.total_work_hours || '-'}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-1 rounded text-sm ${
                        record.status === 'present' ? 'bg-success/10 text-success' :
                        record.status === 'absent' ? 'bg-error/10 text-error' :
                        'bg-warning/10 text-warning'
                      }`}>
                        {record.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-sm text-neutral-600">{record.attendance_source}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({ title, value, icon, color = 'primary' }: { title: string; value: string | number; icon: string; color?: 'primary' | 'success' | 'error' }) {
  const colorClasses = {
    primary: 'bg-primary',
    success: 'bg-success',
    error: 'bg-error'
  }
  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
      <div className="flex items-center justify-between mb-4">
        <div className={`${colorClasses[color]} w-12 h-12 rounded-lg flex items-center justify-center`}>
          <i className={`${icon} text-white text-xl`}></i>
        </div>
        <div className="text-3xl font-bold text-neutral-800">{value}</div>
      </div>
      <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
    </div>
  )
}

