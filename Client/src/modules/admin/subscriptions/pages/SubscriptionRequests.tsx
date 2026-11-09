import { useCallback, useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import type { OrgSubscriptionRequest, ProcessSubscriptionRequestInput, SubscriptionRequestStatus } from '@shared/types/subscription'
import { formatDate, moduleLabel, requestStatusBadgeClass } from '@shared/utils/subscriptionUtils'

const statusFilters: Array<SubscriptionRequestStatus | 'all'> = ['all', 'pending', 'approved', 'rejected']

function statusLabel(status: SubscriptionRequestStatus | 'all'): string {
  return status === 'all' ? 'All' : status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function requestTypeLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function requestedChanges(request: OrgSubscriptionRequest): string {
  if ((request.request_type === 'upgrade' || request.request_type === 'downgrade') && request.requested_plan_template) {
    return request.requested_plan_template.name
  }
  if (request.requested_modules.length > 0) {
    return request.requested_modules.map(moduleLabel).join(', ')
  }
  if (request.requested_plan_template_id) {
    return 'Plan change requested'
  }
  return 'No structured change supplied'
}

export default function SubscriptionRequests() {
  const [requests, setRequests] = useState<OrgSubscriptionRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<SubscriptionRequestStatus | 'all'>('pending')
  const [selectedRequest, setSelectedRequest] = useState<OrgSubscriptionRequest | null>(null)

  const loadRequests = useCallback(async (): Promise<void> => {
    setLoading(true)
    try {
      const rows = await SubscriptionService.getRequests({ status })
      setRequests(rows)
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to load requests', 'error')
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    void loadRequests()
  }, [loadRequests])

  const counts = useMemo(() => {
    return requests.reduce<Record<SubscriptionRequestStatus, number>>((acc, request) => {
      acc[request.status] += 1
      return acc
    }, { pending: 0, approved: 0, rejected: 0 })
  }, [requests])

  async function processRequest(request: OrgSubscriptionRequest, decision: SubscriptionRequestStatus): Promise<void> {
    if (request.status !== 'pending' || decision === 'pending') return
    const result = await Swal.fire<string>({
      title: decision === 'approved' ? 'Approve request?' : 'Reject request?',
      input: 'textarea',
      inputLabel: 'Admin response',
      inputPlaceholder: decision === 'approved' ? 'Optional approval note' : 'Explain why this request is rejected',
      icon: decision === 'approved' ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonText: decision === 'approved' ? 'Approve' : 'Reject',
    })
    if (!result.isConfirmed) return

    const adminResponse = typeof result.value === 'string' && result.value.trim().length > 0 ? result.value.trim() : null
    const payload: ProcessSubscriptionRequestInput = { status: decision }
    if (adminResponse !== null) {
      payload.admin_response = adminResponse
    }

    try {
      await SubscriptionService.processRequest(request.id, payload)
      await loadRequests()
      if (selectedRequest?.id === request.id) {
        setSelectedRequest(null)
      }
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to process request', 'error')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
            <i className="fas fa-inbox" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-neutral-900">Subscription Requests</h1>
            <p className="text-sm text-neutral-500">Review organization requests for upgrades, add-ons, removals, and renewals.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <RequestStat label="Pending" value={counts.pending} icon="fas fa-hourglass-half" tone="warning" />
        <RequestStat label="Approved" value={counts.approved} icon="fas fa-circle-check" tone="success" />
        <RequestStat label="Rejected" value={counts.rejected} icon="fas fa-circle-xmark" tone="error" />
      </div>

      <div className="rounded-lg bg-white shadow-sm ring-1 ring-neutral-200">
        <div className="flex flex-wrap gap-2 border-b border-neutral-100 p-4">
          {statusFilters.map((item) => (
            <button key={item} type="button" onClick={() => setStatus(item)} className={`rounded-lg px-3 py-2 text-xs font-bold ${status === item ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'}`}>
              {statusLabel(item)}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-5 py-3">Organization</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Requested Changes</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading ? [1, 2, 3].map((item) => (
                <tr key={item} className="animate-pulse"><td colSpan={6} className="px-5 py-5"><div className="h-4 rounded bg-neutral-100" /></td></tr>
              )) : requests.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-neutral-500">No requests found.</td></tr>
              ) : requests.map((request) => (
                <tr key={request.id} onClick={() => setSelectedRequest(request)} className="cursor-pointer hover:bg-neutral-50">
                  <td className="px-5 py-4">
                    <div className="font-semibold text-neutral-900">{request.organization?.name ?? 'Unknown organization'}</div>
                    <div className="text-xs text-neutral-500">{request.organization?.email ?? request.organization_id}</div>
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-neutral-800">{requestTypeLabel(request.request_type)}</td>
                  <td className="max-w-md px-5 py-4 text-sm text-neutral-600">{requestedChanges(request)}</td>
                  <td className="px-5 py-4"><span className={`rounded-full px-2 py-1 text-xs font-bold ${requestStatusBadgeClass(request.status)}`}>{statusLabel(request.status)}</span></td>
                  <td className="px-5 py-4 text-sm text-neutral-600">{formatDate(request.created_at)}</td>
                  <td className="px-5 py-4">
                    {request.status === 'pending' ? (
                      <div className="flex gap-2">
                        <button type="button" onClick={(event) => { event.stopPropagation(); void processRequest(request, 'approved') }} className="rounded-lg bg-success px-3 py-1.5 text-xs font-bold text-white hover:opacity-90">Approve</button>
                        <button type="button" onClick={(event) => { event.stopPropagation(); void processRequest(request, 'rejected') }} className="rounded-lg bg-error px-3 py-1.5 text-xs font-bold text-white hover:opacity-90">Reject</button>
                      </div>
                    ) : <span className="text-xs text-neutral-500">Processed</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedRequest && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-100 p-5">
              <div>
                <h2 className="text-xl font-bold text-neutral-900">{requestTypeLabel(selectedRequest.request_type)}</h2>
                <p className="text-sm text-neutral-500">{selectedRequest.organization?.name ?? selectedRequest.organization_id}</p>
              </div>
              <button type="button" onClick={() => setSelectedRequest(null)} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-50"><i className="fas fa-times" /></button>
            </div>
            <div className="space-y-4 p-5">
              <DetailItem label="Requested Changes" value={requestedChanges(selectedRequest)} />
              <DetailItem label="Message" value={selectedRequest.message} />
              <DetailItem label="Submitted" value={formatDate(selectedRequest.created_at)} />
              {selectedRequest.admin_response && <DetailItem label="Admin Response" value={selectedRequest.admin_response} />}
            </div>
            {selectedRequest.status === 'pending' && (
              <div className="flex justify-end gap-3 border-t border-neutral-100 p-5">
                <button type="button" onClick={() => void processRequest(selectedRequest, 'rejected')} className="rounded-lg border border-error px-4 py-2 text-sm font-semibold text-error hover:bg-error/5">Reject</button>
                <button type="button" onClick={() => void processRequest(selectedRequest, 'approved')} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">Approve</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function RequestStat({ label, value, icon, tone }: { label: string; value: number; icon: string; tone: 'success' | 'warning' | 'error' }) {
  const toneClass = tone === 'success' ? 'bg-success/10 text-success' : tone === 'error' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'
  return (
    <div className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-neutral-200">
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${toneClass}`}><i className={icon} /></div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</div>
          <div className="text-2xl font-bold text-neutral-900">{value}</div>
        </div>
      </div>
    </div>
  )
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-neutral-50 p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</div>
      <div className="mt-1 whitespace-pre-wrap text-sm font-medium text-neutral-800">{value}</div>
    </div>
  )
}
