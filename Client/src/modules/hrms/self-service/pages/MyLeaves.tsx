import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import type { LeaveRequest, LeaveType, LeaveBalance } from '@hrms/types'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import FormField from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import ConfirmDialog from '@shared/components/ui/ConfirmDialog'
import { toast } from 'sonner'
import { Button, Input, Modal, Select, Textarea } from '@shared/components/ui'

function calcDaysInclusive(start: string, end: string): number {
  if (!start || !end) return 0
  const s = new Date(`${start}T00:00:00Z`)
  const e = new Date(`${end}T00:00:00Z`)
  if (e < s) return 0
  return Math.floor((e.getTime() - s.getTime()) / 86400000) + 1
}

export default function MyLeaves() {
  const { data: profile } = useProfile()
  const leaveService = useMemo(() => (profile ? new LeaveService(profile) : null), [profile])

  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [balances, setBalances] = useState<LeaveBalance[]>([])
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [isApplyDrawerOpen, setIsApplyDrawerOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<LeaveRequest | null>(null)

  const [formData, setFormData] = useState({
    leave_type_id: '',
    start_date: new Date().toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0],
    reason: '',
  })

  const loadData = useCallback(async () => {
    if (!profile?.id || !leaveService) return
    setLoading(true)
    const orgId = profile.organization_id || profile.id
    const currentYear = new Date().getFullYear()
    try {
      const [types, reqs, bals] = await Promise.all([
        leaveService.getLeaveTypes(orgId).catch(() => []),
        leaveService.getLeaveRequests({ userId: profile.id }).catch(() => []),
        leaveService.getAllLeaveBalances(profile.id, currentYear).catch(() => []),
      ])
      setLeaveTypes(types || [])
      setRequests(reqs || [])
      setBalances(Array.isArray(bals) ? bals : [])
      setFormData((prev) => ({
        ...prev,
        leave_type_id: prev.leave_type_id || types?.[0]?.id || '',
      }))
    } catch {
      toast.error('Failed to load leave records')
    } finally {
      setLoading(false)
    }
  }, [profile?.id, profile?.organization_id, leaveService])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile?.id || !leaveService) return
    if (formData.end_date < formData.start_date) {
      toast.error('End date cannot be before start date')
      return
    }
    setSubmitting(true)
    const toastId = toast.loading('Submitting leave application...')
    try {
      await leaveService.requestLeave(profile.id, {
        leave_type_id: formData.leave_type_id,
        start_date: formData.start_date,
        end_date: formData.end_date,
        reason: formData.reason.trim(),
      })
      toast.success('Leave application submitted', { id: toastId })
      setIsApplyDrawerOpen(false)
      setFormData({
        leave_type_id: leaveTypes[0]?.id || '',
        start_date: new Date().toISOString().split('T')[0],
        end_date: new Date().toISOString().split('T')[0],
        reason: '',
      })
      loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to apply leave', { id: toastId })
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmCancel = async () => {
    if (!leaveService || !cancelTarget) return
    const toastId = toast.loading('Cancelling leave request...')
    try {
      await leaveService.cancelLeaveRequest(cancelTarget.id)
      toast.success('Leave request cancelled', { id: toastId })
      setCancelTarget(null)
      loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel leave', { id: toastId })
    }
  }

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requests
    return requests.filter((r) => r.status === statusFilter)
  }, [requests, statusFilter])

  const previewDays = calcDaysInclusive(formData.start_date, formData.end_date)
  const selectedBalance = balances.find((b) => b.leave_type_id === formData.leave_type_id)
  const balanceAfter = selectedBalance ? Number(selectedBalance.available_days) - previewDays : null

  const columns: DataTableColumn<LeaveRequest>[] = useMemo(
    () => [
      {
        key: 'leave_type',
        header: 'Leave Type',
        cell: (row: LeaveRequest) => (
          <div className="font-semibold text-neutral-900 text-xs">
            {row.leave_type?.name || 'Leave'}
          </div>
        ),
      },
      {
        key: 'dates',
        header: 'Duration',
        cell: (row: LeaveRequest) => (
          <div className="text-xs text-neutral-700 font-mono">
            {row.start_date} <span className="text-neutral-400">to</span> {row.end_date}
          </div>
        ),
      },
      {
        key: 'days',
        header: 'Days',
        cell: (row: LeaveRequest) => (
          <span className="font-mono font-bold text-neutral-800 text-xs">{row.total_days || 1}</span>
        ),
      },
      {
        key: 'reason',
        header: 'Reason',
        cell: (row: LeaveRequest) => (
          <span className="text-xs text-neutral-600 truncate max-w-xs block">{row.reason || '—'}</span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        cell: (row: LeaveRequest) => {
          const toneMap: Record<string, 'amber' | 'teal' | 'rose' | 'neutral'> = {
            pending: 'amber',
            approved: 'teal',
            rejected: 'rose',
            cancelled: 'neutral',
          }
          return <StatusBadge label={row.status.toUpperCase()} tone={toneMap[row.status] || 'neutral'} />
        },
      },
      {
        key: 'actions',
        header: 'Action',
        align: 'right',
        cell: (row: LeaveRequest) => {
          const isFutureApproved = row.status === 'approved' && row.start_date > new Date().toISOString().slice(0, 10)
          if (row.status === 'pending' || isFutureApproved) {
            return (
              <button
                type="button"
                onClick={() => setCancelTarget(row)}
                className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )
          }
          return <span className="text-[11px] text-neutral-400">—</span>
        },
      },
    ],
    []
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Leaves"
        subtitle="Real-time leave balances, applications, and approval history."
        icon="fas fa-calendar-times"
        actions={
          <button
            type="button"
            onClick={() => setIsApplyDrawerOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-primary-600 text-white font-semibold text-xs hover:bg-primary-700 transition shadow-xs cursor-pointer"
          >
            <i className="fa-solid fa-calendar-plus text-xs" />
            <span>Apply for Leave</span>
          </button>
        }
      />

      {/* Live Leave Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {balances.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-4 bg-white p-4 rounded-xl border border-neutral-200/80 text-xs text-neutral-500">
            No leave balances have been initialized for {new Date().getFullYear()} yet. Contact HR if you expect an allocation.
          </div>
        ) : (
          balances.map((b) => {
            const total = Number(b.allocated_days || 0) + Number(b.carried_forward_days || 0)
            const used = Number(b.used_days || 0)
            const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setFormData((prev) => ({ ...prev, leave_type_id: b.leave_type_id }))
                  setIsApplyDrawerOpen(true)
                }}
                className="p-4 bg-white rounded-xl border border-neutral-200/80 hover:border-primary-400 text-left shadow-2xs transition cursor-pointer"
              >
                <p className="text-xs font-semibold text-neutral-500 truncate">{b.leave_type?.name || 'Leave Type'}</p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-2xl font-black text-neutral-900">{b.available_days}</span>
                  <span className="text-[11px] text-neutral-400">/ {total} available</span>
                </div>
                <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-2.5">
                  <div className="h-full bg-primary-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-[10px] text-neutral-400 mt-1.5">
                  Used {used} • Carry forward {b.carried_forward_days || 0}
                </p>
              </button>
            )
          })
        )}
      </div>

      {/* Leave History Table */}
      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Leave History</h3>
            <p className="text-xs text-neutral-500 mt-0.5">Review submitted applications and cancel pending requests.</p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {['all', 'pending', 'approved', 'rejected', 'cancelled'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize whitespace-nowrap transition cursor-pointer ${
                  statusFilter === s ? 'bg-primary-600 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredRequests}
          loading={loading}
          searchPlaceholder="Search leave history..."
          emptyMessage="No leave requests match this filter."
          mobileFallback={true}
        />
      </div>

      {/* Apply Leave Modal */}
      {isApplyDrawerOpen && (
        <Modal
          isOpen
          onClose={() => setIsApplyDrawerOpen(false)}
          title="Apply for Leave"
          subtitle="Submit a time-off application to your reporting manager."
          size="md"
          closeOnBackdrop={false}
        >
          <form onSubmit={handleApply} className="space-y-3">
            <FormField label="Select Leave Type" required>
              <Select
                value={formData.leave_type_id}
                onChange={(e) => setFormData({ ...formData, leave_type_id: e.target.value })}
                required
              >
                {leaveTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name} (Max {lt.max_days_per_year} days/yr)
                  </option>
                ))}
              </Select>
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Start Date" required>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  required
                  className="font-mono"
                />
              </FormField>
              <FormField label="End Date" required>
                <Input
                  type="date"
                  value={formData.end_date}
                  min={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  required
                  className="font-mono"
                />
              </FormField>
            </div>

            {/* Live Days & Balance Preview */}
            {previewDays > 0 && (
              <div className={`p-3 rounded-lg border text-xs flex items-center justify-between ${balanceAfter !== null && balanceAfter < 0 ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-primary-50/60 border-primary-200 text-primary-900'}`}>
                <span>Requested duration: <strong>{previewDays} day{previewDays > 1 ? 's' : ''}</strong></span>
                {balanceAfter !== null && (
                  <span>
                    Balance after: <strong>{balanceAfter}</strong>
                  </span>
                )}
              </div>
            )}

            <FormField label="Reason for Leave" required>
              <Textarea
                rows={3}
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                required
                placeholder="Provide a clear reason for your manager..."
              />
            </FormField>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-200">
              <Button type="button" onClick={() => setIsApplyDrawerOpen(false)} variant="secondary" size="sm">
                Cancel
              </Button>
              <Button size="sm" type="submit" disabled={submitting || !formData.reason.trim() || previewDays <= 0}>
                {submitting ? 'Submitting...' : 'Submit Application'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        title="Cancel Leave Request"
        message={`Cancel your leave request from ${cancelTarget?.start_date} to ${cancelTarget?.end_date}?`}
        confirmLabel="Yes, Cancel Leave"
        tone="danger"
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  )
}
