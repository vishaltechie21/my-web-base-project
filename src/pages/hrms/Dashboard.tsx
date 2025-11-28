import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { EmployeeService } from '../../services/employeeService'
import { AttendanceService } from '../../services/attendanceService'
import { LeaveService } from '../../services/leaveService'
import { DocumentService } from '../../services/documentService'
import { OnboardingService } from '../../services/onboardingService'
import type { CrmUserProfile } from '../../types/user'
import type { AttendanceRecord, AttendanceSummary } from '../../types/hrms'

export default function HRMSDashboard() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    totalEmployees: 0,
    presentToday: 0,
    onLeave: 0,
    pendingLeaveRequests: 0,
    upcomingAppraisals: 0,
    activeOnboarding: 0,
    activeOffboarding: 0,
    birthdaysThisMonth: 0,
    contractsExpiring: 0
  })
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null)
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null)

  useEffect(() => {
    if (!profile) return

    const loadDashboardData = async () => {
      setLoading(true)
      try {
        const employeeService = new EmployeeService(profile)
        const attendanceService = new AttendanceService(profile)
        const leaveService = new LeaveService(profile)
        const documentService = new DocumentService(profile)
        const onboardingService = new OnboardingService(profile)

        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (!organizationId && profile.role !== 'administrator') {
          setLoading(false)
          return
        }

        // Load employee count
        if (organizationId) {
          const employees = await employeeService.getEmployeesByOrganization(organizationId)
          setStats((prev) => ({ ...prev, totalEmployees: employees.length }))
        }

        // Load today's attendance
        const today = new Date()
        if (organizationId) {
          const employees = await employeeService.getEmployeesByOrganization(organizationId)
          let presentCount = 0
          for (const emp of employees) {
            try {
              const attendanceRecords = await attendanceService.getAttendanceRecords(
                emp.id,
                today,
                today
              )
              if (attendanceRecords && attendanceRecords.length > 0 && attendanceRecords[0].status === 'present') {
                presentCount++
              }
            } catch {
              // Skip if error
            }
          }
          setStats((prev) => ({ ...prev, presentToday: presentCount }))
        }

        // Load pending leave requests
        if (organizationId) {
          const leaveRequests = await leaveService.getLeaveRequests({
            organizationId,
            status: 'pending'
          })
          setStats((prev) => ({ ...prev, pendingLeaveRequests: leaveRequests.length }))
        }

        // Load contracts expiring soon
        if (organizationId) {
          const expiringDocs = await documentService.getDocumentsExpiringSoon(organizationId, 30)
          setStats((prev) => ({ ...prev, contractsExpiring: expiringDocs.length }))
        }

        // Load today's attendance for current user (if employee)
        if (profile.role === 'agent' || profile.role === 'manager') {
          try {
            const today = new Date()
            today.setHours(0, 0, 0, 0)
            const todayRecords = await attendanceService.getAttendanceRecords(profile.id, today, today)
            if (todayRecords.length > 0) {
              setTodayAttendance(todayRecords[0])
            }

            // Load monthly summary
            const now = new Date()
            const summary = await attendanceService.getAttendanceSummary(profile.id, now.getMonth() + 1, now.getFullYear())
            setAttendanceSummary(summary)
          } catch (error) {
            console.error('Error loading employee attendance:', error)
          }
        }
      } catch (error) {
        console.error('Error loading HRMS dashboard data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadDashboardData()
  }, [profile])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading HRMS Dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-user-tie text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">HRMS Dashboard</h1>
          <p className="text-neutral-600 text-lg">Human Resource Management System Overview</p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
        <StatCard
          title="Total Employees"
          value={stats.totalEmployees}
          icon="fas fa-users"
          color="bg-primary"
          onClick={() => navigate('/hrms/employees')}
        />
        <StatCard
          title="Present Today"
          value={stats.presentToday}
          icon="fas fa-check-circle"
          color="bg-success"
          onClick={() => navigate('/hrms/attendance')}
        />
        <StatCard
          title="On Leave"
          value={stats.onLeave}
          icon="fas fa-calendar-times"
          color="bg-warning"
          onClick={() => navigate('/hrms/leaves')}
        />
        <StatCard
          title="Pending Leave Requests"
          value={stats.pendingLeaveRequests}
          icon="fas fa-clock"
          color="bg-info"
          onClick={() => navigate('/hrms/leaves?status=pending')}
        />
        <StatCard
          title="Upcoming Appraisals"
          value={stats.upcomingAppraisals}
          icon="fas fa-star"
          color="bg-primary"
          onClick={() => navigate('/hrms/performance')}
        />
        <StatCard
          title="Active Onboarding"
          value={stats.activeOnboarding}
          icon="fas fa-user-plus"
          color="bg-success"
          onClick={() => navigate('/hrms/onboarding')}
        />
        <StatCard
          title="Active Offboarding"
          value={stats.activeOffboarding}
          icon="fas fa-user-minus"
          color="bg-error"
          onClick={() => navigate('/hrms/offboarding')}
        />
        <StatCard
          title="Birthdays This Month"
          value={stats.birthdaysThisMonth}
          icon="fas fa-birthday-cake"
          color="bg-info"
        />
        <StatCard
          title="Contracts Expiring"
          value={stats.contractsExpiring}
          icon="fas fa-file-contract"
          color="bg-warning"
          onClick={() => navigate('/hrms/documents')}
        />
      </div>

      {/* Employee Attendance Widget - Only for Employees/Managers */}
      {(profile?.role === 'agent' || profile?.role === 'manager') && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
            <i className="fas fa-calendar-check w-5 h-5 mr-2 text-neutral-600"></i>
            My Attendance
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Today's Status */}
            <div className="bg-white p-6 rounded-lg border">
              <h3 className="text-sm font-medium text-neutral-600 mb-4">Today's Status</h3>
              {todayAttendance ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600">Check-in</span>
                    <span className="font-semibold text-success">
                      {new Date(todayAttendance.check_in_time).toLocaleTimeString()}
                    </span>
                  </div>
                  {todayAttendance.check_out_time ? (
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-600">Check-out</span>
                      <span className="font-semibold text-primary">
                        {new Date(todayAttendance.check_out_time).toLocaleTimeString()}
                      </span>
                    </div>
                  ) : (
                    <button
                      onClick={() => navigate('/hrms/attendance')}
                      className="w-full mt-3 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
                    >
                      <i className="fas fa-sign-out-alt mr-2"></i>
                      Check Out
                    </button>
                  )}
                  {todayAttendance.total_work_hours && (
                    <div className="pt-3 border-t border-neutral-200">
                      <div className="flex items-center justify-between">
                        <span className="text-neutral-600">Work Hours</span>
                        <span className="font-bold text-primary text-lg">
                          {todayAttendance.total_work_hours.toFixed(1)}h
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => navigate('/hrms/attendance')}
                  className="w-full px-6 py-4 bg-success text-white rounded-lg hover:bg-success/90 transition-colors font-semibold"
                >
                  <i className="fas fa-sign-in-alt mr-2"></i>
                  Check In Now
                </button>
              )}
            </div>

            {/* Monthly Summary */}
            {attendanceSummary && (
              <div className="bg-white p-6 rounded-lg border">
                <h3 className="text-sm font-medium text-neutral-600 mb-4">This Month</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-neutral-500">Present</p>
                    <p className="text-2xl font-bold text-success">{attendanceSummary.present_days}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500">Absent</p>
                    <p className="text-2xl font-bold text-error">{attendanceSummary.absent_days}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500">On Leave</p>
                    <p className="text-2xl font-bold text-warning">{attendanceSummary.on_leave_days}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500">Total Hours</p>
                    <p className="text-2xl font-bold text-primary">{attendanceSummary.total_work_hours.toFixed(0)}</p>
                  </div>
                </div>
                <button
                  onClick={() => navigate('/hrms/attendance')}
                  className="w-full mt-4 px-4 py-2 border border-primary text-primary rounded-lg hover:bg-primary/10 transition-colors"
                >
                  View Full Attendance
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
          <i className="fas fa-bolt w-5 h-5 mr-2 text-neutral-600"></i>
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(profile?.role === 'administrator' || profile?.role === 'organization') && (
            <QuickActionButton
              icon="fas fa-user-plus"
              label="Add Employee"
              onClick={() => navigate('/hrms/employees/new')}
            />
          )}
          <QuickActionButton
            icon="fas fa-calendar-check"
            label="Mark Attendance"
            onClick={() => navigate('/hrms/attendance')}
          />
          <QuickActionButton
            icon="fas fa-file-upload"
            label="Upload Document"
            onClick={() => navigate('/hrms/documents')}
          />
          <QuickActionButton
            icon="fas fa-chart-line"
            label="View Performance"
            onClick={() => navigate('/hrms/performance')}
          />
        </div>
      </div>
    </div>
  )
}

interface StatCardProps {
  title: string
  value: number
  icon: string
  color: string
  onClick?: () => void
}

function StatCard({ title, value, icon, color, onClick }: StatCardProps) {
  return (
    <div
      className={`bg-background-secondary p-6 rounded-lg shadow-lg border ${onClick ? 'cursor-pointer hover:shadow-xl transition-shadow' : ''}`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between mb-4">
        <div className={`${color} w-12 h-12 rounded-lg flex items-center justify-center`}>
          <i className={`${icon} text-white text-xl`}></i>
        </div>
        <div className="text-3xl font-bold text-neutral-800">{value}</div>
      </div>
      <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
    </div>
  )
}

interface QuickActionButtonProps {
  icon: string
  label: string
  onClick: () => void
}

function QuickActionButton({ icon, label, onClick }: QuickActionButtonProps) {
  return (
    <button
      onClick={onClick}
      className="flex items-center justify-center p-4 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 hover:border-primary transition-colors"
    >
      <i className={`${icon} text-primary text-xl mr-3`}></i>
      <span className="font-medium text-neutral-700">{label}</span>
    </button>
  )
}

