import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { EmployeeService } from '@shared/api/employeeService'
import { usePermissions } from '@core/auth/permissions-context'
import { hasPermissionSync } from '@shared/utils/permissions'
import FilterSlidebar, {
  type ZohoFilterData,
  type FieldFilter,
  type ZohoStyleFilterPanelHandle
} from '@shared/components/filters/FilterSlidebar'
import PageBanner from '@shared/components/ui/PageBanner'
import { pageAgentsFromUserRows } from '@shared/utils/pageAgentOptions'
import ActiveFiltersIndicator from '@shared/components/filters/ActiveFiltersIndicator'
import type { CrmUserProfile } from '@shared/types/user'
import Loader from '@shared/components/Loader'
import {
  getItemsPerPageFromSearchParams,
  withItemsPerPageInSearchParams
} from '@shared/utils/pagination'
import { StatCard } from '@shared/components/StatCards'
import '@shared/components/GlobalBirthdayBanner.css'
import { Confetti } from '@shared/components/CelebrationEffects'

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

const DEFAULT_CARD_ORDER = ['total', 'manager', 'agent', 'hr', 'other']

type StatVariant = React.ComponentProps<typeof StatCard>['variant']

const STAT_CARDS: Record<
  string,
  { title: string; icon: string; variant: StatVariant; role: string }
> = {
  total: { title: 'Total Employees', icon: 'fas fa-users', variant: 'primary', role: 'all' },
  manager: { title: 'Managers', icon: 'fas fa-user-tie', variant: 'info', role: 'manager' },
  agent: { title: 'Agents', icon: 'fas fa-user-tie', variant: 'success', role: 'agent' },
  hr: { title: 'HR', icon: 'fas fa-user-shield', variant: 'error', role: 'hr' },
  other: { title: 'Others', icon: 'fas fa-user-circle', variant: 'warning', role: 'other' }
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])
  return debouncedValue
}

/** Label shown under "Department" for an employee. */
function getDepartmentLabel(emp: CrmUserProfile): string {
  if (emp.department) return emp.department
  if (emp.role === 'hr') return 'Hr Head'
  if (emp.role === 'other') return emp.profile_type || emp.designation || 'Other'
  return emp.role || 'N/A'
}

/** Search across name, email, role, employee id and department. */
function matchesSearch(emp: CrmUserProfile, term: string): boolean {
  const q = term.toLowerCase().trim()
  if (!q) return true
  return [emp.name, emp.email, emp.role, emp.employee_id, emp.department].some((v) =>
    (v || '').toLowerCase().includes(q)
  )
}

/** Apply Zoho-style sidebar filters. Shared by the table and the stat card counts. */
function applyFieldFilters(list: CrmUserProfile[], filters: ZohoFilterData | null): CrmUserProfile[] {
  if (!filters?.fieldFilters) return list
  let result = list

  filters.fieldFilters.forEach((filter: FieldFilter) => {
    if (!filter.active) return

    if (filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
      const values = filter.value as string[]
      const getValue = (emp: CrmUserProfile): string | undefined => {
        switch (filter.field) {
          case 'role':
            return emp.role
          case 'status':
            return emp.status
          case 'id':
            return emp.id
          case 'department':
            return emp.department || ''
          default:
            return undefined
        }
      }
      if (!['role', 'status', 'id', 'department'].includes(filter.field as string)) return

      result = result.filter((emp) => {
        const included = values.includes(getValue(emp) as string)
        return filter.operator === 'include' ? included : !included
      })
    } else if (
      filter.type === 'daterange' &&
      filter.value &&
      typeof filter.value === 'object' &&
      'from' in filter.value &&
      'to' in filter.value
    ) {
      const from = filter.value.from ? new Date(filter.value.from) : null
      const to = filter.value.to ? new Date(filter.value.to) : null
      if (from || to) {
        result = result.filter((emp) => {
          const d = new Date(emp.created_at || emp.updated_at || Date.now())
          if (from && d < from) return false
          if (to && d > to) return false
          return true
        })
      }
    }
  })

  return result
}

