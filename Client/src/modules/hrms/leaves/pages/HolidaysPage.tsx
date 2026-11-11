import { useState, useEffect, useMemo, useCallback } from 'react'
import Swal from 'sweetalert2'
import { format, parseISO } from 'date-fns'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { HolidayService } from '@hrms/leaves/api/holidayService'
import type { Holiday } from '@hrms/types'
import { formatLeaveDate } from '@shared/utils/dateFormat'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { FilterBar } from '@shared/components/ui/FilterBar'
import { HolidayDetailsModal, HolidayFormModal } from './LeaveModals'

type HolidayScopeFilter = 'all' | 'upcoming' | 'custom' | 'fixed'

export default function HolidaysPage() {
  const { data: profile } = useProfile()
  const { organizationId: effectiveOrgId } = useHRMSOrganization()

  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState<number>(currentYear)
  const [loading, setLoading] = useState(true)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [scopeFilter, setScopeFilter] = useState<HolidayScopeFilter>('all')

  const [selectedHoliday, setSelectedHoliday] = useState<Holiday | null>(null)
  const [showHolidayForm, setShowHolidayForm] = useState(false)

  const canManageHolidays = useMemo(() => {
    if (!profile) return false
    return (
      profile.role === 'organization' ||
      profile.role === 'administrator' ||
      profile.role === 'hr'
    )
  }, [profile])

  const targetOrgId = useMemo(() => {
    if (!profile) return ''
    if (profile.role === 'administrator') {
      return effectiveOrgId || ''
    }
    return profile.organization_id || effectiveOrgId || profile.id
  }, [profile, effectiveOrgId])

  const loadHolidays = useCallback(async () => {
    if (!profile) return
    if (!targetOrgId) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const holidayService = new HolidayService(profile)
      const start = new Date(year, 0, 1)
      const end = new Date(year, 11, 31)
      const orgHolidays = await holidayService.getHolidays(targetOrgId, start, end)
      setHolidays(HolidayService.mergeWithFixedHolidays(orgHolidays, [year], targetOrgId))
    } catch (error) {
      console.error('Error loading holidays:', error)
      setHolidays([])
    } finally {
      setLoading(false)
    }
  }, [profile, targetOrgId, year])

  useEffect(() => {
    void loadHolidays()
  }, [loadHolidays])

  const todayStr = new Date().toISOString().split('T')[0]

  const searchedHolidays = useMemo(() => {
    if (!searchTerm.trim()) return holidays
    const q = searchTerm.toLowerCase().trim()
    return holidays.filter(
      (h) =>
        h.name.toLowerCase().includes(q) ||
        (h.description || '').toLowerCase().includes(q)
    )
  }, [holidays, searchTerm])

  const filteredHolidays = useMemo(() => {
    switch (scopeFilter) {
      case 'upcoming':
        return searchedHolidays.filter((h) => h.date >= todayStr)
      case 'custom':
        return searchedHolidays.filter((h) => !h.id.startsWith('fixed-'))
      case 'fixed':
        return searchedHolidays.filter((h) => h.id.startsWith('fixed-'))
      default:
        return searchedHolidays
    }
  }, [searchedHolidays, scopeFilter, todayStr])

  const customCount = useMemo(
    () => searchedHolidays.filter((h) => !h.id.startsWith('fixed-')).length,
    [searchedHolidays]
  )
  const fixedCount = useMemo(
    () => searchedHolidays.filter((h) => h.id.startsWith('fixed-')).length,
    [searchedHolidays]
  )
  const upcomingCount = useMemo(
    () => searchedHolidays.filter((h) => h.date >= todayStr).length,
    [searchedHolidays, todayStr]
  )

  const handleDeleteHoliday = async (holiday: Holiday) => {
    if (!profile || !canManageHolidays || holiday.id.startsWith('fixed-')) return
    const result = await Swal.fire({
      title: 'Delete Holiday?',
      text: `Are you sure you want to delete "${holiday.name}"?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete it',
    })
    if (!result.isConfirmed) return

    try {
      const holidayService = new HolidayService(profile)
      await holidayService.deleteHoliday(holiday.id)
      setSelectedHoliday(null)
      await Swal.fire('Deleted', 'Holiday deleted successfully.', 'success')
      await loadHolidays()
    } catch (error) {
      await Swal.fire(
        'Error',
        error instanceof Error ? error.message : 'Failed to delete holiday',
        'error'
      )
    }
  }

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'all',
        title: `Holidays (${year})`,
        value: searchedHolidays.length,
        icon: 'fas fa-umbrella-beach',
        variant: 'primary',
        isActive: scopeFilter === 'all',
        onClick: () => setScopeFilter('all'),
      },
      {
        key: 'upcoming',
        title: 'Upcoming',
        value: upcomingCount,
        icon: 'fas fa-calendar-day',
        variant: 'info',
        isActive: scopeFilter === 'upcoming',
        onClick: () => setScopeFilter(scopeFilter === 'upcoming' ? 'all' : 'upcoming'),
      },
      {
        key: 'custom',
        title: 'Organization Holidays',
        value: customCount,
        icon: 'fas fa-building',
        variant: 'success',
        isActive: scopeFilter === 'custom',
        onClick: () => setScopeFilter(scopeFilter === 'custom' ? 'all' : 'custom'),
      },
      {
        key: 'fixed',
        title: 'National Public',
        value: fixedCount,
        icon: 'fas fa-flag',
        variant: 'warning',
        isActive: scopeFilter === 'fixed',
        onClick: () => setScopeFilter(scopeFilter === 'fixed' ? 'all' : 'fixed'),
      },
    ],
    [year, searchedHolidays.length, upcomingCount, customCount, fixedCount, scopeFilter]
  )

  const columns = useMemo<DataTableColumn<Holiday>[]>(
    () => [
      {
        key: 'name',
        header: 'Holiday',
        widthClassName: 'w-[34%]',
        isTitle: true,
        render: (_, row) => {
          const isFixed = row.id.startsWith('fixed-')
          return (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-neutral-900 truncate">{row.name}</span>
                {isFixed && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-semibold shrink-0">
                    National
                  </span>
                )}
              </div>
              {row.description && (
                <p className="text-[11px] text-neutral-500 truncate mt-0.5" title={row.description}>
                  {row.description}
                </p>
              )}
            </div>
          )
        },
      },
      {
        key: 'date',
        header: 'Date',
        widthClassName: 'w-[18%]',
        inDl: true,
        render: (_, row) => (
          <span className="font-medium text-neutral-800 whitespace-nowrap tabular-nums">
            {formatLeaveDate(row.date)}
          </span>
        ),
      },
      {
        key: 'weekday',
        header: 'Day',
        widthClassName: 'w-[16%]',
        inDl: true,
        render: (_, row) => {
          const d = parseISO(row.date)
          return (
            <span className="text-neutral-600">
              {Number.isNaN(d.getTime()) ? '—' : format(d, 'EEEE')}
            </span>
          )
        },
      },
      {
        key: 'recurrence',
        header: 'Recurrence',
        widthClassName: 'w-[16%]',
        isBadge: true,
        render: (_, row) => (
          <StatusBadge
            status={row.is_recurring ? 'active' : 'neutral'}
            label={row.is_recurring ? 'Recurring Yearly' : 'One-time'}
          />
        ),
      },
    ],
    []
  )

  const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - 1 + i)

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Holidays"
        titleSize="lg"
        subtitle={`Organization holiday schedule and fixed public holidays (${year})`}
        icon={<i className="fas fa-umbrella-beach" aria-hidden="true" />}
        showRefreshBtn={true}
        onRefreshClick={() => void loadHolidays()}
        isRefreshing={loading}
        actions={
          <div className="flex items-center gap-2">
            <label htmlFor="holidays-year-select" className="sr-only">
              Select Year
            </label>
            <select
              id="holidays-year-select"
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

            {canManageHolidays && (
              <button
                type="button"
                onClick={() => {
                  setSelectedHoliday(null)
                  setShowHolidayForm(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shadow-xs"
              >
                <i className="fas fa-plus text-[10px]" aria-hidden="true" />
                <span>Add Holiday</span>
              </button>
            )}
          </div>
        }
      >
        <StatCardRow items={statItems} columns={4} loading={loading && holidays.length === 0} />
      </PageBanner>

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search holiday name or description..."
        statusValue={scopeFilter}
        onStatusChange={(val) => setScopeFilter(val as HolidayScopeFilter)}
        statusOptions={[
          { value: 'all', label: 'All Holidays' },
          { value: 'upcoming', label: 'Upcoming' },
          { value: 'custom', label: 'Organization Custom' },
          { value: 'fixed', label: 'National Public' },
        ]}
        hasActiveFilters={Boolean(searchTerm.trim() || scopeFilter !== 'all')}
        onReset={() => {
          setSearchTerm('')
          setScopeFilter('all')
        }}
      />

      <DataTable<Holiday>
        title={`Holidays (${year})`}
        rows={filteredHolidays}
        columns={columns}
        rowActions={(row) => {
          const isFixed = row.id.startsWith('fixed-')
          if (!canManageHolidays || isFixed) {
            return (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedHoliday(row)
                  }}
                  aria-label={`View ${row.name}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium cursor-pointer"
                >
                  <i className="fas fa-eye text-[10px]" aria-hidden="true" />
                  <span>View</span>
                </button>
              </div>
            )
          }
          return (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setSelectedHoliday(row)
                  setShowHolidayForm(true)
                }}
                aria-label={`Edit ${row.name}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium cursor-pointer"
              >
                <i className="fas fa-pen text-[10px]" aria-hidden="true" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void handleDeleteHoliday(row)
                }}
                aria-label={`Delete ${row.name}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
              >
                <i className="fas fa-trash-alt text-[10px]" aria-hidden="true" />
              </button>
            </div>
          )
        }}
        rowActionsHeader="Actions"
        rowActionsClassName="w-[16%]"
        fixedLayout={true}
        stickyHeader={true}
        striped={true}
        defaultDensity="compact"
        showDensityToggle={true}
        showSearch={false}
        loading={loading}
        defaultItemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50]}
        mobileFallback={true}
        emptyIcon="fa-umbrella-beach"
        emptyTitle="No holidays found"
        emptyDescription={
          canManageHolidays
            ? 'No holidays match your filter. Add an organization holiday using the button above.'
            : 'No holidays are listed for the selected year.'
        }
        onRowClick={(row) => setSelectedHoliday(row)}
      />

      {selectedHoliday && !showHolidayForm && (
        <HolidayDetailsModal
          holiday={selectedHoliday}
          onClose={() => setSelectedHoliday(null)}
          onEdit={
            canManageHolidays && !selectedHoliday.id.startsWith('fixed-')
              ? () => setShowHolidayForm(true)
              : undefined
          }
          onDelete={
            canManageHolidays && !selectedHoliday.id.startsWith('fixed-')
              ? () => handleDeleteHoliday(selectedHoliday)
              : undefined
          }
        />
      )}

      {showHolidayForm && (
        <HolidayFormModal
          holiday={selectedHoliday}
          onClose={() => {
            setShowHolidayForm(false)
            setSelectedHoliday(null)
          }}
          onSave={async (data) => {
            if (!profile || !targetOrgId) return
            try {
              const holidayService = new HolidayService(profile)
              if (selectedHoliday) {
                await holidayService.updateHoliday(selectedHoliday.id, data)
                await Swal.fire('Success', 'Holiday updated successfully', 'success')
              } else {
                await holidayService.createHoliday(targetOrgId, data)
                await Swal.fire('Success', 'Holiday created successfully', 'success')
              }
              setShowHolidayForm(false)
              setSelectedHoliday(null)
              await loadHolidays()
            } catch (error) {
              await Swal.fire(
                'Error',
                error instanceof Error ? error.message : 'Failed to save holiday',
                'error'
              )
            }
          }}
        />
      )}
    </div>
  )
}
