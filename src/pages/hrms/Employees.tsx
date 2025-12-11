import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { EmployeeService } from '../../services/employeeService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import type { CrmUserProfile } from '../../types/user'
import Loader from '../../components/Loader'

// Import useDebounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => {
      clearTimeout(handler)
    }
  }, [value, delay])

  return debouncedValue
}

export default function Employees() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  
  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  
  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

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
          // For HR and Manager, they will only see assigned employees (filtered in service)
          // For Organization and Administrator, they see all employees
          const data = await employeeService.getEmployeesByOrganization(organizationId, {
            // Show all employee-type roles in the HRMS Employees list
            roles: ['manager', 'agent', 'hr', 'other']
          })
          setEmployees(data)
        } else if (profile?.role === 'administrator') {
          // Administrator can see all employees across organizations
          const data = await employeeService.getEmployeesByOrganization('', {
            roles: ['manager', 'agent', 'hr', 'other']
          })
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

  // Apply filters and search to employees
  const filteredEmployees = useMemo(() => {
    let filtered = [...employees]

    // Apply search filter
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter(emp => {
        const name = emp.name?.toLowerCase() || ''
        const email = emp.email?.toLowerCase() || ''
        const role = emp.role?.toLowerCase() || ''
        
        return name.includes(searchLower) ||
               email.includes(searchLower) ||
               role.includes(searchLower)
      })
    }

    // Apply Zoho filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          if (filter.field === 'role') {
            const match = filter.operator === 'include'
              ? filtered.filter(emp => filterValues.includes(emp.role))
              : filtered.filter(emp => !filterValues.includes(emp.role))
            filtered = match
          } else if (filter.field === 'status') {
            const match = filter.operator === 'include'
              ? filtered.filter(emp => filterValues.includes(emp.status))
              : filtered.filter(emp => !filterValues.includes(emp.status))
            filtered = match
          } else if (filter.field === 'id') {
            const match = filter.operator === 'include'
              ? filtered.filter(emp => filterValues.includes(emp.id))
              : filtered.filter(emp => !filterValues.includes(emp.id))
            filtered = match
          }
        } else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
          const fromDate = filter.value.from ? new Date(filter.value.from) : null
          const toDate = filter.value.to ? new Date(filter.value.to) : null
          
          if (fromDate || toDate) {
            filtered = filtered.filter(emp => {
              const empDate = new Date(emp.created_at || emp.updated_at || Date.now())
              if (fromDate && empDate < fromDate) return false
              if (toDate && empDate > toDate) return false
              return true
            })
          }
        }
      })
    }

    return filtered
  }, [employees, zohoFilters, debouncedSearchTerm])

  const handleApplyFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    setShowFilters(false)
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
  }

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0
    return zohoFilters.fieldFilters.filter(f => {
      if (f.type === 'multiselect') {
        return f.active && Array.isArray(f.value) && f.value.length > 0
      }
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      return f.active && f.value
    }).length
  }, [zohoFilters])

  if (loading) {
    return <Loader />
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Filter Sidebar */}
      {showFilters && (
        <div 
          className={`${(isFilterCollapsed && !isFilterHovered) ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <FilterSlidebar
            entityType="employees"
            userRole={profile?.role || 'agent'}
            userId={profile?.id || ''}
            organizationId={profile?.role === 'administrator' ? undefined : profile?.organization_id || undefined}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            activeFilterCount={activeFilterCount}
            isCollapsed={isFilterCollapsed && !isFilterHovered}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        <div className="mx-auto w-full max-w-7xl p-6">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-users text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">Employees</h1>
                  <p className="text-neutral-600 text-lg">
                    {profile?.role === 'hr'
                      ? 'View employees assigned to you'
                      : profile?.role === 'manager'
                      ? 'View your team members'
                      : 'Manage your organization\'s employees'}
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-3">
                {/* Search Bar */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search employees..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                  />
                </div>

                {/* Filter Toggle Button */}
                <button
                  data-filter-toggle="true"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (activeFilterCount > 0) {
                      setShowFilters(true)
                    } else {
                      setShowFilters(!showFilters)
                    }
                  }}
                  className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50 relative"
                >
                  <i className="fas fa-filter mr-2 text-primary"></i>
                  {activeFilterCount > 0 ? 'Show Filters' : (showFilters ? 'Hide Filters' : 'Show Filters')}
                  {activeFilterCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Active Filters Indicator */}
          {activeFilterCount > 0 && (
            <ActiveFiltersIndicator
              filterCount={activeFilterCount}
              onClear={handleClearFilters}
              onToggleFilters={() => setShowFilters(!showFilters)}
              filtersVisible={showFilters}
            />
          )}

          {/* Employees Table */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900">Employees</h2>
              {filteredEmployees.length > 0 && (
                <div className="text-sm text-neutral-600">
                  {filteredEmployees.length} employee{filteredEmployees.length !== 1 ? 's' : ''}
                </div>
              )}
            </div>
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
                      <td colSpan={5} className="py-12 text-center">
                        <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                          <i className="fas fa-users text-neutral-400 text-2xl"></i>
                        </div>
                        <p className="text-neutral-600 text-lg mb-2">No employees found</p>
                        <p className="text-neutral-400 text-sm">
                          {searchTerm || activeFilterCount > 0
                            ? 'Try adjusting your search or filters'
                            : 'Employees will appear here when added to your organization'}
                        </p>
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
                          <div className="flex flex-col gap-1">
                            <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm capitalize">
                              {employee.role}
                            </span>
                            {employee.role === 'other' && employee.profile_type && (
                              <span className="px-2 py-1 bg-neutral-100 text-neutral-700 rounded text-xs">
                                {employee.profile_type}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-1 rounded text-sm capitalize ${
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
                            className="px-3 py-1.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm"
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
      </div>
    </div>
  )
}

