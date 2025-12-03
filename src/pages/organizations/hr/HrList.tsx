import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '../../../hooks/useProfile'
import type { HrUser } from '../../../services/hrManagementService'
import { HrManagementService } from '../../../services/hrManagementService'

export default function OrganizationHrList() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [hrUsers, setHrUsers] = useState<HrUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    if (profileLoading) {
      return
    }

    if (!profile || profile.role !== 'organization') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  useEffect(() => {
    if (!profile || profile.role !== 'organization') {
      return
    }
    let isMounted = true

    const loadHrUsers = async () => {
      setLoading(true)
      setError(null)
      try {
        const response = await HrManagementService.getHrUsers()
        if (isMounted) {
          setHrUsers(response)
        }
      } catch (err) {
        console.error('Failed to load HR users:', err)
        if (isMounted) {
          const message =
            err instanceof Error ? err.message.replace(/<[^>]*>/g, '').trim() : 'Failed to load HR users'
          setError(message.length > 0 ? message : 'Failed to load HR users')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void loadHrUsers()
    return () => {
      isMounted = false
    }
  }, [profile])

  const filteredUsers = useMemo(() => {
    if (!searchTerm.trim()) {
      return hrUsers
    }
    const term = searchTerm.trim().toLowerCase()
    return hrUsers.filter((user) => {
      return (
        user.name.toLowerCase().includes(term) ||
        user.email.toLowerCase().includes(term)
      )
    })
  }, [hrUsers, searchTerm])

  const handleRefresh = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await HrManagementService.getHrUsers()
      setHrUsers(response)
      await Swal.fire({
        icon: 'success',
        title: 'Data refreshed',
        confirmButtonColor: '#2d65bc'
      })
    } catch (err) {
      console.error('Failed to refresh HR users:', err)
      const message =
        err instanceof Error ? err.message.replace(/<[^>]*>/g, '').trim() : 'Failed to refresh list'
      setError(message.length > 0 ? message : 'Failed to refresh list')
    } finally {
      setLoading(false)
    }
  }

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading HR directory...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-tie text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">HR Directory</h1>
            <p className="text-neutral-600 text-lg">Create, monitor, and audit your HR executives</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/org/hr/create"
            className="px-5 py-3 bg-success rounded-lg font-semibold shadow hover:bg-success-dark transition-colors cursor-pointer text-center text-white"
          >
            <span className="inline-flex items-center justify-center gap-2 text-white">
              <i className="fas fa-plus text-white" aria-hidden></i>
              <span className="text-white">Create HR Executive</span>
            </span>
          </Link>
          <Link
            to="/org/hr/assign"
            className="px-5 py-3 bg-primary rounded-lg font-semibold shadow hover:bg-primary-dark transition-colors cursor-pointer text-center text-white"
          >
            <span className="inline-flex items-center justify-center gap-2 text-white">
              <i className="fas fa-random text-white" aria-hidden></i>
              <span className="text-white">Assign Employees</span>
            </span>
          </Link>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
          <div className="flex items-center gap-2">
            <i className="fas fa-users text-neutral-600"></i>
            <span className="text-neutral-700 font-medium">
              Total HR Executives: {filteredUsers.length}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:flex-initial md:w-64">
              <i className="fas fa-search absolute left-3 top-3.5 text-neutral-400"></i>
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="w-full border border-neutral-200 rounded-lg pl-10 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary bg-white"
                placeholder="Search by name or email"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="px-4 py-2 border border-neutral-200 rounded-lg text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <i className="fas fa-rotate mr-2"></i>
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-error">
            <div className="flex items-center gap-2">
              <i className="fas fa-triangle-exclamation"></i>
              <span>{error}</span>
            </div>
          </div>
        )}

        {filteredUsers.length === 0 ? (
          <div className="text-center py-12 text-neutral-600">
            <i className="fas fa-user-slash text-3xl text-neutral-400 mb-3"></i>
            <p>No HR executives found. Create one to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-neutral-500 text-sm border-b">
                  <th className="pb-3 font-medium">Name</th>
                  <th className="pb-3 font-medium">Email</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((hr) => (
                  <tr key={hr.id} className="border-b last:border-b-0 hover:bg-neutral-50/60">
                    <td className="py-3">
                      <div className="font-semibold text-neutral-900">{hr.name}</div>
                      <div className="text-xs text-neutral-500">ID: {hr.id}</div>
                    </td>
                    <td className="py-3 text-neutral-700">{hr.email}</td>
                    <td className="py-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          hr.status === 'active'
                            ? 'bg-success/10 text-success'
                            : 'bg-warning/10 text-warning'
                        }`}
                      >
                        {hr.status === 'active' ? 'Active' : hr.status}
                      </span>
                    </td>
                    <td className="py-3 text-neutral-600">
                      {new Date(hr.created_at).toLocaleDateString()}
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

