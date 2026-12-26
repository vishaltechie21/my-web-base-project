import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import { SupportTicketService } from '@shared/api/supportTicketService'
import { EssService } from '../api/essService'
import type { SupportTicket, TicketWithMessages, TicketPriority, TicketStatus } from '@shared/types/ticket'
import PageHeader from '@shared/components/ui/PageHeader'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import { StatCardRow } from '@shared/components/StatCards'
import StatusBadge from '@shared/components/ui/StatusBadge'
import FormField from '@shared/components/ui/FormField'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { toast } from 'sonner'
import { Button, Input, Modal, Select, Textarea } from '@shared/components/ui'

const GRIEVANCE_STAGES = ['RECEIVED', 'INVESTIGATION', 'RESOLUTION', 'SATISFIED'] as const

function extractMeta(ticket: unknown): Record<string, unknown> | null {
  const attachments = (ticket as { attachments?: unknown })?.attachments
  if (!Array.isArray(attachments)) return null
  const found = attachments.find((a) => a && typeof a === 'object' && (a as Record<string, unknown>).type === 'ess_meta')
  return (found as Record<string, unknown>) || null
}

export default function MyHelpdesk() {
  const { data: profile } = useProfile()
  const { data: portalSettings } = usePortalSettings()
  const queryClient = useQueryClient()

  const categories = portalSettings?.helpdesk_notifications?.categories?.length
    ? portalSettings.helpdesk_notifications.categories
    : ['IT & Hardware', 'HR & Payroll', 'Leaves & Attendance', 'Administration', 'Facilities']
  const allowAnonymous = portalSettings?.helpdesk_notifications?.allow_anonymous_grievance !== false

  const [selectedStatus, setSelectedStatus] = useState<TicketStatus | 'all'>('all')
  const [selectedPriority, setSelectedPriority] = useState<TicketPriority | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [ticketKind, setTicketKind] = useState<'QUERY' | 'GRIEVANCE' | 'POSH' | 'DATA_REQUEST'>('QUERY')
  const [anonymous, setAnonymous] = useState(false)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState(categories[0])
  const [priority, setPriority] = useState<TicketPriority>('medium')
  const [description, setDescription] = useState('')

  const [activeTicketId, setActiveTicketId] = useState<string | null>(null)
  const [replyMessage, setReplyMessage] = useState('')

  const { data: ticketsData, isLoading } = useQuery({
    queryKey: ['my-support-tickets', profile?.id],
    queryFn: async () => {
      if (!profile) return { tickets: [] }
      return await SupportTicketService.getTickets({ created_by: profile.id, limit: 100 })
    },
    enabled: Boolean(profile?.id),
  })

  const tickets = useMemo(() => ticketsData?.tickets || [], [ticketsData])

  const { data: activeTicket, isLoading: activeTicketLoading, refetch: refetchActiveTicket } = useQuery<TicketWithMessages | null>({
    queryKey: ['ticket-details', activeTicketId],
    queryFn: async () => (activeTicketId ? await SupportTicketService.getTicketById(activeTicketId) : null),
    enabled: Boolean(activeTicketId),
    refetchInterval: activeTicketId ? 5000 : false,
  })

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const matchesStatus = selectedStatus === 'all' || t.status === selectedStatus
      const matchesPriority = selectedPriority === 'all' || t.priority === selectedPriority
      const matchesSearch =
        searchQuery.trim() === '' ||
        t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        Boolean(t.ticket_number && t.ticket_number.toLowerCase().includes(searchQuery.toLowerCase()))
      return matchesStatus && matchesPriority && matchesSearch
    })
  }, [tickets, selectedStatus, selectedPriority, searchQuery])

  const stats = useMemo(() => ({
    total: tickets.length,
    pending: tickets.filter((t) => t.status === 'pending').length,
    inProgress: tickets.filter((t) => t.status === 'in_progress').length,
    resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
  }), [tickets])

  const createMutation = useMutation({
    mutationFn: () =>
      EssService.createTicket({
        subject: subject.trim(),
        category,
        priority,
        description: description.trim(),
        ticket_kind: ticketKind,
        anonymous: ticketKind === 'GRIEVANCE' ? anonymous : false,
      }),
    onSuccess: (newTicket) => {
      toast.success(`Ticket ${newTicket.ticket_number || ''} submitted`)
      setIsCreateOpen(false)
      setSubject('')
      setDescription('')
      setPriority('medium')
      setTicketKind('QUERY')
      setAnonymous(false)
      queryClient.invalidateQueries({ queryKey: ['my-support-tickets'] })
      queryClient.invalidateQueries({ queryKey: ['ess-home'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create ticket'),
  })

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
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to send reply'),
  })

  const stageMutation = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: 'SATISFIED' }) => EssService.updateGrievanceStage(id, stage),
    onSuccess: () => {
      toast.success('Grievance marked as satisfied and closed')
      refetchActiveTicket()
      queryClient.invalidateQueries({ queryKey: ['my-support-tickets'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to confirm satisfaction'),
  })

  const columns: DataTableColumn<SupportTicket>[] = [
    {
      key: 'ticket_number',
      header: 'Ticket #',
      cell: (row) => (
        <span className="font-mono text-xs font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded-md">
          {row.ticket_number || `TKT-${row.id.slice(0, 6).toUpperCase()}`}
        </span>
      ),
    },
    {
      key: 'subject',
      header: 'Subject & Type',
      cell: (row) => {
        const tags = (row as unknown as { tags?: string[] }).tags || []
        const isPosh = tags.includes('posh')
        const isGriev = tags.includes('grievance')
        return (
          <div className="max-w-md space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="font-semibold text-neutral-900 text-xs truncate">{row.subject}</p>
              {isPosh && <StatusBadge label="POSH" tone="rose" />}
              {!isPosh && isGriev && <StatusBadge label="GRIEVANCE" tone="amber" />}
            </div>
            <p className="text-[11px] text-neutral-400 truncate">{row.description}</p>
          </div>
        )
      },
    },
    {
      key: 'priority',
      header: 'Priority',
      cell: (row) => {
        const tone: Record<TicketPriority, 'teal' | 'blue' | 'amber' | 'rose'> = {
          low: 'teal',
          medium: 'blue',
          high: 'amber',
          urgent: 'rose',
        }
        return <StatusBadge label={row.priority.toUpperCase()} tone={tone[row.priority] || 'teal'} />
      },
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => {
        const tone: Record<TicketStatus, 'amber' | 'blue' | 'teal' | 'neutral' | 'rose'> = {
          pending: 'amber',
          read: 'blue',
          in_progress: 'blue',
          resolved: 'teal',
          closed: 'neutral',
          cancelled: 'rose',
        }
        return <StatusBadge label={row.status.replace('_', ' ').toUpperCase()} tone={tone[row.status] || 'neutral'} />
      },
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      cell: (row) => (
        <button
          type="button"
          onClick={() => setActiveTicketId(row.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary-700 bg-primary-50 hover:bg-primary-100 transition cursor-pointer"
        >
          <span>Open</span>
          <i className="fa-solid fa-chevron-right text-[10px]" />
        </button>
      ),
    },
  ]

  const activeMeta = activeTicket ? extractMeta(activeTicket) : null
  const activeStage = activeMeta?.grievance_stage ? String(activeMeta.grievance_stage) : null
  const activeStageIdx = activeStage ? GRIEVANCE_STAGES.indexOf(activeStage as typeof GRIEVANCE_STAGES[number]) : -1

  return (
    <div className="space-y-6">
      <PageHeader
        title="Helpdesk Support"
        subtitle="Raise HR/IT queries, confidential grievances, POSH reports, or data requests."
        icon="fas fa-headset"
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-primary-600 text-white font-semibold text-xs hover:bg-primary-700 transition shadow-xs cursor-pointer"
          >
            <i className="fa-solid fa-plus text-xs" />
            <span>New Ticket</span>
          </button>
        }
      />

      <StatCardRow
        items={[
          { key: 'total', title: 'Total Tickets', value: stats.total, icon: 'fa-solid fa-ticket', variant: 'primary', subtext: 'Submitted by you' },
          { key: 'pending', title: 'Awaiting Reply', value: stats.pending, icon: 'fa-regular fa-clock', variant: stats.pending > 0 ? 'warning' : 'info', subtext: 'In queue' },
          { key: 'in-progress', title: 'In Progress', value: stats.inProgress, icon: 'fa-solid fa-arrows-rotate', variant: 'info', subtext: 'Under review' },
          { key: 'resolved', title: 'Resolved', value: stats.resolved, icon: 'fa-regular fa-circle-check', variant: 'success', subtext: 'Completed' },
        ]}
      />

      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as TicketStatus | 'all')}
              className="px-3 py-1.5 rounded-lg bg-neutral-100 border-none text-xs font-medium text-neutral-700 outline-none"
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
              className="px-3 py-1.5 rounded-lg bg-neutral-100 border-none text-xs font-medium text-neutral-700 outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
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
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-neutral-100 border-none text-neutral-800 placeholder-neutral-400"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredTickets}
          loading={isLoading}
          keyExtractor={(item: SupportTicket) => item.id}
          emptyState={
            <EmptyState
              icon="fa-solid fa-ticket"
              title="No tickets found"
              description="Submit a query, grievance, or data request whenever you need help."
              actionLabel="New Ticket"
              onAction={() => setIsCreateOpen(true)}
            />
          }
        />
      </div>

      {/* Create Ticket Modal */}
      {isCreateOpen && (
        <Modal isOpen onClose={() => setIsCreateOpen(false)} title="New Helpdesk Ticket" subtitle="Choose ticket type — grievances & POSH are routed strictly to HR/IC, never line managers." size="md" closeOnBackdrop={false}>
          <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate() }} className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                { id: 'QUERY', label: 'Query' },
                { id: 'GRIEVANCE', label: 'Grievance' },
                { id: 'POSH', label: 'POSH (IC)' },
                { id: 'DATA_REQUEST', label: 'DPDP Data' },
              ] as const).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setTicketKind(k.id)}
                  className={`px-2 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    ticketKind === k.id ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            {ticketKind === 'POSH' && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
                Confidential POSH case: strictly isolated from line managers and routed directly to HR / Internal Committee.
              </div>
            )}

            {ticketKind === 'GRIEVANCE' && allowAnonymous && (
              <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="w-4 h-4 rounded text-primary-600" />
                <span>Flag as anonymous grievance (identity shielded from team managers)</span>
              </label>
            )}

            <FormField label="Subject" required>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Brief summary..." required />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Category" required>
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Priority" required>
                <Select value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </Select>
              </FormField>
            </div>

            <FormField label="Description" required>
              <Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your request or issue..." required />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending || !subject.trim() || !description.trim()}>
                {createMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Ticket Thread Modal */}
      {activeTicketId && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="relative w-full max-w-xl rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
              <div className="min-w-0 flex-1 pr-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded-md">
                    {activeTicket?.ticket_number || 'TICKET'}
                  </span>
                  <StatusBadge label={activeTicket?.status?.toUpperCase() || 'PENDING'} tone={activeTicket?.status === 'resolved' ? 'teal' : 'amber'} />
                </div>
                <h3 className="text-base font-bold text-neutral-900 truncate">{activeTicket?.subject || 'Loading...'}</h3>
              </div>
              <button type="button" onClick={() => setActiveTicketId(null)} className="p-2 text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer">
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            {activeTicketLoading && <div className="py-10 text-center text-xs text-neutral-400">Loading conversation...</div>}

            {activeTicket && (
              <div className="flex flex-col flex-1 overflow-hidden space-y-4 pt-4">
                {/* 4-Stage Grievance Progress Bar */}
                {activeStageIdx >= 0 && (
                  <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
                    <div className="grid grid-cols-4 gap-1 text-center">
                      {GRIEVANCE_STAGES.map((st, idx) => (
                        <div key={st} className="space-y-1">
                          <div className={`h-1.5 rounded-full ${idx <= activeStageIdx ? 'bg-primary-600' : 'bg-neutral-200'}`} />
                          <p className={`text-[9px] font-bold ${idx <= activeStageIdx ? 'text-primary-700' : 'text-neutral-400'}`}>{st}</p>
                        </div>
                      ))}
                    </div>
                    {activeStage === 'RESOLUTION' && (
                      <Button
                        size="sm"
                        className="w-full"
                        disabled={stageMutation.isPending}
                        onClick={() => stageMutation.mutate({ id: activeTicket.id, stage: 'SATISFIED' })}
                      >
                        Confirm Satisfied & Close Grievance
                      </Button>
                    )}
                  </div>
                )}

                <div className="flex-1 overflow-y-auto space-y-3 p-1 min-h-[140px] max-h-[300px]">
                  {(activeTicket.messages || []).length === 0 ? (
                    <div className="text-center py-6 text-neutral-400 text-xs">No replies yet.</div>
                  ) : (
                    activeTicket.messages?.map((msg) => {
                      const isMe = msg.user_id === profile?.id
                      return (
                        <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                          <span className="text-[10px] text-neutral-400 mb-1 px-1">
                            {isMe ? 'You' : msg.user?.name || 'HR / Support'} • {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <div className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${isMe ? 'bg-primary-600 text-white rounded-br-none' : 'bg-neutral-100 text-neutral-800 rounded-bl-none'}`}>
                            {msg.message}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                <form onSubmit={(e) => { e.preventDefault(); replyMutation.mutate() }} className="flex items-center gap-2 pt-2 border-t border-neutral-200">
                  <Input placeholder="Type your reply..." value={replyMessage} onChange={(e) => setReplyMessage(e.target.value)} className="flex-1" />
                  <Button size="sm" type="submit" disabled={replyMutation.isPending || !replyMessage.trim()}>Send</Button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
