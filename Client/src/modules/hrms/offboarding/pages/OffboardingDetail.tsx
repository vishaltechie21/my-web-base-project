import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { OffboardingService } from '@hrms/offboarding/api/offboardingService'
import type { ChecklistItem, OffboardingListItem } from '@hrms/types'
import Loader from '@shared/components/Loader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import Swal from 'sweetalert2'

export default function OffboardingDetail() {
  const { id } = useParams<{ id: string }>()
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [offboarding, setOffboarding] = useState<OffboardingListItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  const allowedRoles = useMemo(() => ['administrator', 'organization', 'hr', 'manager', 'agent'], [])

  const refreshData = useCallback(async () => {
    if (!id || !profile || !allowedRoles.includes(profile.role)) {
      return
    }

    setLoading(true)
    setError(null)
    try {
      const record = await OffboardingService.getOffboardingById(id)
      setOffboarding(record)
    } catch (err) {
      console.error('Error loading offboarding:', err)
      setError(err instanceof Error ? err.message : 'Failed to load offboarding')
    } finally {
      setLoading(false)
    }
  }, [id, profile, allowedRoles])

  useEffect(() => {
    refreshData()
  }, [refreshToken, refreshData])

  const isAssignedHr = profile && offboarding ? profile.role === 'hr' && offboarding.assigned_hr_id === profile.id : false
  const isAdminOrOrg = profile ? ['administrator', 'organization'].includes(profile.role) : false
  const canManage = isAdminOrOrg || isAssignedHr

  const canStart = offboarding && canManage && offboarding.status === 'pending'
  const canFinalize = offboarding && canManage && offboarding.status === 'in_progress'
  const canReject = offboarding && canManage && ['pending', 'in_progress'].includes(offboarding.status)
  const canUpdateChecklist = offboarding && canManage && offboarding.status === 'in_progress'

  const checklistItems: ChecklistItem[] = useMemo(
    () => offboarding?.checklist_template?.items || [],
    [offboarding?.checklist_template?.items]
  )

  const completedItems = useMemo(() => {
    if (!offboarding) {
      return 0
    }
    return Object.values(offboarding.progress || {}).filter((entry) => entry?.completed).length
  }, [offboarding])

  const handleRefresh = () => setRefreshToken((token) => token + 1)

  const handleStart = async () => {
    if (!offboarding || !canStart) return
    setActionLoading(true)
    try {
      await OffboardingService.startOffboarding(offboarding.id)
      handleRefresh()
    } catch (err) {
      console.error('Error starting offboarding:', err)
      setError(err instanceof Error ? err.message : 'Failed to start offboarding')
    } finally {
      setActionLoading(false)
    }
  }

  const handleFinalize = async () => {
    if (!offboarding || !canFinalize) return
    const result = await Swal.fire({
      title: 'Finalize Offboarding?',
      text: 'This will finalize the offboarding process and deactivate the employee\'s access. This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, finalize',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#22c55e'
    })
    if (!result.isConfirmed) return
    setActionLoading(true)
    try {
      await OffboardingService.finalizeOffboarding(offboarding.id)
      handleRefresh()
    } catch (err) {
      console.error('Error finalizing offboarding:', err)
      setError(err instanceof Error ? err.message : 'Failed to finalize offboarding')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReject = async () => {
    if (!offboarding || !canReject) return
    const result = await Swal.fire({
      title: 'Reject Offboarding?',
      text: 'Are you sure you want to reject this offboarding process?',
      icon: 'warning',
      input: 'textarea',
      inputLabel: 'Reason for cancellation (optional)',
      inputPlaceholder: 'Enter reason...',
      showCancelButton: true,
      confirmButtonText: 'Yes, reject',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444'
    })
    if (!result.isConfirmed) return
    const reason = (result.value as string) || undefined
    setActionLoading(true)
    try {
      await OffboardingService.rejectOffboarding(offboarding.id, reason)
      handleRefresh()
    } catch (err) {
      console.error('Error rejecting offboarding:', err)
      setError(err instanceof Error ? err.message : 'Failed to reject offboarding')
    } finally {
      setActionLoading(false)
    }
  }

  const toggleChecklistItem = async (itemId: string, completed: boolean) => {
    if (!offboarding || !canUpdateChecklist) {
      return
    }

    setActionLoading(true)
    try {
      await OffboardingService.completeChecklistItem(offboarding.id, itemId, completed)
      handleRefresh()
    } catch (err) {
      console.error('Error updating checklist item:', err)
      setError(err instanceof Error ? err.message : 'Failed to update checklist item')
    } finally {
      setActionLoading(false)
    }
  }

  if (!profile || !allowedRoles.includes(profile.role)) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-ban text-error text-2xl" aria-hidden="true"></i>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
        <p className="text-sm sm:text-base text-neutral-600">You do not have permission to view this offboarding.</p>
      </div>
    )
  }

  if (loading) {
    return <Loader />
  }

  if (!offboarding) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center text-neutral-600">
        <p className="text-base sm:text-lg font-semibold text-neutral-800 mb-2">Offboarding not found</p>
        <p className="text-sm sm:text-base">Please return to the offboarding list and select a valid record.</p>
        <button
          type="button"
          onClick={() => navigate('/hrms/offboarding')}
          className="mt-6 inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
        >
          <i className="fas fa-arrow-left" aria-hidden="true"></i>
          Back to Offboarding
        </button>
      </div>
    )
  }

  // Reject Modal
  if (showRejectModal) {
    const confirmReject = async (event?: MouseEvent<HTMLButtonElement>) => {
      if (event) event.preventDefault()
      if (!offboarding || !canReject) return
      setShowRejectModal(false)
      setActionLoading(true)
      try {
        await OffboardingService.rejectOffboarding(offboarding.id, rejectReason || undefined)
        handleRefresh()
      } catch (err) {
        console.error('Error rejecting offboarding:', err)
        setError(err instanceof Error ? err.message : 'Failed to reject offboarding')
      } finally {
        setActionLoading(false)
      }
    }

    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
        <div
          className="absolute inset-0 backdrop-blur-sm transition-opacity"
          style={{
            backgroundColor: 'var(--color-background-overlay)',
            backdropFilter: 'blur(4px)'
          }}
          onClick={() => setShowRejectModal(false)}
          aria-hidden="true"
        />
        <div className="relative bg-white rounded-xl shadow-xl max-w-md w-full transform transition-all">
          <div className="px-4 sm:px-6 py-4 border-b border-neutral-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-error/10 rounded-full flex items-center justify-center shrink-0">
                <i className="fa-solid fa-times-circle text-error text-lg" aria-hidden></i>
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-neutral-900">Reject Offboarding</h3>
            </div>
          </div>
          <div className="px-4 sm:px-6 py-4">
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Provide a reason for cancellation (optional)
            </label>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Enter reason..."
              rows={4}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-base sm:text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-error focus:border-error resize-none"
            />
          </div>
          <div className="px-4 sm:px-6 py-4 bg-neutral-50 rounded-b-xl flex flex-col-reverse sm:flex-row gap-2 sm:gap-3 sm:justify-end">
            <button
              type="button"
              onClick={() => setShowRejectModal(false)}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 transition-colors duration-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmReject}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium text-white bg-error hover:bg-error-dark rounded-lg focus:outline-none focus:ring-2 focus:ring-error focus:ring-offset-2 transition-colors duration-200 cursor-pointer"
            >
              Reject
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6 pt-2 sm:pt-4">
      <div className="mb-5 sm:mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/hrms/offboarding')}
            aria-label="Back to Offboarding"
            className="h-10 w-10 rounded-lg border border-neutral-200 bg-white flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 shrink-0 cursor-pointer"
          >
            <i className="fas fa-arrow-left text-base" aria-hidden="true"></i>
          </button>
          <div className="hidden sm:flex w-11 h-11 bg-primary rounded-xl items-center justify-center shadow-sm shrink-0">
            <i className="fas fa-user-minus text-white text-lg" aria-hidden="true"></i>
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-3xl lg:text-4xl font-bold text-neutral-800 truncate">
              {offboarding.user?.name || 'Employee'}
            </h1>
            <p className="text-neutral-600 text-sm sm:text-base mt-0.5">
              Offboarding overview &amp; checklist progress
            </p>
          </div>
        </div>
        <StatusBadge status={offboarding.status} size="md" className="self-start sm:self-auto" />
      </div>

      {error && (
        <div className="mb-4 sm:mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-sm text-error">
          <i className="fas fa-exclamation-circle mr-2" aria-hidden="true"></i>
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 mb-5 sm:mb-8">
        <div className="bg-background-secondary border border-neutral-200 rounded-xl p-4 sm:p-6 shadow-sm min-w-0">
          <p className="text-neutral-500 text-xs sm:text-sm mb-1">Exit Date</p>
          <p className="text-lg sm:text-2xl font-semibold text-neutral-900">
            {new Date(offboarding.exit_date).toLocaleDateString()}
          </p>
          {offboarding.exit_reason && (
            <p className="text-neutral-500 text-xs sm:text-sm mt-2 sm:mt-3 break-words">
              {offboarding.exit_reason}
            </p>
          )}
        </div>
        <div className="bg-background-secondary border border-neutral-200 rounded-xl p-4 sm:p-6 shadow-sm min-w-0">
          <p className="text-neutral-500 text-xs sm:text-sm mb-1">Assigned HR</p>
          {offboarding.assigned_hr ? (
            <div className="space-y-1 min-w-0">
              <p className="text-base sm:text-xl font-semibold text-neutral-900 break-words">
                {offboarding.assigned_hr.name}
              </p>
              <p className="text-neutral-500 text-xs sm:text-sm break-all">
                {offboarding.assigned_hr.email}
              </p>
            </div>
          ) : (
            <p className="text-neutral-500 text-sm">Not assigned</p>
          )}
        </div>
        <div className="bg-background-secondary border border-neutral-200 rounded-xl p-4 sm:p-6 shadow-sm min-w-0 sm:col-span-2 lg:col-span-1">
          <p className="text-neutral-500 text-xs sm:text-sm mb-1">Checklist Progress</p>
          <p className="text-lg sm:text-2xl font-semibold text-neutral-900 tabular-nums">
            {completedItems}/{checklistItems.length} completed
          </p>
          <p className="text-neutral-500 text-xs sm:text-sm mt-2 sm:mt-3">
            {checklistItems.length ? 'Complete all required items before finalizing.' : 'No checklist items found.'}
          </p>
        </div>
      </div>

      {(canStart || canFinalize || canReject) && (
        <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-sm p-4 sm:p-6 mb-5 sm:mb-8">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-900 mb-3 sm:mb-4">Actions</h2>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
            {canStart && (
              <button
                type="button"
                onClick={handleStart}
                disabled={actionLoading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-info/30 bg-info/10 px-4 py-2.5 text-sm font-medium text-info hover:bg-info/20 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-play" aria-hidden="true"></i>
                Start Offboarding
              </button>
            )}
            {canFinalize && (
              <button
                type="button"
                onClick={handleFinalize}
                disabled={actionLoading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-success/30 bg-success/10 px-4 py-2.5 text-sm font-medium text-success hover:bg-success/20 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-check-circle" aria-hidden="true"></i>
                Finalize Offboarding
              </button>
            )}
            {canReject && (
              <button
                type="button"
                onClick={handleReject}
                disabled={actionLoading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-error/30 bg-error/10 px-4 py-2.5 text-sm font-medium text-error hover:bg-error/20 disabled:cursor-not-allowed cursor-pointer"
              >
                <i className="fas fa-times-circle" aria-hidden="true"></i>
                Reject Offboarding
              </button>
            )}
          </div>
        </div>
      )}

      <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-sm p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-900">Checklist Items</h2>
          <span className="text-xs sm:text-sm text-neutral-500">{checklistItems.length} items</span>
        </div>
        {checklistItems.length === 0 ? (
          <p className="text-sm text-neutral-600">No checklist items were attached to this template.</p>
        ) : (
          <div className="space-y-3">
            {checklistItems.map((item) => {
              const progress = offboarding.progress?.[item.id]
              const isCompleted = Boolean(progress?.completed)
              const isRequired = item.required

              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-neutral-200 bg-white p-3 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={!canUpdateChecklist || actionLoading}
                      onClick={() => toggleChecklistItem(item.id, !isCompleted)}
                      className={`w-6 h-6 mt-0.5 shrink-0 rounded border flex items-center justify-center transition-colors ${
                        isCompleted ? 'bg-primary border-primary text-white' : 'border-neutral-300 text-transparent'
                      } ${canUpdateChecklist ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                      aria-pressed={isCompleted}
                      aria-label={`Mark ${item.title} as completed`}
                    >
                      <i className="fas fa-check text-xs"></i>
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm sm:text-base text-neutral-900 font-medium break-words">
                        {item.title}
                        {isRequired && <span className="ml-2 text-xs text-error font-normal">Required</span>}
                      </p>
                      {item.description && (
                        <p className="text-xs sm:text-sm text-neutral-600 mt-0.5 break-words">{item.description}</p>
                      )}
                      {progress?.completed_at && (
                        <p className="text-xs text-neutral-500 mt-1">
                          Completed on {new Date(progress.completed_at).toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="self-start shrink-0 px-2 py-0.5 rounded bg-neutral-100 text-xs text-neutral-600 capitalize">
                    {item.assignee_role || 'hr'}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