/** Show the temporary password of an employee in a Swal dialog. */
async function showEmployeePassword(employeeId: string) {
  try {
    const { UserService } = await import('@shared/api/userService')
    const data = await UserService.getUserById(employeeId)

    if (!data?.temp_password) {
      await Swal.fire({
        title: 'No Password Set',
        text: `No temporary password found for ${data?.name || 'this employee'}. You can set one from their profile.`,
        icon: 'info'
      })
      return
    }

    const tempPassword: string = data.temp_password

    await Swal.fire({
      title: 'Employee Password',
      html: `
        <div style="text-align:left" class="p-4 bg-neutral-50 rounded-lg border border-neutral-200">
          <p class="text-sm text-neutral-600 mb-1">Employee:</p>
          <p class="font-bold text-neutral-900 mb-3">${escapeHtml(data.name || '')}</p>
          <p class="text-sm text-neutral-600 mb-1">Login Email:</p>
          <p class="font-mono font-bold text-neutral-900 mb-3 select-all break-all">${escapeHtml(data.email || '')}</p>
          <p class="text-sm text-neutral-600 mb-1">Current Password:</p>
          <div class="flex items-center justify-between gap-2">
            <p class="font-mono font-bold text-primary text-lg select-all break-all">${escapeHtml(tempPassword)}</p>
            <button id="copy-temp-password" type="button" class="p-2 text-neutral-400 hover:text-primary transition-colors">
              <i class="fas fa-copy"></i>
            </button>
          </div>
        </div>
      `,
      didOpen: () => {
        document
          .getElementById('copy-temp-password')
          ?.addEventListener('click', () => navigator.clipboard.writeText(tempPassword))
      },
      confirmButtonText: 'Close',
      confirmButtonColor: 'var(--color-primary)'
    })
  } catch (err) {
    console.error('Error fetching password:', err)
    Swal.fire('Error', 'Failed to fetch password info', 'error')
  }
}

/* ============================================================================
 * Hook: draggable stat card order (persisted per role)
 * ========================================================================== */

