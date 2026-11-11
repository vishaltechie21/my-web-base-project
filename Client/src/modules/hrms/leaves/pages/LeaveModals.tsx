import { useState, useEffect, useMemo } from 'react'
import type { LeaveRequest, Holiday, CreateHolidayData } from '@hrms/types'
import { format, parseISO } from 'date-fns'
import { formatLeaveDate, formatLeaveDateRange } from '@shared/utils/dateFormat'
import StatusBadge from '@shared/components/ui/StatusBadge'
import Swal from 'sweetalert2'

// Leave Details Modal Component
export function LeaveDetailsModal({
  leave,
  onClose,
  onApprove,
  onReject
}: {
  leave: LeaveRequest
  onClose: () => void
  onApprove?: () => void
  onReject?: () => void
}) {
  const approverRole = leave.approver?.role?.trim()

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-details-modal-title"
    >
      <div
        className="bg-white rounded-xl p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto shadow-xl border border-neutral-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="leave-details-modal-title" className="text-xl font-semibold text-neutral-900">
            Leave Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-neutral-500 hover:text-neutral-700 cursor-pointer p-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <i className="fas fa-times text-lg" aria-hidden></i>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Employee</label>
            <p className="text-neutral-900 font-medium">{leave.user?.name || 'Unknown'}</p>
            {leave.user?.email && (
              <p className="text-sm text-neutral-500">{leave.user.email}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Leave Type</label>
            <p className="text-neutral-900 font-medium">{leave.leave_type?.name || 'Unknown'}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Dates</label>
            <p className="text-neutral-900 font-medium">
              {formatLeaveDateRange(leave.start_date, leave.end_date, {
                isShortLeave: leave.is_short_leave,
                slDate: leave.sl_date
              })}
            </p>
            <p className="text-sm text-neutral-500">
              {leave.is_short_leave
                ? `${leave.sl_hours || 0} hour(s)${leave.sl_start_time ? ` • From ${leave.sl_start_time}` : ''}`
                : `${leave.total_days} ${leave.total_days === 1 ? 'day' : 'days'}`}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Status</label>
            <StatusBadge status={leave.status} />
          </div>

          {leave.reason && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Reason</label>
              <p className="text-neutral-900 text-sm whitespace-pre-wrap">{leave.reason}</p>
            </div>
          )}

          {leave.approved_by && leave.approver && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">
                {leave.status === 'rejected' ? 'Rejected By' : 'Approved By'}
              </label>
              <p className="text-neutral-900 text-sm">
                <span className="font-medium">{leave.approver.name}</span>
                {approverRole ? (
                  <span className="text-neutral-500 capitalize"> ({approverRole})</span>
                ) : null}
              </p>
              {leave.approved_at && (
                <p className="text-xs text-neutral-500 mt-0.5">
                  {format(parseISO(leave.approved_at), 'dd MMM yyyy, HH:mm')}
                </p>
              )}
            </div>
          )}

          {leave.rejection_reason && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">
                Rejection Reason
              </label>
              <p className="text-rose-700 text-sm bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {leave.rejection_reason}
              </p>
            </div>
          )}

          {onApprove || onReject ? (
            <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              {onReject && (
                <button
                  type="button"
                  onClick={onReject}
                  className="px-4 py-2 bg-rose-600 text-white text-sm font-medium rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  Reject
                </button>
              )}
              {onApprove && (
                <button
                  type="button"
                  onClick={onApprove}
                  className="px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  Approve
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// Holiday Details Modal Component
export function HolidayDetailsModal({
  holiday,
  onClose,
  onEdit,
  onDelete
}: {
  holiday: Holiday
  onClose: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-details-modal-title"
    >
      <div
        className="bg-white rounded-xl p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto shadow-xl border border-neutral-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="holiday-details-modal-title" className="text-xl font-semibold text-neutral-900">
            Holiday Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-neutral-500 hover:text-neutral-700 cursor-pointer p-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <i className="fas fa-times text-lg" aria-hidden></i>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Holiday Name</label>
            <p className="text-neutral-900 font-medium">{holiday.name}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Date</label>
            <p className="text-neutral-900 font-medium">
              {formatLeaveDate(holiday.date)}
            </p>
            <p className="text-sm text-neutral-500">
              {format(parseISO(holiday.date), 'EEEE')}
            </p>
          </div>

          {holiday.description && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Description</label>
              <p className="text-neutral-900 text-sm whitespace-pre-wrap">{holiday.description}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Recurring</label>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold inline-block ${holiday.is_recurring
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
              }`}>
              {holiday.is_recurring ? 'Yes' : 'No'}
            </span>
          </div>

          {holiday.created_by_user && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Created By</label>
              <p className="text-neutral-900 text-sm">{holiday.created_by_user.name}</p>
              <p className="text-xs text-neutral-500">
                {formatLeaveDate(holiday.created_at)}
              </p>
            </div>
          )}

          {onEdit || onDelete ? (
            <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="px-4 py-2 bg-rose-600 text-white text-sm font-medium rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  Delete
                </button>
              )}
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary/90 transition-colors cursor-pointer"
                >
                  Edit
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// Holiday Form Modal Component
export function HolidayFormModal({
  holiday,
  onClose,
  onSave
}: {
  holiday: Holiday | null
  onClose: () => void
  onSave: (data: CreateHolidayData) => Promise<void>
}) {
  const [formData, setFormData] = useState({
    name: holiday?.name || '',
    date: holiday?.date || new Date().toISOString().split('T')[0],
    description: holiday?.description || '',
    is_recurring: holiday?.is_recurring || false
  })
  const [saving, setSaving] = useState(false)
  const [initialFormData, setInitialFormData] = useState({
    name: holiday?.name || '',
    date: holiday?.date || new Date().toISOString().split('T')[0],
    description: holiday?.description || '',
    is_recurring: holiday?.is_recurring || false
  })

  // Update form data when holiday prop changes (for editing)
  useEffect(() => {
    if (holiday) {
      const initial = {
        name: holiday.name,
        date: holiday.date,
        description: holiday.description || '',
        is_recurring: holiday.is_recurring
      }
      setFormData(initial)
      setInitialFormData(initial)
    } else {
      const initial = {
        name: '',
        date: new Date().toISOString().split('T')[0],
        description: '',
        is_recurring: false
      }
      setFormData(initial)
      setInitialFormData(initial)
    }
  }, [holiday])

  // Check if there are unsaved changes
  const hasUnsavedChanges = useMemo(() => {
    return (
      formData.name.trim() !== initialFormData.name.trim() ||
      formData.date !== initialFormData.date ||
      (formData.description || '').trim() !== (initialFormData.description || '').trim() ||
      formData.is_recurring !== initialFormData.is_recurring
    )
  }, [formData, initialFormData])

  // Handle close with unsaved changes check
  const handleClose = async () => {
    if (!hasUnsavedChanges) {
      onClose()
      return
    }

    const result = await Swal.fire({
      title: 'Unsaved Changes',
      text: 'You have unsaved changes. What would you like to do?',
      icon: 'warning',
      showDenyButton: true,
      denyButtonText: 'Discard',
      confirmButtonText: 'Save Changes',
      confirmButtonColor: '#3085d6',
      denyButtonColor: '#6c757d'
    })

    if (result.isConfirmed) {
      // Save changes
      if (!formData.name.trim() || !formData.date) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Please fill in all required fields before saving',
          icon: 'error'
        })
        return
      }
      setSaving(true)
      try {
        await onSave({
          name: formData.name.trim(),
          date: formData.date,
          description: formData.description.trim() || undefined,
          is_recurring: formData.is_recurring
        })
        onClose()
      } catch (_error) {
        console.error('Error saving holiday:', _error)
      } finally {
        setSaving(false)
      }
    } else if (result.isDenied) {
      // Discard changes
      onClose()
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.date) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please fill in all required fields',
        icon: 'error'
      })
      return
    }

    setSaving(true)
    try {
      await onSave({
        name: formData.name.trim(),
        date: formData.date,
        description: formData.description.trim() || undefined,
        is_recurring: formData.is_recurring
      })
    } catch (_error) {
      console.error('Error saving holiday:', _error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-form-modal-title"
    >
      <div
        className="bg-white rounded-xl p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto shadow-xl border border-neutral-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="holiday-form-modal-title" className="text-xl font-semibold text-neutral-900">
            {holiday ? 'Edit Holiday' : 'Add Holiday'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="text-neutral-500 hover:text-neutral-700 cursor-pointer p-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <i className="fas fa-times text-lg" aria-hidden></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Holiday Name <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="e.g., New Year, Christmas"
              required
              maxLength={100}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Date <span className="text-error">*</span>
            </label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              rows={3}
              placeholder="Optional description..."
              maxLength={500}
            />
          </div>

          <div className="flex items-center">
            <input
              type="checkbox"
              id="is_recurring"
              checked={formData.is_recurring}
              onChange={(e) => setFormData({ ...formData, is_recurring: e.target.checked })}
              className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
            />
            <label htmlFor="is_recurring" className="ml-2 text-sm text-neutral-700">
              Recurring holiday (applies every year)
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !formData.name.trim() || !formData.date}
              className={`px-4 py-2 rounded-lg text-white transition-colors ${saving || !formData.name.trim() || !formData.date
                ? 'bg-neutral-400 cursor-not-allowed'
                : 'bg-primary hover:bg-primary/90 cursor-pointer'
                }`}
            >
              {saving ? 'Saving...' : holiday ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
