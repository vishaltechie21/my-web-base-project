import { useState, useEffect } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { PerformanceService } from '@hrms/performance/api/performanceService'
import { EmployeeService } from '@shared/api/employeeService'
import type { KPITemplate, EmployeeKPI, Appraisal, KPIAssignmentData, AppraisalFormData, AppraisalStatus } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import Loader from '@shared/components/Loader'
import Swal from 'sweetalert2'
import { PageHeader } from '@shared/components/ui/PageHeader'
import {
  Button,
  DataTable,
  FormField,
  Input,
  Modal,
  RowActions,
  ScrollableTabs,
  Select,
  StatusBadge,
  Textarea,
  type DataTableColumn,
} from '@shared/components/ui'

const TABS = [
  { key: 'kpis' as const, label: 'KPIs', icon: 'fas fa-chart-bar' },
  { key: 'appraisals' as const, label: 'Appraisals', icon: 'fas fa-star' },
]

const KPI_STATUS = {
  on_track: { tone: 'success', label: 'On track' },
  at_risk: { tone: 'warning', label: 'At risk' },
  below_target: { tone: 'error', label: 'Below target' },
}

const APPRAISAL_STATUS: Record<string, { tone: string; label: string }> = {
  draft: { tone: 'neutral', label: 'Draft' },
  in_progress: { tone: 'warning', label: 'In progress' },
  completed: { tone: 'success', label: 'Completed' },
  cancelled: { tone: 'error', label: 'Cancelled' },
}

const formatDate = (value: string) => new Date(value).toLocaleDateString()