function useStatCardOrder(role?: string) {
  const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_CARD_ORDER)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!role) return
    const saved = localStorage.getItem(`hrms_employees_metrics_order_${role}`)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (
          Array.isArray(parsed) &&
          parsed.length === DEFAULT_CARD_ORDER.length &&
          parsed.every((k) => DEFAULT_CARD_ORDER.includes(k))
        ) {
          setCardOrder(parsed)
          return
        }
      } catch (e) {
        console.error('Error loading employees metrics card order:', e)
      }
    }
    setCardOrder(DEFAULT_CARD_ORDER)
  }, [role])

  const getDragProps = (index: number) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      setDraggedIndex(index)
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', index.toString())
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault()
      if (draggedIndex === null || draggedIndex === index) return
      if (dragOverIndex !== index) setDragOverIndex(index)
    },
    onDragEnd: () => {
      setDraggedIndex(null)
      setDragOverIndex(null)
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      if (draggedIndex === null) return
      const next = [...cardOrder]
      const [moved] = next.splice(draggedIndex, 1)
      next.splice(index, 0, moved)
      setCardOrder(next)
      if (role) localStorage.setItem(`hrms_employees_metrics_order_${role}`, JSON.stringify(next))
      setDraggedIndex(null)
      setDragOverIndex(null)
    },
    isDragging: draggedIndex === index,
    isDragOver: dragOverIndex === index
  })

  return { cardOrder, getDragProps }
}

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === 'active'
      ? 'bg-success-light text-success-dark border-success/30'
      : status === 'inactive'
        ? 'bg-neutral-200 text-neutral-600 border-neutral-300'
        : 'bg-error-light text-error-dark border-error/30'
  const icon =
    status === 'active' ? 'fa-check-circle' : status === 'inactive' ? 'fa-pause-circle' : 'fa-times-circle'

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${tone}`}
    >
      <i className={`fas ${icon} mr-1.5`}></i>
      {status}
    </span>
  )
}

function BirthdayOverlays() {
  return (
    <>
      <div className="festive-shimmer-overlay" />
      <div className="background-stars-twinkle" />
      <div
        className="festive-corner-ribbon"
        style={{ top: '-10px', right: '-5px', transform: 'scale(0.6) rotate(45deg)' }}
      />
    </>
  )
}

/** Avatar + name (+ optional email) used in both table rows and mobile cards. */
function EmployeeIdentity({
  employee,
  isBirthday,
  showEmail = false
}: {
  employee: CrmUserProfile
  isBirthday: boolean
  showEmail?: boolean
}) {
  return (
    <div className="relative z-10 flex min-w-0 items-center gap-3">
      <div className="rotating-ring-container flex-shrink-0">
        {isBirthday && <div className="rotating-ring" />}
        {employee.profile_image ? (
          <img
            src={employee.profile_image}
            alt={employee.name}
            className="relative z-10 h-10 w-10 rounded-full object-cover"
          />
        ) : (
          <div className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
            <i className="fas fa-user text-primary"></i>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="relative flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <span className="truncate">{employee.name}</span>
          {isBirthday && (
            <>
              <span className="animate-bounce">🎈</span>
              <div className="floating-ornament text-xs" style={{ top: '-15px', right: '-20px' }}>
                🎁
              </div>
              <div className="birthday-sparkle text-[10px]" style={{ top: '-10px', left: '-15px' }}>
                ✨
              </div>
            </>
          )}
        </div>
        {showEmail && <p className="truncate text-xs text-neutral-500">{employee.email}</p>}
        {isBirthday && (
          <span className="birthday-badge-festive mt-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold">
            <i className="fas fa-birthday-cake"></i>
            BIRTHDAY
          </span>
        )}
      </div>
    </div>
  )
}

function EmployeeActions({
  employeeId,
  canChangePassword,
  fullWidth = false
}: {
  employeeId: string
  canChangePassword: boolean
  fullWidth?: boolean
}) {
  const navigate = useNavigate()
  const base =
    'inline-flex items-center justify-center rounded-lg px-3 py-2 text-xs font-semibold transition-colors duration-200 cursor-pointer'

  return (
    <div className={`flex items-center gap-2 ${fullWidth ? 'w-full' : 'justify-center'}`}>
      <button
        onClick={(e) => {
          e.stopPropagation()
          navigate(`/hrms/employees/${employeeId}`)
        }}
        className={`${base} bg-primary text-white hover:bg-primary-dark ${fullWidth ? 'flex-1' : ''}`}
      >
        <i className="fas fa-eye mr-2"></i>
        View
      </button>
      {canChangePassword && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            showEmployeePassword(employeeId)
          }}
          className={`${base} border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 ${
            fullWidth ? 'flex-1' : ''
          }`}
        >
          <i className="fas fa-key mr-2"></i>
          Password
        </button>
      )}
    </div>
  )
}

function DepartmentCell({ employee }: { employee: CrmUserProfile }) {
  const label = getDepartmentLabel(employee)
  const designation = employee.designation || employee.profile_type
  const showDesignation = designation && (employee.department || employee.role !== 'other')

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-sm font-medium capitalize text-neutral-900" title={label}>
        {label}
      </span>
      {showDesignation && (
        <span className="truncate text-xs text-neutral-500" title={designation || ''}>
          {designation}
        </span>
      )}
    </div>
  )
}

/** Mobile card version of an employee row. */
function EmployeeCard({
  employee,
  isBirthday,
  canChangePassword,
  onOpen
}: {
  employee: CrmUserProfile
  isBirthday: boolean
  canChangePassword: boolean
  onOpen: () => void
}) {
  return (
    <div
      id={`employee-card-${employee.id}`}
      onClick={onOpen}
      className={`relative cursor-pointer overflow-hidden p-4 transition-colors active:bg-neutral-50 ${
        isBirthday ? 'festive-birthday-row-highlight' : 'bg-white'
      }`}
    >
      {isBirthday && <BirthdayOverlays />}

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <EmployeeIdentity employee={employee} isBirthday={isBirthday} showEmail />
        </div>
        <StatusBadge status={employee.status} />
      </div>

      <div className="relative z-10 mt-3 flex items-center gap-2 rounded-lg bg-neutral-50 px-3 py-2">
        <i className="fas fa-building text-xs text-neutral-400"></i>
        <div className="min-w-0 flex-1">
          <DepartmentCell employee={employee} />
        </div>
      </div>

      <div className="relative z-10 mt-3">
        <EmployeeActions employeeId={employee.id} canChangePassword={canChangePassword} fullWidth />
      </div>
    </div>
  )
}

function PagerButton({
  onClick,
  disabled,
  children,
  hideOnMobile = false
}: {
  onClick: () => void
  disabled: boolean
  children: React.ReactNode
  hideOnMobile?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${
        hideOnMobile ? 'hidden sm:inline-flex' : 'inline-flex'
      } items-center justify-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
    >
      {children}
    </button>
  )
}

function Pagination({
  currentPage,
  totalPages,
  disabled,
  onChange
}: {
  currentPage: number
  totalPages: number
  disabled: boolean
  onChange: (page: number) => void
}) {
  const atStart = currentPage === 1 || disabled
  const atEnd = currentPage === totalPages || disabled

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <PagerButton hideOnMobile onClick={() => onChange(1)} disabled={atStart}>
          <i className="fas fa-angle-double-left"></i>
          First
        </PagerButton>
        <PagerButton onClick={() => onChange(Math.max(currentPage - 1, 1))} disabled={atStart}>
          <i className="fas fa-angle-left"></i>
          <span className="hidden xs:inline sm:inline">Prev</span>
        </PagerButton>
      </div>

      <span className="whitespace-nowrap text-sm text-neutral-600">
        Page {currentPage} of {totalPages}
      </span>

      <div className="flex items-center gap-2">
        <PagerButton onClick={() => onChange(Math.min(currentPage + 1, totalPages))} disabled={atEnd}>
          <span className="hidden xs:inline sm:inline">Next</span>
          <i className="fas fa-angle-right"></i>
        </PagerButton>
        <PagerButton hideOnMobile onClick={() => onChange(totalPages)} disabled={atEnd}>
          Last
          <i className="fas fa-angle-double-right"></i>
        </PagerButton>
      </div>
    </div>
  )
}

function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="px-6 py-12 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100">
        <i className="fas fa-users text-2xl text-neutral-400"></i>
      </div>
      <p className="mb-2 text-lg text-neutral-600">No employees found</p>
      <p className="text-sm text-neutral-400">
        {filtered
          ? 'Try adjusting your search or filters'
          : 'Employees will appear here when added to your organization'}
      </p>
    </div>
  )
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function Employees() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const { permissions: contextPermissions } = usePermissions()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const canChangePassword =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    hasPermissionSync(profile, 'change_team_password', contextPermissions)

  const [loading, setLoading] = useState(false)
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [departments, setDepartments] = useState<string[]>([])
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all')

  const hasInitiallyLoadedRef = useRef(false)
  const loadedForProfileOrgRef = useRef<string>('')
  const isLoadingRef = useRef(false)

  const filterPanelRef = useRef<ZohoStyleFilterPanelHandle>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(null)

  const { cardOrder, getDragProps } = useStatCardOrder(profile?.role)

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    const fromParams = getItemsPerPageFromSearchParams(searchParams)
    return searchParams.has('perPage') ? fromParams : 50
  })
  const [isPaginating, setIsPaginating] = useState(false)

  // Birthday highlight
  const highlightBirthdays = useMemo(
    () => new URLSearchParams(location.search).get('highlight') === 'birthdays',
    [location.search]
  )
  const birthdayMonth = useMemo(() => new Date().getMonth(), [])
  const birthdayIds = useMemo(() => {
    const ids = employees
      .filter((emp) => {
        const dobStr = (emp as { date_of_birth?: string | null }).date_of_birth
        if (!dobStr) return false
        return new Date(dobStr).getMonth() === birthdayMonth
      })
      .map((emp) => emp.id)
    return new Set(ids)
  }, [employees, birthdayMonth])

  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  /* ----------------------------- Data loading ----------------------------- */

  useEffect(() => {
    const needsOrganizationLoading = profile?.role === 'administrator'

    if (profileLoading || (needsOrganizationLoading && organizationLoading)) {
      setLoading(false)
      return
    }

    if (!profile) {
      setLoading(false)
      hasInitiallyLoadedRef.current = true
      loadedForProfileOrgRef.current = ''
      isLoadingRef.current = false
      return
    }

    let effectiveOrgId: string | null
    if (profile.role === 'administrator') {
      if (organizationId === undefined) {
        setLoading(false)
        return
      }
      effectiveOrgId = organizationId || null
    } else {
      effectiveOrgId = profile.organization_id || profile.id
    }

    const currentLoadKey = `${profile.id}-${effectiveOrgId || 'none'}`

    if (loadedForProfileOrgRef.current === currentLoadKey && hasInitiallyLoadedRef.current) {
      setLoading(false)
      isLoadingRef.current = false
      return
    }

    if (isLoadingRef.current) {
      setLoading(false)
      return
    }

    const loadEmployees = async () => {
      isLoadingRef.current = true
      if (!hasInitiallyLoadedRef.current) setLoading(true)

      try {
        const employeeService = new EmployeeService(profile)

        if (!effectiveOrgId) {
          // No organization selected (admin) or no organization available
          setEmployees([])
        } else {
          const data = await employeeService.getEmployeesByOrganization(effectiveOrgId, {
            roles: ['manager', 'agent', 'hr', 'other', 'sub_admin', 'user']
          })
          setEmployees(data)

          employeeService
            .getDepartments(effectiveOrgId)
            .then(setDepartments)
            .catch((err) => console.error('Error loading departments:', err))
        }
        loadedForProfileOrgRef.current = currentLoadKey
        hasInitiallyLoadedRef.current = true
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

  /* ----------------------------- Filtering ----------------------------- */

  const filterType = useMemo(
    () => new URLSearchParams(location.search).get('filter'),
    [location.search]
  )

  /** Everything except the role card filter, so the stat cards never zero each other out. */
  const scopedEmployees = useMemo(() => {
    let list = [...employees]

    if (filterType === 'assigned') list = list.filter((e) => Boolean(e.hr_manager_id))
    else if (filterType === 'unassigned') list = list.filter((e) => !e.hr_manager_id)

    if (debouncedSearchTerm) list = list.filter((e) => matchesSearch(e, debouncedSearchTerm))
    if (selectedDepartment !== 'all') list = list.filter((e) => e.department === selectedDepartment)

    return applyFieldFilters(list, zohoFilters)
  }, [employees, filterType, debouncedSearchTerm, selectedDepartment, zohoFilters])

  const filteredEmployees = useMemo(() => {
    const list =
      selectedRoleFilter === 'all'
        ? [...scopedEmployees]
        : scopedEmployees.filter((e) => e.role === selectedRoleFilter)

    // Birthdays first
    list.sort((a, b) => Number(birthdayIds.has(b.id)) - Number(birthdayIds.has(a.id)))
    return list
  }, [scopedEmployees, selectedRoleFilter, birthdayIds])

  const roleCounts = useMemo(
    () => ({
      total: scopedEmployees.length,
      manager: scopedEmployees.filter((e) => e.role === 'manager').length,
      agent: scopedEmployees.filter((e) => e.role === 'agent').length,
      hr: scopedEmployees.filter((e) => e.role === 'hr').length,
      other: scopedEmployees.filter((e) => e.role === 'other').length
    }),
    [scopedEmployees]
  )

  /* ----------------------------- Pagination ----------------------------- */

  const totalItems = filteredEmployees.length
  const totalPages = Math.max(Math.ceil(totalItems / itemsPerPage), 1)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedEmployees = filteredEmployees.slice(startIndex, endIndex)

  const pageAgentOptions = useMemo(
    () => pageAgentsFromUserRows(paginatedEmployees),
    [paginatedEmployees]
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearchTerm, zohoFilters])

  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return
    setIsPaginating(true)
    setTimeout(() => {
      setCurrentPage(newPage)
      setIsPaginating(false)
    }, 150)
  }

  // Jump to the first birthday employee when coming from the dashboard shortcut
  useEffect(() => {
    if (!highlightBirthdays || birthdayIds.size === 0) return

    const firstIndex = filteredEmployees.findIndex((emp) => birthdayIds.has(emp.id))
    if (firstIndex === -1) return

    const targetPage = Math.floor(firstIndex / itemsPerPage) + 1
    if (targetPage !== currentPage) {
      setCurrentPage(targetPage)
      return
    }

    const targetId = filteredEmployees[firstIndex]?.id
    if (!targetId) return

    // Table row and mobile card both exist in the DOM; scroll to whichever is visible.
    const candidates = [
      document.getElementById(`employee-row-${targetId}`),
      document.getElementById(`employee-card-${targetId}`)
    ]
    const visible = candidates.find((el) => el && el.offsetParent !== null)
    visible?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlightBirthdays, birthdayIds, filteredEmployees, itemsPerPage, currentPage])

  /* ----------------------------- Filter handlers ----------------------------- */

  const handleApplyFilters = (filters: ZohoFilterData, isAutoApply = false) => {
    setZohoFilters(filters)
    if (!isAutoApply) setShowFilters(false)
  }

  const handleClearFilters = () => {
    setZohoFilters(null)
    localStorage.removeItem('filters-employees')
    filterPanelRef.current?.clearFilters()
  }

  const activeFilterCount = useMemo(() => {
    if (!zohoFilters?.fieldFilters) return 0
    return zohoFilters.fieldFilters.filter((f) => {
      if (f.type === 'multiselect') return f.active && Array.isArray(f.value) && f.value.length > 0
      if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
        return f.active && (f.value.from || f.value.to)
      }
      return f.active && f.value
    }).length
  }, [zohoFilters])

  /* ----------------------------- Render ----------------------------- */

  const needsOrganizationLoading = profile?.role === 'administrator'
  const isHooksLoading = profileLoading || (needsOrganizationLoading && organizationLoading)
  if (isHooksLoading || (loading && !hasInitiallyLoadedRef.current)) {
    return <Loader />
  }

  const subtitle =
    profile?.role === 'hr'
      ? 'View employees assigned to you'
      : profile?.role === 'manager'
        ? 'View your team members'
        : "Manage your organization's employees"

  return (
    <div className="flex min-h-0 w-full">
      {highlightBirthdays && <Confetti />}

      {/* Filter sidebar: slide-in drawer on mobile, inline column on desktop */}
      {showFilters && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setShowFilters(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-40 w-[88%] max-w-sm overflow-y-auto bg-white shadow-xl lg:static lg:z-auto lg:mr-5 lg:w-80 lg:max-w-none lg:flex-shrink-0 lg:overflow-hidden lg:rounded-lg lg:border-r lg:border-neutral-200 lg:shadow-lg">
            <FilterSlidebar
              ref={filterPanelRef}
              entityType="employees"
              userRole={profile?.role || 'agent'}
              userId={profile?.id || ''}
              organizationId={
                profile?.role === 'administrator'
                  ? organizationId || undefined
                  : profile?.organization_id || undefined
              }
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleClearFilters}
              activeFilterCount={activeFilterCount}
              isCollapsed={false}
              onClose={() => setShowFilters(false)}
              pageAgentOptions={pageAgentOptions}
            />
          </aside>
        </>
      )}

      {/* min-w-0 is what stops wide tables from stretching the whole page on mobile */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex w-full flex-col pb-6 pt-0">
          <PageBanner
            title="Employee Management"
            subtitle={subtitle}
            icon={<i className="fas fa-users text-primary"></i>}
            showSearch={true}
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search employee..."
            showFilterBtn={true}
            onFilterClick={() => setShowFilters(!showFilters)}
            isFilterActive={showFilters}
            activeFiltersCount={activeFilterCount}
            actions={
              <div className="relative w-full sm:w-auto">
                <select
                  value={selectedDepartment}
                  onChange={(e) => {
                    setSelectedDepartment(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="w-full min-w-[140px] cursor-pointer appearance-none rounded-xl border border-neutral-200/90 bg-white py-2 pl-3 pr-8 text-xs text-neutral-800 shadow-xs hover:bg-neutral-50 focus:border-primary focus:bg-white focus:outline-none sm:w-auto sm:text-sm"
                >
                  <option value="all">All Departments</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-neutral-400">
                  <i className="fas fa-chevron-down text-xs"></i>
                </div>
              </div>
            }
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
              {cardOrder.map((key, index) => {
                const card = STAT_CARDS[key]
                if (!card) return null
                return (
                  <StatCard
                    key={key}
                    title={card.title}
                    value={roleCounts[key as keyof typeof roleCounts]}
                    icon={card.icon}
                    onClick={() => {
                      setSelectedRoleFilter(card.role)
                      setCurrentPage(1)
                    }}
                    isActive={selectedRoleFilter === card.role}
                    variant={card.variant}
                    minimal={true}
                    {...getDragProps(index)}
                  />
                )
              })}
            </div>
          </PageBanner>

          {activeFilterCount > 0 && (
            <div className="mb-4 flex-shrink-0">
              <ActiveFiltersIndicator
                filterCount={activeFilterCount}
                onClear={handleClearFilters}
                onToggleFilters={() => setShowFilters(!showFilters)}
                filtersVisible={showFilters}
              />
            </div>
          )}

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border bg-background-secondary shadow-lg">
            {/* List header */}
            <div className="flex-shrink-0 border-b border-neutral-200 px-4 py-4 sm:px-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-neutral-900">Employees</h2>
                  <p className="mt-0.5 text-sm text-neutral-500">
                    Showing {totalItems > 0 ? `${startIndex + 1}-${Math.min(endIndex, totalItems)}` : '0-0'} of{' '}
                    {totalItems} items
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg bg-primary/5 px-3 py-2 sm:justify-start sm:px-4">
                  <label
                    htmlFor="employees-per-page"
                    className="flex items-center gap-2 text-sm font-semibold text-neutral-700"
                  >
                    <i className="fas fa-list-ul text-primary"></i>
                    Show:
                  </label>
                  <select
                    id="employees-per-page"
                    value={itemsPerPage}
                    onChange={(e) => {
                      const nextValue = Number(e.target.value)
                      setItemsPerPage(nextValue)
                      const next = withItemsPerPageInSearchParams(searchParams, nextValue)
                      if (next.toString() !== searchParams.toString()) {
                        setSearchParams(next, { replace: true })
                      }
                      handlePageChange(1)
                    }}
                    disabled={isPaginating}
                    className="cursor-pointer rounded-lg border border-primary/30 bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 shadow-sm transition-all duration-200 hover:border-primary/50 hover:bg-primary/5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value={10}>10 items</option>
                    <option value={20}>20 items</option>
                    <option value={50}>50 items</option>
                    <option value={100}>100 items</option>
                  </select>
                </div>
              </div>
            </div>

            {/* List body */}
            {isPaginating ? (
              <div className="px-6 py-20 text-center">
                <Loader embedded label="Updating page..." />
              </div>
            ) : paginatedEmployees.length === 0 ? (
              <EmptyState filtered={Boolean(searchTerm) || activeFilterCount > 0} />
            ) : (
              <>
                {/* Mobile: cards (normal vertical scrolling, no nested scroll areas) */}
                <div className="divide-y divide-neutral-200 md:hidden">
                  {paginatedEmployees.map((employee) => (
                    <EmployeeCard
                      key={employee.id}
                      employee={employee}
                      isBirthday={highlightBirthdays && birthdayIds.has(employee.id)}
                      canChangePassword={canChangePassword}
                      onOpen={() => navigate(`/hrms/employees/${employee.id}`)}
                    />
                  ))}
                </div>

                {/* Tablet / desktop: table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[720px] divide-y divide-neutral-200">
                    <thead className="bg-neutral-50">
                      <tr>
                        <th className="min-w-[220px] px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">
                          <i className="fas fa-user mr-2"></i>Name
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">
                          <i className="fas fa-envelope mr-2"></i>Email
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">
                          <i className="fas fa-building mr-2"></i>Department
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-neutral-500">
                          <i className="fas fa-info-circle mr-2"></i>Status
                        </th>
                        <th className="min-w-[160px] px-4 py-3 text-center text-xs font-bold uppercase tracking-wider text-neutral-500">
                          <i className="fas fa-cog mr-2"></i>Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 bg-white">
                      {paginatedEmployees.map((employee) => {
                        const isBirthday = highlightBirthdays && birthdayIds.has(employee.id)
                        return (
                          <tr
                            key={employee.id}
                            id={`employee-row-${employee.id}`}
                            onClick={() => navigate(`/hrms/employees/${employee.id}`)}
                            className={`cursor-pointer transition-all duration-300 hover:bg-neutral-50 ${
                              isBirthday ? 'festive-birthday-row-highlight' : ''
                            }`}
                          >
                            <td className="relative px-4 py-3">
                              {isBirthday && <BirthdayOverlays />}
                              <EmployeeIdentity employee={employee} isBirthday={isBirthday} />
                            </td>
                            <td className="max-w-[240px] px-4 py-3">
                              <span className="block truncate text-sm text-neutral-900" title={employee.email}>
                                {employee.email}
                              </span>
                            </td>
                            <td className="max-w-[200px] px-4 py-3">
                              <DepartmentCell employee={employee} />
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={employee.status} />
                            </td>
                            <td className="px-4 py-3">
                              <EmployeeActions
                                employeeId={employee.id}
                                canChangePassword={canChangePassword}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* Pagination */}
            {totalItems > 0 && (
              <div className="flex-shrink-0 border-t border-neutral-200 bg-background-secondary px-4 py-3 sm:px-6 sm:py-4">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  disabled={isPaginating}
                  onChange={handlePageChange}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}