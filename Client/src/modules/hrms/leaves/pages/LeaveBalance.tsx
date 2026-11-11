import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { usePermissions } from '@core/auth/permissions-context'
import { LeaveBalanceService } from '@hrms/leaves/api/leaveBalanceService'
import { LeavePolicyService } from '@hrms/leaves/api/leavePolicyService'
import { LeaveRequestService } from '@hrms/leaves/api/leaveRequestService'
import { EmployeeService } from '@shared/api/employeeService'
import type { LeaveBalance as LeaveBalanceRecord, LeaveRequest, LeaveType } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import { getLeaveBalanceMetrics } from '@hrms/leaves/utils/leaveBalanceMetrics'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import { hasPermissionSync } from '@shared/utils/permissions'
import { filterHrmsRosterEmployees, isHrmsTeamOnly } from '@shared/utils/hrmsTeamOnly'
import { formatLeaveDate } from '@shared/utils/dateFormat'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import EmployeeCell from '@shared/components/ui/EmployeeCell'
import DateRangeCell from '@shared/components/ui/DateRangeCell'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { FilterBar, type FilterSelectConfig } from '@shared/components/ui/FilterBar'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'

interface NormalizedTypeBalance {
  leaveTypeId: string
  leaveType: LeaveType
  allocated: number
  used: number
  carriedForward: number
  available: number
  utilizationPercent: number
}

interface EmployeeBalanceRow {
  id: string
  employee: CrmUserProfile
  entries: NormalizedTypeBalance[]
  byType: Record<string, NormalizedTypeBalance>
  totalAllocated: number
  totalUsed: number
  totalCarriedForward: number
  totalAvailable: number
}

function getDefaultQuota(type: LeaveType): number {
  if (type.is_short_leave) {
    return (type.max_leaves_per_month ?? 0) * 12
  }
  return type.max_days_per_year ?? 0
}

function normalizeEmployeeBalances(
  balances: LeaveBalanceRecord[],
  activeLeaveTypes: LeaveType[]
): {
  entries: NormalizedTypeBalance[]
  byType: Record<string, NormalizedTypeBalance>
  totalAllocated: number
  totalUsed: number
  totalCarriedForward: number
  totalAvailable: number
} {
  const byType: Record<string, NormalizedTypeBalance> = {}
  const entries: NormalizedTypeBalance[] = []

  const balanceByTypeId = new Map<string, LeaveBalanceRecord>()
  balances.forEach((b) => {
    balanceByTypeId.set(b.leave_type_id, b)
  })

  // Start with active org leave types in consistent column order
  activeLeaveTypes.forEach((lt) => {
    const existing = balanceByTypeId.get(lt.id)
    if (existing) {
      const m = getLeaveBalanceMetrics({
        ...existing,
        leave_type: existing.leave_type || lt,
      })
      const entry: NormalizedTypeBalance = {
        leaveTypeId: lt.id,
        leaveType: existing.leave_type || lt,
        allocated: m.allocated,
        used: m.used,
        carriedForward: m.carriedForward,
        available: m.available,
        utilizationPercent: m.utilizationPercent,
      }
      byType[lt.id] = entry
      entries.push(entry)
    } else {
      const quota = getDefaultQuota(lt)
      const entry: NormalizedTypeBalance = {
        leaveTypeId: lt.id,
        leaveType: lt,
        allocated: quota,
        used: 0,
        carriedForward: 0,
        available: quota,
        utilizationPercent: 0,
      }
      byType[lt.id] = entry
      entries.push(entry)
    }
  })

  // Preserve any inactive or custom leave types present in stored balances
  balances.forEach((b) => {
    if (byType[b.leave_type_id] || !b.leave_type) return
    const m = getLeaveBalanceMetrics(b)
    const entry: NormalizedTypeBalance = {
      leaveTypeId: b.leave_type_id,
      leaveType: b.leave_type,
      allocated: m.allocated,
      used: m.used,
      carriedForward: m.carriedForward,
      available: m.available,
      utilizationPercent: m.utilizationPercent,
    }
    byType[b.leave_type_id] = entry
    entries.push(entry)
  })

  const totalAllocated = entries.reduce((sum, e) => sum + e.allocated, 0)
  const totalUsed = entries.reduce((sum, e) => sum + e.used, 0)
  const totalCarriedForward = entries.reduce((sum, e) => sum + e.carriedForward, 0)
  const totalAvailable = entries.reduce((sum, e) => sum + e.available, 0)

  return {
    entries,
    byType,
    totalAllocated,
    totalUsed,
    totalCarriedForward,
    totalAvailable,
  }
}

