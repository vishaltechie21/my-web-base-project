
import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'
import { EmployeeService } from '../../services/employeeService'
import FilterSlidebar, { type ZohoFilterData, type FieldFilter } from '../../components/filters/FilterSlidebar'
import ActiveFiltersIndicator from '../../components/filters/ActiveFiltersIndicator'
import NavbarActionsPortal from '../../components/layout/NavbarActionsPortal'
import type { CrmUserProfile } from '../../types/user'
import Loader from '../../components/Loader'
import { getItemsPerPageFromSearchParams, withItemsPerPageInSearchParams } from '../../utils/pagination'
import {
  Users,
  Search,
  Filter,
  Briefcase,
  User,
  ShieldCheck,
  UserCircle,
  List,
  Mail,
  Building2,
  Info,
  Settings,
  Cake,
  CheckCircle2,
  PauseCircle,
  XCircle,
  Eye,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  HelpCircle
} from 'lucide-react'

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

  // Apply filters and search to employees
  const filteredEmployees = useMemo(() => {
    let filtered = [...employees]

    // Apply search filter - search in name, email, and role
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase().trim()
      if (searchLower) {
        filtered = filtered.filter(emp => {
          const name = (emp.name || '').toLowerCase()
          const email = (emp.email || '').toLowerCase()
          const role = (emp.role || '').toLowerCase()

          return name.includes(searchLower) ||
            email.includes(searchLower) ||
            role.includes(searchLower)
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
  }, [employees, zohoFilters, debouncedSearchTerm, selectedRoleFilter])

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

  // Calculate role counts - only count active employees (status='active' or status is null/undefined)
  const roleCounts = useMemo(() => {
    const activeEmployees = employees.filter(emp => !emp.status || emp.status === 'active')
    return {
      total: activeEmployees.length,
      manager: activeEmployees.filter(emp => emp.role === 'manager').length,
      agent: activeEmployees.filter(emp => emp.role === 'agent').length,
      hr: activeEmployees.filter(emp => emp.role === 'hr').length,
      other: activeEmployees.filter(emp => emp.role === 'other').length,
    }
  }, [employees])

  // Pagination calculations
  const totalItems = filteredEmployees.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedEmployees = filteredEmployees.slice(startIndex, endIndex)

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearchTerm, zohoFilters])

  const renderStatusIcon = (status: string | null | undefined, className: string = 'w-4 h-4') => {
    switch (status?.toLowerCase()) {
      case 'active':
        return <CheckCircle2 className={`${className} text-success`} />
      case 'inactive':
        return <PauseCircle className={`${className} text-neutral-400`} />
      case 'suspended':
        return <XCircle className={`${className} text-error`} />
      default:
        return <HelpCircle className={`${className} text-neutral-300`} />
    }
  }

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
    <div className="flex min-h-0 min-w-0 flex-col md:min-h-screen md:flex-row">
      {/* Filter Sidebar */}
      {showFilters && (
        <div
          className={`${!isFilterHovered ? 'md:w-20' : 'md:w-80'} mb-4 w-full shrink-0 overflow-hidden rounded-lg border-r border-neutral-200 shadow-lg transition-all duration-300 md:mb-0 md:mr-5 relative`}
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
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-w-0 flex-1">
          <div className="flex w-full min-w-0 flex-col p-4 sm:p-6">
            {/* Header */}
            <div className="mb-6 shrink-0">
              <div className="mb-4 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-center">
                  <div className="mr-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg">
                    <Users className="w-6 h-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="mb-2 text-4xl font-bold text-neutral-800 break-words">Employees</h1>
                    <p className="text-lg text-neutral-600 break-words">
                      {profile?.role === 'hr'
                        ? 'View employees assigned to you'
                        : profile?.role === 'manager'
                          ? 'View your team members'
                          : 'Manage your organization\'s employees'}
                    </p>
                  </div>
                </div>

                {/* Action buttons */}
                <NavbarActionsPortal>
                  {/* Search Bar */}
                  <div className="flex min-w-0 w-full max-w-full flex-1 items-center gap-2 sm:w-auto sm:flex-initial">
                    <div className="relative min-w-0 w-full max-w-[min(100%,16rem)] sm:max-w-[18rem] md:max-w-[20rem]">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 w-4 h-4" />
                      <input
                        type="text"
                        placeholder="Search by name, email, or role..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full min-w-0 rounded-lg border border-neutral-300 py-2 pr-4 pl-10 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Filter Toggle Button */}
                  <div className="shrink-0">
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
                    <Filter className="w-4 h-4 mr-2" />
                    {activeFilterCount > 0 ? 'Show Filters' : (showFilters ? 'Hide Filters' : 'Show Filters')}
                    {activeFilterCount > 0 && (
                      <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                  </div>
                </NavbarActionsPortal>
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
                    <Users className="w-6 h-6 text-primary" />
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
                  ? 'border-primary shadow-xl scale-105'
                  : 'border-transparent hover:border-primary/50 hover:shadow-xl'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-black mb-1">Managers</p>
                    <p className="text-3xl font-bold text-black cursor-pointer">{roleCounts.manager}</p>
                  </div>
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Briefcase className="w-6 h-6 text-primary" />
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
                    <User className="w-6 h-6 text-green-600" />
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
                    <ShieldCheck className="w-6 h-6 text-purple-600" />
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
                    <UserCircle className="w-6 h-6 text-orange-600" />
                  </div>
                </div>
              </div>
            </div>

            {/* Employees Table */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-lg border bg-background-secondary shadow-lg">
              {/* Table Header */}
              <div className="shrink-0 border-b border-neutral-200 px-4 py-4 sm:px-6">
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-neutral-900">Employees</h2>
                    <p className="mt-1 text-sm text-neutral-500">
                      View {totalItems > 0 ? `${startIndex + 1}-${Math.min(endIndex, totalItems)}` : '0-0'} of total {totalItems} items
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 rounded-lg bg-primary/5 px-4 py-2">
                    <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                      <List className="w-4 h-4 text-primary" />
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
                        <User className="w-4 h-4 mr-2" />
                        Name
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[200px]">
                        <Mail className="w-4 h-4 mr-2" />
                        Email
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <Building2 className="w-4 h-4 mr-2" />
                        Department
                      </th>
                      <th className="px-3 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <Info className="w-4 h-4 mr-2" />
                        Status
                      </th>
                      <th className="px-3 py-4 text-center text-xs font-bold text-neutral-500 uppercase tracking-wider min-w-[150px]">
                        <Settings className="w-4 h-4 mr-2" />
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-neutral-200">
                    {paginatedEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center">
                          <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Users className="w-8 h-8 text-neutral-400" />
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
                                    <User className="w-5 h-5 text-primary" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-neutral-900">
                                    {employee.name}
                                  </div>
                                  {isBirthday && (
                                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-1 bg-warning/10 text-warning rounded-full text-xs font-semibold">
                                      <Cake className="w-3 h-3" />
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
                                  title={employee.department || employee.role || 'N/A'}
                                >
                                  {employee.department || employee.role || 'N/A'}
                                </span>
                                {employee.designation && (
                                  <span
                                    className="text-xs text-neutral-500 truncate cursor-help"
                                    title={employee.designation}
                                  >
                                    {employee.designation}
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
                                <span className="mr-1.5 flex items-center">
                                  {renderStatusIcon(employee.status)}
                                </span>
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
                                  <Eye className="w-4 h-4 mr-2" />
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
                        <ChevronsLeft className="w-4 h-4 mr-1" />
                        First
                      </button>
                      <button
                        onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                        disabled={currentPage === 1 || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4 mr-1" />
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
                        <ChevronRight className="w-4 h-4 ml-1" />
                      </button>
                      <button
                        onClick={() => handlePageChange(totalPages)}
                        disabled={currentPage === totalPages || isPaginating}
                        className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        Last
                        <ChevronsRight className="w-4 h-4 ml-1" />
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

