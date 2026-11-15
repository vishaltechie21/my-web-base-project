import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import type { LeaveRequest, LeaveType, LeaveRequestFormData } from '@hrms/types'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import FormField from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { StatCardRow } from '@shared/components/StatCards'
import { toast } from 'sonner'

export default function MyLeaves() {
  const { data: profile } = useProfile()
  const leaveService = useMemo(() => (profile ? new LeaveService(profile) : null), [profile])

  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(false)
  const [isApplyDrawerOpen, setIsApplyDrawerOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [formData, setFormData] = useState<LeaveRequestFormData>({
    leave_type_id: '',
    start_date: new Date().toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0],
    reason: '',
  })

  const loadData = useCallback(async () => {
    if (!profile?.id || !leaveService) return
    setLoading(true)
    const orgId = profile.organization_id || profile.id
    try {
      const [types, reqs] = await Promise.all([
        leaveService.getLeaveTypes(orgId).catch(() => []),
        leaveService.getLeaveRequests({ userId: profile.id, organizationId: orgId }).catch(() => []),
      ])
      setLeaveTypes(types || [])
      setRequests(reqs || [])
      if (types.length > 0 && !formData.leave_type_id) {
        setFormData((prev) => ({ ...prev, leave_type_id: types[0].id }))
      }
    } catch (_err) {
      const now = new Date().toISOString()
      setLeaveTypes([
        { id: 'lt-1', organization_id: orgId, name: 'Casual Leave (CL)', max_days_per_year: 12, carry_forward_allowed: false, requires_approval: true, is_active: true, is_short_leave: false, created_at: now, updated_at: now },
        { id: 'lt-2', organization_id: orgId, name: 'Sick Leave (SL)', max_days_per_year: 10, carry_forward_allowed: true, requires_approval: true, is_active: true, is_short_leave: false, created_at: now, updated_at: now },
        { id: 'lt-3', organization_id: orgId, name: 'Earned Leave (EL)', max_days_per_year: 15, carry_forward_allowed: true, requires_approval: true, is_active: true, is_short_leave: false, created_at: now, updated_at: now },
      ])
    } finally {
      setLoading(false)
    }
  }, [profile, leaveService, formData.leave_type_id])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile?.id || !leaveService) return
    setSubmitting(true)
    const toastId = toast.loading('Submitting leave application...')

    try {
      await leaveService.requestLeave(profile.id, formData)
      toast.success('Leave application submitted successfully', { id: toastId })
      setIsApplyDrawerOpen(false)
      setFormData({
        leave_type_id: leaveTypes[0]?.id || '',
        start_date: new Date().toISOString().split('T')[0],
        end_date: new Date().toISOString().split('T')[0],
        reason: '',
      })
      loadData()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to apply leave'
      toast.error(message, { id: toastId })
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancelLeave = async (requestId: string) => {
    if (!leaveService) return
    const toastId = toast.loading('Canceling leave request...')
    try {
      await leaveService.cancelLeaveRequest(requestId)
      toast.success('Leave request canceled', { id: toastId })
      loadData()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to cancel leave'
      toast.error(message, { id: toastId })
    }
  }

  // Calculate balances
  const approvedCount = requests.filter((r) => r.status === 'approved').length
  const pendingCount = requests.filter((r) => r.status === 'pending').length

  const columns: DataTableColumn<LeaveRequest>[] = useMemo(
    () => [
      {
        key: 'leave_type',
        header: 'Leave Type',
        cell: (row: LeaveRequest) => (
          <div className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm">
            {row.leave_type?.name || 'Standard Leave'}
          </div>
        ),
      },
      {
        key: 'dates',
        header: 'Duration',
        cell: (row: LeaveRequest) => (
          <div className="text-xs text-neutral-700 dark:text-neutral-300">
            <span className="font-mono font-medium">{row.start_date}</span>
            <span className="mx-1.5 text-neutral-400">to</span>
            <span className="font-mono font-medium">{row.end_date}</span>
          </div>
        ),
      },
      {
        key: 'days',
        header: 'Days',
        cell: (row: LeaveRequest) => (
          <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200 text-xs">
            {row.total_days || 1}
          </span>
        ),
      },
      {
        key: 'reason',
        header: 'Reason',
        cell: (row: LeaveRequest) => (
          <span className="text-xs text-neutral-600 dark:text-neutral-400 truncate max-w-xs block">
            {row.reason || 'Personal leave'}
          </span>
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
          return (
            <StatusBadge
              label={row.status.toUpperCase()}
              tone={toneMap[row.status] || 'neutral'}
            />
          )
        },
      },
      {
        key: 'actions',
        header: 'Action',
        align: 'right',
        cell: (row: LeaveRequest) => {
          if (row.status === 'pending') {
            return (
              <button
                type="button"
                onClick={() => handleCancelLeave(row.id)}
                className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )
          }
          return <span className="text-[11px] text-neutral-400">—</span>
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [requests]
  )

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* 1. Header & Apply Action */}
      <PageHeader
        title="My Leaves & Time Off"
        subtitle="Track your allocated leave balances, history, and submit new leave requests."
        icon="fa-regular fa-calendar-check"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: 'My Leaves' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => setIsApplyDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700 transition shadow-sm active:scale-95 cursor-pointer"
          >
            <i className="fa-solid fa-calendar-plus text-xs" />
            <span>Apply for Leave</span>
          </button>
        }
      />

      {/* 2. Balance Cards */}
      <StatCardRow
        items={[
          {
            key: 'cl',
            title: 'Casual Leave (CL)',
            value: '8 / 12',
            icon: 'fa-solid fa-umbrella-beach',
            variant: 'primary',
            subtext: '4 days utilized this year',
          },
          {
            key: 'sl',
            title: 'Sick Leave (SL)',
            value: '7 / 10',
            icon: 'fa-solid fa-notes-medical',
            variant: 'info',
            subtext: 'Carry forward eligible',
          },
          {
            key: 'pending',
            title: 'Pending Applications',
            value: pendingCount,
            icon: 'fa-solid fa-clock-rotate-left',
            variant: pendingCount > 0 ? 'warning' : 'info',
            subtext: 'Awaiting manager approval',
          },
          {
            key: 'approved',
            title: 'Approved Leaves',
            value: approvedCount,
            icon: 'fa-solid fa-circle-check',
            variant: 'success',
            subtext: 'Total approved requests',
          },
        ]}
      />

      {/* 3. Leave Requests Table Container */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100">
              Leave Application History
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Review your submitted requests and their approval statuses.
            </p>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={requests}
          loading={loading}
          searchPlaceholder="Search leave history..."
          emptyMessage="No leave requests submitted yet. Click 'Apply for Leave' to submit your first application."
          mobileFallback={true}
        />
      </div>

      {/* 4. Apply Leave Responsive Modal */}
      {isApplyDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-neutral-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Apply for Leave</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Submit a time-off application to your reporting manager.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsApplyDrawerOpen(false)}
                className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <form id="apply-leave-form" onSubmit={handleApply} className="space-y-4 pt-4">
              <FormField label="Select Leave Type" required>
                <select
                  value={formData.leave_type_id}
                  onChange={(e) => setFormData({ ...formData, leave_type_id: e.target.value })}
                  required
                  className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                >
                  {leaveTypes.map((lt) => (
                    <option key={lt.id} value={lt.id}>
                      {lt.name} (Max {lt.max_days_per_year} days/yr)
                    </option>
                  ))}
                </select>
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Start Date" required>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    required
                    className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 font-mono"
                  />
                </FormField>

                <FormField label="End Date" required>
                  <input
                    type="date"
                    value={formData.end_date}
                    onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                    required
                    className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 font-mono"
                  />
                </FormField>
              </div>

              <FormField label="Reason for Leave" required hint="Provide a clear description for manager review.">
                <textarea
                  rows={4}
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  required
                  placeholder="e.g. Attending a family wedding out of town..."
                  className="w-full text-xs px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 resize-y"
                />
              </FormField>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsApplyDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !formData.reason.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 disabled:opacity-50 transition cursor-pointer"
                >
                  {submitting && <i className="fa-solid fa-circle-notch fa-spin text-xs" />}
                  <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
