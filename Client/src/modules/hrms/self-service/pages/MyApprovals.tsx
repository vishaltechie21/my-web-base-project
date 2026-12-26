import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { EssService, type EssApprovalItem } from '../api/essService'
import PageHeader from '@shared/components/ui/PageHeader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { EmptyState } from '@shared/components/ui/EmptyState'
import { Button, Modal, Textarea } from '@shared/components/ui'
import { toast } from 'sonner'

export default function MyApprovals() {
  const { data: profile } = useProfile()
  const queryClient = useQueryClient()

  const [kindFilter, setKindFilter] = useState<'all' | EssApprovalItem['kind']>('all')
  const [selected, setSelected] = useState<EssApprovalItem | null>(null)
  const [note, setNote] = useState('')

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['ess-approvals', profile?.id],
    queryFn: () => EssService.getApprovalsInbox(),
    enabled: Boolean(profile?.id),
  })

  const decisionMutation = useMutation({
    mutationFn: ({ item, decision, noteText }: { item: EssApprovalItem; decision: 'approve' | 'reject'; noteText?: string }) =>
      EssService.decideApproval(item.kind, item.id, decision, noteText),
    onSuccess: (_res, vars) => {
      toast.success(`Request ${vars.decision === 'approve' ? 'approved' : 'rejected'}`)
      setSelected(null)
      setNote('')
      queryClient.invalidateQueries({ queryKey: ['ess-approvals'] })
      queryClient.invalidateQueries({ queryKey: ['ess-home'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Action failed'),
  })

  const filtered = useMemo(() => {
    if (kindFilter === 'all') return items
    return items.filter((i) => i.kind === kindFilter)
  }, [items, kindFilter])

  const kindTone: Record<EssApprovalItem['kind'], 'teal' | 'amber' | 'purple' | 'blue' | 'rose'> = {
    leave: 'teal',
    regularisation: 'amber',
    profile_change: 'purple',
    loan_request: 'blue',
    resignation: 'rose',
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Approvals Inbox"
        subtitle="Unified queue for leaves, attendance regularisations, profile changes, and loan requests (SoD enforced)."
        icon="fas fa-inbox"
      />

      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {([
            { id: 'all', label: `All (${items.length})` },
            { id: 'leave', label: 'Leaves' },
            { id: 'regularisation', label: 'Regularisations' },
            { id: 'profile_change', label: 'Profile Changes' },
            { id: 'loan_request', label: 'Loans' },
            { id: 'resignation', label: 'Resignations' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                kindFilter === tab.id ? 'bg-primary-600 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <p className="text-xs text-neutral-400 py-8 text-center">Loading approvals...</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="fa-regular fa-circle-check"
            title="All caught up"
            description="No pending approvals match your current filter."
          />
        ) : (
          <div className="divide-y divide-neutral-100">
            {filtered.map((item) => (
              <div key={`${item.kind}-${item.id}`} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded">{item.reference}</span>
                    <StatusBadge label={item.kind.replace('_', ' ').toUpperCase()} tone={kindTone[item.kind]} />
                    <span className="text-xs font-bold text-neutral-900">{item.title}</span>
                  </div>
                  <p className="text-xs text-neutral-600">
                    <strong>{item.requester_name}</strong>{item.requester_dept ? ` (${item.requester_dept})` : ''} • {new Date(item.created_at).toLocaleDateString()}
                  </p>
                  <p className="text-xs text-neutral-500 line-clamp-2">{item.reason || item.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => setSelected(item)}>Review</Button>
                  <button
                    type="button"
                    disabled={decisionMutation.isPending}
                    onClick={() => decisionMutation.mutate({ item, decision: 'reject' })}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={decisionMutation.isPending}
                    onClick={() => decisionMutation.mutate({ item, decision: 'approve' })}
                    className="px-3 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 cursor-pointer"
                  >
                    Approve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <Modal isOpen onClose={() => { setSelected(null); setNote('') }} title={selected.title} subtitle={`${selected.reference} • ${selected.requester_name}`} size="md">
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-neutral-50 whitespace-pre-wrap text-neutral-700">
              {selected.summary || selected.reason}
            </div>
            {selected.kind === 'profile_change' && selected.meta && (
              <div className="p-3 rounded-lg border border-purple-200 bg-purple-50/40 space-y-1">
                <p className="font-bold text-purple-900">Requested Field Update</p>
                <p>Field: <strong>{String(selected.meta.field || '')}</strong></p>
                <p>Old: <span className="text-neutral-500">{String(selected.meta.old_value || '(empty)')}</span></p>
                <p>New: <strong className="text-neutral-900">{String(selected.meta.new_value || '')}</strong></p>
              </div>
            )}
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional reviewer note..." />
            <div className="flex justify-end gap-2 pt-2">
              <Button size="sm" variant="secondary" onClick={() => setSelected(null)}>Cancel</Button>
              <button
                type="button"
                disabled={decisionMutation.isPending}
                onClick={() => decisionMutation.mutate({ item: selected, decision: 'reject', noteText: note })}
                className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
              >
                Reject
              </button>
              <Button size="sm" disabled={decisionMutation.isPending} onClick={() => decisionMutation.mutate({ item: selected, decision: 'approve', noteText: note })}>
                Approve
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
