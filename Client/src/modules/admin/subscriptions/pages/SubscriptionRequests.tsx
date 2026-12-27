import { useCallback, useEffect, useState } from 'react'
import Swal from 'sweetalert2'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import type { OrgSubscriptionRequest, ProcessSubscriptionRequestInput, SubscriptionRequestStatus } from '@shared/types/subscription'
import { formatDate, moduleLabel } from '@shared/utils/subscriptionUtils'
import { Button, DataTable, Modal, ModalActions, PageHeader, ScrollableTabs, StatusBadge, type DataTableColumn } from '@shared/components/ui'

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

const COLUMNS: DataTableColumn<OrgSubscriptionRequest>[] = [
  {
    key: 'organization',
    header: 'Organization',
    render: (_, request) => (
      <div className="min-w-0">
        <div className="font-semibold text-neutral-900">{request.organization?.name ?? 'Unknown organization'}</div>
        <div className="truncate text-xs text-neutral-500">{request.organization?.email ?? request.organization_id}</div>
      </div>
    ),
  },
  { key: 'request_type', header: 'Type', render: (_, request) => requestTypeLabel(request.request_type) },
  { key: 'changes', header: 'Requested Changes', phone: true, render: (_, request) => requestedChanges(request) },
  { key: 'created_at', header: 'Date', render: (_, request) => formatDate(request.created_at) },
  { key: 'status', header: 'Status', render: (_, request) => <StatusBadge status={request.status} /> },
]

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
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <PageHeader
        title="Subscription Requests"
        subtitle="Upgrades, add-ons, removals and renewals asked for by organizations."
        icon="fas fa-inbox"
      />

      <ScrollableTabs
        sticky={false}
        tabs={statusFilters.map((key) => ({ key, label: statusLabel(key) }))}
        activeTab={status}
        onChange={setStatus}
      />

      <DataTable
        data={requests}
        columns={COLUMNS}
        loading={loading}
        showSearch={false}
        emptyTitle="No requests found"
        onRowClick={setSelectedRequest}
        rowActions={(request) =>
          request.status === 'pending' && (
            <div className="flex items-center justify-end gap-1">
              <Button size="xs" onClick={() => void processRequest(request, 'approved')}>Approve</Button>
              <Button size="xs" variant="secondary" onClick={() => void processRequest(request, 'rejected')}>Reject</Button>
            </div>
          )
        }
      />

      {selectedRequest && (
        <Modal
          isOpen
          onClose={() => setSelectedRequest(null)}
          title={requestTypeLabel(selectedRequest.request_type)}
          subtitle={selectedRequest.organization?.name ?? selectedRequest.organization_id}
          size="md"
          footer={
            selectedRequest.status === 'pending' && (
              <ModalActions>
                <Button variant="secondary" onClick={() => void processRequest(selectedRequest, 'rejected')}>Reject</Button>
                <Button onClick={() => void processRequest(selectedRequest, 'approved')}>Approve</Button>
              </ModalActions>
            )
          }
        >
          <div className="space-y-3">
            <DetailItem label="Requested Changes" value={requestedChanges(selectedRequest)} />
            <DetailItem label="Message" value={selectedRequest.message} />
            <DetailItem label="Submitted" value={formatDate(selectedRequest.created_at)} />
            {selectedRequest.admin_response && <DetailItem label="Admin Response" value={selectedRequest.admin_response} />}
          </div>
        </Modal>
      )}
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
