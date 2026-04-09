import { useState, useEffect, useCallback } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { LeavePolicyService } from '../../../services/leavePolicyService'
import { RoleGuard } from '../../../components/layout/RoleGuard'
import type { LeaveType } from '../../../types/hrms'
import Swal from 'sweetalert2'
import Loader from '../../../components/Loader'

export default function LeavePolicy() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingType, setEditingType] = useState<LeaveType | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    max_days_per_year: 0,
    carry_forward_allowed: false,
    max_carry_forward_days: null as number | null,
    is_encashable: false,
    probation_eligible: true,
    probation_months_required: 0,
    requires_approval: true
  })

  const loadLeaveTypes = useCallback(async () => {
    if (!profile) return

    setLoading(true)
    try {
      const organizationId = profile.organization_id || profile.id
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.getLeaveTypesByOrg(organizationId, true)

      if (response.success && response.data) {
        setLeaveTypes(response.data)
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Error loading leave types:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to load leave types',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    void loadLeaveTypes()
  }, [profile, loadLeaveTypes])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    try {
      const organizationId = profile.organization_id || profile.id
      const policyService = new LeavePolicyService(profile)

      let response

      if (editingType) {
        // Update existing
        response = await policyService.updateLeaveType(editingType.id, formData)
      } else {
        // Create new
        response = await policyService.createLeaveType(organizationId, formData)
      }

      if (response.success) {
        await Swal.fire({
          title: 'Success',
          text: response.message,
          icon: 'success',
          confirmButtonText: 'OK'
        })
        setShowCreateForm(false)
        setEditingType(null)
        setFormData({
          name: '',
          max_days_per_year: 0,
          carry_forward_allowed: false,
          max_carry_forward_days: null,
          is_encashable: false,
          probation_eligible: true,
          probation_months_required: 0,
          requires_approval: true
        })
        void loadLeaveTypes()
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Error saving leave type:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to save leave type',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleEdit = (leaveType: LeaveType) => {
    setEditingType(leaveType)
    setFormData({
      name: leaveType.name,
      max_days_per_year: leaveType.max_days_per_year,
      carry_forward_allowed: leaveType.carry_forward_allowed,
      max_carry_forward_days: leaveType.max_carry_forward_days ?? null,
      is_encashable: leaveType.is_encashable ?? false,
      probation_eligible: leaveType.probation_eligible ?? true,
      probation_months_required: leaveType.probation_months_required ?? 0,
      requires_approval: leaveType.requires_approval
    })
    setShowCreateForm(true)
  }

  const handleDeactivate = async (leaveTypeId: string) => {
    if (!profile) return

    const result = await Swal.fire({
      title: 'Deactivate Leave Type?',
      text: 'This will prevent new leave requests from using this leave type. Existing requests will not be affected.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, deactivate',
      cancelButtonText: 'Cancel'
    })

    if (result.isConfirmed) {
      try {
        const policyService = new LeavePolicyService(profile)
        const response = await policyService.deactivateLeaveType(leaveTypeId)

        if (response.success) {
          await Swal.fire({
            title: 'Deactivated',
            text: response.message,
            icon: 'success',
            confirmButtonText: 'OK'
          })
          void loadLeaveTypes()
        } else {
          await Swal.fire({
            title: 'Error',
            text: response.message,
            icon: 'error',
            confirmButtonText: 'OK'
          })
        }
      } catch (error) {
        console.error('Error deactivating leave type:', error)
        await Swal.fire({
          title: 'Error',
          text: 'Failed to deactivate leave type',
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    }
  }

  const handleActivate = async (leaveTypeId: string) => {
    if (!profile) return

    try {
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.updateLeaveType(leaveTypeId, { is_active: true })

      if (response.success) {
        await Swal.fire({
          title: 'Activated',
          text: 'Leave type activated successfully',
          icon: 'success',
          confirmButtonText: 'OK'
        })
        void loadLeaveTypes()
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Error activating leave type:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to activate leave type',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  if (loading) {
    return <Loader />
  }

  return (
    <RoleGuard allowedRoles={['organization', 'administrator', 'hr']}>
      <div className="mx-auto w-full max-w-7xl p-6">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-cog text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Leave Policy Management</h1>
              <p className="text-neutral-600 text-lg">Create and manage leave types for your organization</p>
            </div>
          </div>
          <button
            onClick={() => {
              setEditingType(null)
              setFormData({
                name: '',
                max_days_per_year: 0,
                carry_forward_allowed: false,
                max_carry_forward_days: null,
                is_encashable: false,
                probation_eligible: true,
                probation_months_required: 0,
                requires_approval: true
              })
              setShowCreateForm(true)
            }}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors cursor-pointer flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Create Leave Type
          </button>
        </div>

        {/* Leave Types List */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <i className="fas fa-list mr-2 text-neutral-600"></i>
            Leave Types
          </h2>

          {leaveTypes.length === 0 ? (
            <div className="text-center py-12">
              <div className="mx-auto w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                <i className="fas fa-calendar-times text-neutral-400 text-2xl"></i>
              </div>
              <h3 className="text-lg font-medium text-neutral-900 mb-2">No leave types found</h3>
              <p className="text-neutral-600 text-sm mb-4">Create your first leave type to get started</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {leaveTypes.map((type) => (
                <div
                  key={type.id}
                  className={`border rounded-lg p-4 ${
                    type.is_active ? 'border-neutral-200 bg-white' : 'border-neutral-300 bg-neutral-50'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="text-lg font-semibold text-neutral-900">{type.name}</h3>
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        type.is_active
                          ? 'bg-success/10 text-success'
                          : 'bg-neutral-200 text-neutral-600'
                      }`}
                    >
                      {type.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="space-y-2 text-sm text-neutral-600 mb-4">
                    <div className="flex justify-between">
                      <span>Max Days/Year:</span>
                      <span className="font-medium text-neutral-900">{type.max_days_per_year}</span>
                    </div>
                    {type.carry_forward_allowed && (
                      <div className="flex items-center text-success">
                        <i className="fas fa-check-circle mr-2"></i>
                        <span>Carry forward allowed{type.max_carry_forward_days ? ` (max ${type.max_carry_forward_days} days)` : ''}</span>
                      </div>
                    )}
                    {type.is_encashable && (
                      <div className="flex items-center text-primary">
                        <i className="fas fa-money-bill-wave mr-2"></i>
                        <span>Encashable</span>
                      </div>
                    )}
                    {!type.is_encashable && (
                      <div className="flex items-center text-neutral-500">
                        <i className="fas fa-times-circle mr-2"></i>
                        <span>Not Encashable</span>
                      </div>
                    )}
                    {type.probation_eligible === false && (
                      <div className="flex items-center text-warning">
                        <i className="fas fa-user-clock mr-2"></i>
                        <span>After Probation ({type.probation_months_required || 3} months)</span>
                      </div>
                    )}
                    {type.probation_eligible !== false && (
                      <div className="flex items-center text-success">
                        <i className="fas fa-users mr-2"></i>
                        <span>All employees eligible</span>
                      </div>
                    )}
                    {type.requires_approval && (
                      <div className="flex items-center text-info">
                        <i className="fas fa-check-circle mr-2"></i>
                        <span>Requires approval</span>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEdit(type)}
                      className="flex-1 px-3 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors cursor-pointer text-sm font-medium"
                    >
                      <i className="fas fa-edit mr-1"></i>
                      Edit
                    </button>
                    {type.is_active ? (
                      <button
                        onClick={() => void handleDeactivate(type.id)}
                        className="flex-1 px-3 py-2 bg-error/10 text-error rounded-lg hover:bg-error/20 transition-colors cursor-pointer text-sm font-medium"
                      >
                        <i className="fas fa-ban mr-1"></i>
                        Deactivate
                      </button>
                    ) : (
                      <button
                        onClick={() => void handleActivate(type.id)}
                        className="flex-1 px-3 py-2 bg-success/10 text-success rounded-lg hover:bg-success/20 transition-colors cursor-pointer text-sm font-medium"
                      >
                        <i className="fas fa-check mr-1"></i>
                        Activate
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Create/Edit Form Modal */}
        {showCreateForm && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold text-neutral-900">
                  {editingType ? 'Edit Leave Type' : 'Create Leave Type'}
                </h2>
                <button
                  onClick={() => {
                    setShowCreateForm(false)
                    setEditingType(null)
                    setFormData({
                      name: '',
                      max_days_per_year: 0,
                      carry_forward_allowed: false,
                      max_carry_forward_days: null,
                      is_encashable: false,
                      probation_eligible: true,
                      probation_months_required: 0,
                      requires_approval: true
                    })
                  }}
                  className="text-neutral-500 hover:text-neutral-700 cursor-pointer"
                >
                  <i className="fas fa-times text-xl"></i>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Leave Type Name <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Sick Leave, Casual Leave"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Max Days Per Year <span className="text-error">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.max_days_per_year}
                    onChange={(e) =>
                      setFormData({ ...formData, max_days_per_year: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="carry_forward"
                    checked={formData.carry_forward_allowed}
                    onChange={(e) => setFormData({ ...formData, carry_forward_allowed: e.target.checked })}
                    className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                  />
                  <label htmlFor="carry_forward" className="ml-2 text-sm text-neutral-700">
                    Allow carry forward to next year
                  </label>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="requires_approval"
                    checked={formData.requires_approval}
                    onChange={(e) => setFormData({ ...formData, requires_approval: e.target.checked })}
                    className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                  />
                  <label htmlFor="requires_approval" className="ml-2 text-sm text-neutral-700">
                    Requires approval
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateForm(false)
                      setEditingType(null)
                      setFormData({
                        name: '',
                        max_days_per_year: 0,
                        carry_forward_allowed: false,
                        max_carry_forward_days: null,
                        is_encashable: false,
                        probation_eligible: true,
                        probation_months_required: 0,
                        requires_approval: true
                      })
                    }}
                    className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!formData.name.trim() || formData.max_days_per_year <= 0}
                    className={`px-4 py-2 rounded-lg transition-colors ${
                      !formData.name.trim() || formData.max_days_per_year <= 0
                        ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                        : 'bg-primary text-white hover:bg-primary/90 cursor-pointer'
                    }`}
                  >
                    {editingType ? 'Update' : 'Create'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  )
}

