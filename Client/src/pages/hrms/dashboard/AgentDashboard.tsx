import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type AgentDashboardData } from '../../../services/hrmsDashboardService'
import Loader from '../../../components/Loader'
import { useProfile } from '../../../hooks/useProfile'
import NoticeBoard from '../../../components/hrms/NoticeBoard'
import UpcomingBirthdaysWidget from '../../../components/hrms/UpcomingBirthdaysWidget'

function SectionWrapper({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
      <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
        <i className={`${icon} w-5 h-5 mr-2 text-neutral-600`}></i>
        {title}
      </h2>
      {children}
    </div>
  )
}

export default function AgentDashboard() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const [data, setData] = useState<AgentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        setLoading(true)
        const response = await HrmsDashboardService.getAgentDashboard()
        if (isMounted) {
          setData(response)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load agent dashboard'
        if (isMounted) {
          setError(message)
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadData()

    return () => {
      isMounted = false
    }
  }, [])

  const leaveSummary = useMemo(() => {
    if (!data) return { totalAvailable: 0, totalUsed: 0 }
    const totalAvailable = data.leaveBalances.reduce((sum, balance) => sum + (balance.available_days ?? 0), 0)
    const totalUsed = data.leaveBalances.reduce((sum, balance) => sum + balance.used_days, 0)
    return { totalAvailable, totalUsed }
  }, [data])

  if (loading) {
    return <Loader />
  }

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-error/10 border border-error rounded-lg p-6 text-center">
          <p className="text-error font-semibold">{error || 'Unable to load dashboard data'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-user text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">My HRMS Dashboard</h1>
          <p className="text-neutral-600 text-lg">Daily attendance, leaves, tasks, and documents</p>
        </div>
      </div>


      {profile && <NoticeBoard profile={profile} />}

      <div className="grid grid-cols-1 gap-6 mb-8">
        {profile && (
          <UpcomingBirthdaysWidget
            days={30}
            organizationId={profile.organization_id || profile.id}
          />
        )}
      </div>

      <SectionWrapper title="My Attendance Today" icon="fas fa-calendar-check">
        {data.attendanceToday ? (
          <div
            className="grid grid-cols-1 md:grid-cols-3 gap-6 cursor-pointer"
            onClick={() => navigate('/hrms/attendance')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                navigate('/hrms/attendance')
              }
            }}
          >
            <div className="bg-white p-4 rounded-lg border hover:shadow-md transition-shadow">
              <p className="text-sm text-neutral-500 mb-1">Status</p>
              <p className="text-xl font-semibold text-success capitalize">{data.attendanceToday.status}</p>
            </div>
            <div className="bg-white p-4 rounded-lg border hover:shadow-md transition-shadow">
              <p className="text-sm text-neutral-500 mb-1">Check-in</p>
              <p className="text-xl font-semibold text-primary">
                {new Date(data.attendanceToday.check_in_time).toLocaleTimeString()}
              </p>
            </div>
            <div className="bg-white p-4 rounded-lg border hover:shadow-md transition-shadow">
              <p className="text-sm text-neutral-500 mb-1">Check-out</p>
              <p className="text-xl font-semibold text-primary">
                {data.attendanceToday.check_out_time
                  ? new Date(data.attendanceToday.check_out_time).toLocaleTimeString()
                  : 'Pending'}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between bg-white p-6 rounded-lg border">
            <p className="text-neutral-600 mb-4 sm:mb-0">You have not marked attendance today.</p>
            <button
              onClick={() => navigate('/hrms/attendance')}
              className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success/90 transition-colors font-semibold"
            >
              Mark Attendance
            </button>
          </div>
        )}
      </SectionWrapper>

      <SectionWrapper title="My Leave Balance Summary" icon="fas fa-umbrella-beach">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <div
            className="bg-white p-4 rounded-lg border cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate('/hrms/leaves')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                navigate('/hrms/leaves')
              }
            }}
          >
            <p className="text-sm text-neutral-500 mb-1">Available Days</p>
            <p className="text-3xl font-bold text-success">{leaveSummary.totalAvailable.toFixed(1)}</p>
          </div>
          <div
            className="bg-white p-4 rounded-lg border cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate('/hrms/leaves')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                navigate('/hrms/leaves')
              }
            }}
          >
            <p className="text-sm text-neutral-500 mb-1">Used Days</p>
            <p className="text-3xl font-bold text-primary">{leaveSummary.totalUsed.toFixed(1)}</p>
          </div>
          <div
            className="bg-white p-4 rounded-lg border cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate('/hrms/leaves')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                navigate('/hrms/leaves')
              }
            }}
          >
            <p className="text-sm text-neutral-500 mb-1">Leave Types</p>
            <p className="text-3xl font-bold text-neutral-800">{data.leaveBalances.length}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4">
          {data.leaveBalances.length === 0 && (
            <p className="text-neutral-600 text-center">No leave balances available.</p>
          )}
          {data.leaveBalances.map((balance) => (
            <div
              key={balance.id}
              className="bg-white p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => navigate('/hrms/leaves')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  navigate('/hrms/leaves')
                }
              }}
            >
              <div className="flex-1">
                <p className="text-lg font-semibold text-neutral-900">{balance.leave_type?.name || 'Leave'}</p>
                <p className="text-sm text-neutral-500">Year {balance.year}</p>
              </div>
              <div className="flex gap-6 mt-4 sm:mt-0">
                <div>
                  <p className="text-xs text-neutral-500 uppercase">Available</p>
                  <p className="text-xl font-bold text-success">{(balance.available_days ?? 0).toFixed(1)}</p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500 uppercase">Used</p>
                  <p className="text-xl font-bold text-primary">{balance.used_days.toFixed(1)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionWrapper>

      <SectionWrapper title="My Pending Leave Requests" icon="fas fa-file-signature">
        {data.pendingLeaveRequests.length === 0 ? (
          <p className="text-neutral-600">You have no pending leave requests.</p>
        ) : (
          <div className="divide-y divide-neutral-200">
            {data.pendingLeaveRequests.map((request) => (
              <div
                key={request.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between cursor-pointer hover:bg-neutral-50 transition-colors rounded-lg px-2"
                onClick={() => navigate('/hrms/leaves')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    navigate('/hrms/leaves')
                  }
                }}
              >
                <div>
                  <p className="font-semibold text-neutral-900">{request.leave_type?.name || 'Leave'}</p>
                  <p className="text-sm text-neutral-500">
                    {new Date(request.start_date).toLocaleDateString()} -{' '}
                    {new Date(request.end_date).toLocaleDateString()} ({request.total_days} days)
                  </p>
                </div>
                <span className="mt-2 sm:mt-0 inline-flex items-center px-3 py-1 rounded-full bg-warning/20 text-warning text-sm font-medium">
                  Pending
                </span>
              </div>
            ))}
          </div>
        )}
      </SectionWrapper>

      <SectionWrapper title="My Upcoming Appraisal" icon="fas fa-chart-line">
        {data.upcomingAppraisal ? (
          <div className="bg-white p-6 rounded-lg border">
            <p className="text-lg font-semibold text-neutral-900">{data.upcomingAppraisal.appraisal_period}</p>
            <p className="text-neutral-600 mt-2">
              {new Date(data.upcomingAppraisal.start_date).toLocaleDateString()} -{' '}
              {new Date(data.upcomingAppraisal.end_date).toLocaleDateString()}
            </p>
            <p className="text-sm text-neutral-500 mt-1 capitalize">Status: {data.upcomingAppraisal.status}</p>
            <button
              onClick={() => navigate('/hrms/performance')}
              className="mt-4 px-4 py-2 border border-primary text-primary rounded-lg hover:bg-primary/10 transition-colors"
            >
              View Details
            </button>
          </div>
        ) : (
          <p className="text-neutral-600">No upcoming appraisal scheduled.</p>
        )}
      </SectionWrapper>

      <SectionWrapper title="My Documents" icon="fas fa-folder-open">
        {data.documents.length === 0 ? (
          <p className="text-neutral-600">No documents uploaded yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {data.documents.map((doc) => (
              <div
                key={doc.id}
                className="bg-white p-4 rounded-lg border flex items-center justify-between cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => navigate('/hrms/ManageDocuments')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    navigate('/hrms/ManageDocuments')
                  }
                }}
              >
                <div>
                  <p className="font-semibold text-neutral-900">{doc.title}</p>
                  <p className="text-sm text-neutral-500 capitalize">{doc.document_type.replace('_', ' ')}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-neutral-500">Uploaded</p>
                  <p className="text-neutral-900">
                    {new Date(doc.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </p>
                  {doc.expiry_date && (
                    <p className="text-xs text-warning mt-1">
                      Expires {new Date(doc.expiry_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionWrapper>

      <SectionWrapper title="My Tasks" icon="fas fa-tasks">
        {data.tasks.length === 0 ? (
          <p className="text-neutral-600">You have no active HRMS tasks.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {data.tasks.map((task) => (
              <div
                key={task.id}
                className="bg-white p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => navigate('/hrms/tasks')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    navigate('/hrms/tasks')
                  }
                }}
              >
                <div className="flex-1 min-w-0">
                  <p
                    className="font-semibold text-neutral-900 truncate cursor-help"
                    title={task.title}
                    style={{
                      maxWidth: '100%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {task.title}
                  </p>
                  <p className="text-sm text-neutral-500 capitalize">Status: {task.status}</p>
                </div>
                <div className="mt-3 sm:mt-0 text-right">
                  <p className="text-xs text-neutral-500 uppercase">Due</p>
                  <p className="text-neutral-900">
                    {task.due_date ? new Date(task.due_date).toLocaleDateString() : 'No due date'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionWrapper>
    </div>
  )
}


