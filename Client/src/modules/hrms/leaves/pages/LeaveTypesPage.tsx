import { useState, useEffect, useMemo, useCallback } from 'react'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { LeavePolicyService } from '@hrms/leaves/api/leavePolicyService'
import type { LeaveType } from '@hrms/types'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { StatCardRow, type StatCardRowItem } from '@shared/components/StatCards'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { FilterBar } from '@shared/components/ui/FilterBar'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'

interface LeaveTypeFormState {
  name: string
  max_days_per_year: number | ''
  max_days_per_month: number | '' | null
  carry_forward_allowed: boolean
  max_carry_forward_days: number | '' | null
  is_encashable: boolean
  probation_eligible: boolean
  probation_months_required: number
  requires_approval: boolean
  is_short_leave: boolean
  max_hours_per_leave: number | '' | null
  max_leaves_per_month: number | '' | null
}

const INITIAL_FORM_STATE: LeaveTypeFormState = {
  name: '',
  max_days_per_year: '',
  max_days_per_month: '',
  carry_forward_allowed: false,
  max_carry_forward_days: '',
  is_encashable: false,
  probation_eligible: true,
  probation_months_required: 0,
  requires_approval: true,
  is_short_leave: false,
  max_hours_per_leave: '',
  max_leaves_per_month: '',
}

const MAX_DAYS_LIMIT = 365
const MAX_NAME_LENGTH = 50

