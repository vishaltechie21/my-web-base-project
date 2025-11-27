import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { EmployeeService } from '../../services/employeeService'
import type { CrmUserProfile } from '../../types/user'

export default function Employees() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    if (!profile) return

    const loadEmployees = async () => {
      setLoading(true)
      try {
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (!organizationId && profile.role !== 'administrator') {
          setLoading(false)
          return
        }

        if (organizationId) {
          const data = await employeeService.getEmployeesByOrganization(organizationId)
          setEmployees(data)
        }
      } catch (error) {
        console.error('Error loading employees:', error)
      } finally {
        setLoading(false)
      }
    }

    loadEmployees()
  }, [profile])

  const filteredEmployees = employees.filter((emp) =>
    emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    emp.email.toLowerCase().includes(searchQuery.toLowerCase())
  )

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading employees...</p>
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
            <i className="fas fa-users text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Employees</h1>
            <p className="text-neutral-600 text-lg">Manage your organization's employees</p>
          </div>
        </div>
        {(profile?.role === 'administrator' || profile?.role === 'organization') && (
          <button
            onClick={() => navigate('/hrms/employees/new')}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
          >
            <i className="fas fa-plus mr-2"></i>
            Add Employee
          </button>
        )}
      </div>

      {/* Search */}
      <div className="mb-6">
        <input
          type="text"
          placeholder="Search employees..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full max-w-md px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {/* Employees Table */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Name</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Email</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Role</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-600">
                    No employees found
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((employee) => (
                  <tr
                    key={employee.id}
                    className="border-b border-neutral-200 hover:bg-neutral-50 cursor-pointer transition-colors"
                    onClick={() => navigate(`/hrms/employees/${employee.id}`)}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center">
                        {employee.profile_image ? (
                          <img
                            src={employee.profile_image}
                            alt={employee.name}
                            className="w-10 h-10 rounded-full mr-3"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mr-3">
                            <i className="fas fa-user text-primary"></i>
                          </div>
                        )}
                        <span className="font-medium text-neutral-900">{employee.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-neutral-700">{employee.email}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                        {employee.role}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-1 rounded text-sm ${
                          employee.status === 'active'
                            ? 'bg-success/10 text-success'
                            : employee.status === 'inactive'
                            ? 'bg-neutral-200 text-neutral-600'
                            : 'bg-error/10 text-error'
                        }`}
                      >
                        {employee.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate(`/hrms/employees/${employee.id}`)
                        }}
                        className="text-primary hover:text-primary/80 transition-colors"
                      >
                        <i className="fas fa-eye mr-2"></i>
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

