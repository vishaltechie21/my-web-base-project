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
import { FEATURE_DESCRIPTIONS, clearOrganizationFeaturesCache, HRMS_FEATURES } from '@shared/utils/features'
import Swal from 'sweetalert2'
import type { EmployeeProfile, AttendanceRecord, LeaveRequest, EmployeeKPI, Appraisal, HRMSDocument, EmploymentStatus, EmployeeFormData, WorkingShift, WorkingDayPlan } from '@hrms/types'
import type { CrmUserProfile, CRMFeature } from '@shared/types/user'
import EmployeeProfileHeader from './EmployeeProfileHeader'
import EmployeeProfileOverview from './EmployeeProfileOverview'
import EmployeeTimelineView from './EmployeeTimelineView'
import EmployeePayrollView from '@hrms/payroll/pages/EmployeePayrollView'
import Loader from '@shared/components/Loader'
import EditEmployeeModal from './EditEmployeeModal'
import TransferAgentsModal from '@shared/components/TransferAgentsModal'
import { createEmployeeTimelineEvent } from '@shared/utils/employeeTimelineUtils'

export default function EmployeeProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const [activeTab, setActiveTab] = useState<'overview' | 'timeline' | 'payroll'>('overview')
  const [loading, setLoading] = useState(true)
  const [employee, setEmployee] = useState<CrmUserProfile | null>(null)
  const [employeeData, setEmployeeData] = useState<EmployeeProfile | null>(null)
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

        // Load employee basic info directly by ID
        const emp = await employeeService.getEmployeeById(id)
        if (emp) {
          setEmployee(emp)
          try {
            const empData = await employeeService.getEmployeeProfile(id)
            setEmployeeData(empData)
          } catch (error) {
            console.error('Error loading employee profile data:', error)
            // Continue even if profile data fails
          }
        } else {
          // Employee not found
          setLoading(false)
          return
        }

        // Load attendance
        try {
          const today = new Date()
          const startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
          const attendance = await attendanceService.getAttendanceRecords(id, startDate, today)
          setAttendanceRecords(attendance)
        } catch (error) {
          console.error('Error loading attendance:', error)
        }

        // Load leaves
        try {
          const leaves = await leaveService.getLeaveRequests({ userId: id })
          setLeaveRequests(leaves)
        } catch (error) {
          console.error('Error loading leaves:', error)
        }

        // Load KPIs
        try {
          const employeeKpis = await performanceService.getEmployeeKPIs(id)
          setKpis(employeeKpis)
        } catch (error) {
          console.error('Error loading KPIs:', error)
        }

        // Load appraisals
        try {
          const employeeAppraisals = await performanceService.getAppraisals({ userId: id })
          setAppraisals(employeeAppraisals)
        } catch (error) {
          console.error('Error loading appraisals:', error)
        }

        // Load documents
        try {
          const docs = await documentService.getDocuments(id)
          setDocuments(docs)
        } catch (error) {
          console.error('Error loading documents:', error)
        }

        // Load working shifts for assignment dropdown
        try {
          const shiftService = new ShiftService(profile)
          const orgId = profile.organization_id || profile.id
          const orgShifts = await shiftService.getShifts(orgId)
          setShifts(orgShifts)
        } catch (error) {
          console.error('Error loading shifts:', error)
        }

        // Load hierarchy (Reporting Manager and HR Manager)
        try {
          const hierarchy = await employeeService.getEmployeeHierarchy(id)
          setReportingManager(hierarchy.reportingManager)
          setHrManager(hierarchy.hrManager)
        } catch (error) {
          console.error('Error loading employee hierarchy:', error)
        }

        // Load all available managers for the assignment dropdown
        const canManageManagers = profile?.role === 'administrator' || profile?.role === 'organization'
        if (canManageManagers) {
          try {
            const orgId = profile.organization_id || profile.id
            const managers = await employeeService.getEmployeesByOrganization(orgId, { roles: ['manager', 'hr', 'organization', 'administrator'] })
            setAvailableManagers(managers)
          } catch (error) {
            console.error('Error loading available managers:', error)
          }
        } // Added missing closing brace

        // Load working day plans for assignment
        try {
          const planService = new WorkingDayPlanService(profile)
          const orgId = profile.organization_id || profile.id
          const orgPlans = await planService.getPlans(orgId)
          setWorkingDayPlans(orgPlans)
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

  const handleUpdateEmployeeProfile = async (formData: EmployeeFormData) => {
    if (!profile || !employee) return

    try {
      const employeeService = new EmployeeService(profile)

      // Sync parent_id with reporting_manager_id if it's being updated
      if (formData.reporting_manager_id !== undefined) {
        formData.parent_id = formData.reporting_manager_id || employee.organization_id || profile.organization_id || profile.id
      }

      // Update employee profile (includes basic info in users table)
      await employeeService.updateEmployeeProfile(employee.id, formData)

      // Create a timeline event for profile update
      await createEmployeeTimelineEvent(profile, {
        employee_id: employee.id,
        event_type: 'profile_updated',
        title: 'Profile Updated',
        description: profile.id === employee.id ? 'Employee updated their own profile' : `Profile was updated by ${profile.name}`,
        event_date: new Date().toISOString(),
        metadata: {
          updated_by: profile.name,
          updated_by_id: profile.id
        }
      })

      const documentService = new DocumentService(profile)

      // Upload documents if any
      if (formData.documents && formData.documents.length > 0) {
        Swal.fire({
          title: 'Uploading Documents...',
          text: 'Please wait while documents are being uploaded.',
          allowOutsideClick: false,
          didOpen: () => {
            Swal.showLoading()
          }
        })
        
        await Promise.all(
          formData.documents.map((file: File) =>
            documentService.uploadDocument(employee.id, file, 'other', {
              title: file.name
            })
          )
        )
      }

      // Reload data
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
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <p className="text-neutral-600">Employee not found</p>
          <button
            onClick={() => navigate('/hrms/employees')}
            className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90"
          >
            Back to Employees
          </button>
        </div>
      </div>
    )
  }

  const canViewPayrollTab = Boolean(
    profile?.id === employee.id ||
      profile?.role === 'administrator' ||
      profile?.role === 'organization' ||
      hasPermission('view_payroll') ||
      hasPermission('manage_payroll_management') ||
      hasPermission('generate_payroll') ||
      hasPermission('configure_payroll') ||
      hasPermission('approve_payroll_admin') ||
      hasPermission('approve_payroll_org')
  )

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      
      <EmployeeProfileHeader
        employee={employee}
        onBack={() => navigate('/hrms/employees')}
        onEdit={(profile?.role === 'organization' || profile?.role === 'administrator' || profile?.role === 'hr' || profile?.id === employee.id) ? () => setShowEditModal(true) : undefined}
      />

      
      <div className="mb-4">
        <div className="border-b border-neutral-200">
          <nav className="-mb-px flex space-x-8">
            <button
              onClick={() => setActiveTab('overview')}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'overview'
                ? 'border-primary text-primary cursor-pointer'
                : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 cursor-pointer'
                }`}
            >
              <i className="fas fa-user mr-2"></i>
              Overview
            </button>
            <button
              onClick={() => setActiveTab('timeline')}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'timeline'
                ? 'border-primary text-primary cursor-pointer'
                : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 cursor-pointer'
                }`}
            >
              <i className="fas fa-history mr-2"></i>
              Timeline
            </button>
            {canViewPayrollTab && (
              <button
                onClick={() => setActiveTab('payroll')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'payroll'
                  ? 'border-primary text-primary cursor-pointer'
                  : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 cursor-pointer'
                  }`}
              >
                <i className="fas fa-money-check-alt mr-2"></i>
                Payroll &amp; Salary
              </button>
            )}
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
          canManageFeatures={profile?.role === 'organization' || profile?.role === 'administrator' || profile?.role === 'hr'}
          canChangeStatus={profile?.role === 'organization' || profile?.role === 'hr'}
          shifts={shifts}
          reportingManager={reportingManager}
          hrManager={hrManager}
          availableManagers={availableManagers}
          canManageManagers={profile?.role === 'administrator' || profile?.role === 'organization'}
          onTransfer={() => setShowTransferModal(true)}
          onUpdateManager={async (managerId: string | null) => {
            if (!profile || !employee) return
            try {
              const employeeService = new EmployeeService(profile)
              
              // For Agents and other roles, parent_id must match reporting_manager_id to appear in My Team
              // If no manager is assigned, use organization_id to keep the agent in the organization
              const targetParentId = (managerId && managerId !== '') ? managerId : (employee.organization_id || profile.organization_id || profile.id)
              
              console.log('Updating hierarchy:', { 
                employeeId: employee.id, 
                managerId: (managerId && managerId !== '') ? managerId : null, 
                parentId: targetParentId 
              })

              await employeeService.updateEmployeeProfile(employee.id, { 
                reporting_manager_id: (managerId && managerId !== '') ? managerId : null,
                parent_id: targetParentId
              })
              
              // Update local state immediately for UI responsiveness
              setEmployee((prev) => prev ? { 
                ...prev, 
                reporting_manager_id: (managerId && managerId !== '') ? managerId : null, 
                parent_id: targetParentId 
              } : null)

              // Refresh hierarchy from server
              const updatedHierarchy = await employeeService.getEmployeeHierarchy(employee.id)
              setReportingManager(updatedHierarchy.reportingManager)
              
              await Swal.fire({
                title: 'Success!',
                text: managerId ? 'Reporting manager assigned successfully' : 'Reporting manager unassigned',
                icon: 'success',
                timer: 1500,
                showConfirmButton: false
              })
            } catch (error) {
              console.error('Error updating manager:', error)
              await Swal.fire('Error', 'Failed to update reporting manager', 'error')
            }
          }}
          canManageShifts={
            (profile?.role === 'administrator' || profile?.role === 'organization' ||
            profile?.role === 'hr' && employee.role !== 'hr')
          }
          viewerProfile={profile}
          workingDayPlans={workingDayPlans}
          canManageWorkingDays={
            profile?.role === 'administrator' || profile?.role === 'organization' ||
            (profile?.role === 'hr' && employee.role !== 'hr')
          }
          onChangeStatus={async () => {
            if (!profile || (profile.role !== 'organization' && profile.role !== 'hr')) {
              return
            }

            const { value: newStatus, isDismissed } = await Swal.fire({
              title: 'Change Employee Status',
              input: 'select',
              inputOptions: {
                active: 'Active',
                inactive: 'Inactive',
                suspended: 'Suspended'
              },
              inputValue: employee.status || 'active',
              showCancelButton: true,
              confirmButtonText: 'Update Status',
              cancelButtonText: 'Cancel'
            })

            if (isDismissed || !newStatus) {
              return
            }

            try {
              // Map status values correctly:
              // - status field uses crm_user_status enum: 'active', 'inactive', 'suspended'
              // - employment_status field uses employment_status enum: 'active', 'on_leave', 'terminated', 'resigned'

              let statusValue: 'active' | 'inactive' | 'suspended' = 'active'
              let employmentStatusValue: 'active' | 'on_leave' | 'terminated' | 'resigned' = 'active'

              if (newStatus === 'suspended') {
                // For suspended, set status to 'suspended' and employment_status to 'active' (still employed)
                statusValue = 'suspended'
                employmentStatusValue = 'active'
              } else {
                // For active/inactive, use the same value for both
                statusValue = (newStatus === 'inactive' ? 'inactive' : 'active') as 'active' | 'inactive' | 'suspended'
                employmentStatusValue = (newStatus === 'inactive' ? 'resigned' : 'active') as EmploymentStatus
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

              // Update local state with the correct values
              setEmployee((prev) => (prev ? { ...prev, status: statusValue as 'active' | 'inactive' | 'suspended' } : prev))
              setEmployeeData((prev) =>
                prev
                  ? {
                    ...prev,
                    employment_status: employmentStatusValue as 'active' | 'on_leave' | 'terminated' | 'resigned'
                  }
                  : prev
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
          }}
        />
      ) : activeTab === 'timeline' ? (
        /* Timeline Tab */
        <EmployeeTimelineView
          employeeId={employee?.id || ''}
        />
      ) : (
        <EmployeePayrollView
          employee={employee}
          viewerProfile={profile}
        />
      )}

      
      {showFeatureModal && employee && (
        <EmployeeFeatureManagementModal
          employee={employee}
          onClose={() => setShowFeatureModal(false)}
          onUpdate={async (features) => {
            await handleUpdateFeatures(employee.id, features)
            // Reload employee to get updated features
            const emp = await new EmployeeService(profile!).getEmployeeById(employee.id)
            if (emp) {
              setEmployee(emp)
            }
          }}
        />
      )}

      
      {showEditModal && employee && (
        <EditEmployeeModal
          employee={employee}
          employeeData={employeeData}
          profile={profile}
          availableManagers={availableManagers}
          onClose={() => setShowEditModal(false)}
          onUpdate={handleUpdateEmployeeProfile}
        />
      )}

      {/* Transfer Agent Modal */}
      {showTransferModal && employee && (
        <TransferAgentsModal
          show={showTransferModal}
          onClose={() => setShowTransferModal(false)}
          manager={reportingManager}
          agents={[employee]}
          allManagers={availableManagers}
          onTransferAgents={async (selectedAgentIds, newManagerId) => {
            if (!employee || !profile) return;
            try {
              Swal.fire({
                title: 'Transferring...',
                text: 'Please wait while we transfer the agent.',
                allowOutsideClick: false,
                didOpen: () => {
                  Swal.showLoading()
                }
              })

              const employeeService = new EmployeeService(profile)
              
              await Promise.all(selectedAgentIds.map(agentId => 
                employeeService.updateEmployeeProfile(agentId, {
                  parent_id: (newManagerId && newManagerId !== '') ? newManagerId : null,
                  reporting_manager_id: (newManagerId && newManagerId !== '') ? newManagerId : null,
                })
              ))

              // Reload data
              const updatedHierarchy = await employeeService.getEmployeeHierarchy(employee.id)
              setReportingManager(updatedHierarchy.reportingManager)
              setEmployee((prev) => prev ? { 
                ...prev, 
                reporting_manager_id: newManagerId, 
                parent_id: newManagerId 
              } : null)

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
          }}
        />
      )}
    </div>
  )
}

async function handleUpdateFeatures(employeeId: string, features: CRMFeature[]): Promise<void> {
  try {
    const { error } = await supabase
      .from('users')
      .update({ features })
      .eq('id', employeeId)

    if (error) throw error

    // Clear feature cache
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

  // CRM + HRMS features available for employee feature management
  const availableFeatures = (Object.keys(FEATURE_DESCRIPTIONS) as CRMFeature[]).filter(
    (f) => f !== 'hrms' && f !== 'organizations_management'
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[95vh] overflow-hidden transform transition-all flex flex-col">
        
        <div className="bg-gradient-to-r from-primary to-primary/80 px-6 py-4 text-white flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Manage Features</h2>
              <p className="text-primary-lighter">{employee.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-200 transition-colors"
              disabled={saving}
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          <div className="mb-4">
            <p className="text-sm text-neutral-600">
              Grant access to CRM and HRMS features for this employee. Changes respect the
              organization&apos;s enabled feature modules.
            </p>
          </div>
          <div className="space-y-4">
            {availableFeatures.map((feature) => {
              return (
                <div key={feature} className="flex items-start space-x-3 p-4 border rounded-lg border-neutral-200">
                  <input
                    type="checkbox"
                    id={feature}
                    checked={selectedFeatures.includes(feature)}
                    onChange={() => handleFeatureToggle(feature)}
                    disabled={saving}
                    className="mt-1 h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded"
                  />
                  <div className="flex-1">
                    <label htmlFor={feature} className="text-sm font-medium cursor-pointer text-neutral-900">
                      {feature.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </label>
                    <p className="text-sm text-neutral-500 mt-1">{FEATURE_DESCRIPTIONS[feature]}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        
        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-600 text-white text-sm font-medium rounded-md hover:bg-neutral-700 transition-colors"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving...' : 'Save Features'}
          </button>
        </div>
      </div>
    </div>
  )
}
