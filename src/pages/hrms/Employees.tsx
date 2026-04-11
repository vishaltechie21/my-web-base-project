
import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'
import { EmployeeService } from '../../services/employeeService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import type { CrmUserProfile } from '../../types/user'
import Loader from '../../components/Loader'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../utils/pagination'
import { supabase } from '../../lib/supabase'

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
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [loading, setLoading] = useState(false)
  const location = useLocation()

  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const hasInitiallyLoadedRef = useRef(false)
  const loadedForProfileOrgRef = useRef<string>('')
  const isLoadingRef = useRef(false)
  const effectRunCountRef = useRef(0) // Track how many times effect has run

  // Filter state
  const [showFilters, setShowFilters] = useState(false)
  const [isFilterHovered, setIsFilterHovered] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(() => getItemsPerPageFromSearchParams(searchParams))
  const [isPaginating, setIsPaginating] = useState(false)

  // Department search state
  const [deptSearchInput, setDeptSearchInput] = useState('')
  const [activeDeptSearch, setActiveDeptSearch] = useState('')
  const [activeDepartments, setActiveDepartments] = useState<string[]>([])

  // Role filter state for stat cards
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all')

  // Highlight birthdays via dashboard shortcut
  const highlightBirthdays = useMemo(
    () => new URLSearchParams(location.search).get('highlight') === 'birthdays',
    [location.search]
  )
  const birthdayMonth = useMemo(() => new Date().getMonth(), [])
  const birthdayIds = useMemo(() => {
    if (!highlightBirthdays) return new Set<string>()
    const ids = employees
      .filter((emp) => {
        const dobStr = (emp as { date_of_birth?: string | null }).date_of_birth
        if (!dobStr) return false
        const dob = new Date(dobStr)
        return dob.getMonth() === birthdayMonth
      })
      .map((emp) => emp.id)
    return new Set(ids)
  }, [employees, highlightBirthdays, birthdayMonth])

  // Debounce search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  useEffect(() => {
    effectRunCountRef.current += 1

    // For administrators, wait for organization hook to finish loading
    // For others, we only need profile
    const needsOrganizationLoading = profile?.role === 'administrator'

    // Early return if still loading required data
    if (profileLoading || (needsOrganizationLoading && organizationLoading)) {
      // Don't show loader while hooks are loading - they handle their own loading
      setLoading(false)
      return
    }

    // Profile is required
    if (!profile) {
      setLoading(false)
      hasInitiallyLoadedRef.current = true
      loadedForProfileOrgRef.current = ''
      isLoadingRef.current = false
      return
    }

    // Compute effective organization ID inside the effect to avoid dependency issues
    // This ensures we only compute when all data is ready
    let effectiveOrgId: string | null

    if (profile.role === 'administrator') {
      // For admins, use organizationId (may be null if not selected)
      // Only proceed if organizationId is actually ready (not undefined)
      if (organizationId === undefined) {
        // Still waiting for organizationId to load, skip this run
        setLoading(false)
        return
      }
      effectiveOrgId = organizationId || null
    } else {
      // For non-admins, use profile's organization_id (stable value)
      effectiveOrgId = profile.organization_id || profile.id
    }

    // Create the load key at this point when all data is ready
    const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}`

    // CRITICAL: Skip if we've already loaded for this exact profile/org combination
    // This prevents all duplicate loads including StrictMode double renders
    if (loadedForProfileOrgRef.current === currentLoadKey && hasInitiallyLoadedRef.current) {
      setLoading(false)
      isLoadingRef.current = false
      return
    }

    // Prevent multiple simultaneous loads
    if (isLoadingRef.current) {
      setLoading(false)
      return
    }

    const loadEmployees = async () => {
      // Mark as loading to prevent concurrent loads
      isLoadingRef.current = true

      // Only show loading state if this is the initial load
      if (!hasInitiallyLoadedRef.current) {
        setLoading(true)
      }

      try {
        const employeeService = new EmployeeService(profile)

        if (!effectiveOrgId && profile.role !== 'administrator') {
          setEmployees([])
          loadedForProfileOrgRef.current = currentLoadKey
          hasInitiallyLoadedRef.current = true
          isLoadingRef.current = false
          return
        }

        if (effectiveOrgId) {
          // For HR and Manager, they will only see assigned employees (filtered in service)
          // For Organization and Administrator, they see all employees
          const data = await employeeService.getEmployeesByOrganization(effectiveOrgId, {
            // Show all employee-type roles in the HRMS Employees list
            roles: ['manager', 'agent', 'hr', 'other']
          })
          setEmployees(data)
          loadedForProfileOrgRef.current = currentLoadKey
          hasInitiallyLoadedRef.current = true
        } else if (profile?.role === 'administrator') {
          // If administrator hasn't selected an organization, show empty list
          setEmployees([])
          loadedForProfileOrgRef.current = currentLoadKey
          hasInitiallyLoadedRef.current = true
        }
      } catch (error) {
        console.error('Error loading employees:', error)
        setEmployees([])
        loadedForProfileOrgRef.current = currentLoadKey
        hasInitiallyLoadedRef.current = true
      } finally {
        setLoading(false)
        isLoadingRef.current = false
      }
    }

    loadEmployees()
  }, [profile, profileLoading, organizationLoading, organizationId])

  // Department-filtered employees (gate for all downstream filtering)
  const departmentFilteredEmployees = useMemo(() => {
    if (!activeDeptSearch) return employees
    const searchLower = activeDeptSearch.toLowerCase().trim()
    return employees.filter(emp => {
      const dept = (emp.department || '').toLowerCase()
      return dept.includes(searchLower)
    })
  }, [employees, activeDeptSearch])

  // Apply filters and search to employees
  const filteredEmployees = useMemo(() => {
    let filtered = [...departmentFilteredEmployees]

    // Apply search filter - search in name, email, and role
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase().trim()
      if (searchLower) {
        filtered = filtered.filter(emp => {
          const name = (emp.name || '').toLowerCase()
          const email = (emp.email || '').toLowerCase()
          const role = (emp.role || '').toLowerCase()
          const empId = (emp.employee_id || '').toLowerCase()

          return name.includes(searchLower) ||
            email.includes(searchLower) ||
            role.includes(searchLower) ||
            empId.includes(searchLower)
        })
      }
    }

    // Apply role filter from stat cards
    if (selectedRoleFilter !== 'all') {
      filtered = filtered.filter(emp => emp.role === selectedRoleFilter)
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
  }, [departmentFilteredEmployees, zohoFilters, debouncedSearchTerm, selectedRoleFilter])

  // When highlighting birthdays, jump to the page that contains the first birthday employee
  useEffect(() => {
    if (!highlightBirthdays || birthdayIds.size === 0) return

    const firstIndex = filteredEmployees.findIndex((emp) => birthdayIds.has(emp.id))
    if (firstIndex === -1) return

    const targetPage = Math.floor(firstIndex / itemsPerPage) + 1
    if (targetPage !== currentPage) {
      setCurrentPage(targetPage)
    } else {
      const targetId = filteredEmployees[firstIndex]?.id
      if (targetId) {
        const el = document.getElementById(`employee-row-${targetId}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      }
    }
  }, [highlightBirthdays, birthdayIds, filteredEmployees, itemsPerPage, currentPage])

  // Fetch true departments from database to ensure no obsolete department names are used
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const { data, error } = await supabase
          .from('departments')
          .select('name')
          .eq('is_active', true)
          .order('name')
        
        if (!error && data) {
          setActiveDepartments(data.map(d => d.name))
        }
      } catch (err) {
        console.error('Error fetching departments:', err)
      }
    }
    
    // Only fetch if admin/hr/org
    if (profile?.role === 'administrator' || profile?.role === 'hr' || profile?.role === 'organization') {
      fetchDepartments()
    }
  }, [profile?.role])

  // Calculate role counts - count all employees so it matches the table rows perfectly
  // Uses departmentFilteredEmployees so counts reflect the active department filter
  const roleCounts = useMemo(() => {
    return {
      total: departmentFilteredEmployees.length,
      manager: departmentFilteredEmployees.filter(emp => emp.role === 'manager').length,
      agent: departmentFilteredEmployees.filter(emp => emp.role === 'agent').length,
      hr: departmentFilteredEmployees.filter(emp => emp.role === 'hr').length,
      other: departmentFilteredEmployees.filter(emp => emp.role === 'other').length,
    }
  }, [departmentFilteredEmployees])

  // Pagination calculations
  const totalItems = filteredEmployees.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedEmployees = filteredEmployees.slice(startIndex, endIndex)

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearchTerm, zohoFilters, activeDeptSearch])

  // Smooth pagination handler
  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return

    setIsPaginating(true)

    // Add a small delay to show loading state and prevent abrupt changes
    setTimeout(() => {
      setCurrentPage(newPage)
      setIsPaginating(false)
    }, 150)
  }

  const handleApplyFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters)
    setShowFilters(false)
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
    // Filter sidebar remains open so users can apply new filters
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

  // Show loader during hooks loading OR during initial data fetch
  // Don't show if we've already loaded data
  const needsOrganizationLoading = profile?.role === 'administrator'
  const isHooksLoading = profileLoading || (needsOrganizationLoading && organizationLoading)
  const shouldShowLoader = isHooksLoading || (loading && !hasInitiallyLoadedRef.current)

  if (shouldShowLoader) {
    return <Loader />
  }

  return (
    <div className="flex min-h-screen">
      {/* Filter Sidebar */}
      {showFilters && (
        <div
          className={`${!isFilterHovered ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <FilterSlidebar
            entityType="employees"
            userRole={profile?.role || 'agent'}
            userId={profile?.id || ''}
            organizationId={profile?.role === 'administrator' ? (organizationId || undefined) : (profile?.organization_id || undefined)}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            activeFilterCount={activeFilterCount}
            isCollapsed={!isFilterHovered}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        <div className="flex-1">
          <div className="w-full flex flex-col p-6">
            {/* Header */}
            <div className="mb-6 flex-shrink-0">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center">
                  <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                    <i className="fas fa-users text-white text-xl"></i>
                  </div>
                  <div>
                    <h1 className="text-4xl font-bold text-neutral-800 mb-2">HR Directory</h1>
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
                      placeholder="Search employee..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10 pr-10 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64 shadow-sm text-sm"
                    />
                    {searchTerm && (
                      <button
                        onClick={() => setSearchTerm('')}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                      >
                        <i className="fas fa-times-circle"></i>
                      </button>
                    )}
                  </div>

                  {/* Department Search - visible only to org/hr/admin */}
                  {(profile?.role === 'organization' || profile?.role === 'hr' || profile?.role === 'administrator') && (
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <i className="fas fa-building absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                        <select
                          value={deptSearchInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDeptSearchInput(val);
                            setActiveDeptSearch(val.trim());
                            setSelectedRoleFilter('all');
                          }}
                          className="pl-10 pr-8 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-56 appearance-none bg-white cursor-pointer"
                        >
                          <option value="" className="text-neutral-400">Select Department...</option>
                          {activeDepartments.map(dept => (
                            <option key={dept} value={dept} className="text-neutral-800">
                              {dept}
                            </option>
                          ))}
                        </select>
                        <i className="fas fa-chevron-down absolute right-3 top-1/2 transform -translate-y-1/2 text-neutral-400 pointer-events-none text-xs"></i>
                      </div>
                      {activeDeptSearch && (
                        <button
                          onClick={() => {
                            setDeptSearchInput('')
                            setActiveDeptSearch('')
                            setSelectedRoleFilter('all')
                          }}
                          className="px-4 py-2 bg-white border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-all text-sm font-semibold shadow-sm active:scale-[0.98] cursor-pointer flex items-center"
                        >
                          <i className="fas fa-times mr-1.5"></i>
                          Clear
                        </button>
                      )}
                    </div>
                  )}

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
              <div className="flex-shrink-0 mb-4">
                <ActiveFiltersIndicator
                  filterCount={activeFilterCount}
                  onClear={handleClearFilters}
                  onToggleFilters={() => setShowFilters(!showFilters)}
                  filtersVisible={showFilters}
                />
              </div>
            )}

            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
              {/* Total Employees Card */}
              <div
                onClick={() => {
                  setSelectedRoleFilter('all')
                  setCurrentPage(1)
                }}
                className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedRoleFilter === 'all'
                  ? 'border-primary shadow-xl scale-105'
                  : 'border-transparent hover:border-primary/30 hover:shadow-xl'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-black mb-1">Total Employees</p>
                    <p className="text-3xl font-bold text-black cursor-pointer">{roleCounts.total}</p>
                  </div>
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <i className="fas fa-users text-black text-xl"></i>
                  </div>
                </div>
              </div>

              {/* Managers Card */}
              <div
                onClick={() => {
                  setSelectedRoleFilter('manager')
                  setCurrentPage(1)
                }}
                className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedRoleFilter === 'manager'
                  ? 'border-blue-500 shadow-xl scale-105'
                  : 'border-transparent hover:border-blue-300 hover:shadow-xl'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-black mb-1">Managers</p>
                    <p className="text-3xl font-bold text-black cursor-pointer">{roleCounts.manager}</p>
                  </div>
                  <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                    <i className="fas fa-user-tie text-black text-xl"></i>
                  </div>
                </div>
              </div>

              {/* Agents Card */}
              <div
                onClick={() => {
                  setSelectedRoleFilter('agent')
                  setCurrentPage(1)
                }}
                className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedRoleFilter === 'agent'
                  ? 'border-green-500 shadow-xl scale-105'
                  : 'border-transparent hover:border-green-300 hover:shadow-xl'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-black mb-1">Agents</p>
                    <p className="text-3xl font-bold text-black cursor-pointer">{roleCounts.agent}</p>
                  </div>
                  <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
                    <i className="fas fa-user-tie text-black text-xl"></i>
                  </div>
                </div>
              </div>

              {/* HR Card */}
              <div
                onClick={() => {
                  setSelectedRoleFilter('hr')
                  setCurrentPage(1)
                }}
                className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedRoleFilter === 'hr'
                  ? 'border-purple-500 shadow-xl scale-105'
                  : 'border-transparent hover:border-purple-300 hover:shadow-xl'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-black mb-1">HR</p>
                    <p className="text-3xl font-bold text-black cursor-pointer">{roleCounts.hr}</p>
                  </div>
                  <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
                    <i className="fas fa-user-shield text-black text-xl"></i>
                  </div>
                </div>
              </div>

              {/* Others Card */}
              <div
                onClick={() => {
                  setSelectedRoleFilter('other')
                  setCurrentPage(1)
                }}
                className={`bg-white p-6 rounded-lg shadow-lg border-2 cursor-pointer transition-all duration-200 ${selectedRoleFilter === 'other'
                  ? 'border-orange-500 shadow-xl scale-105'
                  : 'border-transparent hover:border-orange-300 hover:shadow-xl'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-black mb-1">Others</p>
                    <p className="text-3xl font-bold text-black cursor-pointer">{roleCounts.other}</p>
                  </div>
                  <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center">
                    <i className="fas fa-user-circle text-black text-xl"></i>
                  </div>
                </div>
              </div>
            </div>

            {/* Employees Table */}
            <div className="bg-background-secondary rounded-lg shadow-lg border flex-1 flex flex-col min-h-0">
              {/* Table Header */}
              <div className="px-6 py-4 border-b border-neutral-200 flex-shrink-0">
                <div className="flex justify-between items-center">
                  <div>
                    <h2 className="text-lg font-semibold text-neutral-900">Employees</h2>
                    <p className="text-sm text-neutral-500 mt-1">
                      View {totalItems > 0 ? `${startIndex + 1}-${Math.min(endIndex, totalItems)}` : '0-0'} of total {totalItems} items
                    </p>
                  </div>
                  <div className="flex items-center space-x-3 bg-primary/5 px-4 py-2 rounded-lg">
                    <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                      <i className="fas fa-list-ul text-primary"></i>
                      Show:
                    </label>
                    <select
                      value={itemsPerPage}
                      onChange={(e) => {
                        const nextValue = Number(e.target.value)
                        setItemsPerPage(nextValue)
                        const nextSearchParams = withItemsPerPageInSearchParams(searchParams, nextValue)
                        if (nextSearchParams.toString() !== searchParams.toString()) {
                          setSearchParams(nextSearchParams, { replace: true })
                        }
                        handlePageChange(1)
                      }}
                      disabled={isPaginating}
                      className="px-4 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value={10}>10 items</option>
                      <option value={20}>20 items</option>
                      <option value={50}>50 items</option>
                      <option value={100}>100 items</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Table Container */}
              <div
                className="flex-1 overflow-x-auto overflow-y-auto relative scroll-smooth overscroll-x-contain min-h-0"
                style={{
                  WebkitOverflowScrolling: 'touch',
                  scrollBehavior: 'smooth',
                  touchAction: 'pan-x',
                  overscrollBehaviorX: 'contain'
                }}
              >
                <table className="min-w-[1000px] w-full divide-y divide-neutral-200">
                  <thead className="bg-neutral-50">
                    <tr>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px]">
                        <i className="fas fa-user mr-2"></i>
                        Name
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px]">
                        <i className="fas fa-envelope mr-2"></i>
                        Email
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <i className="fas fa-building mr-2"></i>
                        Department
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <i className="fas fa-info-circle mr-2"></i>
                        Status
                      </th>
                      <th className="px-3 py-4 text-center text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[150px]">
                        <i className="fas fa-cog mr-2"></i>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-neutral-200">
                    {paginatedEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center">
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
                      paginatedEmployees.map((employee) => {
                        const isBirthday = highlightBirthdays && birthdayIds.has(employee.id)
                        return (
                          <tr
                            key={employee.id}
                            id={`employee-row-${employee.id}`}
                            className={`hover:bg-neutral-50 transition-all duration-200 cursor-pointer min-h-[60px] ${isBirthday ? 'bg-primary/5 border border-primary/40 ring-1 ring-primary/30' : ''}`}
                            onClick={() => navigate(`/hrms/employees/${employee.id}`)}
                          >
                            <td className="px-3 py-4 whitespace-nowrap">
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
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-neutral-900">
                                    {employee.name}
                                  </div>
                                  {isBirthday && (
                                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-1 bg-warning/10 text-warning rounded-full text-xs font-semibold">
                                      <i className="fas fa-birthday-cake"></i>
                                      Birthday
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-900">
                              {employee.email}
                            </td>
                            <td className="px-3 py-4 whitespace-nowrap">
                              <div className="flex flex-col gap-1 max-w-[200px]">
                                <span
                                  className="text-sm font-medium text-neutral-900 capitalize truncate cursor-help"
                                  title={employee.department || (employee.role === 'hr' ? 'Hr Head' : employee.role) || 'N/A'}
                                >
                                  {employee.department || (employee.role === 'hr' ? 'Hr Head' : (employee.role === 'other' ? (employee.profile_type || employee.designation || 'Other') : employee.role)) || 'N/A'}
                                </span>
                                {(employee.designation || employee.profile_type) && (employee.department || employee.role !== 'other') && (
                                  <span
                                    className="text-xs text-neutral-500 truncate cursor-help"
                                    title={employee.designation || employee.profile_type || ''}
                                  >
                                    {employee.designation || employee.profile_type}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${employee.status === 'active'
                                  ? 'bg-success-light text-success-dark border-success/30'
                                  : employee.status === 'inactive'
                                    ? 'bg-neutral-200 text-neutral-600 border-neutral-300'
                                    : 'bg-error-light text-error-dark border-error/30'
                                  }`}
                              >
                                <i className={`fas ${employee.status === 'active'
                                  ? 'fa-check-circle'
                                  : employee.status === 'inactive'
                                    ? 'fa-pause-circle'
                                    : 'fa-times-circle'
                                  } mr-1.5`}></i>
                                {employee.status}
                              </span>
                            </td>
                            <td className="px-3 py-4 whitespace-nowrap text-sm text-neutral-500">
                              <div className="flex items-center justify-center">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    navigate(`/hrms/employees/${employee.id}`)
                                  }}
                                  className="px-3 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 text-xs font-semibold flex items-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  <i className="fas fa-eye mr-2"></i>
                                  View
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {totalItems > 0 && (
                <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handlePageChange(1)}
                        disabled={currentPage === 1 || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <i className="fas fa-angle-double-left mr-1"></i>
                        First
                      </button>
                      <button
                        onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                        disabled={currentPage === 1 || isPaginating}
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
                        onClick={() => handlePageChange(Math.min(currentPage + 1, totalPages))}
                        disabled={currentPage === totalPages || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        Next
                        <i className="fas fa-angle-right ml-1"></i>
                      </button>
                      <button
                        onClick={() => handlePageChange(totalPages)}
                        disabled={currentPage === totalPages || isPaginating}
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
        </div>
      </div>
    </div>
  )
}

