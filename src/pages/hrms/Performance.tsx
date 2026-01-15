import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { PerformanceService } from '../../services/performanceService'
import { EmployeeService } from '../../services/employeeService'
import type { KPITemplate, EmployeeKPI, Appraisal, KPIAssignmentData, AppraisalFormData, AppraisalStatus } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import Loader from '../../components/Loader'
import Swal from 'sweetalert2'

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
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const templates = await performanceService.getKPITemplates(organizationId)
          setKpiTemplates(templates)

          // Load KPIs based on role
          if (profile.role === 'agent' || profile.role === 'other') {
            const kpis = await performanceService.getEmployeeKPIs(profile.id)
            setEmployeeKpis(kpis)
          } else {
            // For managers/HR/org, load employees and their KPIs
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

          // Load employees for dropdowns (for managers/HR/org)
          if (profile.role !== 'agent' && profile.role !== 'other') {
            const orgEmployees = await employeeService.getEmployeesByOrganization(organizationId)
            setEmployees(orgEmployees)
          }
        }
      } catch (error) {
        console.error('Error loading performance data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile, refreshKey])

  const canManageKPIs = profile && (profile.role === 'organization' || profile.role === 'hr' || profile.role === 'manager' || profile.role === 'administrator')
  const canManageAppraisals = profile && (profile.role === 'organization' || profile.role === 'hr' || profile.role === 'manager' || profile.role === 'administrator')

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
        confirmButtonColor: '#10b981'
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
        confirmButtonColor: '#10b981'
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
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-chart-line text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Performance Management</h1>
          <p className="text-neutral-600 text-lg">Track KPIs and manage appraisals</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-neutral-200">
        <div className="flex space-x-1">
          <button
            onClick={() => setActiveTab('kpis')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${
              activeTab === 'kpis'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <i className="fas fa-chart-bar mr-2"></i>
            KPIs
          </button>
          <button
            onClick={() => setActiveTab('appraisals')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${
              activeTab === 'appraisals'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <i className="fas fa-star mr-2"></i>
            Appraisals
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {activeTab === 'kpis' && (
          <KPIsTab
            kpis={employeeKpis}
            templates={kpiTemplates}
            employees={employees}
            canManage={canManageKPIs || false}
            onCreate={handleCreateKPI}
            onEdit={handleEditKPI}
          />
        )}
        {activeTab === 'appraisals' && (
          <AppraisalsTab
            appraisals={appraisals}
            employees={employees}
            canManage={canManageAppraisals || false}
            onCreate={handleCreateAppraisal}
            onEdit={handleEditAppraisal}
          />
        )}
      </div>

      {/* KPI Modal */}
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

      {/* Appraisal Modal */}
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

function KPIsTab({
  kpis,
  templates,
  employees,
  canManage,
  onCreate,
  onEdit
}: {
  kpis: EmployeeKPI[]
  templates: KPITemplate[]
  employees: CrmUserProfile[]
  canManage: boolean
  onCreate: () => void
  onEdit: (kpi: EmployeeKPI) => void
}) {
  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-neutral-900">My KPIs</h2>
        {canManage && (
          <button
            onClick={onCreate}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Assign KPI
          </button>
        )}
      </div>
      {kpis.length === 0 ? (
        <p className="text-neutral-600">No KPIs assigned</p>
      ) : (
        <div className="space-y-4">
          {kpis.map((kpi) => (
            <div key={kpi.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-neutral-900">{kpi.kpi_template?.name || 'KPI'}</h3>
                    {canManage && (
                      <button
                        onClick={() => onEdit(kpi)}
                        className="text-primary hover:text-primary-dark text-sm"
                        title="Edit KPI"
                      >
                        <i className="fas fa-edit"></i>
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-neutral-600">Period: {kpi.period}</p>
                  {kpi.kpi_template?.description && (
                    <p className="text-xs text-neutral-500 mt-1">{kpi.kpi_template.description}</p>
                  )}
                </div>
                <span className={`px-2 py-1 rounded text-sm ${
                  kpi.status === 'on_track' ? 'bg-success/10 text-success' :
                  kpi.status === 'at_risk' ? 'bg-warning/10 text-warning' :
                  'bg-error/10 text-error'
                }`}>
                  {kpi.status}
                </span>
              </div>
              <div className="mt-2">
                <div className="flex justify-between text-sm mb-1">
                  <span>Progress: {kpi.actual_value || 0} / {kpi.target_value} {kpi.kpi_template?.unit || ''}</span>
                  <span className="font-bold">{kpi.achievement_percentage.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-neutral-200 rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all"
                    style={{ width: `${Math.min(kpi.achievement_percentage, 100)}%` }}
                  ></div>
                </div>
                {kpi.notes && (
                  <p className="text-xs text-neutral-500 mt-2">{kpi.notes}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AppraisalsTab({
  appraisals,
  employees,
  canManage,
  onCreate,
  onEdit
}: {
  appraisals: Appraisal[]
  employees: CrmUserProfile[]
  canManage: boolean
  onCreate: () => void
  onEdit: (appraisal: Appraisal) => void
}) {
  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-neutral-900">Appraisals</h2>
        {canManage && (
          <button
            onClick={onCreate}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Create Appraisal
          </button>
        )}
      </div>
      {appraisals.length === 0 ? (
        <p className="text-neutral-600">No appraisals found</p>
      ) : (
        <div className="space-y-4">
          {appraisals.map((appraisal) => (
            <div key={appraisal.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-neutral-900">{appraisal.appraisal_period}</h3>
                    {canManage && (
                      <button
                        onClick={() => onEdit(appraisal)}
                        className="text-primary hover:text-primary-dark text-sm"
                        title="Edit Appraisal"
                      >
                        <i className="fas fa-edit"></i>
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-neutral-600">
                    {appraisal.user?.name} • {new Date(appraisal.start_date).toLocaleDateString()} - {new Date(appraisal.end_date).toLocaleDateString()}
                  </p>
                  {appraisal.reviewer?.name && (
                    <p className="text-xs text-neutral-500 mt-1">Reviewer: {appraisal.reviewer.name}</p>
                  )}
                  {appraisal.employee_comments && (
                    <p className="text-xs text-neutral-600 mt-2">Employee Comments: {appraisal.employee_comments}</p>
                  )}
                  {appraisal.manager_comments && (
                    <p className="text-xs text-neutral-600 mt-1">Manager Comments: {appraisal.manager_comments}</p>
                  )}
                </div>
                <div className="text-right">
                  {appraisal.overall_rating && (
                    <div className="text-2xl font-bold text-primary mb-1">{appraisal.overall_rating}/5</div>
                  )}
                  <span className={`px-2 py-1 rounded text-sm ${
                    appraisal.status === 'completed' ? 'bg-success/10 text-success' :
                    appraisal.status === 'in_progress' ? 'bg-warning/10 text-warning' :
                    'bg-neutral-200 text-neutral-600'
                  }`}>
                    {appraisal.status}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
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
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-neutral-200">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-neutral-900">
              {isEditMode ? 'Edit KPI' : 'Assign KPI'}
            </h2>
            <button
              onClick={onClose}
              className="text-neutral-500 hover:text-neutral-900"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!isEditMode && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Employee <span className="text-error">*</span>
              </label>
              <select
                value={formData.userId}
                onChange={(e) => setFormData({ ...formData, userId: e.target.value })}
                className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                required
                disabled={isEditMode}
              >
                <option value="">Select Employee</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              KPI Template <span className="text-error">*</span>
            </label>
            <select
              value={formData.kpi_template_id}
              onChange={(e) => setFormData({ ...formData, kpi_template_id: e.target.value })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
              disabled={isEditMode}
            >
              <option value="">Select KPI Template</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} {template.target_value ? `(${template.target_value} ${template.unit || ''})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Period <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={formData.period}
              onChange={(e) => setFormData({ ...formData, period: e.target.value })}
              placeholder="e.g., Q1 2024, January 2024"
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Target Value <span className="text-error">*</span>
            </label>
            <input
              type="number"
              value={formData.target_value}
              onChange={(e) => setFormData({ ...formData, target_value: parseFloat(e.target.value) || 0 })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
              min="0"
              step="0.01"
            />
          </div>

          {canUpdateValue && (
            <>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Actual Value
                </label>
                <input
                  type="number"
                  value={formData.actual_value || ''}
                  onChange={(e) => setFormData({ ...formData, actual_value: e.target.value ? parseFloat(e.target.value) : undefined })}
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  min="0"
                  step="0.01"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Notes
                </label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={3}
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 border border-neutral-300 rounded-lg text-neutral-700 hover:bg-neutral-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
            >
              {isEditMode ? 'Update' : 'Assign'} KPI
            </button>
          </div>
        </form>
      </div>
    </div>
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
      ...(isEditMode ? {} : { userId: formData.userId }),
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
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-neutral-200">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-neutral-900">
              {isEditMode ? 'Edit Appraisal' : 'Create Appraisal'}
            </h2>
            <button
              onClick={onClose}
              className="text-neutral-500 hover:text-neutral-900"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!isEditMode && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Employee <span className="text-error">*</span>
              </label>
              <select
                value={formData.userId}
                onChange={(e) => setFormData({ ...formData, userId: e.target.value })}
                className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                required
              >
                <option value="">Select Employee</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Appraisal Period <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={formData.appraisal_period}
              onChange={(e) => setFormData({ ...formData, appraisal_period: e.target.value })}
              placeholder="e.g., Annual 2024, Q1 2024"
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
              disabled={isEditMode && !canEditDetails}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Start Date <span className="text-error">*</span>
              </label>
              <input
                type="date"
                value={formData.start_date}
                onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                required
                disabled={isEditMode && !canEditDetails}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                End Date <span className="text-error">*</span>
              </label>
              <input
                type="date"
                value={formData.end_date}
                onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                required
                disabled={isEditMode && !canEditDetails}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Reviewer <span className="text-error">*</span>
            </label>
            <select
              value={formData.reviewer_id}
              onChange={(e) => setFormData({ ...formData, reviewer_id: e.target.value })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
              disabled={isEditMode && !canEditDetails}
            >
              <option value="">Select Reviewer</option>
              {employees.filter(emp => emp.role === 'manager' || emp.role === 'hr' || emp.role === 'organization').map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.email})
                </option>
              ))}
            </select>
          </div>

          {isEditMode && canEditDetails && (
            <>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as AppraisalStatus })}
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="draft">Draft</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Overall Rating (1-5)
                </label>
                <input
                  type="number"
                  value={formData.overall_rating || ''}
                  onChange={(e) => setFormData({ ...formData, overall_rating: e.target.value ? parseFloat(e.target.value) : undefined })}
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  min="1"
                  max="5"
                  step="0.1"
                />
              </div>
            </>
          )}

          {isEditMode && (
            <>
              {isEmployee && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Employee Comments
                  </label>
                  <textarea
                    value={formData.employee_comments}
                    onChange={(e) => setFormData({ ...formData, employee_comments: e.target.value })}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    rows={3}
                  />
                </div>
              )}

              {canEditDetails && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Manager Comments
                  </label>
                  <textarea
                    value={formData.manager_comments}
                    onChange={(e) => setFormData({ ...formData, manager_comments: e.target.value })}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    rows={3}
                  />
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 border border-neutral-300 rounded-lg text-neutral-700 hover:bg-neutral-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
            >
              {isEditMode ? 'Update' : 'Create'} Appraisal
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
