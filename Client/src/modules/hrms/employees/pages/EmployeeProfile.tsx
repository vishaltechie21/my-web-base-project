import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { usePermissions } from '@core/auth/permissions-context'
import { EmployeeService } from '@shared/api/employeeService'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import { PerformanceService } from '@hrms/performance/api/performanceService'
import { DocumentService } from '@shared/api/documentService'
import { supabase } from '@core/supabase/client'
import { ShiftService } from '@hrms/attendance/api/shiftService'
import { WorkingDayPlanService } from '@hrms/attendance/api/workingDayPlanService'
import {
  FEATURE_DESCRIPTIONS,
  clearOrganizationFeaturesCache,
  HRMS_FEATURES
} from '@shared/utils/features'
import Swal from 'sweetalert2'
import type {
  EmployeeProfile as EmployeeProfileType,
  AttendanceRecord,
  LeaveRequest,
  EmployeeKPI,
  Appraisal,
  HRMSDocument,
  EmployeeFormData,
  WorkingShift,
  WorkingDayPlan
} from '@hrms/types'
import type { CrmUserProfile, CRMFeature } from '@shared/types/user'
import EmployeeProfileHeader from './EmployeeProfileHeader'
import EmployeeProfileOverview from './EmployeeProfileOverview'
import EmployeeTimelineView from './EmployeeTimelineView'
import EmployeePayrollView from '@hrms/payroll/pages/EmployeePayrollView'
import Loader from '@shared/components/Loader'
import EditEmployeeModal from './EditEmployeeModal'
import TransferAgentsModal from '@shared/components/TransferAgentsModal'
import { createEmployeeTimelineEvent } from '@shared/utils/employeeTimelineUtils'

type TabKey = 'overview' | 'timeline' | 'payroll'

