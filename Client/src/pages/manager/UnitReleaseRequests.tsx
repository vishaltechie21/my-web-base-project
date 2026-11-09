import { useEffect, useState, useCallback } from 'react'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import { unitReleaseRequestService } from '@crm/deals/api/unitReleaseRequestService'
import type { UnitReleaseRequestWithRelations } from '@crm/deals/unitRelease.types'

export default function UnitReleaseRequests() {
  const { data: profile } = useProfile()
  const [pendingRequests, setPendingRequests] = useState<UnitReleaseRequestWithRelations[]>([])
  const [recentDecisions, setRecentDecisions] = useState<UnitReleaseRequestWithRelations[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [processingAction, setProcessingAction] = useState<{ requestId: string; action: 'approve' | 'reject' } | null>(null)

  const parseRequestReason = (reasonString: string) => {
    const extensionRegex = /^\[EXTENSION\|Date:(.*?)\|Amount:(.*?)\]\s*(.*)$/
    const match = reasonString.match(extensionRegex)
    if (match) {
      return {
        type: 'extension',
        date: match[1],
        amount: match[2],
        reason: match[3]
      }
    }
    return {
      type: 'release',
      reason: reasonString
    }
  }

  const loadRequests = useCallback(async () => {
    if (!profile?.id) return
    setLoading(true)
    setError(null)

    try {
      const [pending, history] = await Promise.all([
        unitReleaseRequestService.getManagerPendingRequests(profile.id),
        unitReleaseRequestService.getManagerRecentDecisions(profile.id)
      ])

      // Filter out extension requests for both lists
      const filteredPending = pending.filter(req => parseRequestReason(req.reason).type !== 'extension')
      const filteredHistory = history.filter(req => parseRequestReason(req.reason).type !== 'extension')

      setPendingRequests(filteredPending)
      setRecentDecisions(filteredHistory)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load release requests')
    } finally {
      setLoading(false)
    }
  }, [profile?.id])

  useEffect(() => {
    void loadRequests()
  }, [loadRequests])

  const handleDecision = async (
    request: UnitReleaseRequestWithRelations,
    action: 'approve' | 'reject'
  ) => {
    if (!profile) return

    // Prevent processing if already processing this request (any action)
    if (processingAction?.requestId === request.id) {
      return
    }

    if (action === 'approve') {
      const result = await Swal.fire({
        title: 'Approve Release',
        html: `
          <div class="text-left space-y-3">
            <div>
              <label class="block text-sm font-medium text-neutral-700 mb-1">Decision Notes (optional)</label>
              <textarea id="releaseDecisionNotes" class="w-full border border-neutral-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary" rows="3" placeholder="Add a note for the agent"></textarea>
            </div>
          </div>
        `,
        focusConfirm: false,
        showCancelButton: true,
        confirmButtonColor: '#2563eb',
        cancelButtonColor: '#9ca3af',
        icon: 'question',
        preConfirm: () =>
          (document.getElementById('releaseDecisionNotes') as HTMLTextAreaElement)?.value ?? ''
      })

      if (!result.isConfirmed) {
        return
      }

      // Set processing state
      setProcessingAction({ requestId: request.id, action: 'approve' })

      try {
        await unitReleaseRequestService.decideReleaseRequest(
          {
            requestId: request.id,
            action,
            decisionNotes:
              typeof result.value === 'string' && result.value.trim().length > 0
                ? result.value.trim()
                : undefined
          },
          profile
        )
        void Swal.fire({
          title: 'Release Approved',
          text: 'Unit has been released successfully.',
          icon: 'success',
          confirmButtonColor: '#2563eb'
        })
        void loadRequests()
      } catch (err) {
        void Swal.fire({
          title: 'Failed to Approve',
          text: err instanceof Error ? err.message : 'Unable to approve release request.',
          icon: 'error'
        })
      } finally {
        // Clear processing state
        setProcessingAction(null)
      }
      return
    }

    const rejection = await Swal.fire({
      title: 'Reject Release Request',
      input: 'textarea',
      inputLabel: 'Decision Notes (optional)',
      inputPlaceholder: 'Let the agent know why this was rejected.',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#9ca3af',
      icon: 'warning'
    })

    if (!rejection.isConfirmed) {
      return
    }

    // Set processing state
    setProcessingAction({ requestId: request.id, action: 'reject' })

    try {
      await unitReleaseRequestService.decideReleaseRequest(
        {
          requestId: request.id,
          action,
          decisionNotes: typeof rejection.value === 'string' ? rejection.value : undefined
        },
        profile
      )
      void Swal.fire({
        title: 'Request Rejected',
        text: 'The agent will be notified.',
        icon: 'success',
        confirmButtonColor: '#2563eb'
      })
      void loadRequests()
    } catch (err) {
      void Swal.fire({
        title: 'Failed to Reject',
        text: err instanceof Error ? err.message : 'Unable to reject this request.',
        icon: 'error'
      })
    } finally {
      // Clear processing state
      setProcessingAction(null)
    }
  }

  const renderRequestCard = (request: UnitReleaseRequestWithRelations) => {
    const unitName = request.plot?.plot_number ?? request.plot_id
    const agentName = request.requested_by_user?.name ?? 'Agent'
    const leadName = request.lead?.full_name ?? request.lead_id
    const projectName = request.plot?.projects?.name ?? null
    const blockName = request.plot?.blocks?.name ?? null
    const requestDetails = parseRequestReason(request.reason)

    return (
      <div
        key={request.id}
        className="bg-white border border-neutral-200 rounded-xl p-5 shadow-sm flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-neutral-900">{unitName}</h3>
            <div className="flex flex-col gap-1 mt-1">
              {projectName && (
                <p className="text-sm font-medium text-neutral-700">Project: {projectName}</p>
              )}
              {blockName && (
                <p className="text-sm text-neutral-600">Block/Section: {blockName}</p>
              )}
              <p className="text-sm text-neutral-500">Lead: {leadName}</p>
            </div>
          </div>
          <span className="text-xs text-neutral-500">
            {new Date(request.requested_at).toLocaleString()}
          </span>
        </div>
        <div className="text-sm text-neutral-700">
          <p className="font-medium text-neutral-800 mb-1">
            {requestDetails.type === 'extension' ? 'Extension Request' : 'Reason'}
          </p>
          {requestDetails.type === 'extension' && (
            <div className="mb-2 p-2 bg-blue-50 rounded border border-blue-100">
              <p><strong>New Valid Till:</strong> {new Date(requestDetails.date as string).toLocaleDateString()}</p>
              <p><strong>Extension Amount:</strong> {requestDetails.amount}</p>
            </div>
          )}
          <p>{requestDetails.reason}</p>
        </div>
        <div className="flex items-center justify-between text-sm text-neutral-600">
          <p>
            Raised by <span className="font-semibold text-neutral-800">{agentName}</span>
          </p>
          {request.new_lead_id && (
            <p>
              Target Lead ID: <span className="font-semibold">{request.new_lead_id}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3 justify-end">
          <button
            type="button"
            onClick={() => handleDecision(request, 'approve')}
            disabled={processingAction?.requestId === request.id}
            className="px-4 py-2 bg-success text-white rounded-lg text-sm font-semibold hover:bg-success-dark transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {processingAction?.requestId === request.id && processingAction?.action === 'approve' ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                Processing...
              </>
            ) : (
              'Approve'
            )}
          </button>
          <button
            type="button"
            onClick={() => handleDecision(request, 'reject')}
            disabled={processingAction?.requestId === request.id}
            className="px-4 py-2 bg-error text-white rounded-lg text-sm font-semibold hover:bg-error-dark transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {processingAction?.requestId === request.id && processingAction?.action === 'reject' ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                Processing...
              </>
            ) : (
              'Reject'
            )}
          </button>
        </div>
      </div >
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-unlock text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Unit Release Requests</h1>
            <p className="text-neutral-600 text-lg">
              Review release requests raised by your agents and keep inventory on track.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-error-light bg-error-light/30 p-4 text-error">
          {error}
        </div>
      )}

      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-inbox text-primary mr-2"></i>
            Pending Approval
          </h2>
          {loading && (
            <span className="text-sm text-neutral-500 flex items-center">
              <i className="fas fa-spinner fa-spin mr-2"></i>
              Loading
            </span>
          )}
        </div>
        {pendingRequests.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-8 text-center text-neutral-500">
            No pending release requests right now.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingRequests.map(renderRequestCard)}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
          <i className="fas fa-history text-primary mr-2"></i>
          Recent Decisions
        </h2>
        {recentDecisions.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-8 text-center text-neutral-500">
            No recent decisions to show.
          </div>
        ) : (
          <div className="space-y-3">
            {recentDecisions.slice(0, 8).map(decision => (
              <div
                key={decision.id}
                className="bg-white border border-neutral-200 rounded-xl p-4 flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-neutral-900">
                    {decision.plot?.plot_number ?? decision.plot_id}
                  </p>
                  <div className="flex flex-col gap-0.5 mt-1">
                    {decision.plot?.projects?.name && (
                      <p className="text-xs text-neutral-600">Project: {decision.plot.projects.name}</p>
                    )}
                    {decision.plot?.blocks?.name && (
                      <p className="text-xs text-neutral-600">Block/Section: {decision.plot.blocks.name}</p>
                    )}
                    <p className="text-sm text-neutral-500">
                      {decision.status === 'approved' ? 'Approved' : 'Rejected'} •{' '}
                      {decision.requested_by_user?.name ?? 'Agent'}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-neutral-500">
                  {decision.decided_at ? new Date(decision.decided_at).toLocaleString() : 'Awaiting'}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

