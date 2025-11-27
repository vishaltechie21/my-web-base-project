import { useState, useEffect, useMemo } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import type { AttendanceRecord } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'

// Import useDebounce hook if it exists, otherwise create a simple one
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

export default function Attendance() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [totalEmployees, setTotalEmployees] = useState(0)
  const [todayPresent, setTodayPresent] = useState(0)
  const [todayAbsent, setTodayAbsent] = useState(0)
  
  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  
  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const attendanceService = new AttendanceService(profile)
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          // Load all employees
          const emps = await employeeService.getEmployeesByOrganization(organizationId)
          setEmployees(emps)
          setTotalEmployees(emps.length)

          // Get today's date
          const today = new Date()
          today.setHours(0, 0, 0, 0)
          const todayStr = today.toISOString().split('T')[0]

          // Count today's present and absent employees
          let presentCount = 0
          let absentCount = 0

          for (const emp of emps) {
            const records = await attendanceService.getAttendanceRecords(emp.id, today, today)
            if (records.length > 0 && records[0].status === 'present') {
              presentCount++
            } else {
              absentCount++
            }
          }

          setTodayPresent(presentCount)
          setTodayAbsent(absentCount)

          // Load all attendance records for the table
          const startDate = new Date()
          startDate.setMonth(startDate.getMonth() - 1) // Last month
          const endDate = new Date()

          const allRecords: AttendanceRecord[] = []
          for (const emp of emps) {
            const records = await attendanceService.getAttendanceRecords(emp.id, startDate, endDate)
            allRecords.push(...records)
          }

          setAttendanceRecords(allRecords)
        }
      } catch (error) {
        console.error('Error loading attendance:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  // Apply filters and search to attendance records
  const filteredRecords = useMemo(() => {
    let filtered = [...attendanceRecords]

    // Apply search filter
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase()
      filtered = filtered.filter(r => {
        const employee = employees.find(e => e.id === r.user_id)
        const employeeName = employee?.name?.toLowerCase() || ''
        const employeeEmail = employee?.email?.toLowerCase() || ''
        const status = r.status?.toLowerCase() || ''
        const source = r.attendance_source?.toLowerCase() || ''
        const date = new Date(r.date).toLocaleDateString().toLowerCase()
        
        return employeeName.includes(searchLower) ||
               employeeEmail.includes(searchLower) ||
               status.includes(searchLower) ||
               source.includes(searchLower) ||
               date.includes(searchLower)
      })
    }

    // Apply Zoho filters
    if (zohoFilters && zohoFilters.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return

        if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
          const filterValues = filter.value as string[]
          if (filter.field === 'user_id') {
            const match = filter.operator === 'include'
              ? filtered.filter(r => filterValues.includes(r.user_id))
              : filtered.filter(r => !filterValues.includes(r.user_id))
            filtered = match
          } else if (filter.field === 'status') {
            const match = filter.operator === 'include'
              ? filtered.filter(r => filterValues.includes(r.status))
              : filtered.filter(r => !filterValues.includes(r.status))
            filtered = match
          } else if (filter.field === 'attendance_source') {
            const match = filter.operator === 'include'
              ? filtered.filter(r => filterValues.includes(r.attendance_source))
              : filtered.filter(r => !filterValues.includes(r.attendance_source))
            filtered = match
          }
        } else if (filter.type === 'daterange' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
          const fromDate = filter.value.from ? new Date(filter.value.from) : null
          const toDate = filter.value.to ? new Date(filter.value.to) : null
          
          if (fromDate || toDate) {
            filtered = filtered.filter(r => {
              const recordDate = new Date(r.date)
              if (fromDate && recordDate < fromDate) return false
              if (toDate && recordDate > toDate) return false
              return true
            })
          }
        }
      })
    }

    return filtered
  }, [attendanceRecords, zohoFilters, debouncedSearchTerm, employees])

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
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading attendance...</p>
        </div>
      </div>
    )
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
            entityType="attendance"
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
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl p-6">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-calendar-check text-white text-xl"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">Attendance Management</h1>
                  <p className="text-neutral-600 text-lg">Track and manage employee attendance</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-3">
                {/* Search Bar */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search attendance by employee, status, source, or date..."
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

          {/* Summary Cards - Only 3 cards as requested */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <StatCard
              title="Total Employees"
              value={totalEmployees}
              icon="fas fa-users"
              color="primary"
            />
            <StatCard
              title="Today Present"
              value={todayPresent}
              icon="fas fa-check-circle"
              color="success"
            />
            <StatCard
              title="Today Absent"
              value={todayAbsent}
              icon="fas fa-times-circle"
              color="error"
            />
          </div>

          {/* Attendance Records Table */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4">Attendance Records</h2>
            {filteredRecords.length === 0 ? (
              <p className="text-neutral-600">No attendance records found</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-neutral-200">
                      <th className="text-left py-3 px-4 font-semibold text-neutral-900">Employee</th>
                      <th className="text-left py-3 px-4 font-semibold text-neutral-900">Date</th>
                      <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check In</th>
                      <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check Out</th>
                      <th className="text-left py-3 px-4 font-semibold text-neutral-900">Hours</th>
                      <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
                      <th className="text-left py-3 px-4 font-semibold text-neutral-900">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((record) => {
                      const employee = employees.find(e => e.id === record.user_id)
                      return (
                        <tr key={record.id} className="border-b border-neutral-200 hover:bg-neutral-50">
                          <td className="py-3 px-4">{employee?.name || 'Unknown'}</td>
                          <td className="py-3 px-4">{new Date(record.date).toLocaleDateString()}</td>
                          <td className="py-3 px-4">{new Date(record.check_in_time).toLocaleTimeString()}</td>
                          <td className="py-3 px-4">{record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString() : '-'}</td>
                          <td className="py-3 px-4">{record.total_work_hours ? `${record.total_work_hours.toFixed(1)}h` : '-'}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-1 rounded text-sm ${
                              record.status === 'present' ? 'bg-success/10 text-success' :
                              record.status === 'absent' ? 'bg-error/10 text-error' :
                              'bg-warning/10 text-warning'
                            }`}>
                              {record.status}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="text-sm text-neutral-600 capitalize">{record.attendance_source}</span>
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
      </div>
    </div>
  )
}

function StatCard({ title, value, icon, color = 'primary' }: { title: string; value: number; icon: string; color?: 'primary' | 'success' | 'error' }) {
  const colorClasses = {
    primary: 'bg-primary',
    success: 'bg-success',
    error: 'bg-error'
  }
  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
      <div className="flex items-center justify-between mb-4">
        <div className={`${colorClasses[color]} w-12 h-12 rounded-lg flex items-center justify-center`}>
          <i className={`${icon} text-white text-xl`}></i>
        </div>
        <div className="text-3xl font-bold text-neutral-800">{value}</div>
      </div>
      <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
    </div>
  )
}
