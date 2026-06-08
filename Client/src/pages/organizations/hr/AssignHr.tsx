import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '../../../hooks/useProfile'
import type { CrmUserProfile } from '../../../types/user'
import { EmployeeService } from '../../../services/employeeService'
import type { HrUser } from '../../../services/hrManagementService'
import { HrManagementService } from '../../../services/hrManagementService'
import { StatCard } from '../../hrms/dashboard/components/StatCard'

export default function AssignHr() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const employeeService = useMemo(() => (profile ? new EmployeeService(profile) : null), [profile])

  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [hrUsers, setHrUsers] = useState<HrUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingEmployee, setUpdatingEmployee] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'assigned', 'activeHr'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_assign_hr_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['total', 'assigned', 'activeHr']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading assign HR metrics card order:', e)
        }
      }
      setCardOrder(['total', 'assigned', 'activeHr'])
    }
  }, [profile?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`hrms_assign_hr_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  useEffect(() => {
    if (profileLoading) {
      return
    }
    if (!profile || profile.role !== 'organization') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  useEffect(() => {
    if (!profile || !employeeService) {
      return
    }
    let isMounted = true

    const loadData = async () => {
      setLoading(true)
      setError(null)
      try {
        const [hrList, employeeList] = await Promise.all([
          HrManagementService.getHrUsers(),
          employeeService.getEmployeesByOrganization(profile.id)
        ])
        if (!isMounted) {
          return
        }
        setHrUsers(hrList)
        setEmployees(employeeList)
      } catch (err) {
        console.error('Failed to load HR assignment data:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load HR assignment data')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void loadData()
    return () => {
      isMounted = false
    }
  }, [employeeService, profile])

  const filteredEmployees = useMemo(() => {
    if (!searchTerm.trim()) {
      return employees
    }
    const term = searchTerm.trim().toLowerCase()
    return employees.filter((employee) => {
      return (
        employee.name.toLowerCase().includes(term) ||
        employee.email.toLowerCase().includes(term) ||
        (employee.role?.toLowerCase().includes(term) ?? false)
      )
    })
  }, [employees, searchTerm])

  // Pagination logic
  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage)
  const paginatedEmployees = filteredEmployees.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, itemsPerPage])

  const handleAssignmentChange = async (employeeId: string, hrId: string | null) => {
    try {
      setUpdatingEmployee(employeeId)
      if (hrId) {
        await HrManagementService.assignEmployee(employeeId, hrId)
      } else {
        await HrManagementService.removeEmployee(employeeId)
      }

      setEmployees((prev) =>
        prev.map((emp) => (emp.id === employeeId ? { ...emp, hr_manager_id: hrId } : emp))
      )

      await Swal.fire({
        icon: 'success',
        title: 'Assignment updated',
        confirmButtonColor: '#2d65bc'
      })
    } catch (err) {
      console.error('Assignment update failed:', err)
      await Swal.fire({
        icon: 'error',
        title: 'Update failed',
        text: err instanceof Error ? err.message : 'Unable to change assignment',
        confirmButtonColor: '#d3322f'
      })
    } finally {
      setUpdatingEmployee(null)
    }
  }

  if (loading || profileLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <p className="text-neutral-600">Loading assignments...</p>
        </div>
      </div>
    )
  }

  const getHrLabel = (hrId: string | null | undefined) => {
    if (!hrId) {
      return 'Unassigned'
    }
    return hrUsers.find((hr) => hr.id === hrId)?.name ?? 'Unassigned'
  }

  const hrOptions = hrUsers.map((hr) => ({ id: hr.id, label: hr.name }))

  const assignedCount = employees.filter((emp) => Boolean(emp.hr_manager_id)).length

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <div className="flex items-center mb-2">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-random text-white text-xl"></i>
          </div>
          <h1 className="text-4xl font-bold text-neutral-800">Assign HR Managers</h1>
        </div>
        <p className="text-neutral-600 text-lg">Link managers and agents to the right HR executive</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'total':
              return (
                <StatCard
                  key={key}
                  title="Total Employees"
                  value={employees.length}
                  icon="fas fa-users"
                  variant="primary"
                  onClick={() => navigate('/hrms/employees')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'assigned':
              return (
                <StatCard
                  key={key}
                  title="Assigned Employees"
                  value={assignedCount}
                  icon="fas fa-user-check"
                  variant="success"
                  onClick={() => navigate('/hrms/employees?filter=assigned')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'activeHr':
              return (
                <StatCard
                  key={key}
                  title="Active HR Executives"
                  value={hrUsers.length}
                  icon="fas fa-user-tie"
                  variant="primary"
                  onClick={() => navigate('/org/hr/list')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            default:
              return null
          }
        })}
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
          <div className="text-neutral-600 font-medium">
            Assigning to: <span className="text-neutral-900">{hrUsers.length} HRs</span>
          </div>
          <div className="flex gap-2">
            <div className="relative w-full md:w-80">
              <i className="fas fa-search absolute left-3 top-3.5 text-neutral-400"></i>
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="w-full border border-neutral-700 rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Search by name, email, or designation"
              />
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-sm text-neutral-600">Show:</span>
              <select
                  value={itemsPerPage}
                  onChange={(e) => setItemsPerPage(Number(e.target.value))}
                  className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
              >
                  <option value={5}>5 items</option>
                  <option value={10}>10 items</option>
                  <option value={20}>20 items</option>
                  <option value={50}>50 items</option>
              </select>
            </div>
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

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-neutral-500 border-b text-xs uppercase tracking-wide">
                <th className="py-3">Employee</th>
                <th className="py-3">Role</th>
                <th className="py-3">Current HR</th>
                <th className="py-3">Assign</th>
              </tr>
            </thead>
            <tbody>
              {paginatedEmployees.map((employee) => (
                <tr key={employee.id} className="border-b last:border-b-0">
                  <td className="py-3">
                    <div className="font-semibold text-neutral-900">{employee.name}</div>
                    <div className="text-xs text-neutral-500">{employee.email}</div>
                  </td>
                  <td className="py-3 capitalize text-neutral-700">{employee.role}</td>
                  <td className="py-3 text-neutral-700">{getHrLabel(employee.hr_manager_id)}</td>
                  <td className="py-3">
                    <select
                      className="border border-neutral-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                      value={employee.hr_manager_id ?? ''}
                      onChange={(event) => {
                        const nextValue = event.target.value || null
                        void handleAssignmentChange(employee.id, nextValue)
                      }}
                      disabled={updatingEmployee === employee.id}
                    >
                      <option value="">Unassigned</option>
                      {hrOptions.map((hr) => (
                        <option key={hr.id} value={hr.id}>
                          {hr.label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 0 && (
            <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => setCurrentPage(1)}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <i className="fas fa-angle-double-left mr-1"></i>
                            First
                        </button>
                        <button
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <i className="fas fa-angle-left mr-1"></i>
                            Previous
                        </button>
                    </div>

                    <div className="flex items-center space-x-2">
                        <span className="text-sm text-neutral-600">
                            Page {currentPage} of {totalPages}
                        </span>
                    </div>

                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages || totalPages === 0}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            Next
                            <i className="fas fa-angle-right ml-1"></i>
                        </button>
                        <button
                            onClick={() => setCurrentPage(totalPages)}
                            disabled={currentPage === totalPages || totalPages === 0}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            Last
                            <i className="fas fa-angle-double-right ml-1"></i>
                        </button>
                    </div>
                </div>
            </div>
        )}
      </div>
    </div>
  )
}