async function fetchBalancesInBatches(
  balanceService: LeaveBalanceService,
  employees: CrmUserProfile[],
  year: number,
  chunkSize = 8
): Promise<Map<string, LeaveBalanceRecord[]>> {
  const results = new Map<string, LeaveBalanceRecord[]>()

  for (let i = 0; i < employees.length; i += chunkSize) {
    const chunk = employees.slice(i, i + chunkSize)
    const settled = await Promise.allSettled(
      chunk.map((emp) => balanceService.calculateLeaveBalance(emp.id, year))
    )
    settled.forEach((outcome, idx) => {
      const empId = chunk[idx].id
      if (outcome.status === 'fulfilled' && outcome.value.success && outcome.value.data) {
        results.set(empId, outcome.value.data)
      } else {
        results.set(empId, [])
      }
    })
  }

  return results
}

function BalanceCardsGrid({ entries }: { entries: NormalizedTypeBalance[] }) {
  if (entries.length === 0) {
    return (
      <EmptyState
        icon="fa-calendar-times"
        title="No leave balances found"
        description="Leave balances will appear here once leave types are configured for your organization."
      />
    )
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {entries.map((entry) => {
        const pct = Math.min(Math.max(entry.utilizationPercent, 0), 100)
        return (
          <div
            key={entry.leaveTypeId}
            className="border border-neutral-200 rounded-xl p-4 bg-white shadow-2xs flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-3">
                <LeaveTypeChip
                  name={entry.leaveType.name}
                  isShortLeave={entry.leaveType.is_short_leave}
                  size="md"
                />
                <div className="text-right shrink-0">
                  <div className="text-xl font-bold text-neutral-900 tabular-nums leading-none">
                    {entry.available}
                  </div>
                  <div className="text-[11px] text-neutral-500 mt-0.5">remaining</div>
                </div>
              </div>

              <div className="mb-3">
                <div className="flex justify-between text-xs text-neutral-600 mb-1">
                  <span>Utilization</span>
                  <span className="font-medium tabular-nums">{pct.toFixed(0)}%</span>
                </div>
                <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      pct >= 90
                        ? 'bg-rose-500'
                        : pct >= 70
                          ? 'bg-amber-500'
                          : 'bg-[#0D9488]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-neutral-100 text-center text-xs">
              <div>
                <p className="text-neutral-500">Total</p>
                <p className="font-semibold text-neutral-900 tabular-nums">
                  {entry.allocated}
                </p>
              </div>
              <div>
                <p className="text-neutral-500">Used</p>
                <p className="font-semibold text-neutral-900 tabular-nums">{entry.used}</p>
              </div>
              <div>
                <p className="text-neutral-500">
                  {entry.carriedForward > 0 ? 'CF' : 'Remaining'}
                </p>
                <p
                  className={`font-semibold tabular-nums ${
                    entry.carriedForward > 0
                      ? 'text-sky-700'
                      : entry.available > 0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                  }`}
                >
                  {entry.carriedForward > 0 ? `+${entry.carriedForward}` : entry.available}
                </p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function LeaveBalance() {
  const { data: profile } = useProfile()
  const { organizationId: effectiveOrgId } = useHRMSOrganization()
  const { permissions: contextPermissions } = usePermissions()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState<number>(currentYear)
  const [loading, setLoading] = useState(true)

  const canViewTeamBalances = useMemo(() => {
    if (!profile) return false
    return (
      profile.role === 'administrator' ||
      profile.role === 'organization' ||
      profile.role === 'hr' ||
      profile.role === 'manager' ||
      hasTeamVisibility(profile) ||
      hasPermissionSync(profile, 'approve_leaves', contextPermissions) ||
      hasPermissionSync(profile, 'accept_leave_request', contextPermissions)
    )
  }, [profile, contextPermissions])

  const canHavePersonalBalance = useMemo(() => {
    if (!profile) return false
    return (
      !isHrmsTeamOnly(profile) &&
      profile.role !== 'organization' &&
      profile.role !== 'administrator'
    )
  }, [profile])

  const [viewMode, setViewMode] = useState<'team' | 'self'>(() =>
    canViewTeamBalances ? 'team' : 'self'
  )

  useEffect(() => {
    if (!canViewTeamBalances) {
      setViewMode('self')
    } else if (!canHavePersonalBalance) {
      setViewMode('team')
    } else {
      setViewMode((prev) => prev || 'team')
    }
  }, [canViewTeamBalances, canHavePersonalBalance])

  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [teamRows, setTeamRows] = useState<EmployeeBalanceRow[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('all')

  const [selfEntries, setSelfEntries] = useState<NormalizedTypeBalance[]>([])
  const [selfDeductions, setSelfDeductions] = useState<LeaveRequest[]>([])

  const [selectedEmployeeRow, setSelectedEmployeeRow] = useState<EmployeeBalanceRow | null>(null)
  const [selectedEmpRequests, setSelectedEmpRequests] = useState<LeaveRequest[]>([])
  const [loadingSelectedRequests, setLoadingSelectedRequests] = useState(false)

  const targetOrgId = useMemo(() => {
    if (!profile) return ''
    if (profile.role === 'administrator') {
      return effectiveOrgId || ''
    }
    return profile.organization_id || effectiveOrgId || profile.id
  }, [profile, effectiveOrgId])

  const loadData = useCallback(async () => {
    if (!profile) return
    if (!targetOrgId && viewMode === 'team') {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const balanceService = new LeaveBalanceService(profile)
      const policyService = new LeavePolicyService(profile)
      const requestService = new LeaveRequestService(profile)

      const typesRes = targetOrgId
        ? await policyService.getLeaveTypesByOrg(targetOrgId, false)
        : { success: true, data: [] as LeaveType[], message: '' }
      const activeTypes = typesRes.success && typesRes.data ? typesRes.data : []
      setLeaveTypes(activeTypes)

      if (viewMode === 'team' && canViewTeamBalances && targetOrgId) {
        const employeeService = new EmployeeService(profile)
        const rawEmployees = await employeeService.getEmployeesByOrganization(targetOrgId, {
          for_hrms_roster: true,
        })

        const roster = filterHrmsRosterEmployees(rawEmployees)
          .filter((emp) => emp.role !== 'organization' && emp.role !== 'administrator')
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''))

        const balancesByEmpId = await fetchBalancesInBatches(balanceService, roster, year, 8)

        const builtRows: EmployeeBalanceRow[] = roster.map((emp) => {
          const empBalances = balancesByEmpId.get(emp.id) || []
          const normalized = normalizeEmployeeBalances(empBalances, activeTypes)
          return {
            id: emp.id,
            employee: emp,
            ...normalized,
          }
        })

        setTeamRows(builtRows)
      } else if (canHavePersonalBalance) {
        const [balanceRes, requestsRes] = await Promise.all([
          balanceService.calculateLeaveBalance(profile.id, year),
          requestService.getEmployeeLeaves(profile.id, { year }),
        ])
        const rawBalances = balanceRes.success && balanceRes.data ? balanceRes.data : []
        const normalized = normalizeEmployeeBalances(rawBalances, activeTypes)
        setSelfEntries(normalized.entries)

        const requests = requestsRes.success && requestsRes.data ? requestsRes.data : []
        const deductions = requests
          .filter((r) => r.status === 'approved' || r.status === 'pending')
          .sort(
            (a, b) =>
              new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
          )
        setSelfDeductions(deductions)
      }
    } catch (error) {
      console.error('Error loading leave balance data:', error)
    } finally {
      setLoading(false)
    }
  }, [profile, targetOrgId, viewMode, canViewTeamBalances, canHavePersonalBalance, year])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Open selected employee detail panel when ?teamMemberId= is passed or cleared
  const urlMemberId = searchParams.get('teamMemberId')
  useEffect(() => {
    if (!urlMemberId || teamRows.length === 0) return
    const match = teamRows.find((r) => r.id === urlMemberId)
    if (match) {
      setSelectedEmployeeRow(match)
    }
  }, [urlMemberId, teamRows])

  useEffect(() => {
    const loadSelectedRequests = async () => {
      if (!profile || !selectedEmployeeRow) {
        setSelectedEmpRequests([])
        return
      }
      setLoadingSelectedRequests(true)
      try {
        const requestService = new LeaveRequestService(profile)
        const res = await requestService.getEmployeeLeaves(selectedEmployeeRow.id, { year })
        if (res.success && res.data) {
          setSelectedEmpRequests(
            [...res.data]
              .filter((r) => r.status === 'approved' || r.status === 'pending')
              .sort(
                (a, b) =>
                  new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
              )
          )
        } else {
          setSelectedEmpRequests([])
        }
      } catch (err) {
        console.error('Error loading employee deductions:', err)
        setSelectedEmpRequests([])
      } finally {
        setLoadingSelectedRequests(false)
      }
    }
    void loadSelectedRequests()
  }, [profile, selectedEmployeeRow, year])

  const handleCloseSelectedEmployee = () => {
    setSelectedEmployeeRow(null)
    if (searchParams.has('teamMemberId')) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('teamMemberId')
        return next
      }, { replace: true })
    }
  }

  const departments = useMemo(() => {
    const set = new Set<string>()
    teamRows.forEach((row) => {
      if (row.employee.department?.trim()) {
        set.add(row.employee.department.trim())
      }
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [teamRows])

  const filteredTeamRows = useMemo(() => {
    return teamRows.filter((row) => {
      if (
        departmentFilter !== 'all' &&
        (row.employee.department || '').trim() !== departmentFilter
      ) {
        return false
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim()
        const name = row.employee.name?.toLowerCase() || ''
        const email = row.employee.email?.toLowerCase() || ''
        const dept = row.employee.department?.toLowerCase() || ''
        const desig = row.employee.designation?.toLowerCase() || ''
        return (
          name.includes(q) ||
          email.includes(q) ||
          dept.includes(q) ||
          desig.includes(q)
        )
      }
      return true
    })
  }, [teamRows, departmentFilter, searchTerm])

  const teamStats = useMemo<StatCardRowItem[]>(() => {
    const totalUsed = filteredTeamRows.reduce((s, r) => s + r.totalUsed, 0)
    const totalRemaining = filteredTeamRows.reduce((s, r) => s + r.totalAvailable, 0)
    const totalAllocated = filteredTeamRows.reduce((s, r) => s + r.totalAllocated, 0)

    return [
      {
        key: 'employees',
        title: 'Employees',
        value: filteredTeamRows.length,
        icon: 'fas fa-users',
        variant: 'primary',
      },
      {
        key: 'leave-types',
        title: 'Leave Types',
        value: leaveTypes.length,
        icon: 'fas fa-tags',
        variant: 'info',
      },
      {
        key: 'used',
        title: `Days Used (${year})`,
        value: Number.isInteger(totalUsed) ? totalUsed : totalUsed.toFixed(1),
        icon: 'fas fa-calendar-check',
        variant: 'warning',
      },
      {
        key: 'remaining',
        title: 'Remaining Pool',
        value: Number.isInteger(totalRemaining) ? totalRemaining : totalRemaining.toFixed(1),
        subtext: totalAllocated > 0 ? `of ${totalAllocated} allocated` : undefined,
        icon: 'fas fa-chart-pie',
        variant: 'success',
      },
    ]
  }, [filteredTeamRows, leaveTypes.length, year])

  const selfStats = useMemo<StatCardRowItem[]>(() => {
    const allocated = selfEntries.reduce((s, e) => s + e.allocated, 0)
    const used = selfEntries.reduce((s, e) => s + e.used, 0)
    const cf = selfEntries.reduce((s, e) => s + e.carriedForward, 0)
    const available = selfEntries.reduce((s, e) => s + e.available, 0)

    return [
      {
        key: 'allocated',
        title: 'Total Allocated',
        value: Number.isInteger(allocated) ? allocated : allocated.toFixed(1),
        icon: 'fas fa-calendar-plus',
        variant: 'primary',
      },
      {
        key: 'used',
        title: 'Used Days',
        value: Number.isInteger(used) ? used : used.toFixed(1),
        icon: 'fas fa-calendar-minus',
        variant: 'warning',
      },
      {
        key: 'cf',
        title: 'Carried Forward',
        value: Number.isInteger(cf) ? cf : cf.toFixed(1),
        icon: 'fas fa-redo-alt',
        variant: 'info',
      },
      {
        key: 'available',
        title: 'Available Balance',
        value: Number.isInteger(available) ? available : available.toFixed(1),
        icon: 'fas fa-check-circle',
        variant: 'success',
      },
    ]
  }, [selfEntries])

  const displayedLeaveTypes = useMemo(() => leaveTypes.slice(0, 4), [leaveTypes])
  const extraLeaveTypes = useMemo(() => leaveTypes.slice(4), [leaveTypes])

  const teamColumns = useMemo<DataTableColumn<EmployeeBalanceRow>[]>(() => {
    const cols: DataTableColumn<EmployeeBalanceRow>[] = [
      {
        key: 'employee',
        header: 'Employee',
        widthClassName: displayedLeaveTypes.length <= 2 ? 'w-[30%]' : 'w-[22%]',
        isTitle: true,
        render: (_, row) => {
          const roleMeta = [row.employee.designation, row.employee.department]
            .filter(Boolean)
            .join(' · ')
          return (
            <EmployeeCell
              name={row.employee.name}
              subtitle={roleMeta || row.employee.email}
              imageSrc={row.employee.profile_image}
            />
          )
        },
      },
    ]

    displayedLeaveTypes.forEach((lt) => {
      cols.push({
        key: `lt_${lt.id}`,
        header: lt.name,
        align: 'center',
        inDl: true,
        render: (_, row) => {
          const item = row.byType[lt.id]
          if (!item) return <span className="text-neutral-400">—</span>
          return (
            <div className="leading-tight tabular-nums">
              <div className="text-xs font-semibold text-neutral-900">
                <span className={item.available > 0 ? 'text-[#0D9488]' : 'text-rose-700'}>
                  {item.available}
                </span>
                <span className="text-neutral-400 font-normal"> / {item.allocated}</span>
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">
                Used {item.used}
                {item.carriedForward > 0 ? ` · +${item.carriedForward}` : ''}
              </div>
            </div>
          )
        },
      })
    })

    if (extraLeaveTypes.length > 0) {
      cols.push({
        key: 'other_types',
        header: `+${extraLeaveTypes.length} More`,
        align: 'center',
        inDl: true,
        render: (_, row) => {
          const sumAvail = extraLeaveTypes.reduce(
            (s, lt) => s + (row.byType[lt.id]?.available ?? 0),
            0
          )
          const sumAlloc = extraLeaveTypes.reduce(
            (s, lt) => s + (row.byType[lt.id]?.allocated ?? 0),
            0
          )
          return (
            <span className="text-xs font-medium text-neutral-700 tabular-nums">
              {sumAvail} / {sumAlloc}
            </span>
          )
        },
      })
    }

    cols.push(
      {
        key: 'totalUsed',
        header: 'Total Used',
        align: 'right',
        widthClassName: 'w-[10%]',
        sortable: true,
        inDl: true,
        render: (_, row) => (
          <span className="font-semibold text-neutral-800 tabular-nums">{row.totalUsed}</span>
        ),
      },
      {
        key: 'totalAvailable',
        header: 'Remaining',
        align: 'right',
        widthClassName: 'w-[10%]',
        sortable: true,
        isBadge: true,
        render: (_, row) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
              row.totalAvailable > 0
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {row.totalAvailable}
          </span>
        ),
      }
    )

    return cols
  }, [displayedLeaveTypes, extraLeaveTypes])

  const deductionColumns = useMemo<DataTableColumn<LeaveRequest>[]>(
    () => [
      {
        key: 'leave_type',
        header: 'Leave Type',
        widthClassName: 'w-[24%]',
        isTitle: true,
        render: (_, row) => (
          <LeaveTypeChip name={row.leave_type?.name || 'Leave'} isShortLeave={row.is_short_leave} />
        ),
      },
      {
        key: 'dates',
        header: 'Dates',
        widthClassName: 'w-[24%]',
        inDl: true,
        render: (_, row) => (
          <DateRangeCell
            startDate={row.start_date}
            endDate={row.end_date}
            isShortLeave={row.is_short_leave}
            slDate={row.sl_date}
            slStartTime={row.sl_start_time}
            slHours={row.sl_hours}
          />
        ),
      },
      {
        key: 'days',
        header: 'Deducted',
        align: 'right',
        widthClassName: 'w-[12%]',
        inDl: true,
        render: (_, row) => (
          <span className="font-semibold text-neutral-800 tabular-nums">
            {row.is_short_leave ? `${row.sl_hours ?? 0}h` : `${row.total_days}d`}
          </span>
        ),
      },
      {
        key: 'reason',
        header: 'Reason',
        widthClassName: 'w-[22%]',
        inDl: true,
        render: (_, row) => (
          <span className="block truncate text-xs text-neutral-600" title={row.reason || undefined}>
            {row.reason?.trim() ? row.reason : <span className="text-neutral-400 italic">—</span>}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        widthClassName: 'w-[18%]',
        isBadge: true,
        render: (_, row) => (
          <div className="flex flex-col items-start gap-0.5">
            <StatusBadge status={row.status} />
            {row.approved_at && (
              <span className="text-[11px] text-neutral-500">
                {formatLeaveDate(row.approved_at)}
              </span>
            )}
          </div>
        ),
      },
    ],
    []
  )

  const selectFilters = useMemo<FilterSelectConfig[]>(() => {
    if (viewMode !== 'team' || departments.length === 0) return []
    return [
      {
        id: 'department',
        label: 'Department',
        value: departmentFilter,
        onChange: setDepartmentFilter,
        options: departments.map((d) => ({ value: d, label: d })),
        allLabel: 'All Departments',
      },
    ]
  }, [viewMode, departments, departmentFilter])

  const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - i)

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title={viewMode === 'team' ? 'Employee Leave Balances' : 'My Leave Balance'}
        titleSize="lg"
        subtitle={
          viewMode === 'team'
            ? `Year-to-date leave quotas, usage, and remaining balances across all employees (${year})`
            : `Your allocated, used, and remaining leave quotas for ${year}`
        }
        icon={<i className="fas fa-chart-pie" aria-hidden="true" />}
        showRefreshBtn={true}
        onRefreshClick={() => void loadData()}
        isRefreshing={loading}
        actions={
          <div className="flex items-center flex-wrap gap-2">
            {canViewTeamBalances && canHavePersonalBalance && (
              <div
                className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 shadow-2xs"
                role="group"
                aria-label="Leave balance view mode"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('team')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'team'
                      ? 'bg-[#0D9488] text-white'
                      : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  All Employees
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('self')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'self'
                      ? 'bg-[#0D9488] text-white'
                      : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  My Balance
                </button>
              </div>
            )}

            <label htmlFor="leave-balance-year" className="sr-only">
              Select Year
            </label>
            <select
              id="leave-balance-year"
              value={year}
              onChange={(e) => setYear(parseInt(e.target.value, 10))}
              className="px-2.5 py-1.5 text-xs font-medium border border-neutral-200 rounded-lg bg-white text-neutral-800 focus:outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {canHavePersonalBalance && (
              <button
                type="button"
                onClick={() => navigate('/hrms/leaves/apply')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer shadow-xs"
              >
                <i className="fas fa-plus text-[10px]" aria-hidden="true" />
                <span>Apply Leave</span>
              </button>
            )}
          </div>
        }
      >
        <StatCardRow
          items={viewMode === 'team' ? teamStats : selfStats}
          columns={4}
          loading={loading}
        />
      </PageBanner>

      {viewMode === 'team' ? (
        <>
          <FilterBar
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search employee by name, email, or department..."
            selectFilters={selectFilters}
            hasActiveFilters={Boolean(searchTerm.trim() || departmentFilter !== 'all')}
            onReset={() => {
              setSearchTerm('')
              setDepartmentFilter('all')
            }}
          />

          <DataTable<EmployeeBalanceRow>
            title={`All Employees Leave Balance (${year})`}
            subtitle="Click any employee row to view per-type cards and recent deductions"
            rows={filteredTeamRows}
            columns={teamColumns}
            rowActions={(row) => (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setSelectedEmployeeRow(row)
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 transition-colors cursor-pointer"
              >
                <i className="fas fa-eye text-[10px]" aria-hidden="true" />
                <span>Breakdown</span>
              </button>
            )}
            rowActionsHeader="Details"
            rowActionsClassName="w-[10%]"
            fixedLayout={true}
            stickyHeader={true}
            striped={true}
            defaultDensity="compact"
            showDensityToggle={true}
            showSearch={false}
            loading={loading}
            defaultItemsPerPage={10}
            itemsPerPageOptions={[10, 25, 50, 100]}
            mobileFallback={true}
            emptyIcon="fa-users-slash"
            emptyTitle="No employees found"
            emptyDescription={
              teamRows.length === 0
                ? 'No roster employees were found for this organization.'
                : 'Try adjusting your search or department filter.'
            }
            onRowClick={(row) => setSelectedEmployeeRow(row)}
          />

          {/* Selected Employee Balance Breakdown Modal */}
          {selectedEmployeeRow && (
            <div
              className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
              onClick={handleCloseSelectedEmployee}
              role="dialog"
              aria-modal="true"
              aria-labelledby="employee-balance-modal-title"
            >
              <div
                className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl border border-neutral-200 p-5 sm:p-6 space-y-5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-neutral-200">
                  <div>
                    <h2 id="employee-balance-modal-title" className="sr-only">
                      {selectedEmployeeRow.employee.name} Leave Balance Details
                    </h2>
                    <EmployeeCell
                      name={selectedEmployeeRow.employee.name}
                      subtitle={
                        [
                          selectedEmployeeRow.employee.designation,
                          selectedEmployeeRow.employee.department,
                          selectedEmployeeRow.employee.email,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      }
                      imageSrc={selectedEmployeeRow.employee.profile_image}
                      size="md"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseSelectedEmployee}
                    aria-label="Close modal"
                    className="text-neutral-500 hover:text-neutral-800 p-1.5 rounded-lg cursor-pointer"
                  >
                    <i className="fas fa-times text-base" aria-hidden="true" />
                  </button>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 mb-3">
                    Quota Breakdown ({year})
                  </h3>
                  <BalanceCardsGrid entries={selectedEmployeeRow.entries} />
                </div>

                <div>
                  <DataTable<LeaveRequest>
                    title="Recent Leave Deductions"
                    rows={selectedEmpRequests}
                    columns={deductionColumns}
                    loading={loadingSelectedRequests}
                    defaultDensity="compact"
                    showSearch={false}
                    defaultItemsPerPage={5}
                    itemsPerPageOptions={[5, 10]}
                    mobileFallback={true}
                    emptyIcon="fa-history"
                    emptyTitle="No leave deductions"
                    emptyDescription={`No approved or pending leaves recorded for ${year}.`}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 shadow-2xs">
            <h2 className="text-base font-semibold text-neutral-900 mb-4 flex items-center gap-2">
              <i className="fas fa-layer-group text-[#0D9488] text-sm" aria-hidden="true" />
              <span>Leave Quotas ({year})</span>
            </h2>
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-36 rounded-xl border border-neutral-200 bg-neutral-50 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <BalanceCardsGrid entries={selfEntries} />
            )}
          </div>

          <DataTable<LeaveRequest>
            title={`Recent Leave Deductions (${year})`}
            rows={selfDeductions}
            columns={deductionColumns}
            loading={loading}
            defaultDensity="compact"
            showDensityToggle={true}
            showSearch={false}
            striped={true}
            defaultItemsPerPage={5}
            itemsPerPageOptions={[5, 10, 20]}
            mobileFallback={true}
            emptyIcon="fa-history"
            emptyTitle="No recent deductions"
            emptyDescription={`You have no approved or pending leave requests for ${year}.`}
          />
        </div>
      )}
    </div>
  )
}
