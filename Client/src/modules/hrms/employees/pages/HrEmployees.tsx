import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import type { HrEmployee } from '@shared/api/hrManagementService'
import { HrManagementService } from '@shared/api/hrManagementService'
import { PageHeader } from '@shared/components/ui/PageHeader'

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
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <p className="text-neutral-600">Loading assigned employees...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="My Employees"
        subtitle="Monitor every agent and manager assigned to you"
        icon={<i className="fa-solid fa-users text-primary text-sm" />}
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Employees', href: '/hrms/employees' },
          { label: 'My Employees' },
        ]}
      />

      <div className="bg-white border border-neutral-200/80 rounded-xl shadow-2xs p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-neutral-600 font-medium">
            <i className="fas fa-layer-group text-neutral-400"></i>
            {filteredEmployees.length} assigned team members
          </div>
          <div className="relative w-full sm:w-72">
            <i className="fas fa-search absolute left-3 top-2.5 text-neutral-400 text-xs"></i>
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full border border-neutral-200 rounded-lg pl-8 pr-3 py-1.5 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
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
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-lg font-semibold text-neutral-900">{employee.name}</p>
                    <p className="text-sm text-neutral-500">{employee.email}</p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary-700 capitalize">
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

