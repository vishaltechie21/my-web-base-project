import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { SupportTicketService } from '@shared/api/supportTicketService'
import type { SupportTicket, TicketWithMessages, TicketPriority, TicketStatus } from '@shared/types/ticket'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import FormField from '@shared/components/ui/FormField'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { toast } from 'sonner'

const TICKET_CATEGORIES = [
  'IT Support',
  'HR Query',
  'Leaves & Attendance',
  'Facilities & Admin',
  'Access & Hardware',
  'Other',
]

export default function MyHelpdesk() {
  const { data: profile } = useProfile()
  const queryClient = useQueryClient()

  const [selectedStatus, setSelectedStatus] = useState<TicketStatus | 'all'>('all')
  const [selectedPriority, setSelectedPriority] = useState<TicketPriority | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Create Ticket Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState(TICKET_CATEGORIES[0])
  const [priority, setPriority] = useState<TicketPriority>('medium')
  const [description, setDescription] = useState('')

  // Active Ticket Modal/Drawer State
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null)
  const [replyMessage, setReplyMessage] = useState('')

  // 1. Fetch Tickets
  const { data: ticketsData, isLoading } = useQuery({
    queryKey: ['my-support-tickets', profile?.id],
    queryFn: async () => {
      if (!profile) return { tickets: [] }
      return await SupportTicketService.getTickets({
        created_by: profile.id,
        limit: 100,
      })
    },
    enabled: !!profile?.id,
  })

  const tickets = useMemo(() => ticketsData?.tickets || [], [ticketsData])

  // 2. Fetch Active Ticket details (including messages)
  const {
    data: activeTicket,
    isLoading: activeTicketLoading,
    refetch: refetchActiveTicket,
  } = useQuery<TicketWithMessages | null>({
    queryKey: ['ticket-details', activeTicketId],
    queryFn: async () => {
      if (!activeTicketId) return null
      return await SupportTicketService.getTicketById(activeTicketId)
    },
    enabled: !!activeTicketId,
    refetchInterval: activeTicketId ? 5000 : false,
  })

  // Filtered Tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const matchesStatus = selectedStatus === 'all' || t.status === selectedStatus
      const matchesPriority = selectedPriority === 'all' || t.priority === selectedPriority
      const matchesSearch =
        searchQuery.trim() === '' ||
        t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        Boolean(t.ticket_number && t.ticket_number.toLowerCase().includes(searchQuery.toLowerCase())) ||
        Boolean(t.category && t.category.toLowerCase().includes(searchQuery.toLowerCase()))
      return matchesStatus && matchesPriority && matchesSearch
    })
  }, [tickets, selectedStatus, selectedPriority, searchQuery])

  // Stats
  const stats = useMemo(() => {
    const total = tickets.length
    const pending = tickets.filter((t) => t.status === 'pending').length
    const inProgress = tickets.filter((t) => t.status === 'in_progress').length
    const resolved = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length
    return { total, pending, inProgress, resolved }
  }, [tickets])

  // Create Ticket Mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!profile) throw new Error('Not logged in')
      return await SupportTicketService.createTicket({
        subject: subject.trim(),
        category,
        priority,
        description: description.trim(),
      })
    },
    onSuccess: (newTicket) => {
      toast.success(`Ticket ${newTicket.ticket_number || ''} created successfully`)
      setIsCreateOpen(false)
      setSubject('')
      setDescription('')
      setPriority('medium')
      setCategory(TICKET_CATEGORIES[0])
      queryClient.invalidateQueries({ queryKey: ['my-support-tickets'] })
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create ticket')
    },
  })

  // Reply Mutation
  const replyMutation = useMutation({
    mutationFn: async () => {
      if (!activeTicketId || !replyMessage.trim()) return
      return await SupportTicketService.addMessage(activeTicketId, replyMessage.trim())
    },
    onSuccess: () => {
      setReplyMessage('')
      refetchActiveTicket()
      queryClient.invalidateQueries({ queryKey: ['my-support-tickets'] })
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to send reply')
    },
  })

  // Table Columns
  const columns: DataTableColumn<SupportTicket>[] = [
    {
      key: 'ticket_number',
      header: 'Ticket #',
      cell: (row: SupportTicket) => (
        <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 rounded-md">
          {row.ticket_number || `TKT-${row.id.slice(0, 6).toUpperCase()}`}
        </span>
      ),
    },
    {
      key: 'subject',
      header: 'Subject & Description',
      cell: (row: SupportTicket) => (
        <div className="max-w-md">
          <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm truncate">{row.subject}</p>
          <p className="text-xs text-neutral-400 truncate mt-0.5">{row.description}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row: SupportTicket) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
          {row.category || 'General'}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      cell: (row: SupportTicket) => {
        const priorityTones: Record<TicketPriority, 'teal' | 'blue' | 'amber' | 'rose'> = {
          low: 'teal',
          medium: 'blue',
          high: 'amber',
          urgent: 'rose',
        }
        return (
          <StatusBadge
            label={row.priority.toUpperCase()}
            tone={priorityTones[row.priority] || 'neutral'}
          />
        )
      },
    },
    {
      key: 'created_at',
      header: 'Created On',
      cell: (row: SupportTicket) => (
        <span className="text-xs text-neutral-500">
          {new Date(row.created_at).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row: SupportTicket) => {
        const statusTones: Record<TicketStatus, 'amber' | 'blue' | 'teal' | 'neutral' | 'rose'> = {
          pending: 'amber',
          read: 'blue',
          in_progress: 'blue',
          resolved: 'teal',
          closed: 'neutral',
          cancelled: 'rose',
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
      cell: (row: SupportTicket) => (
        <button
          type="button"
          onClick={() => setActiveTicketId(row.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 transition cursor-pointer"
        >
          <span>Open Thread</span>
          <i className="fa-solid fa-chevron-right text-[10px]" />
        </button>
      ),
    },
  ]

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Helpdesk & Support"
        subtitle="Need assistance? Raise tickets for IT, HR, or administrative inquiries and chat with support."
        icon="fa-solid fa-headset"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: 'Helpdesk' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700 transition shadow-sm active:scale-95 cursor-pointer"
          >
            <i className="fa-solid fa-plus" />
            <span>Raise Ticket</span>
          </button>
        }
      />

      {/* Stat Cards */}
      <StatCardRow
        items={[
          {
            key: 'total',
            title: 'Total Tickets',
            value: stats.total,
            icon: 'fa-solid fa-ticket',
            variant: 'primary',
            subtext: 'Lifetime raised',
          },
          {
            key: 'pending',
            title: 'Awaiting Reply',
            value: stats.pending,
            icon: 'fa-regular fa-clock',
            variant: stats.pending > 0 ? 'warning' : 'info',
            subtext: 'In support queue',
          },
          {
            key: 'in-progress',
            title: 'In Progress',
            value: stats.inProgress,
            icon: 'fa-solid fa-arrows-rotate',
            variant: 'info',
            subtext: 'Assigned & active',
          },
          {
            key: 'resolved',
            title: 'Resolved / Closed',
            value: stats.resolved,
            icon: 'fa-regular fa-circle-check',
            variant: 'success',
            subtext: 'Successfully closed',
          },
        ]}
      />

      {/* Filter and Table Container */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 sm:p-6 space-y-4">
        {/* Top Controls: Status Selector, Priority Selector, Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as TicketStatus | 'all')}
              className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:ring-2 focus:ring-teal-500 outline-none capitalize"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>

            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value as TicketPriority | 'all')}
              className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:ring-2 focus:ring-teal-500 outline-none capitalize"
            >
              <option value="all">All Priorities</option>
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div className="relative w-full sm:w-64">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              placeholder="Search tickets..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-neutral-100 dark:bg-neutral-800 border-none focus:ring-2 focus:ring-teal-500 text-neutral-800 dark:text-neutral-200 placeholder-neutral-400"
            />
          </div>
        </div>

        {/* DataTable */}
        <DataTable
          columns={columns}
          data={filteredTickets}
          loading={isLoading}
          keyExtractor={(item: SupportTicket) => item.id}
          emptyState={
            <EmptyState
              icon="fa-solid fa-ticket"
              title="No tickets found"
              description="You have not created any support tickets matching your filters."
              actionLabel="Raise Ticket"
              onAction={() => setIsCreateOpen(true)}
            />
          }
        />
      </div>

      {/* Create Ticket Responsive Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-neutral-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Raise Support Ticket</h3>
                <p className="text-xs text-neutral-500 mt-0.5">Describe your issue or query for IT or HR support.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                createMutation.mutate()
              }}
              className="space-y-4 pt-4"
            >
              <FormField label="Subject" required hint="Brief summary of your request">
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Laptop charger malfunction / Provident fund question"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Category" required>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                  >
                    {TICKET_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Priority" required>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none capitalize"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </FormField>
              </div>

              <FormField label="Detailed Description" required hint="Provide details, error messages, and context.">
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain what happened or what assistance is required..."
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none resize-y"
                />
              </FormField>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || !subject.trim() || !description.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 disabled:opacity-50 transition cursor-pointer"
                >
                  {createMutation.isPending && <i className="fa-solid fa-circle-notch fa-spin text-xs" />}
                  <span>{createMutation.isPending ? 'Submitting...' : 'Submit Ticket'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ticket Details & Conversation Responsive Modal */}
      {activeTicketId && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-xl rounded-t-2xl sm:rounded-2xl bg-white dark:bg-neutral-900 p-6 shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {activeTicket?.subject || 'Ticket Conversation'}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Reference: {activeTicket?.ticket_number || activeTicketId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTicketId(null)}
                className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            {activeTicketLoading && (
              <div className="py-12 text-center text-neutral-400">
                <i className="fa-solid fa-circle-notch fa-spin text-2xl mb-2 text-teal-600" />
                <p className="text-xs">Loading conversation...</p>
              </div>
            )}

            {activeTicket && (
              <div className="flex flex-col flex-1 overflow-hidden space-y-4 pt-4">
                {/* Meta Pill Box */}
                <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/80 dark:border-neutral-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <p className="text-neutral-400">Category</p>
                    <p className="font-semibold text-neutral-800 dark:text-neutral-200">{activeTicket.category || 'General'}</p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Priority</p>
                    <p className="font-semibold capitalize text-neutral-800 dark:text-neutral-200">{activeTicket.priority}</p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Status</p>
                    <p className="font-semibold capitalize text-neutral-800 dark:text-neutral-200">{activeTicket.status}</p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Assigned To</p>
                    <p className="font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                      {activeTicket.assignee?.name || 'Support Queue'}
                    </p>
                  </div>
                </div>

                {/* Original Description */}
                {activeTicket.description && (
                  <div className="p-3.5 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/30">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-1">
                      Original Description
                    </p>
                    <p className="text-xs text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap leading-relaxed">
                      {activeTicket.description}
                    </p>
                  </div>
                )}

                {/* Messages Thread */}
                <div className="flex-1 overflow-y-auto space-y-3 p-1 min-h-[140px] max-h-[300px]">
                  <p className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Conversation History</p>
                  {(!activeTicket.messages || activeTicket.messages.length === 0) && (
                    <div className="text-center py-6 text-neutral-400 text-xs">
                      No replies yet. Our support team will respond shortly.
                    </div>
                  )}
                  {activeTicket.messages?.map((msg) => {
                    const isMe = msg.user_id === profile?.id
                    return (
                      <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                            {isMe ? 'You' : msg.user?.name || 'Support Agent'}
                          </span>
                          <span className="text-[10px] text-neutral-400">
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <div
                          className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
                            isMe
                              ? 'bg-teal-600 text-white rounded-br-none'
                              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-bl-none'
                          }`}
                        >
                          {msg.message}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Reply Input Box */}
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      replyMutation.mutate()
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      placeholder="Type your reply..."
                      value={replyMessage}
                      onChange={(e) => setReplyMessage(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-xs focus:ring-2 focus:ring-teal-500 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={replyMutation.isPending || !replyMessage.trim()}
                      className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 disabled:opacity-50 transition shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {replyMutation.isPending ? (
                        <i className="fa-solid fa-circle-notch fa-spin text-xs" />
                      ) : (
                        <i className="fa-solid fa-paper-plane text-xs" />
                      )}
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
