import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import type { HrEmployee } from '../../services/hrManagementService'
import { HrManagementService } from '../../services/hrManagementService'

export default function HrEmployees() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [employees, setEmployees] = useState<HrEmployee[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    if (profileLoading) {
      return
    }
    if (!profile || profile.role !== 'hr') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  useEffect(() => {
    if (!profile || profile.role !== 'hr') {
      return
    }
    let isMounted = true

    const loadEmployees = async () => {
      setLoading(true)
      setError(null)
      try {
        const response = await HrManagementService.getHrEmployees()
        if (isMounted) {
          setEmployees(response)
        }
      } catch (err) {
        console.error('Failed to load HR employees:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load employees')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void loadEmployees()
    return () => {
      isMounted = false
    }
  }, [profile])

  const filteredEmployees = useMemo(() => {
    if (!searchTerm.trim()) {
      return employees
    }
    const term = searchTerm.trim().toLowerCase()
    return employees.filter((employee) =>
      [employee.name, employee.email, employee.designation, employee.department]
        .filter(Boolean)
        .some((value) => (value ?? '').toLowerCase().includes(term))
    )
  }, [employees, searchTerm])

  if (loading || profileLoading) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-7xl px-2 sm:px-0">
        <div className="rounded-lg border bg-background-secondary p-8 text-center shadow-lg">
          <p className="text-neutral-600">Loading assigned employees...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl px-2 sm:px-0">
      <div className="mb-8 flex min-w-0 items-center">
        <div className="mr-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg">
          <i className="fas fa-users text-white text-xl"></i>
        </div>
        <div className="min-w-0">
          <h1 className="mb-2 text-4xl font-bold text-neutral-800 break-words">My Employees</h1>
          <p className="text-lg text-neutral-600 break-words">Monitor every agent and manager assigned to you</p>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
          <div className="flex items-center gap-2 text-neutral-700 font-medium">
            <i className="fas fa-layer-group text-neutral-500"></i>
            {filteredEmployees.length} assigned team members
          </div>
          <div className="relative w-full md:w-80">
            <i className="fas fa-search absolute left-3 top-3.5 text-neutral-400"></i>
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full border border-neutral-200 rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Search name, email, or role"
            />
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-error">
            <div className="flex items-center gap-2">
              <i className="fas fa-circle-exclamation"></i>
              <span>{error}</span>
            </div>
          </div>
        )}

        {filteredEmployees.length === 0 ? (
          <div className="text-center py-12 text-neutral-600">
            <i className="fas fa-user-slash text-3xl text-neutral-400 mb-3"></i>
            <p>No employees assigned yet. Contact your organization admin.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredEmployees.map((employee) => (
              <div key={employee.id} className="border border-neutral-200 rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow">
                <div className="mb-3 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold text-neutral-900 break-words">{employee.name}</p>
                    <p className="text-sm text-neutral-500 break-all">{employee.email}</p>
                  </div>
                  <span className="w-fit shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary capitalize">
                    {employee.role}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm text-neutral-600">
                  <div>
                    <p className="text-neutral-500 text-xs uppercase">Department</p>
                    <p className="font-medium text-neutral-900">
                      {employee.department || 'Not set'}
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-500 text-xs uppercase">Designation</p>
                    <p className="font-medium text-neutral-900">
                      {employee.designation || 'Not set'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

