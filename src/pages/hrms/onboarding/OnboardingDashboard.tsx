import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import type { OnboardingDashboardStats, OnboardingListItem, OnboardingStatus } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import Loader from '../../../components/Loader'

export default function OnboardingDashboard() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<OnboardingDashboardStats>({
    total: 0,
    pending: 0,
    in_progress: 0,
    completed: 0,
    rejected: 0
  })
  const [onboardings, setOnboardings] = useState<OnboardingListItem[]>([])
  const [filterStatus, setFilterStatus] = useState<OnboardingStatus | 'all'>('all')
  const [searchTerm, setSearchTerm] = useState('')

  // Role check
  if (profile && !['organization', 'hr', 'manager'].includes(profile.role)) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to access onboarding management.</p>
        </div>
      </div>
    )
  }

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const service = new OnboardingManagementService(profile)
        const [dashboardStats, onboardingList] = await Promise.all([
          service.getDashboardStats(),
          service.getOnboardingList(filterStatus !== 'all' ? { status: filterStatus } : undefined)
        ])
        setStats(dashboardStats)
        setOnboardings(onboardingList)
      } catch (error) {
        console.error('Error loading onboarding data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, filterStatus])

  const filteredOnboardings = onboardings.filter((onboarding) => {
    if (!searchTerm.trim()) return true
    const term = searchTerm.toLowerCase()
    return (
      onboarding.employee_name?.toLowerCase().includes(term) ||
      onboarding.employee_email?.toLowerCase().includes(term) ||
      onboarding.department?.toLowerCase().includes(term) ||
      onboarding.designation?.toLowerCase().includes(term)
    )
  })

  const getStatusColor = (status: OnboardingStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-success/10 text-success'
      case 'in_progress':
        return 'bg-warning/10 text-warning'
      case 'rejected':
        return 'bg-error/10 text-error'
      case 'pending':
      default:
        return 'bg-neutral-200 text-neutral-600'
    }
  }

  if (loading) {
    return <Loader />
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-plus text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Onboarding Dashboard</h1>
            <p className="text-neutral-600 text-lg">Manage employee onboarding process</p>
          </div>
        </div>
        {(['organization', 'hr'].includes(profile?.role || '')) && (
          <button
            onClick={() => navigate('/hrms/onboarding/create')}
            className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Create New Onboarding
          </button>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5 mb-8">
        <div
          onClick={() => setFilterStatus('all')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${filterStatus === 'all'
              ? 'border-primary scale-105 shadow-xl'
              : 'border-transparent hover:border-primary/30 hover:shadow-xl'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-neutral-600">Total Onboardings</h3>
            <i className="fas fa-users text-primary text-xl"></i>
          </div>
          <p className="text-3xl font-bold text-neutral-900">{stats.total}</p>
        </div>

        <div
          onClick={() => setFilterStatus('pending')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${filterStatus === 'pending'
              ? 'border-neutral-500 scale-105 shadow-xl'
              : 'border-transparent hover:border-neutral-300 hover:shadow-xl'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-neutral-600">Pending</h3>
            <i className="fas fa-clock text-neutral-500 text-xl"></i>
          </div>
          <p className="text-3xl font-bold text-neutral-600">{stats.pending}</p>
        </div>

        <div
          onClick={() => setFilterStatus('in_progress')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${filterStatus === 'in_progress'
              ? 'border-warning scale-105 shadow-xl'
              : 'border-transparent hover:border-warning/30 hover:shadow-xl'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-neutral-600">In Progress</h3>
            <i className="fas fa-spinner text-warning text-xl"></i>
          </div>
          <p className="text-3xl font-bold text-warning">{stats.in_progress}</p>
        </div>

        <div
          onClick={() => setFilterStatus('completed')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${filterStatus === 'completed'
              ? 'border-success scale-105 shadow-xl'
              : 'border-transparent hover:border-success/30 hover:shadow-xl'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-neutral-600">Completed</h3>
            <i className="fas fa-check-circle text-success text-xl"></i>
          </div>
          <p className="text-3xl font-bold text-success">{stats.completed}</p>
        </div>

        <div
          onClick={() => setFilterStatus('rejected')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${filterStatus === 'rejected'
              ? 'border-error scale-105 shadow-xl'
              : 'border-transparent hover:border-error/30 hover:shadow-xl'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-neutral-600">Rejected</h3>
            <i className="fas fa-times-circle text-error text-xl"></i>
          </div>
          <p className="text-3xl font-bold text-error">{stats.rejected}</p>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Search by name, email, department, or designation..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setFilterStatus('all')}
              className={`px-4 py-2 rounded-lg transition-colors ${filterStatus === 'all'
                  ? 'bg-primary text-white'
                  : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                }`}
            >
              All
            </button>
            <button
              onClick={() => setFilterStatus('pending')}
              className={`px-4 py-2 rounded-lg transition-colors ${filterStatus === 'pending'
                  ? 'bg-primary text-white'
                  : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                }`}
            >
              Pending
            </button>
            <button
              onClick={() => setFilterStatus('in_progress')}
              className={`px-4 py-2 rounded-lg transition-colors ${filterStatus === 'in_progress'
                  ? 'bg-primary text-white'
                  : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                }`}
            >
              In Progress
            </button>
            <button
              onClick={() => setFilterStatus('completed')}
              className={`px-4 py-2 rounded-lg transition-colors ${filterStatus === 'completed'
                  ? 'bg-primary text-white'
                  : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                }`}
            >
              Completed
            </button>
            <button
              onClick={() => setFilterStatus('rejected')}
              className={`px-4 py-2 rounded-lg transition-colors ${filterStatus === 'rejected'
                  ? 'bg-primary text-white'
                  : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                }`}
            >
              Rejected
            </button>
          </div>
        </div>
      </div>

      {/* Onboarding List */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Onboarding List</h2>
        {filteredOnboardings.length === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-inbox text-neutral-400 text-4xl mb-4"></i>
            <p className="text-neutral-600">No onboardings found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Employee</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Department</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Designation</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Date of Joining</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Status</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Progress</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOnboardings.map((onboarding) => {
                  const checklistItems = (onboarding.checklist_template as any)?.items || []
                  const completedItems = checklistItems.filter((item: any) => onboarding.progress[item.id]?.completed).length
                  const totalItems = checklistItems.length
                  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

                  return (
                    <tr key={onboarding.id} className="border-b border-neutral-100 hover:bg-neutral-50">
                      <td className="py-3 px-4">
                        <div>
                          <p className="font-medium text-neutral-900">{onboarding.employee_name || 'N/A'}</p>
                          <p className="text-sm text-neutral-600">{onboarding.employee_email || ''}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-neutral-700">{onboarding.department || 'N/A'}</td>
                      <td className="py-3 px-4 text-neutral-700">{onboarding.designation || 'N/A'}</td>
                      <td className="py-3 px-4 text-neutral-700">
                        {onboarding.date_of_joining
                          ? new Date(onboarding.date_of_joining).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric'
                          })
                          : 'N/A'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded text-sm ${getStatusColor(onboarding.status)}`}>
                          {onboarding.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-neutral-200 rounded-full h-2">
                            <div
                              className="bg-primary h-2 rounded-full transition-all"
                              style={{ width: `${progressPercent}%` }}
                            ></div>
                          </div>
                          <span className="text-sm text-neutral-600">{progressPercent}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => navigate(`/hrms/onboarding/${onboarding.id}`)}
                          className="text-primary hover:text-primary-dark font-medium"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