export default function EmployeeProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const [activeTab, setActiveTab] = useState<TabKey>('overview')
  const [loading, setLoading] = useState(true)
  const [employee, setEmployee] = useState<CrmUserProfile | null>(null)
  const [employeeData, setEmployeeData] = useState<EmployeeProfileType | null>(null)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [kpis, setKpis] = useState<EmployeeKPI[]>([])
  const [appraisals, setAppraisals] = useState<Appraisal[]>([])
  const [documents, setDocuments] = useState<HRMSDocument[]>([])
  const [shifts, setShifts] = useState<WorkingShift[]>([])
  const [reportingManager, setReportingManager] = useState<CrmUserProfile | null>(null)
  const [hrManager, setHrManager] = useState<CrmUserProfile | null>(null)
  const [availableManagers, setAvailableManagers] = useState<CrmUserProfile[]>([])
  const [workingDayPlans, setWorkingDayPlans] = useState<WorkingDayPlan[]>([])
  const [showFeatureModal, setShowFeatureModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showTransferModal, setShowTransferModal] = useState(false)

  useEffect(() => {
    if (!id || !profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const employeeService = new EmployeeService(profile)
        const attendanceService = new AttendanceService(profile)
        const leaveService = new LeaveService(profile)
        const performanceService = new PerformanceService(profile)
        const documentService = new DocumentService(profile)
        const orgId = profile.organization_id || profile.id

        const emp = await employeeService.getEmployeeById(id)
        if (emp) {
          setEmployee(emp)
          try {
            const empData = await employeeService.getEmployeeProfile(id)
            setEmployeeData(empData)
          } catch (error) {
            console.error('Error loading employee profile data:', error)
          }
        } else {
          setLoading(false)
          return
        }

        try {
          const today = new Date()
          const startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
          setAttendanceRecords(await attendanceService.getAttendanceRecords(id, startDate, today))
        } catch (error) {
          console.error('Error loading attendance:', error)
        }

        try {
          setLeaveRequests(await leaveService.getLeaveRequests({ userId: id }))
        } catch (error) {
          console.error('Error loading leaves:', error)
        }

        try {
          setKpis(await performanceService.getEmployeeKPIs(id))
        } catch (error) {
          console.error('Error loading KPIs:', error)
        }

        try {
          setAppraisals(await performanceService.getAppraisals({ userId: id }))
        } catch (error) {
          console.error('Error loading appraisals:', error)
        }

        try {
          setDocuments(await documentService.getDocuments(id))
        } catch (error) {
          console.error('Error loading documents:', error)
        }

        try {
          const shiftService = new ShiftService(profile)
          setShifts(await shiftService.getShifts(orgId))
        } catch (error) {
          console.error('Error loading shifts:', error)
        }

        try {
          const hierarchy = await employeeService.getEmployeeHierarchy(id)
          setReportingManager(hierarchy.reportingManager)
          setHrManager(hierarchy.hrManager)
        } catch (error) {
          console.error('Error loading employee hierarchy:', error)
        }

        const canManageManagers =
          profile?.role === 'administrator' || profile?.role === 'organization'
        if (canManageManagers) {
          try {
            const managers = await employeeService.getEmployeesByOrganization(orgId, {
              roles: ['manager', 'hr', 'organization', 'administrator']
            })
            setAvailableManagers(managers)
          } catch (error) {
            console.error('Error loading available managers:', error)
          }
        }

        try {
          const planService = new WorkingDayPlanService(profile)
          setWorkingDayPlans(await planService.getPlans(orgId))
        } catch (error) {
          console.error('Error loading working day plans:', error)
        }
      } catch (error) {
        console.error('Error loading employee profile:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [id, profile])

  if (loading) {
    return <Loader />
  }

  /* ----------------------------- Handlers ----------------------------- */

  const handleUpdateEmployeeProfile = async (formData: EmployeeFormData) => {
    if (!profile || !employee) return

    try {
      const employeeService = new EmployeeService(profile)

      if (formData.reporting_manager_id !== undefined) {
        formData.parent_id =
          formData.reporting_manager_id ||
          employee.organization_id ||
          profile.organization_id ||
          profile.id
      }

      await employeeService.updateEmployeeProfile(employee.id, formData)

      await createEmployeeTimelineEvent(profile, {
        employee_id: employee.id,
        event_type: 'profile_updated',
        title: 'Profile Updated',
        description:
          profile.id === employee.id
            ? 'Employee updated their own profile'
            : `Profile was updated by ${profile.name}`,
        event_date: new Date().toISOString(),
        metadata: { updated_by: profile.name, updated_by_id: profile.id }
      })

      const documentService = new DocumentService(profile)

      if (formData.documents && formData.documents.length > 0) {
        Swal.fire({
          title: 'Uploading Documents...',
          text: 'Please wait while documents are being uploaded.',
          allowOutsideClick: false,
          didOpen: () => Swal.showLoading()
        })

        await Promise.all(
          formData.documents.map((file: File) =>
            documentService.uploadDocument(employee.id, file, 'other', { title: file.name })
          )
        )
      }

      const updatedEmp = await employeeService.getEmployeeById(employee.id)
      const updatedProfile = await employeeService.getEmployeeProfile(employee.id)
      const updatedDocs = await documentService.getDocuments(employee.id)

      if (updatedEmp) setEmployee(updatedEmp)
      if (updatedProfile) setEmployeeData(updatedProfile)
      if (updatedDocs) setDocuments(updatedDocs)

      await Swal.fire({
        title: 'Success',
        text: 'Employee profile updated successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Error updating profile:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to update profile',
        icon: 'error'
      })
      throw error
    }
  }

  if (!employee) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        <div className="rounded-xl border border-neutral-200 bg-white py-12 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
            <i className="fas fa-user-slash text-xl"></i>
          </div>
          <p className="text-base font-medium text-neutral-700">Employee not found</p>
          <button
            onClick={() => navigate('/hrms/employees')}
            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 cursor-pointer"
          >
            Back to Employees
          </button>
        </div>
      </div>
    )
  }

  const isOrgOrAdmin = profile?.role === 'organization' || profile?.role === 'administrator'
  const isHr = profile?.role === 'hr'

  const canViewPayrollTab = Boolean(
    profile?.id === employee.id ||
      isOrgOrAdmin ||
      hasPermission('view_payroll') ||
      hasPermission('manage_payroll_management') ||
      hasPermission('generate_payroll') ||
      hasPermission('configure_payroll') ||
      hasPermission('approve_payroll_admin') ||
      hasPermission('approve_payroll_org')
  )

  const canEdit = isOrgOrAdmin || isHr || profile?.id === employee.id
  const canManageManagers = profile?.role === 'administrator' || profile?.role === 'organization'
  const canManageShiftsAndDays = isOrgOrAdmin || (isHr && employee.role !== 'hr')

  const handleUpdateManager = async (managerId: string | null) => {
    if (!profile || !employee) return
    try {
      const employeeService = new EmployeeService(profile)
      const cleanManagerId = managerId && managerId !== '' ? managerId : null
      const targetParentId =
        cleanManagerId || employee.organization_id || profile.organization_id || profile.id

      await employeeService.updateEmployeeProfile(employee.id, {
        reporting_manager_id: cleanManagerId,
        parent_id: targetParentId
      })

      setEmployee((prev) =>
        prev ? { ...prev, reporting_manager_id: cleanManagerId, parent_id: targetParentId } : null
      )

      const updatedHierarchy = await employeeService.getEmployeeHierarchy(employee.id)
      setReportingManager(updatedHierarchy.reportingManager)

      await Swal.fire({
        title: 'Success!',
        text: cleanManagerId
          ? 'Reporting manager assigned successfully'
          : 'Reporting manager unassigned',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
    } catch (error) {
      console.error('Error updating manager:', error)
      await Swal.fire('Error', 'Failed to update reporting manager', 'error')
    }
  }

  const handleChangeStatus = async () => {
    if (!profile || (profile.role !== 'organization' && profile.role !== 'hr')) return

    const { value: newStatus, isDismissed } = await Swal.fire({
      title: 'Change Employee Status',
      input: 'select',
      inputOptions: { active: 'Active', inactive: 'Inactive', suspended: 'Suspended' },
      inputValue: employee.status || 'active',
      showCancelButton: true,
      confirmButtonText: 'Update Status',
      cancelButtonText: 'Cancel'
    })

    if (isDismissed || !newStatus) return

    try {
      // status -> crm_user_status enum: active | inactive | suspended
      // employment_status -> employment_status enum: active | on_leave | terminated | resigned
      let statusValue: 'active' | 'inactive' | 'suspended' = 'active'
      let employmentStatusValue: 'active' | 'on_leave' | 'terminated' | 'resigned' = 'active'

      if (newStatus === 'suspended') {
        statusValue = 'suspended'
        employmentStatusValue = 'active'
      } else if (newStatus === 'inactive') {
        statusValue = 'inactive'
        employmentStatusValue = 'resigned'
      }

      const { error } = await supabase
        .from('users')
        .update({
          status: statusValue,
          employment_status: employmentStatusValue,
          updated_at: new Date().toISOString()
        })
        .eq('id', employee.id)

      if (error) {
        console.error('Error updating employee status:', error)
        throw error
      }

      setEmployee((prev) => (prev ? { ...prev, status: statusValue } : prev))
      setEmployeeData((prev) =>
        prev ? { ...prev, employment_status: employmentStatusValue } : prev
      )

      await Swal.fire({
        title: 'Success',
        text: 'Employee status updated successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })
    } catch (error) {
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to update employee status',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleTransferAgents = async (selectedAgentIds: string[], newManagerId: string | null) => {
    if (!employee || !profile) return
    try {
      Swal.fire({
        title: 'Transferring...',
        text: 'Please wait while we transfer the agent.',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
      })

      const employeeService = new EmployeeService(profile)
      const cleanId = newManagerId && newManagerId !== '' ? newManagerId : null

      await Promise.all(
        selectedAgentIds.map((agentId) =>
          employeeService.updateEmployeeProfile(agentId, {
            parent_id: cleanId,
            reporting_manager_id: cleanId
          })
        )
      )

      const updatedHierarchy = await employeeService.getEmployeeHierarchy(employee.id)
      setReportingManager(updatedHierarchy.reportingManager)
      setEmployee((prev) =>
        prev ? { ...prev, reporting_manager_id: newManagerId, parent_id: newManagerId } : null
      )

      setShowTransferModal(false)

      await Swal.fire({
        title: 'Success!',
        text: 'Agent transferred successfully.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
    } catch (err) {
      console.error('Error transferring agent:', err)
      Swal.fire('Error', err instanceof Error ? err.message : 'Failed to transfer agent', 'error')
    }
  }

  /* ----------------------------- Tabs ----------------------------- */

  const tabs: { key: TabKey; label: string; icon: string; visible: boolean }[] = [
    { key: 'overview', label: 'Overview', icon: 'fa-user', visible: true },
    { key: 'timeline', label: 'Timeline', icon: 'fa-history', visible: true },
    { key: 'payroll', label: 'Payroll & Salary', icon: 'fa-money-check-alt', visible: canViewPayrollTab }
  ]

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      <EmployeeProfileHeader
        employee={employee}
        employeeData={employeeData}
        onBack={() => navigate('/hrms/employees')}
        onEdit={canEdit ? () => setShowEditModal(true) : undefined}
      />

      {/* Tabs (scrollable on mobile) */}
      <div className="mb-4 sm:mb-6">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <nav className="inline-flex min-w-full gap-1 rounded-xl border border-neutral-200 bg-white p-1 shadow-sm sm:min-w-0">
            {tabs
              .filter((t) => t.visible)
              .map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer sm:flex-none ${
                    activeTab === tab.key
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                  }`}
                >
                  <i className={`fas ${tab.icon}`}></i>
                  {tab.label}
                </button>
              ))}
          </nav>
        </div>
      </div>

      {activeTab === 'overview' ? (
        <EmployeeProfileOverview
          employee={employee}
          employeeData={employeeData}
          attendanceRecords={attendanceRecords}
          leaveRequests={leaveRequests}
          kpis={kpis}
          appraisals={appraisals}
          documents={documents}
          onManageFeatures={() => setShowFeatureModal(true)}
          canManageFeatures={isOrgOrAdmin || isHr}
          canChangeStatus={profile?.role === 'organization' || isHr}
          shifts={shifts}
          reportingManager={reportingManager}
          hrManager={hrManager}
          availableManagers={availableManagers}
          canManageManagers={canManageManagers}
          onTransfer={() => setShowTransferModal(true)}
          onUpdateManager={handleUpdateManager}
          canManageShifts={canManageShiftsAndDays}
          viewerProfile={profile}
          workingDayPlans={workingDayPlans}
          canManageWorkingDays={canManageShiftsAndDays}
          onChangeStatus={handleChangeStatus}
        />
      ) : activeTab === 'timeline' ? (
        <EmployeeTimelineView employeeId={employee.id} />
      ) : (
        <EmployeePayrollView employee={employee} viewerProfile={profile} />
      )}

      {showFeatureModal && (
        <EmployeeFeatureManagementModal
          employee={employee}
          onClose={() => setShowFeatureModal(false)}
          onUpdate={async (features) => {
            await handleUpdateFeatures(employee.id, features)
            const emp = await new EmployeeService(profile!).getEmployeeById(employee.id)
            if (emp) setEmployee(emp)
          }}
        />
      )}

      {showEditModal && (
        <EditEmployeeModal
          employee={employee}
          employeeData={employeeData}
          profile={profile}
          availableManagers={availableManagers}
          onClose={() => setShowEditModal(false)}
          onUpdate={handleUpdateEmployeeProfile}
        />
      )}

      {showTransferModal && (
        <TransferAgentsModal
          show={showTransferModal}
          onClose={() => setShowTransferModal(false)}
          manager={reportingManager}
          agents={[employee]}
          allManagers={availableManagers}
          onTransferAgents={handleTransferAgents}
        />
      )}
    </div>
  )
}

/* ----------------------------- Features ----------------------------- */

async function handleUpdateFeatures(employeeId: string, features: CRMFeature[]): Promise<void> {
  try {
    const { error } = await supabase.from('users').update({ features }).eq('id', employeeId)
    if (error) throw error

    clearOrganizationFeaturesCache(employeeId)

    await Swal.fire({
      title: 'Success!',
      text: 'Features have been updated successfully.',
      icon: 'success',
      timer: 2000,
      showConfirmButton: false
    })
  } catch (e) {
    await Swal.fire({
      title: 'Error!',
      text: e instanceof Error ? e.message : 'Failed to update features',
      icon: 'error',
      confirmButtonText: 'OK'
    })
    throw e
  }
}

function EmployeeFeatureManagementModal({
  employee,
  onClose,
  onUpdate
}: {
  employee: CrmUserProfile
  onClose: () => void
  onUpdate: (features: CRMFeature[]) => Promise<void>
}) {
  const getInitialFeatures = (): CRMFeature[] => {
    const raw = (employee.features as CRMFeature[]) || []
    if (raw.includes('hrms')) {
      return Array.from(new Set([...raw.filter((f) => f !== 'hrms'), ...HRMS_FEATURES]))
    }
    return [...raw]
  }

  const [selectedFeatures, setSelectedFeatures] = useState<CRMFeature[]>(getInitialFeatures)
  const [saving, setSaving] = useState(false)

  const handleFeatureToggle = (feature: CRMFeature) => {
    setSelectedFeatures((prev) =>
      prev.includes(feature) ? prev.filter((f) => f !== feature) : [...prev, feature]
    )
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onUpdate(selectedFeatures)
      onClose()
    } catch {
      // Error already handled in onUpdate
    } finally {
      setSaving(false)
    }
  }

  const availableFeatures = (Object.keys(FEATURE_DESCRIPTIONS) as CRMFeature[]).filter(
    (f) => f !== 'hrms' && f !== 'organizations_management'
  )

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{ backgroundColor: 'var(--color-background-overlay)' }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-w-2xl sm:rounded-xl">
        <div className="flex-shrink-0 bg-gradient-to-r from-primary to-primary/80 px-5 py-4 text-white sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold sm:text-xl">Manage Features</h2>
              <p className="truncate text-sm text-white/80">{employee.name}</p>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10 cursor-pointer"
              disabled={saving}
              aria-label="Close"
            >
              <i className="fas fa-times text-lg"></i>
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <p className="mb-4 text-sm text-neutral-600">
            Grant access to CRM and HRMS features for this employee. Changes respect the
            organization&apos;s enabled feature modules.
          </p>
          <div className="space-y-3">
            {availableFeatures.map((feature) => (
              <label
                key={feature}
                htmlFor={feature}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors sm:p-4 ${
                  selectedFeatures.includes(feature)
                    ? 'border-primary/40 bg-primary/5'
                    : 'border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <input
                  type="checkbox"
                  id={feature}
                  checked={selectedFeatures.includes(feature)}
                  onChange={() => handleFeatureToggle(feature)}
                  disabled={saving}
                  className="mt-1 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
                />
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-medium text-neutral-900">
                    {feature.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                  </span>
                  <p className="mt-0.5 text-sm text-neutral-500">{FEATURE_DESCRIPTIONS[feature]}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-shrink-0 flex-col-reverse gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
          <button
            onClick={onClose}
            className="rounded-lg bg-neutral-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-neutral-700 disabled:opacity-50 cursor-pointer"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Features'}
          </button>
        </div>
      </div>
    </div>
  )
}