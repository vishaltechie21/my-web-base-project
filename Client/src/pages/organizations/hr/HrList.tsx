import { useEffect, useMemo, useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '../../../hooks/useProfile'
import type { HrUser } from '../../../services/hrManagementService'
import { HrManagementService } from '../../../services/hrManagementService'
import { HRMS_PERMISSIONS, PERMISSION_DESCRIPTIONS, type OrganizationPermission } from '../../../utils/permissions'

interface HrUiPermission {
  id: string
  label: string
  description: string
  mappedDbPermissions: OrganizationPermission[]
}

const HR_UI_PERMISSIONS: HrUiPermission[] = [
  {
    id: 'employee_view',
    label: 'View employee information',
    description: 'Allow viewing employee directory, timeline, and basic details.',
    mappedDbPermissions: ['view_employees', 'view_previous_month_attendance', 'edit_profile']
  },
  {
    id: 'employee_create',
    label: 'Create and onboard new employee profiles',
    description: 'Allow creating employee profiles and managing their onboarding process.',
    mappedDbPermissions: ['create_employees', 'manage_onboarding', 'edit_profile', 'status_change', 'reporting_manager', 'working_shift', 'working_days']
  },
  {
    id: 'employee_edit',
    label: 'Edit employee information',
    description: 'Allow updating employee details, designations, shift, managers, and status.',
    mappedDbPermissions: ['edit_employees', 'edit_profile', 'status_change', 'reporting_manager', 'working_shift', 'working_days']
  },
  {
    id: 'employee_delete',
    label: 'Delete employees from the organization',
    description: 'Allow deleting employee accounts and managing offboarding process.',
    mappedDbPermissions: ['delete_employees', 'manage_offboarding']
  },
  {
    id: 'attendance_manage',
    label: 'Manage and mark employee attendance (including manual entries)',
    description: 'Allow marking/updating attendance, manual attendance records, and biometric device config.',
    mappedDbPermissions: ['manage_attendance', 'manage_manual_attendance', 'configure_biometric']
  },
  {
    id: 'leaves_approve',
    label: 'Approve or reject leave requests',
    description: 'Allow receiving, viewing, and approving/rejecting leave requests.',
    mappedDbPermissions: ['approve_leaves', 'accept_leave_request', 'receive_leave']
  },
  {
    id: 'performance_manage',
    label: 'Manage employee performance and KPIs',
    description: 'Allow managing employee performance, KPIs, and appraisal workflows.',
    mappedDbPermissions: ['manage_performance']
  },
  {
    id: 'documents_manage',
    label: 'Manage employee documents',
    description: 'Allow managing and deleting employee uploaded documents.',
    mappedDbPermissions: ['manage_documents', 'delete_document_btn']
  },
  {
    id: 'tasks_manage',
    label: 'Manage employee tasks and workflow',
    description: 'Allow creating, deleting, updating, and assigning HRMS tasks.',
    mappedDbPermissions: ['manage_hr_tasks', 'create_hr_tasks']
  },
  {
    id: 'departments_manage',
    label: 'Manage departments and teams',
    description: 'Allow creating and configuring departments.',
    mappedDbPermissions: ['manage_departments', 'create_department_btn']
  },
  {
    id: 'payroll_manage',
    label: 'Manage payroll and salaries',
    description: 'Allow configuring payroll integration, generating payroll, and viewing salary records.',
    mappedDbPermissions: ['manage_payroll_management', 'configure_payroll', 'view_payroll', 'generate_payroll', 'approve_payroll_org', 'approve_payroll_admin']
  },
  {
    id: 'recruitment_manage',
    label: 'Manage recruitment and jobs',
    description: 'Allow managing job applications and recruitment pipelines.',
    mappedDbPermissions: ['recruitment']
  },
  {
    id: 'security_manage',
    label: 'Change team password',
    description: 'Allow HR to update passwords of team members.',
    mappedDbPermissions: ['change_team_password']
  }
]

export default function OrganizationHrList() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [hrUsers, setHrUsers] = useState<HrUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedHr, setSelectedHr] = useState<HrUser | null>(null)
  const [showPermissionsModal, setShowPermissionsModal] = useState(false)

  useEffect(() => {
    if (profileLoading) {
      return
    }

    if (!profile || profile.role !== 'organization') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  useEffect(() => {
    if (!profile || profile.role !== 'organization') {
      return
    }
    let isMounted = true

    const loadHrUsers = async () => {
      setLoading(true)
      setError(null)
      try {
        const response = await HrManagementService.getHrUsers()
        if (isMounted) {
          setHrUsers(response)
        }
      } catch (err) {
        console.error('Failed to load HR users:', err)
        if (isMounted) {
          const message =
            err instanceof Error ? err.message.replace(/<[^>]*>/g, '').trim() : 'Failed to load HR users'
          setError(message.length > 0 ? message : 'Failed to load HR users')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void loadHrUsers()
    return () => {
      isMounted = false
    }
  }, [profile])

  const filteredUsers = useMemo(() => {
    if (!searchTerm.trim()) {
      return hrUsers
    }
    const term = searchTerm.trim().toLowerCase()
    return hrUsers.filter((user) => {
      return (
        user.name.toLowerCase().includes(term) ||
        user.email.toLowerCase().includes(term)
      )
    })
  }, [hrUsers, searchTerm])

  const handleRefresh = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await HrManagementService.getHrUsers()
      setHrUsers(response)
      await Swal.fire({
        icon: 'success',
        title: 'Data refreshed',
        confirmButtonColor: '#2d65bc'
      })
    } catch (err) {
      console.error('Failed to refresh HR users:', err)
      const message =
        err instanceof Error ? err.message.replace(/<[^>]*>/g, '').trim() : 'Failed to refresh list'
      setError(message.length > 0 ? message : 'Failed to refresh list')
    } finally {
      setLoading(false)
    }
  }

  const handleOpenPermissionsModal = (hr: HrUser) => {
    setSelectedHr(hr)
    setShowPermissionsModal(true)
  }

  const handleUpdatePermissions = async (hrId: string, permissions: OrganizationPermission[]) => {
    try {
      const updatedHr = await HrManagementService.updateHrPermissions(hrId, permissions)
      setHrUsers((prev) => prev.map((hr) => (hr.id === hrId ? updatedHr : hr)))
      await Swal.fire({
        icon: 'success',
        title: 'Permissions updated',
        text: 'HR executive permissions have been updated successfully.',
        confirmButtonColor: '#2d65bc'
      })
      setShowPermissionsModal(false)
      setSelectedHr(null)
    } catch (err) {
      console.error('Failed to update HR permissions:', err)
      await Swal.fire({
        icon: 'error',
        title: 'Update failed',
        text: err instanceof Error ? err.message : 'Unable to update HR permissions',
        confirmButtonColor: '#d3322f'
      })
    }
  }

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading HR directory...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center mb-2">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-user-tie text-white text-xl"></i>
            </div>
            <h1 className="text-4xl font-bold text-neutral-800">HR Directory</h1>
          </div>
          <p className="text-neutral-600 text-lg">Create, monitor, and audit your HR executives</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/org/hr/create"
            className="px-5 py-3 bg-success rounded-lg font-semibold shadow hover:bg-success-dark transition-colors cursor-pointer text-center text-white"
          >
            <span className="inline-flex items-center justify-center gap-2 text-white">
              <i className="fas fa-plus text-white" aria-hidden></i>
              <span className="text-white">Create HR Executive</span>
            </span>
          </Link>
          <Link
            to="/org/hr/assign"
            className="px-5 py-3 bg-primary rounded-lg font-semibold shadow hover:bg-primary-dark transition-colors cursor-pointer text-center text-white"
          >
            <span className="inline-flex items-center justify-center gap-2 text-white">
              <i className="fas fa-random text-white" aria-hidden></i>
              <span className="text-white">Assign Employees</span>
            </span>
          </Link>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
          <div className="flex items-center gap-2">
            <i className="fas fa-users text-neutral-600"></i>
            <span className="text-neutral-700 font-medium">
              Total HR Executives: {filteredUsers.length}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:flex-initial md:w-64">
              <i className="fas fa-search absolute left-3 top-3.5 text-neutral-400"></i>
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="w-full border border-neutral-200 rounded-lg pl-10 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary bg-white"
                placeholder="Search by name or email"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="px-4 py-2 border border-neutral-200 rounded-lg text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <i className="fas fa-rotate mr-2"></i>
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-error">
            <div className="flex items-center gap-2">
              <i className="fas fa-triangle-exclamation"></i>
              <span>{error}</span>
            </div>
          </div>
        )}

        {filteredUsers.length === 0 ? (
          <div className="text-center py-12 text-neutral-600">
            <i className="fas fa-user-slash text-3xl text-neutral-400 mb-3"></i>
            <p>No HR executives found. Create one to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-neutral-500 text-sm border-b">
                  <th className="pb-3 font-medium">Name</th>
                  <th className="pb-3 font-medium">Email</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Created</th>
                  <th className="pb-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((hr) => (
                  <tr key={hr.id} className="border-b last:border-b-0 hover:bg-neutral-50/60">
                    <td className="py-3">
                      <div className="font-semibold text-neutral-900">{hr.name}</div>
                      <div className="text-xs text-neutral-500">ID: {hr.id}</div>
                    </td>
                    <td className="py-3 text-neutral-700">{hr.email}</td>
                    <td className="py-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${hr.status === 'active'
                          ? 'bg-success/10 text-success'
                          : 'bg-warning/10 text-warning'
                          }`}
                      >
                        {hr.status === 'active' ? 'Active' : hr.status}
                      </span>
                    </td>
                    <td className="py-3 text-neutral-600">
                      {new Date(hr.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <button
                        onClick={() => handleOpenPermissionsModal(hr)}
                        className="px-3 py-1.5 bg-primary text-white text-sm rounded-lg hover:bg-primary-dark transition-colors cursor-pointer flex items-center gap-2"
                        title="Update Permissions"
                      >
                        <i className="fas fa-shield-alt"></i>
                        <span>Permissions</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showPermissionsModal && selectedHr && (
        <EditHrPermissionsModal
          hr={selectedHr}
          onClose={() => {
            setShowPermissionsModal(false)
            setSelectedHr(null)
          }}
          onUpdatePermissions={handleUpdatePermissions}
        />
      )}
    </div>
  )
}

function EditHrPermissionsModal({
  hr,
  onClose,
  onUpdatePermissions
}: {
  hr: HrUser
  onClose: () => void
  onUpdatePermissions: (hrId: string, permissions: OrganizationPermission[]) => Promise<void>
}) {
  const [selectedUiPermIds, setSelectedUiPermIds] = useState<string[]>(() => {
    const initialPerms = hr.permissions || []
    return HR_UI_PERMISSIONS.filter((uiPerm) =>
      uiPerm.mappedDbPermissions.some((p) => initialPerms.includes(p))
    ).map((uiPerm) => uiPerm.id)
  })
  const [saving, setSaving] = useState(false)
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null)

  const allPermissionsSelected = selectedUiPermIds.length === HR_UI_PERMISSIONS.length
  const somePermissionsSelected = selectedUiPermIds.length > 0 && selectedUiPermIds.length < HR_UI_PERMISSIONS.length

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = somePermissionsSelected
    }
  }, [somePermissionsSelected])

  const handlePermissionToggle = (uiPermId: string) => {
    setSelectedUiPermIds((prev) =>
      prev.includes(uiPermId)
        ? prev.filter((id) => id !== uiPermId)
        : [...prev, uiPermId]
    )
  }

  const handleToggleAllPermissions = (checked: boolean) => {
    setSelectedUiPermIds(checked ? HR_UI_PERMISSIONS.map((p) => p.id) : [])
  }

  const handleSave = async () => {
    setSaving(true)
    const dbPermissionsSet = new Set<OrganizationPermission>()
    selectedUiPermIds.forEach((uiPermId) => {
      const uiPerm = HR_UI_PERMISSIONS.find((p) => p.id === uiPermId)
      if (uiPerm) {
        uiPerm.mappedDbPermissions.forEach((p) => dbPermissionsSet.add(p))
      }
    })
    const dbPermissions = Array.from(dbPermissionsSet)
    try {
      await onUpdatePermissions(hr.id, dbPermissions)
    } catch {
      // Error already handled in onUpdatePermissions
    } finally {
      setSaving(false)
    }
  }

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
        
        <div className="bg-gradient-to-r from-primary to-primary-dark px-6 py-4 text-white flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-neutral-700">Update HR Permissions</h2>
              <p className="text-gray-50 text-base font-semibold mt-1 text-neutral-500">{hr.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-200 transition-colors"
            >
              <i className="fas fa-times text-xl text-neutral-500"></i>
            </button>
          </div>
        </div>

        
        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm text-neutral-600">
              Control sidebar access and specific button permissions for this HR executive.
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                ref={selectAllCheckboxRef}
                checked={allPermissionsSelected}
                onChange={(e) => handleToggleAllPermissions(e.target.checked)}
                className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
              />
              <span className="text-xs font-semibold text-neutral-700">Select all</span>
            </label>
          </div>
          <div className="space-y-2">
            {HR_UI_PERMISSIONS.map((uiPerm) => {
              const isSelected = selectedUiPermIds.includes(uiPerm.id)
              return (
                <label
                  key={uiPerm.id}
                  className={`flex items-start space-x-3 p-3 rounded-lg border transition-all duration-200 cursor-pointer ${isSelected
                    ? 'border-primary/30 bg-primary/5 hover:bg-primary/10'
                    : 'border-neutral-200 hover:border-primary/20 hover:bg-neutral-50'
                    }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handlePermissionToggle(uiPerm.id)}
                    className="mt-0.5 w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                  />
                  <div className="flex-1">
                    <div className="text-sm font-medium text-neutral-700">
                      {uiPerm.label}
                    </div>
                    <div className="text-xs text-neutral-500 mt-0.5">
                      {uiPerm.description}
                    </div>
                  </div>
                </label>
              )
            })}
          </div>
          {selectedUiPermIds.length > 0 && (
            <div className="mt-4 p-3 bg-primary/10 border border-primary/20 rounded-lg">
              <p className="text-xs text-primary font-medium">
                <i className="fas fa-info-circle mr-1"></i>
                {selectedUiPermIds.length} function{selectedUiPermIds.length !== 1 ? 's' : ''} selected
              </p>
            </div>
          )}
        </div>

        
        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 bg-neutral-600 text-white text-sm font-medium rounded-md hover:bg-neutral-700 transition-colors disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors cursor-pointer disabled:opacity-60"
          >
            {saving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Saving...
              </>
            ) : (
              'Save Permissions'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

