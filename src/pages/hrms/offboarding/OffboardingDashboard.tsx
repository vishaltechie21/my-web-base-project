import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { OffboardingService } from '../../../services/offboardingService'
import type { OffboardingListItem, OnboardingStatus } from '../../../types/hrms'
import { formatDate } from '../../../utils/dateFormat'
import Loader from '../../../components/Loader'

const STATUS_BADGE: Record<OnboardingStatus, string> = {
  pending: 'bg-warning/10 text-warning',
  in_progress: 'bg-info/10 text-info',
  completed: 'bg-success/10 text-success',
  rejected: 'bg-error/10 text-error'
}

const STATUS_LABELS: Array<{ value: OnboardingStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' }
]

export default function OffboardingDashboard() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [offboardings, setOffboardings] = useState<OffboardingListItem[]>([])
  const [filterStatus, setFilterStatus] = useState<OnboardingStatus | 'all'>('all')
  const [searchTerm, setSearchTerm] = useState('')

  const allowedRoles: Array<string | undefined> = ['organization', 'hr', 'manager']
  const canCreate = profile ? ['organization', 'hr'].includes(profile.role) : false

  useEffect(() => {
    if (!profile || !allowedRoles.includes(profile.role)) {
      return
    }

    const loadData = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await OffboardingService.getOffboardingList(filterStatus === 'all' ? undefined : filterStatus)
        setOffboardings(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load offboarding data')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, filterStatus])

  const stats = useMemo(() => {
    return offboardings.reduce(
      (acc, item) => {
        acc.total += 1
        acc[item.status] += 1
        return acc
      },
      {
        total: 0,
        pending: 0,
        in_progress: 0,
        completed: 0,
        rejected: 0
      } as Record<'total' | OnboardingStatus, number>
    )
  }, [offboardings])

  const filteredOffboardings = useMemo(() => {
    if (!searchTerm.trim()) {
      return offboardings
    }

    const term = searchTerm.trim().toLowerCase()
    return offboardings.filter((item) => {
      const employeeName = item.user?.name?.toLowerCase() ?? ''
      const employeeEmail = item.user?.email?.toLowerCase() ?? ''
      const reason = item.exit_reason?.toLowerCase() ?? ''
      const assignedHr = item.assigned_hr?.name?.toLowerCase() ?? ''

      return (
        employeeName.includes(term) ||
        employeeEmail.includes(term) ||
        reason.includes(term) ||
        assignedHr.includes(term)
      )
    })
  }, [offboardings, searchTerm])

  if (profile && !allowedRoles.includes(profile.role)) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to view offboarding.</p>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading profile...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-minus text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Offboarding Management</h1>
            <p className="text-neutral-600 text-lg">Track exit workflows and checklist progress</p>
          </div>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => navigate('/hrms/offboarding/create')}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-white shadow-lg hover:bg-primary-dark transition-colors"
          >
            <i className="fas fa-plus"></i>
            Create Offboarding
          </button>
        )}
      </div>

      {/* Stats - aligned with Onboarding dashboard styles */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
        {/* Total */}
        <div
          onClick={() => setFilterStatus('all')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${filterStatus === 'all'
              ? 'border-primary scale-105 shadow-xl'
              : 'border-transparent hover:border-primary/30 hover:shadow-xl'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-neutral-600">Total</h3>
            <i className="fas fa-users text-primary text-xl"></i>
          </div>
          <p className="text-3xl font-bold text-neutral-900">{stats.total}</p>
        </div>

        {/* Pending */}
        <div
          onClick={() => setFilterStatus('pending')}
          className={`bg-background-secondary p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${filterStatus === 'pending'
              ? 'border-neutral-500 scale-105 shadow-xl'
              : 'border-transparent hover:border-neutral-300 hover:shadow-xl'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-neutral-600">Pending</h3>
            <i className="fas fa-hourglass-start text-neutral-500 text-xl"></i>
          </div>
          <p className="text-3xl font-bold text-neutral-600">{stats.pending}</p>
        </div>

        {/* In Progress */}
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

        {/* Completed */}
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
      </div>

      {/* Filters */}
      <div className="bg-background-secondary border rounded-lg p-6 shadow-lg mb-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="w-full md:w-1/2">
            <label className="text-sm font-medium text-neutral-700 mb-2 block">Search employees</label>
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"></i>
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search by name, email, HR, or reason"
                className="w-full rounded-lg border border-neutral-300 pl-9 pr-4 py-2 focus:ring-2 focus:ring-primary outline-none text-neutral-900"
              />
            </div>
          </div>
          <div className="w-full md:w-64">
            <label className="text-sm font-medium text-neutral-700 mb-2 block">Filter by status</label>
            <select
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value as OnboardingStatus | 'all')}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary outline-none text-neutral-900 bg-white"
            >
              {STATUS_LABELS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-error">
          <i className="fas fa-exclamation-circle mr-2"></i>
          {error}
        </div>
      )}

      {/* List */}
      <div className="bg-background-secondary border rounded-lg shadow-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-neutral-900">Offboarding Requests</h2>
          <p className="text-sm text-neutral-500">
            Showing {filteredOffboardings.length} of {offboardings.length} records
          </p>
        </div>

        {loading ? (
          <Loader embedded />
        ) : filteredOffboardings.length === 0 ? (
          <div className="py-16 text-center text-neutral-600">
            <p className="text-lg font-semibold text-neutral-800 mb-2">No offboarding records found</p>
            <p className="text-neutral-500">Adjust your filters or create a new offboarding.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-sm">
              <thead>
                <tr className="text-left text-neutral-600">
                  <th className="py-3 pr-4 font-medium">Employee</th>
                  <th className="py-3 pr-4 font-medium">Exit Date</th>
                  <th className="py-3 pr-4 font-medium">Assigned HR</th>
                  <th className="py-3 pr-4 font-medium">Status</th>
                  <th className="py-3 pr-4 font-medium">Checklist Progress</th>
                  <th className="py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-neutral-700">
                {filteredOffboardings.map((item) => {
                  const totalItems = item.checklist_template?.items.length ?? 0
                  const completedItems = totalItems
                    ? Object.values(item.progress || {}).filter((entry) => entry?.completed).length
                    : 0

                  return (
                    <tr key={item.id} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-4 pr-4">
                        <div className="font-semibold text-neutral-900">{item.user?.name || 'Unknown'}</div>
                        <div className="text-xs text-neutral-500">{item.user?.email}</div>
                      </td>
                      <td className="py-4 pr-4 text-neutral-800">
                        {formatDate(item.exit_date)}
                      </td>
                      <td className="py-4 pr-4 text-neutral-800">
                        {item.assigned_hr?.name ? (
                          <>
                            <span className="font-medium">{item.assigned_hr.name}</span>
                            <span className="block text-xs text-neutral-500">{item.assigned_hr.email}</span>
                          </>
                        ) : (
                          <span className="text-neutral-500">Unassigned</span>
                        )}
                      </td>
                      <td className="py-4 pr-4">
                        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${STATUS_BADGE[item.status]}`}>
                          {item.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-4 pr-4 text-neutral-900">
                        {totalItems > 0 ? (
                          <span className="font-medium">
                            {completedItems}/{totalItems} completed
                          </span>
                        ) : (
                          <span className="text-neutral-500">No checklist</span>
                        )}
                      </td>
                      <td className="py-4 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/hrms/offboarding/${item.id}`)}
                          className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm text-neutral-700 hover:border-primary/40 hover:text-primary transition-colors"
                        >
                          <i className="fas fa-eye"></i>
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


