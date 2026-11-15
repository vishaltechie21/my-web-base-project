import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import { SupportTicketService } from '@shared/api/supportTicketService'
import type { LeaveRequest } from '@hrms/types'
import type { SupportTicket } from '@shared/types/ticket'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { EmptyState } from '@shared/components/ui/EmptyState'

export type UnifiedRequestType = 'leave' | 'ticket' | 'attendance' | 'profile'
export type UnifiedStatus = 'pending' | 'approved' | 'rejected' | 'in_progress' | 'cancelled'

export interface UnifiedRequest {
  id: string
  referenceId: string
  type: UnifiedRequestType
  title: string
  category: string
  appliedDate: string
  periodOrDetail: string
  status: UnifiedStatus
  reason?: string
  approver?: string
  priority?: string
}

export default function MyRequests() {
  const { data: profile } = useProfile()
  const [selectedType, setSelectedType] = useState<UnifiedRequestType | 'all'>('all')
  const [selectedStatus, setSelectedStatus] = useState<UnifiedStatus | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeRequest, setActiveRequest] = useState<UnifiedRequest | null>(null)

  const leaveService = useMemo(() => (profile ? new LeaveService(profile) : null), [profile])

  // 1. Fetch Leaves
  const { data: leaves = [], isLoading: leavesLoading } = useQuery<LeaveRequest[]>({
    queryKey: ['my-leaves-requests', profile?.id],
    queryFn: async () => {
      if (!profile || !leaveService) return []
      return await leaveService.getLeaveRequests({
        userId: profile.id,
        organizationId: profile.organization_id || undefined,
      })
    },
    enabled: Boolean(profile?.id && leaveService),
  })

  // 2. Fetch Support Tickets
  const { data: tickets = [], isLoading: ticketsLoading } = useQuery<SupportTicket[]>({
    queryKey: ['my-tickets-requests', profile?.id],
    queryFn: async () => {
      if (!profile) return []
      return await SupportTicketService.getMyTickets(profile.id)
    },
    enabled: Boolean(profile?.id),
  })

  const isLoading = leavesLoading || ticketsLoading

  // 3. Unify into a single normalized data stream
  const allRequests = useMemo<UnifiedRequest[]>(() => {
    const list: UnifiedRequest[] = []

    // Map Leaves
    leaves.forEach((l) => {
      let status: UnifiedStatus = 'pending'
      if (l.status === 'approved') status = 'approved'
      else if (l.status === 'rejected') status = 'rejected'
      else if (l.status === 'cancelled') status = 'cancelled'

      list.push({
        id: `leave-${l.id}`,
        referenceId: `LV-${l.id.slice(0, 6).toUpperCase()}`,
        type: 'leave',
        title: l.leave_type?.name || 'Leave Request',
        category: 'Time Off',
        appliedDate: l.created_at,
        periodOrDetail: `${l.start_date} to ${l.end_date} (${l.total_days || 1} days)`,
        status,
        reason: l.reason,
        approver: 'Reporting Manager',
      })
    })

    // Map Tickets
    tickets.forEach((t) => {
      let status: UnifiedStatus = 'pending'
      if (t.status === 'resolved' || t.status === 'closed') status = 'approved'
      else if (t.status === 'in_progress') status = 'in_progress'
      else if (t.status === 'cancelled') status = 'cancelled'

      list.push({
        id: `ticket-${t.id}`,
        referenceId: t.ticket_number || `TKT-${t.id.slice(0, 6).toUpperCase()}`,
        type: 'ticket',
        title: t.subject,
        category: t.category || 'Helpdesk',
        appliedDate: t.created_at,
        periodOrDetail: `Priority: ${t.priority.toUpperCase()}`,
        status,
        reason: t.description,
        priority: t.priority,
        approver: t.assignee?.name || 'Support Queue',
      })
    })

    // Sort newest first
    return list.sort((a, b) => new Date(b.appliedDate).getTime() - new Date(a.appliedDate).getTime())
  }, [leaves, tickets])

  // Filtered requests
  const filteredRequests = useMemo(() => {
    return allRequests.filter((item) => {
      const matchesType = selectedType === 'all' || item.type === selectedType
      const matchesStatus = selectedStatus === 'all' || item.status === selectedStatus
      const matchesSearch =
        searchQuery.trim() === '' ||
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.referenceId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase())
      return matchesType && matchesStatus && matchesSearch
    })
  }, [allRequests, selectedType, selectedStatus, searchQuery])

  // Stats
  const stats = useMemo(() => {
    const total = allRequests.length
    const pending = allRequests.filter((r) => r.status === 'pending').length
    const inProgress = allRequests.filter((r) => r.status === 'in_progress').length
    const approved = allRequests.filter((r) => r.status === 'approved').length
    return { total, pending, inProgress, approved }
  }, [allRequests])

  // Table Columns
  const columns: DataTableColumn<UnifiedRequest>[] = [
    {
      key: 'referenceId',
      header: 'Request #',
      cell: (row: UnifiedRequest) => (
        <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 rounded-md">
          {row.referenceId}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type & Module',
      cell: (row: UnifiedRequest) => {
        const typeConfig: Record<UnifiedRequestType, { icon: string; tone: 'teal' | 'blue' | 'purple' | 'amber'; label: string }> = {
          leave: { icon: 'fa-regular fa-calendar-check', tone: 'teal', label: 'Leave' },
          ticket: { icon: 'fa-solid fa-headset', tone: 'blue', label: 'Helpdesk' },
          attendance: { icon: 'fa-regular fa-clock', tone: 'amber', label: 'Attendance' },
          profile: { icon: 'fa-regular fa-user', tone: 'purple', label: 'Profile' },
        }
        const cfg = typeConfig[row.type] || { icon: 'fa-regular fa-file', tone: 'teal', label: row.type }
        return (
          <div className="flex items-center gap-2">
            <i className={`${cfg.icon} text-teal-600 dark:text-teal-400 text-xs`} />
            <span className="font-medium text-xs text-neutral-800 dark:text-neutral-200">{cfg.label}</span>
          </div>
        )
      },
    },
    {
      key: 'title',
      header: 'Subject / Title',
      cell: (row: UnifiedRequest) => (
        <div className="max-w-xs">
          <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm truncate">{row.title}</p>
          <p className="text-xs text-neutral-400 truncate">{row.periodOrDetail}</p>
        </div>
      ),
    },
    {
      key: 'appliedDate',
      header: 'Applied Date',
      cell: (row: UnifiedRequest) => (
        <span className="text-xs text-neutral-500">
          {new Date(row.appliedDate).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
      ),
    },
    {
      key: 'approver',
      header: 'Reviewer',
      cell: (row: UnifiedRequest) => (
        <span className="text-xs text-neutral-600 dark:text-neutral-300 font-medium">
          {row.approver || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row: UnifiedRequest) => {
        const statusTones: Record<UnifiedStatus, 'neutral' | 'blue' | 'teal' | 'amber' | 'rose'> = {
          pending: 'amber',
          in_progress: 'blue',
          approved: 'teal',
          rejected: 'rose',
          cancelled: 'neutral',
        }
        return (
          <StatusBadge
            label={row.status.replace('_', ' ').toUpperCase()}
            tone={statusTones[row.status] || 'neutral'}
          />
        )
      },
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      cell: (row: UnifiedRequest) => (
        <button
          type="button"
          onClick={() => setActiveRequest(row)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 transition cursor-pointer"
        >
          <i className="fa-regular fa-eye text-xs" />
          <span>View</span>
        </button>
      ),
    },
  ]

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="My Requests & Approvals"
        subtitle="Track real-time status of all your submitted leave applications, support tickets, and profile requests."
        icon="fa-regular fa-paper-plane"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: 'My Requests' },
        ]}
      />

      {/* Stat Cards */}
      <StatCardRow
        items={[
          {
            key: 'total',
            title: 'Total Requests',
            value: stats.total,
            icon: 'fa-regular fa-folder',
            variant: 'primary',
            subtext: 'Lifetime submitted',
          },
          {
            key: 'pending',
            title: 'Pending Approval',
            value: stats.pending,
            icon: 'fa-regular fa-clock',
            variant: stats.pending > 0 ? 'warning' : 'info',
            subtext: 'Awaiting reviewer action',
          },
          {
            key: 'in-progress',
            title: 'In Progress',
            value: stats.inProgress,
            icon: 'fa-solid fa-arrows-rotate',
            variant: 'info',
            subtext: 'Under active review',
          },
          {
            key: 'approved',
            title: 'Approved / Closed',
            value: stats.approved,
            icon: 'fa-regular fa-circle-check',
            variant: 'success',
            subtext: 'Successfully completed',
          },
        ]}
      />

      {/* Filter and Table Container */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 sm:p-6 space-y-4">
        {/* Top Controls: Type Tabs, Status Filter, Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Request Type Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
            {[
              { label: 'All Requests', value: 'all' },
              { label: 'Leaves', value: 'leave' },
              { label: 'Helpdesk Tickets', value: 'ticket' },
            ].map((tab) => {
              const active = selectedType === tab.value
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setSelectedType(tab.value as UnifiedRequestType | 'all')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Status Selector */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as UnifiedStatus | 'all')}
              className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:ring-2 focus:ring-teal-500 outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="approved">Approved / Resolved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>

            {/* Search Input */}
            <div className="relative w-48 sm:w-60">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
              <input
                type="text"
                placeholder="Search requests..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none focus:ring-2 focus:ring-teal-500 text-neutral-800 dark:text-neutral-200 placeholder-neutral-400"
              />
            </div>
          </div>
        </div>

        {/* Rich DataTable */}
        <DataTable
          columns={columns}
          data={filteredRequests}
          loading={isLoading}
          keyExtractor={(item: UnifiedRequest) => item.id}
          emptyState={
            <EmptyState
              icon="fa-regular fa-clipboard"
              title="No requests found"
              description="You have not submitted any requests matching your selected filters."
            />
          }
        />
      </div>

      {/* Request Details Responsive Modal */}
      {activeRequest && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-neutral-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {activeRequest.title}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">Reference ID: {activeRequest.referenceId}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveRequest(null)}
                className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 text-xs">
                <div>
                  <p className="text-neutral-400">Request Type</p>
                  <p className="font-semibold text-neutral-900 dark:text-neutral-100 capitalize mt-0.5">
                    {activeRequest.type} ({activeRequest.category})
                  </p>
                </div>
                <div>
                  <p className="text-neutral-400">Applied Date</p>
                  <p className="font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                    {new Date(activeRequest.appliedDate).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-400">Status</p>
                  <div className="mt-1">
                    <StatusBadge label={activeRequest.status.toUpperCase()} tone="teal" />
                  </div>
                </div>
                <div>
                  <p className="text-neutral-400">Reviewer / Approver</p>
                  <p className="font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                    {activeRequest.approver || '—'}
                  </p>
                </div>
              </div>

              {activeRequest.reason && (
                <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 text-xs space-y-1">
                  <p className="font-semibold text-neutral-700 dark:text-neutral-300">Reason / Description:</p>
                  <p className="text-neutral-600 dark:text-neutral-400 whitespace-pre-wrap leading-relaxed">
                    {activeRequest.reason}
                  </p>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setActiveRequest(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