export default function LeaveTypesPage() {
  const { data: profile } = useProfile()
  const { organizationId: effectiveOrgId } = useHRMSOrganization()

  const [loading, setLoading] = useState(true)
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingType, setEditingType] = useState<LeaveType | null>(null)
  const [formData, setFormData] = useState<LeaveTypeFormState>(INITIAL_FORM_STATE)
  const [maxDaysPerMonthError, setMaxDaysPerMonthError] = useState<string | null>(null)
  const [maxDaysError, setMaxDaysError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)

  const canManageLeaveTypes = useMemo(() => {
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

  const loadLeaveTypes = useCallback(async () => {
    if (!profile) return
    if (!targetOrgId) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.getLeaveTypesByOrg(targetOrgId, true)
      if (response.success && response.data) {
        setLeaveTypes(response.data)
      } else {
        setLeaveTypes([])
      }
    } catch (error) {
      console.error('Error loading leave types:', error)
      setLeaveTypes([])
    } finally {
      setLoading(false)
    }
  }, [profile, targetOrgId])

  useEffect(() => {
    void loadLeaveTypes()
  }, [loadLeaveTypes])

  const hasUnsavedChanges = useMemo(() => {
    if (editingType) {
      const currentMonthly =
        typeof formData.max_days_per_month === 'number' ? formData.max_days_per_month : null
      const originalMonthly = editingType.max_days_per_month ?? null
      return (
        formData.name.trim() !== editingType.name.trim() ||
        (typeof formData.max_days_per_year === 'number' ? formData.max_days_per_year : 0) !==
          (editingType.max_days_per_year ?? 0) ||
        currentMonthly !== originalMonthly ||
        formData.carry_forward_allowed !== editingType.carry_forward_allowed ||
        (typeof formData.max_carry_forward_days === 'number'
          ? formData.max_carry_forward_days
          : null) !== (editingType.max_carry_forward_days ?? null) ||
        formData.is_encashable !== (editingType.is_encashable ?? false) ||
        formData.probation_eligible !== (editingType.probation_eligible ?? true) ||
        formData.probation_months_required !== (editingType.probation_months_required ?? 0) ||
        formData.requires_approval !== editingType.requires_approval ||
        formData.is_short_leave !== (editingType.is_short_leave ?? false) ||
        (typeof formData.max_hours_per_leave === 'number'
          ? formData.max_hours_per_leave
          : null) !== (editingType.max_hours_per_leave ?? null) ||
        (typeof formData.max_leaves_per_month === 'number'
          ? formData.max_leaves_per_month
          : null) !== (editingType.max_leaves_per_month ?? null)
      )
    }

    return (
      formData.name.trim() !== '' ||
      formData.max_days_per_year !== '' ||
      (formData.max_days_per_month !== '' && formData.max_days_per_month !== null) ||
      formData.carry_forward_allowed !== false ||
      (formData.max_carry_forward_days !== '' && formData.max_carry_forward_days !== null) ||
      formData.is_encashable !== false ||
      formData.probation_eligible !== true ||
      formData.probation_months_required !== 0 ||
      formData.requires_approval !== true ||
      formData.is_short_leave !== false ||
      (formData.max_hours_per_leave !== '' && formData.max_hours_per_leave !== null) ||
      (formData.max_leaves_per_month !== '' && formData.max_leaves_per_month !== null)
    )
  }, [formData, editingType])

  const resetModal = () => {
    setShowCreateForm(false)
    setEditingType(null)
    setFormData(INITIAL_FORM_STATE)
    setMaxDaysError(null)
    setMaxDaysPerMonthError(null)
    setNameError(null)
  }

  const handleClose = async () => {
    if (!hasUnsavedChanges) {
      resetModal()
      return
    }

    const result = await Swal.fire({
      title: 'Unsaved Changes',
      text: 'You have unsaved changes. What would you like to do?',
      icon: 'warning',
      showDenyButton: true,
      denyButtonText: 'Discard',
      confirmButtonText: 'Save Changes',
      confirmButtonColor: '#0D9488',
      denyButtonColor: '#6b7280',
    })

    if (result.isConfirmed) {
      const formElement = document.getElementById('leave-type-form') as HTMLFormElement | null
      formElement?.requestSubmit()
    } else if (result.isDenied) {
      resetModal()
    }
  }

  const handleEdit = (leaveType: LeaveType) => {
    setEditingType(leaveType)
    setFormData({
      name: leaveType.name,
      max_days_per_year: leaveType.max_days_per_year,
      max_days_per_month: leaveType.max_days_per_month ?? '',
      carry_forward_allowed: leaveType.carry_forward_allowed,
      max_carry_forward_days: leaveType.max_carry_forward_days ?? '',
      is_encashable: leaveType.is_encashable ?? false,
      probation_eligible: leaveType.probation_eligible ?? true,
      probation_months_required: leaveType.probation_months_required ?? 0,
      requires_approval: leaveType.requires_approval,
      is_short_leave: leaveType.is_short_leave ?? false,
      max_hours_per_leave: leaveType.max_hours_per_leave ?? '',
      max_leaves_per_month: leaveType.max_leaves_per_month ?? '',
    })
    setMaxDaysError(null)
    setMaxDaysPerMonthError(null)
    setNameError(null)
    setShowCreateForm(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || !canManageLeaveTypes || !targetOrgId) return

    if (!formData.name.trim()) {
      setNameError('Leave Type Name is required')
      await Swal.fire({ title: 'Validation Error', text: 'Please enter a Leave Type Name', icon: 'error' })
      return
    }

    if (formData.name.length > MAX_NAME_LENGTH) {
      setNameError(`Leave Type Name cannot exceed ${MAX_NAME_LENGTH} characters`)
      await Swal.fire({
        title: 'Validation Error',
        text: `Leave Type Name cannot exceed ${MAX_NAME_LENGTH} characters`,
        icon: 'error',
      })
      return
    }

    if (/\d/.test(formData.name)) {
      setNameError('Leave Type Name cannot contain digits')
      await Swal.fire({
        title: 'Validation Error',
        text: 'Leave Type Name cannot contain digits. Please use only letters and spaces.',
        icon: 'error',
      })
      return
    }

    const maxDays =
      typeof formData.max_days_per_year === 'string'
        ? formData.max_days_per_year === ''
          ? 0
          : parseInt(formData.max_days_per_year, 10)
        : formData.max_days_per_year

    if (!maxDays || maxDays <= 0) {
      setMaxDaysError('Please enter a valid number greater than 0 for Max Days Per Year')
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please enter a valid number greater than 0 for Max Days Per Year',
        icon: 'error',
      })
      return
    }

    if (maxDays > MAX_DAYS_LIMIT) {
      setMaxDaysError(`Max Days Per Year cannot exceed ${MAX_DAYS_LIMIT} days`)
      await Swal.fire({
        title: 'Validation Error',
        text: `Max Days Per Year cannot exceed ${MAX_DAYS_LIMIT} days`,
        icon: 'error',
      })
      return
    }

    const maxMonthly =
      typeof formData.max_days_per_month === 'number' ? formData.max_days_per_month : null
    if (maxMonthly !== null && maxMonthly > 0 && maxDays < maxMonthly * 12) {
      setMaxDaysPerMonthError(
        `Max Days Per Year must be at least ${maxMonthly * 12} (${maxMonthly} × 12 months)`
      )
      await Swal.fire({
        title: 'Validation Error',
        text: `Max Days Per Year must be at least ${maxMonthly * 12} when monthly limit is ${maxMonthly} day(s).`,
        icon: 'error',
      })
      return
    }

    try {
      const policyService = new LeavePolicyService(profile)
      const submitData = {
        name: formData.name.trim(),
        max_days_per_year: maxDays,
        max_days_per_month: maxMonthly,
        carry_forward_allowed: formData.carry_forward_allowed,
        max_carry_forward_days:
          typeof formData.max_carry_forward_days === 'number'
            ? formData.max_carry_forward_days
            : null,
        is_encashable: formData.is_encashable,
        probation_eligible: formData.probation_eligible,
        probation_months_required: formData.probation_months_required,
        requires_approval: formData.requires_approval,
        is_short_leave: formData.is_short_leave,
        max_hours_per_leave:
          typeof formData.max_hours_per_leave === 'number' ? formData.max_hours_per_leave : null,
        max_leaves_per_month:
          typeof formData.max_leaves_per_month === 'number' ? formData.max_leaves_per_month : null,
      }

      const response = editingType
        ? await policyService.updateLeaveType(editingType.id, submitData)
        : await policyService.createLeaveType(targetOrgId, submitData)

      if (response.success) {
        await Swal.fire({ title: 'Success', text: response.message, icon: 'success' })
        resetModal()
        await loadLeaveTypes()
      } else {
        await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
      }
    } catch (error) {
      console.error('Error saving leave type:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to save leave type',
        icon: 'error',
      })
    }
  }

  const handleDeactivate = async (leaveTypeId: string) => {
    if (!profile || !canManageLeaveTypes) return
    const result = await Swal.fire({
      title: 'Deactivate Leave Type?',
      text: 'This will prevent new leave requests from using this leave type. Existing requests will not be affected.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, deactivate',
      cancelButtonText: 'Cancel',
    })
    if (!result.isConfirmed) return

    try {
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.deactivateLeaveType(leaveTypeId)
      if (response.success) {
        await Swal.fire({ title: 'Deactivated', text: response.message, icon: 'success' })
        await loadLeaveTypes()
      } else {
        await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
      }
    } catch {
      await Swal.fire({ title: 'Error', text: 'Failed to deactivate leave type', icon: 'error' })
    }
  }

  const handleActivate = async (leaveTypeId: string) => {
    if (!profile || !canManageLeaveTypes) return
    try {
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.updateLeaveType(leaveTypeId, { is_active: true })
      if (response.success) {
        await Swal.fire({
          title: 'Activated',
          text: 'Leave type activated successfully',
          icon: 'success',
        })
        await loadLeaveTypes()
      } else {
        await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
      }
    } catch {
      await Swal.fire({ title: 'Error', text: 'Failed to activate leave type', icon: 'error' })
    }
  }

  const handleDelete = async (leaveTypeId: string, leaveTypeName: string) => {
    if (!profile || !canManageLeaveTypes) return
    const result = await Swal.fire({
      title: 'Delete Leave Type?',
      html: `<p>Are you sure you want to remove <strong>"${leaveTypeName}"</strong>?</p><p class="mt-2 text-sm text-rose-700">If historical leave requests exist, this type will be deactivated safely.</p>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete',
      cancelButtonText: 'Cancel',
    })
    if (!result.isConfirmed) return

    try {
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.deleteLeaveType(leaveTypeId)
      if (response.success) {
        await Swal.fire({ title: 'Removed', text: response.message, icon: 'success' })
        await loadLeaveTypes()
      } else {
        await Swal.fire({ title: 'Error', text: response.message, icon: 'error' })
      }
    } catch {
      await Swal.fire({ title: 'Error', text: 'Failed to remove leave type', icon: 'error' })
    }
  }

  const searchedTypes = useMemo(() => {
    if (!searchTerm.trim()) return leaveTypes
    const q = searchTerm.toLowerCase().trim()
    return leaveTypes.filter((t) => t.name.toLowerCase().includes(q))
  }, [leaveTypes, searchTerm])

  const filteredTypes = useMemo(() => {
    if (statusFilter === 'active') return searchedTypes.filter((t) => t.is_active)
    if (statusFilter === 'inactive') return searchedTypes.filter((t) => !t.is_active)
    return searchedTypes
  }, [searchedTypes, statusFilter])

  const activeCount = useMemo(() => searchedTypes.filter((t) => t.is_active).length, [searchedTypes])
  const inactiveCount = useMemo(
    () => searchedTypes.filter((t) => !t.is_active).length,
    [searchedTypes]
  )
  const shortLeaveCount = useMemo(
    () => searchedTypes.filter((t) => Boolean(t.is_short_leave)).length,
    [searchedTypes]
  )

  const statItems = useMemo<StatCardRowItem[]>(
    () => [
      {
        key: 'all',
        title: 'Total Types',
        value: searchedTypes.length,
        icon: 'fas fa-tags',
        variant: 'primary',
        isActive: statusFilter === 'all',
        onClick: () => setStatusFilter('all'),
      },
      {
        key: 'active',
        title: 'Active',
        value: activeCount,
        icon: 'fas fa-check-circle',
        variant: 'success',
        isActive: statusFilter === 'active',
        onClick: () => setStatusFilter(statusFilter === 'active' ? 'all' : 'active'),
      },
      {
        key: 'inactive',
        title: 'Inactive',
        value: inactiveCount,
        icon: 'fas fa-pause-circle',
        variant: 'warning',
        isActive: statusFilter === 'inactive',
        onClick: () => setStatusFilter(statusFilter === 'inactive' ? 'all' : 'inactive'),
      },
      {
        key: 'short-leave',
        title: 'Short Leave Policies',
        value: shortLeaveCount,
        icon: 'fas fa-clock',
        variant: 'info',
      },
    ],
    [searchedTypes.length, activeCount, inactiveCount, shortLeaveCount, statusFilter]
  )

  const columns = useMemo<DataTableColumn<LeaveType>[]>(
    () => [
      {
        key: 'name',
        header: 'Leave Type',
        widthClassName: 'w-[24%]',
        isTitle: true,
        render: (_, row) => (
          <div className="flex flex-col items-start gap-1">
            <LeaveTypeChip name={row.name} isShortLeave={row.is_short_leave} size="md" />
            {row.is_short_leave && (
              <span className="text-[11px] text-sky-700 font-medium">Hour-based Short Leave</span>
            )}
          </div>
        ),
      },
      {
        key: 'quota',
        header: 'Quota & Limits',
        widthClassName: 'w-[20%]',
        inDl: true,
        render: (_, row) =>
          row.is_short_leave ? (
            <div className="text-xs leading-tight tabular-nums">
              <p className="font-semibold text-neutral-900">
                Max {row.max_hours_per_leave ?? '-'}h / leave
              </p>
              <p className="text-neutral-500 mt-0.5">
                {row.max_leaves_per_month ?? '-'} leaves / month
              </p>
            </div>
          ) : (
            <div className="text-xs leading-tight tabular-nums">
              <p className="font-semibold text-neutral-900">{row.max_days_per_year} days / year</p>
              {(row.max_days_per_month ?? 0) > 0 && (
                <p className="text-neutral-500 mt-0.5">Max {row.max_days_per_month} / month</p>
              )}
            </div>
          ),
      },
      {
        key: 'carry_forward',
        header: 'Carry Forward',
        widthClassName: 'w-[15%]',
        inDl: true,
        render: (_, row) =>
          row.carry_forward_allowed ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
              <i className="fas fa-redo-alt text-[9px]" aria-hidden="true" />
              {row.max_carry_forward_days ? `Up to ${row.max_carry_forward_days}d` : 'Unlimited'}
            </span>
          ) : (
            <span className="text-xs text-neutral-500">Not allowed</span>
          ),
      },
      {
        key: 'rules',
        header: 'Policy Rules',
        widthClassName: 'w-[21%]',
        inDl: true,
        render: (_, row) => (
          <div className="flex flex-wrap gap-1">
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                row.is_encashable
                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                  : 'bg-neutral-50 text-neutral-600 border-neutral-200'
              }`}
            >
              {row.is_encashable ? 'Encashable' : 'Non-encashable'}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                row.probation_eligible !== false
                  ? 'bg-purple-50 text-purple-800 border-purple-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {row.probation_eligible !== false
                ? 'Everyone'
                : `After ${row.probation_months_required || 3}m`}
            </span>
            {row.requires_approval && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                Approval Req
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        widthClassName: 'w-[10%]',
        isBadge: true,
        render: (_, row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} />,
      },
    ],
    []
  )

  const renderRowActions = canManageLeaveTypes
    ? (row: LeaveType) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleEdit(row)}
            aria-label={`Edit ${row.name}`}
            title="Edit Leave Type"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium cursor-pointer"
          >
            <i className="fas fa-pen text-[10px]" aria-hidden="true" />
            <span>Edit</span>
          </button>
          {row.is_active ? (
            <button
              type="button"
              onClick={() => void handleDeactivate(row.id)}
              aria-label={`Deactivate ${row.name}`}
              title="Deactivate"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium cursor-pointer"
            >
              <i className="fas fa-power-off text-[10px]" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleActivate(row.id)}
              aria-label={`Activate ${row.name}`}
              title="Activate"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
            >
              <i className="fas fa-check text-[10px]" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleDelete(row.id, row.name)}
            aria-label={`Delete ${row.name}`}
            title="Delete Leave Type"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
          >
            <i className="fas fa-trash-alt text-[10px]" aria-hidden="true" />
          </button>
        </div>
      )
    : undefined

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Leave Types & Policies"
        titleSize="lg"
        subtitle="Configure leave categories, annual/monthly quotas, carry-forward, and short-leave rules"
        icon={<i className="fas fa-sliders-h" aria-hidden="true" />}
        showRefreshBtn={true}
        onRefreshClick={() => void loadLeaveTypes()}
        isRefreshing={loading}
        actions={
          canManageLeaveTypes ? (
            <button
              type="button"
              onClick={() => {
                setEditingType(null)
                setFormData(INITIAL_FORM_STATE)
                setMaxDaysError(null)
                setMaxDaysPerMonthError(null)
                setNameError(null)
                setShowCreateForm(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shadow-xs"
            >
              <i className="fas fa-plus text-[10px]" aria-hidden="true" />
              <span>Create Leave Type</span>
            </button>
          ) : undefined
        }
      >
        <StatCardRow items={statItems} columns={4} loading={loading && leaveTypes.length === 0} />
      </PageBanner>

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search leave type name..."
        statusValue={statusFilter}
        onStatusChange={(val) => setStatusFilter(val as 'all' | 'active' | 'inactive')}
        statusOptions={[
          { value: 'all', label: 'All Statuses' },
          { value: 'active', label: 'Active' },
          { value: 'inactive', label: 'Inactive' },
        ]}
        hasActiveFilters={Boolean(searchTerm.trim() || statusFilter !== 'all')}
        onReset={() => {
          setSearchTerm('')
          setStatusFilter('all')
        }}
      />

      <DataTable<LeaveType>
        title="Configured Leave Types"
        rows={filteredTypes}
        columns={columns}
        rowActions={renderRowActions}
        rowActionsHeader="Actions"
        rowActionsClassName="w-[15%]"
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
        emptyIcon="fa-sliders-h"
        emptyTitle="No leave types found"
        emptyDescription={
          canManageLeaveTypes
            ? 'Create your first leave type policy to get started.'
            : 'No leave types have been configured yet.'
        }
      />

      {showCreateForm && canManageLeaveTypes && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => void handleClose()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-type-modal-title"
        >
          <div
            className="bg-white rounded-xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-xl border border-neutral-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 id="leave-type-modal-title" className="text-xl font-semibold text-neutral-900">
                {editingType ? 'Edit Leave Type' : 'Create Leave Type'}
              </h2>
              <button
                type="button"
                onClick={() => void handleClose()}
                aria-label="Close modal"
                className="text-neutral-500 hover:text-neutral-700 cursor-pointer p-1 rounded-lg"
              >
                <i className="fas fa-times text-lg" aria-hidden="true" />
              </button>
            </div>

            <form id="leave-type-form" onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                  Leave Type Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  maxLength={MAX_NAME_LENGTH}
                  value={formData.name}
                  onChange={(e) => {
                    const value = e.target.value
                    setFormData({ ...formData, name: value })
                    if (value.length > MAX_NAME_LENGTH) {
                      setNameError(`Leave Type Name cannot exceed ${MAX_NAME_LENGTH} characters`)
                    } else if (/\d/.test(value)) {
                      setNameError('Leave Type Name cannot contain digits')
                    } else {
                      setNameError(null)
                    }
                  }}
                  placeholder="e.g., Sick Leave, Casual Leave"
                  className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
                    nameError
                      ? 'border-rose-500 focus:ring-rose-500/30'
                      : 'border-neutral-300 focus:ring-primary/40'
                  }`}
                  required
                />
                {nameError && <p className="mt-1 text-xs text-rose-600">{nameError}</p>}
              </div>

              {/* Short Leave Mode */}
              <div className="flex items-center p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <input
                  type="checkbox"
                  id="is_short_leave"
                  checked={formData.is_short_leave}
                  onChange={(e) => {
                    const isShort = e.target.checked
                    setFormData({
                      ...formData,
                      is_short_leave: isShort,
                      ...(isShort
                        ? {
                            carry_forward_allowed: false,
                            max_carry_forward_days: '',
                            is_encashable: false,
                            requires_approval: true,
                            probation_eligible: false,
                            probation_months_required: 3,
                            max_days_per_year: 0,
                            max_days_per_month: '',
                            max_hours_per_leave: '',
                            max_leaves_per_month: '',
                          }
                        : {
                            max_hours_per_leave: '',
                            max_leaves_per_month: '',
                            max_days_per_year: '',
                            max_days_per_month: '',
                          }),
                    })
                    setMaxDaysError(null)
                    setMaxDaysPerMonthError(null)
                  }}
                  className="w-4 h-4 text-amber-600 border-amber-300 rounded focus:ring-amber-500"
                />
                <label htmlFor="is_short_leave" className="ml-2 text-sm font-medium text-amber-900">
                  Short Leave (Hour-based)
                </label>
              </div>

              {formData.is_short_leave ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                      Max Hours Per Leave <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="0.5"
                      max="12"
                      step="0.5"
                      value={
                        formData.max_hours_per_leave === '' ||
                        formData.max_hours_per_leave === null
                          ? ''
                          : formData.max_hours_per_leave
                      }
                      onChange={(e) => {
                        const raw = e.target.value
                        if (raw === '') {
                          setFormData({ ...formData, max_hours_per_leave: '' })
                          return
                        }
                        const val = parseFloat(raw)
                        if (!Number.isNaN(val) && val <= 12) {
                          setFormData({ ...formData, max_hours_per_leave: val })
                        }
                      }}
                      placeholder="e.g., 2"
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                      Max Leaves Per Month <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={
                        formData.max_leaves_per_month === '' ||
                        formData.max_leaves_per_month === null
                          ? ''
                          : formData.max_leaves_per_month
                      }
                      onChange={(e) => {
                        const raw = e.target.value
                        if (raw === '') {
                          setFormData({
                            ...formData,
                            max_leaves_per_month: '',
                            max_days_per_year: 0,
                          })
                          return
                        }
                        const val = parseInt(raw, 10)
                        if (!Number.isNaN(val) && val <= 30) {
                          setFormData({
                            ...formData,
                            max_leaves_per_month: val,
                            max_days_per_year: val * 12,
                          })
                        }
                      }}
                      placeholder="e.g., 3"
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
                      required
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                      Max Days Per Year <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={MAX_DAYS_LIMIT}
                      value={formData.max_days_per_year}
                      onChange={(e) => {
                        const raw = e.target.value
                        if (raw.length > 3) return
                        const value = raw === '' ? '' : parseInt(raw, 10) || ''
                        setFormData({ ...formData, max_days_per_year: value })
                        if (typeof value === 'number' && value > MAX_DAYS_LIMIT) {
                          setMaxDaysError(`Cannot exceed ${MAX_DAYS_LIMIT} days`)
                        } else if (typeof value === 'number' && value <= 0) {
                          setMaxDaysError('Must be greater than 0')
                        } else {
                          setMaxDaysError(null)
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
                      required
                    />
                    {maxDaysError && <p className="mt-1 text-xs text-rose-600">{maxDaysError}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                      Max Days Per Month <span className="text-xs text-neutral-500">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={
                        formData.max_days_per_month === '' || formData.max_days_per_month === null
                          ? ''
                          : formData.max_days_per_month
                      }
                      onChange={(e) => {
                        const raw = e.target.value
                        if (raw === '') {
                          setFormData({ ...formData, max_days_per_month: '' })
                          setMaxDaysPerMonthError(null)
                          return
                        }
                        const val = parseInt(raw, 10)
                        if (Number.isNaN(val) || val > 31) return
                        setFormData((prev) => {
                          const minYearly = val * 12
                          const currYearly =
                            typeof prev.max_days_per_year === 'number' ? prev.max_days_per_year : 0
                          return {
                            ...prev,
                            max_days_per_month: val,
                            max_days_per_year: currYearly < minYearly ? minYearly : currYearly,
                          }
                        })
                        setMaxDaysPerMonthError(null)
                      }}
                      placeholder="e.g., 1"
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                    {maxDaysPerMonthError && (
                      <p className="mt-1 text-xs text-rose-600">{maxDaysPerMonthError}</p>
                    )}
                  </div>
                </>
              )}

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="carry_forward"
                  checked={formData.carry_forward_allowed}
                  disabled={formData.is_short_leave}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      carry_forward_allowed: e.target.checked,
                      max_carry_forward_days: e.target.checked
                        ? formData.max_carry_forward_days
                        : '',
                    })
                  }
                  className="w-4 h-4 text-primary border-neutral-300 rounded"
                />
                <label htmlFor="carry_forward" className="ml-2 text-sm text-neutral-700">
                  Allow carry forward to next year
                </label>
              </div>

              {formData.carry_forward_allowed && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Max Carry Forward Days <span className="text-xs text-neutral-500">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={
                      formData.max_carry_forward_days === null ? '' : formData.max_carry_forward_days
                    }
                    onChange={(e) => {
                      const raw = e.target.value
                      if (raw === '') {
                        setFormData({ ...formData, max_carry_forward_days: '' })
                      } else {
                        const n = parseInt(raw, 10)
                        if (!Number.isNaN(n) && n >= 0) {
                          setFormData({ ...formData, max_carry_forward_days: n })
                        }
                      }
                    }}
                    placeholder="Leave blank for unlimited"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              )}

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="is_encashable"
                  checked={formData.is_encashable}
                  disabled={formData.is_short_leave}
                  onChange={(e) => setFormData({ ...formData, is_encashable: e.target.checked })}
                  className="w-4 h-4 text-primary border-neutral-300 rounded"
                />
                <label htmlFor="is_encashable" className="ml-2 text-sm text-neutral-700">
                  Encashable (unused leave can be cashed out)
                </label>
              </div>

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="probation_eligible"
                  checked={formData.probation_eligible}
                  disabled={formData.is_short_leave}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      probation_eligible: e.target.checked,
                      probation_months_required: e.target.checked
                        ? 0
                        : formData.probation_months_required || 3,
                    })
                  }
                  className="w-4 h-4 text-primary border-neutral-300 rounded"
                />
                <label htmlFor="probation_eligible" className="ml-2 text-sm text-neutral-700">
                  Available during probation
                </label>
              </div>

              {!formData.probation_eligible && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">
                    Months of Service Required
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    value={formData.probation_months_required}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10)
                      if (!Number.isNaN(val) && val >= 0) {
                        setFormData({ ...formData, probation_months_required: val })
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              )}

              <div className={`flex items-center ${formData.is_short_leave ? 'opacity-50' : ''}`}>
                <input
                  type="checkbox"
                  id="requires_approval"
                  checked={formData.requires_approval}
                  disabled={formData.is_short_leave}
                  onChange={(e) =>
                    setFormData({ ...formData, requires_approval: e.target.checked })
                  }
                  className="w-4 h-4 text-primary border-neutral-300 rounded"
                />
                <label htmlFor="requires_approval" className="ml-2 text-sm text-neutral-700">
                  Requires approval
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => void handleClose()}
                  className="px-4 py-2 text-sm border border-neutral-300 rounded-lg hover:bg-neutral-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    !formData.name.trim() ||
                    Boolean(nameError) ||
                    Boolean(maxDaysError) ||
                    (editingType !== null && !hasUnsavedChanges) ||
                    (formData.is_short_leave
                      ? formData.max_hours_per_leave === '' ||
                        formData.max_hours_per_leave === null ||
                        Number(formData.max_hours_per_leave) <= 0 ||
                        formData.max_leaves_per_month === '' ||
                        formData.max_leaves_per_month === null ||
                        Number(formData.max_leaves_per_month) <= 0
                      : formData.max_days_per_year === '' ||
                        typeof formData.max_days_per_year !== 'number' ||
                        formData.max_days_per_year <= 0)
                  }
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white transition-colors cursor-pointer disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed"
                >
                  {editingType ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