const KPI_COLUMNS: DataTableColumn<EmployeeKPI>[] = [
  {
    key: 'kpi_template',
    header: 'KPI',
    isTitle: true,
    cell: (kpi) => (
      <div className="min-w-0">
        <p className="font-semibold text-neutral-900">{kpi.kpi_template?.name || 'KPI'}</p>
        {kpi.kpi_template?.description && (
          <p className="text-[11px] text-neutral-500">{kpi.kpi_template.description}</p>
        )}
      </div>
    ),
  },
  { key: 'period', header: 'Period', phone: true, cell: (kpi) => kpi.period || '—' },
  {
    key: 'actual_value',
    header: 'Actual / Target',
    phone: true,
    cell: (kpi) => (
      <span className="tabular-nums">
        {kpi.actual_value || 0} / {kpi.target_value} {kpi.kpi_template?.unit || ''}
      </span>
    ),
  },
  {
    key: 'achievement_percentage',
    header: 'Achieved',
    phone: true,
    cell: (kpi) => (
      <div className="flex items-center gap-2">
        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-neutral-100">
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${Math.min(kpi.achievement_percentage, 100)}%` }}
          />
        </div>
        <span className="whitespace-nowrap font-semibold tabular-nums">{kpi.achievement_percentage.toFixed(1)}%</span>
      </div>
    ),
  },
  { key: 'notes', header: 'Notes', cell: (kpi) => kpi.notes || '—' },
  {
    key: 'status',
    header: 'Status',
    isBadge: true,
    cell: (kpi) => <StatusBadge {...(KPI_STATUS[kpi.status] ?? { tone: 'neutral', label: kpi.status })} />,
  },
]

const APPRAISAL_COLUMNS: DataTableColumn<Appraisal>[] = [
  {
    key: 'appraisal_period',
    header: 'Period',
    isTitle: true,
    cell: (appraisal) => (
      <div className="min-w-0">
        <p className="font-semibold text-neutral-900">{appraisal.appraisal_period}</p>
        <p className="text-[11px] text-neutral-500">
          {formatDate(appraisal.start_date)} – {formatDate(appraisal.end_date)}
        </p>
      </div>
    ),
  },
  { key: 'user', header: 'Employee', phone: true, cell: (appraisal) => appraisal.user?.name || '—' },
  { key: 'reviewer', header: 'Reviewer', phone: true, cell: (appraisal) => appraisal.reviewer?.name || '—' },
  {
    key: 'overall_rating',
    header: 'Rating',
    phone: true,
    cell: (appraisal) => (appraisal.overall_rating ? <strong>{appraisal.overall_rating}/5</strong> : '—'),
  },
  {
    key: 'manager_comments',
    header: 'Comments',
    cell: ({ employee_comments, manager_comments }) =>
      employee_comments || manager_comments ? (
        <div className="space-y-0.5 text-[11px]">
          {employee_comments && <p>Employee: {employee_comments}</p>}
          {manager_comments && <p>Manager: {manager_comments}</p>}
        </div>
      ) : (
        '—'
      ),
  },
  {
    key: 'status',
    header: 'Status',
    isBadge: true,
    cell: (appraisal) => (
      <StatusBadge {...(APPRAISAL_STATUS[appraisal.status] ?? { tone: 'neutral', label: appraisal.status })} />
    ),
  },
]

export default function Performance() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'kpis' | 'appraisals'>('kpis')
  const [kpiTemplates, setKpiTemplates] = useState<KPITemplate[]>([])
  const [employeeKpis, setEmployeeKpis] = useState<EmployeeKPI[]>([])
  const [appraisals, setAppraisals] = useState<Appraisal[]>([])
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [refreshKey, setRefreshKey] = useState(0)

  // KPI Modal States
  const [showKPIModal, setShowKPIModal] = useState(false)
  const [selectedKPI, setSelectedKPI] = useState<EmployeeKPI | null>(null)
  const [selectedEmployeeForKPI, setSelectedEmployeeForKPI] = useState<string | null>(null)

  // Appraisal Modal States
  const [showAppraisalModal, setShowAppraisalModal] = useState(false)
  const [selectedAppraisal, setSelectedAppraisal] = useState<Appraisal | null>(null)

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const performanceService = new PerformanceService(profile)
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.role === 'administrator'
          ? localStorage.getItem('hrms_selected_organization_id')
          : (profile.organization_id || profile.id)

        if (organizationId) {
          const templates = await performanceService.getKPITemplates(organizationId)
          setKpiTemplates(templates)

          // Load KPIs based on role
          if (profile.role === 'agent' || profile.role === 'other') {
            const kpis = await performanceService.getEmployeeKPIs(profile.id)
            setEmployeeKpis(kpis)
          } else {
            // For managers/HR/org/admin, load employees and their KPIs
            const orgEmployees = await employeeService.getEmployeesByOrganization(organizationId)
            setEmployees(orgEmployees)

            // Load KPIs for current user if they have any
            const myKpis = await performanceService.getEmployeeKPIs(profile.id)
            setEmployeeKpis(myKpis)
          }

          const appraisalsData = await performanceService.getAppraisals({
            organizationId,
            userId: (profile.role === 'agent' || profile.role === 'other') ? profile.id : undefined
          })
          setAppraisals(appraisalsData)
        }
      } catch (error) {
        console.error('Error loading performance data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, refreshKey])

  const canManage = Boolean(profile && ['organization', 'hr', 'manager', 'administrator'].includes(profile.role))

  const handleCreateKPI = () => {
    setSelectedKPI(null)
    setSelectedEmployeeForKPI(null)
    setShowKPIModal(true)
  }

  const handleEditKPI = (kpi: EmployeeKPI) => {
    setSelectedKPI(kpi)
    setSelectedEmployeeForKPI(kpi.user_id)
    setShowKPIModal(true)
  }

  const handleSaveKPI = async (data: KPIAssignmentData & { userId: string; actualValue?: number; notes?: string }) => {
    if (!profile) return

    try {
      const performanceService = new PerformanceService(profile)

      if (selectedKPI) {
        // Update existing KPI
        if (data.actualValue !== undefined) {
          await performanceService.updateKPIValue(selectedKPI.id, data.actualValue, data.notes)
        }
      } else {
        // Create new KPI assignment
        await performanceService.assignKPI(data.userId, {
          kpi_template_id: data.kpi_template_id,
          period: data.period,
          target_value: data.target_value
        })
      }

      setShowKPIModal(false)
      setSelectedKPI(null)
      setSelectedEmployeeForKPI(null)
      setRefreshKey(prev => prev + 1)
      await Swal.fire({
        title: 'Success!',
        text: selectedKPI ? 'KPI updated successfully' : 'KPI assigned successfully',
        icon: 'success',
        confirmButtonText: 'OK',
        confirmButtonColor: 'var(--color-primary)'
      })
    } catch (error) {
      console.error('Error saving KPI:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to save KPI',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleCreateAppraisal = () => {
    setSelectedAppraisal(null)
    setShowAppraisalModal(true)
  }

  const handleEditAppraisal = (appraisal: Appraisal) => {
    setSelectedAppraisal(appraisal)
    setShowAppraisalModal(true)
  }

  const handleSaveAppraisal = async (data: AppraisalFormData & { userId?: string; status?: AppraisalStatus; overall_rating?: number; employee_comments?: string; manager_comments?: string }) => {
    if (!profile) return

    try {
      const performanceService = new PerformanceService(profile)

      if (selectedAppraisal) {
        // Update existing appraisal
        await performanceService.updateAppraisal(selectedAppraisal.id, {
          status: data.status,
          overall_rating: data.overall_rating,
          employee_comments: data.employee_comments,
          manager_comments: data.manager_comments,
          reviewer_id: data.reviewer_id,
          appraisal_period: data.appraisal_period,
          start_date: data.start_date,
          end_date: data.end_date
        })
      } else {
        // Create new appraisal
        if (!data.userId) {
          throw new Error('User ID is required to create an appraisal')
        }
        await performanceService.createAppraisal(data.userId, {
          appraisal_period: data.appraisal_period,
          start_date: data.start_date,
          end_date: data.end_date,
          reviewer_id: data.reviewer_id
        })
      }

      setShowAppraisalModal(false)
      setSelectedAppraisal(null)
      setRefreshKey(prev => prev + 1)
      await Swal.fire({
        title: 'Success!',
        text: selectedAppraisal ? 'Appraisal updated successfully' : 'Appraisal created successfully',
        icon: 'success',
        confirmButtonText: 'OK',
        confirmButtonColor: 'var(--color-primary)'
      })
    } catch (error) {
      console.error('Error saving appraisal:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to save appraisal',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  if (loading) {
    return <Loader />
  }

  return (
    <div className="space-y-3 mx-auto w-full max-w-7xl">
      {/* Page Header */}
      <PageHeader
        title="Performance Management"
        subtitle="Track KPIs and manage appraisals"
        icon="fas fa-chart-line"
      />

      <ScrollableTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} sticky={false} />

      {activeTab === 'kpis' ? (
        <DataTable<EmployeeKPI>
          key="kpis"
          title="My KPIs"
          data={employeeKpis}
          columns={KPI_COLUMNS}
          searchPlaceholder="Search KPIs..."
          searchKeys={['kpi_template', 'period', 'notes']}
          emptyTitle="No KPIs assigned"
          emptyIcon="fa-chart-bar"
          headerActions={
            canManage ? (
              <Button size="sm" icon="fas fa-plus" onClick={handleCreateKPI}>
                Assign KPI
              </Button>
            ) : undefined
          }
          rowActions={
            canManage
              ? (kpi) => <RowActions label={kpi.kpi_template?.name || 'KPI'} onEdit={() => handleEditKPI(kpi)} />
              : undefined
          }
        />
      ) : (
        <DataTable<Appraisal>
          key="appraisals"
          title="Appraisals"
          data={appraisals}
          columns={APPRAISAL_COLUMNS}
          searchPlaceholder="Search appraisals..."
          searchKeys={['appraisal_period', 'user', 'reviewer']}
          emptyTitle="No appraisals found"
          emptyIcon="fa-star"
          headerActions={
            canManage ? (
              <Button size="sm" icon="fas fa-plus" onClick={handleCreateAppraisal}>
                Create Appraisal
              </Button>
            ) : undefined
          }
          rowActions={
            canManage
              ? (appraisal) => (
                  <RowActions label={appraisal.appraisal_period} onEdit={() => handleEditAppraisal(appraisal)} />
                )
              : undefined
          }
        />
      )}

      
      {showKPIModal && (
        <KPIModal
          kpi={selectedKPI}
          templates={kpiTemplates}
          employees={employees}
          selectedEmployee={selectedEmployeeForKPI}
          profile={profile}
          onClose={() => {
            setShowKPIModal(false)
            setSelectedKPI(null)
            setSelectedEmployeeForKPI(null)
          }}
          onSave={handleSaveKPI}
        />
      )}

      
      {showAppraisalModal && (
        <AppraisalModal
          appraisal={selectedAppraisal}
          employees={employees}
          profile={profile}
          onClose={() => {
            setShowAppraisalModal(false)
            setSelectedAppraisal(null)
          }}
          onSave={handleSaveAppraisal}
        />
      )}
    </div>
  )
}

function KPIModal({
  kpi,
  templates,
  employees,
  selectedEmployee,
  profile,
  onClose,
  onSave
}: {
  kpi: EmployeeKPI | null
  templates: KPITemplate[]
  employees: CrmUserProfile[]
  selectedEmployee: string | null
  profile: CrmUserProfile | null | undefined
  onClose: () => void
  onSave: (data: KPIAssignmentData & { userId: string; actualValue?: number; notes?: string }) => Promise<void>
}) {
  const [formData, setFormData] = useState({
    userId: selectedEmployee || '',
    kpi_template_id: kpi?.kpi_template_id || '',
    period: kpi?.period || '',
    target_value: kpi?.target_value || 0,
    actual_value: kpi?.actual_value || undefined,
    notes: kpi?.notes || ''
  })

  const isEditMode = !!kpi
  const canUpdateValue = isEditMode && (profile?.role === 'organization' || profile?.role === 'hr' || profile?.role === 'manager' || profile?.role === 'administrator')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.userId || !formData.kpi_template_id || !formData.period || formData.target_value <= 0) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please fill in all required fields',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    await onSave({
      userId: formData.userId,
      kpi_template_id: formData.kpi_template_id,
      period: formData.period,
      target_value: formData.target_value,
      actualValue: formData.actual_value,
      notes: formData.notes || undefined
    })
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEditMode ? 'Edit KPI' : 'Assign KPI'}
      size="lg"
      closeOnBackdrop={false}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {!isEditMode && (
          <FormField label="Employee" required>
            <Select
              value={formData.userId}
              onChange={(e) => setFormData({ ...formData, userId: e.target.value })}
              required
              disabled={isEditMode}
            >
              <option value="">Select Employee</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.email})
                </option>
              ))}
            </Select>
          </FormField>
        )}

        <FormField label="KPI Template" required>
          <Select
            value={formData.kpi_template_id}
            onChange={(e) => setFormData({ ...formData, kpi_template_id: e.target.value })}
            required
            disabled={isEditMode}
          >
            <option value="">Select KPI Template</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name} {template.target_value ? `(${template.target_value} ${template.unit || ''})` : ''}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Period" required>
          <Input
            value={formData.period}
            onChange={(e) => setFormData({ ...formData, period: e.target.value })}
            placeholder="e.g., Q1 2024, January 2024"
            required
          />
        </FormField>

        <FormField label="Target Value" required>
          <Input
            type="number"
            value={formData.target_value}
            onChange={(e) => setFormData({ ...formData, target_value: parseFloat(e.target.value) || 0 })}
            required
            min="0"
            step="0.01"
          />
        </FormField>

        {canUpdateValue && (
          <>
            <FormField label="Actual Value">
              <Input
                type="number"
                value={formData.actual_value || ''}
                onChange={(e) => setFormData({ ...formData, actual_value: e.target.value ? parseFloat(e.target.value) : undefined })}
                min="0"
                step="0.01"
              />
            </FormField>

            <FormField label="Notes">
              <Textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={3}
              />
            </FormField>
          </>
        )}

        <div className="flex justify-end gap-3 pt-2 border-t border-neutral-200">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" type="submit">
            {isEditMode ? 'Update' : 'Assign'} KPI
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function AppraisalModal({
  appraisal,
  employees,
  profile,
  onClose,
  onSave
}: {
  appraisal: Appraisal | null
  employees: CrmUserProfile[]
  profile: CrmUserProfile | null | undefined
  onSave: (data: AppraisalFormData & { userId?: string; status?: AppraisalStatus; overall_rating?: number; employee_comments?: string; manager_comments?: string }) => Promise<void>
  onClose: () => void
}) {
  const isEditMode = !!appraisal
  const canEditDetails = profile && (profile.role === 'organization' || profile.role === 'hr' || profile.role === 'manager' || profile.role === 'administrator')
  const isEmployee = profile && (profile.role === 'agent' || profile.role === 'other')

  const [formData, setFormData] = useState({
    userId: appraisal?.user_id || '',
    appraisal_period: appraisal?.appraisal_period || '',
    start_date: appraisal?.start_date ? appraisal.start_date.split('T')[0] : '',
    end_date: appraisal?.end_date ? appraisal.end_date.split('T')[0] : '',
    reviewer_id: appraisal?.reviewer_id || profile?.id || '',
    status: appraisal?.status || 'draft',
    overall_rating: appraisal?.overall_rating || undefined,
    employee_comments: appraisal?.employee_comments || '',
    manager_comments: appraisal?.manager_comments || ''
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isEditMode && (!formData.userId || !formData.appraisal_period || !formData.start_date || !formData.end_date || !formData.reviewer_id)) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please fill in all required fields',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    if (new Date(formData.start_date) >= new Date(formData.end_date)) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'End date must be after start date',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    await onSave({
      ...(isEditMode ? { id: appraisal?.id || '' } : { userId: formData.userId }),
      appraisal_period: formData.appraisal_period,
      start_date: formData.start_date,
      end_date: formData.end_date,
      reviewer_id: formData.reviewer_id,
      status: formData.status,
      overall_rating: formData.overall_rating,
      employee_comments: formData.employee_comments || undefined,
      manager_comments: formData.manager_comments || undefined
    })
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEditMode ? 'Edit Appraisal' : 'Create Appraisal'}
      size="lg"
      closeOnBackdrop={false}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {!isEditMode && (
          <FormField label="Employee" required>
            <Select
              value={formData.userId}
              onChange={(e) => setFormData({ ...formData, userId: e.target.value })}
              required
            >
              <option value="">Select Employee</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.email})
                </option>
              ))}
            </Select>
          </FormField>
        )}

        <FormField label="Appraisal Period" required>
          <Input
            value={formData.appraisal_period}
            onChange={(e) => setFormData({ ...formData, appraisal_period: e.target.value })}
            placeholder="e.g., Annual 2024, Q1 2024"
            required
            disabled={isEditMode && !canEditDetails}
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Start Date" required>
            <Input
              type="date"
              value={formData.start_date}
              onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
              required
              disabled={isEditMode && !canEditDetails}
            />
          </FormField>

          <FormField label="End Date" required>
            <Input
              type="date"
              value={formData.end_date}
              onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
              required
              disabled={isEditMode && !canEditDetails}
            />
          </FormField>
        </div>

        <FormField label="Reviewer" required>
          <Select
            value={formData.reviewer_id}
            onChange={(e) => setFormData({ ...formData, reviewer_id: e.target.value })}
            required
            disabled={isEditMode && !canEditDetails}
          >
            <option value="">Select Reviewer</option>
            {employees.filter(emp => emp.role === 'manager' || emp.role === 'hr' || emp.role === 'organization').map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.email})
              </option>
            ))}
          </Select>
        </FormField>

        {isEditMode && canEditDetails && (
          <>
            <FormField label="Status">
              <Select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as AppraisalStatus })}
              >
                <option value="draft">Draft</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </FormField>

            <FormField label="Overall Rating (1-5)">
              <Input
                type="number"
                value={formData.overall_rating || ''}
                onChange={(e) => setFormData({ ...formData, overall_rating: e.target.value ? parseFloat(e.target.value) : undefined })}
                min="1"
                max="5"
                step="0.1"
              />
            </FormField>
          </>
        )}

        {isEditMode && (
          <>
            {isEmployee && (
              <FormField label="Employee Comments">
                <Textarea
                  value={formData.employee_comments}
                  onChange={(e) => setFormData({ ...formData, employee_comments: e.target.value })}
                  rows={3}
                />
              </FormField>
            )}

            {canEditDetails && (
              <FormField label="Manager Comments">
                <Textarea
                  value={formData.manager_comments}
                  onChange={(e) => setFormData({ ...formData, manager_comments: e.target.value })}
                  rows={3}
                />
              </FormField>
            )}
          </>
        )}

        <div className="flex justify-end gap-3 pt-2 border-t border-neutral-200">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" type="submit">
            {isEditMode ? 'Update' : 'Create'} Appraisal
          </Button>
        </div>
      </form>
    </Modal>
  )
}
