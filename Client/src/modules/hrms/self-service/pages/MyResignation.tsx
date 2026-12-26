import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { EssService } from '../api/essService'
import PageHeader from '@shared/components/ui/PageHeader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import FormField from '@shared/components/ui/FormField'
import ConfirmDialog from '@shared/components/ui/ConfirmDialog'
import { Button, Input, Select, Textarea } from '@shared/components/ui'
import { toast } from 'sonner'

const EXIT_REASONS = [
  'Career Growth / Better Opportunity',
  'Higher Education',
  'Relocation',
  'Personal / Family Reasons',
  'Health Reasons',
  'Compensation / Role Alignment',
  'Other',
]

export default function MyResignation() {
  const { data: profile } = useProfile()
  const queryClient = useQueryClient()

  const defaultLwd = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  const [exitDate, setExitDate] = useState(defaultLwd)
  const [exitReason, setExitReason] = useState(EXIT_REASONS[0])
  const [comments, setComments] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  const { data: offboarding, isLoading } = useQuery({
    queryKey: ['ess-offboarding', profile?.id],
    queryFn: () => EssService.getMyOffboarding(),
    enabled: Boolean(profile?.id),
  })

  const submitMutation = useMutation({
    mutationFn: () => EssService.submitResignation({ exit_date: exitDate, exit_reason: exitReason, comments }),
    onSuccess: () => {
      toast.success('Resignation notice submitted to HR')
      setConfirmOpen(false)
      setComments('')
      queryClient.invalidateQueries({ queryKey: ['ess-offboarding'] })
      queryClient.invalidateQueries({ queryKey: ['my-tickets-requests'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to submit resignation'),
  })

  const ob = offboarding as Record<string, unknown> | null

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resignation & Exit"
        subtitle="Submit a resignation notice or track your exit clearance checklist."
        icon="fas fa-door-open"
      />

      {isLoading ? (
        <div className="bg-white p-8 rounded-xl border border-neutral-200 text-center text-xs text-neutral-400">
          Loading exit status...
        </div>
      ) : ob ? (
        <div className="bg-white p-6 rounded-2xl border border-neutral-200/80 shadow-2xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">Active Exit / Offboarding Record</h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Proposed Last Working Day: <strong>{String(ob.exit_date || '').slice(0, 10)}</strong>
              </p>
            </div>
            <StatusBadge label={String(ob.status || 'pending').toUpperCase()} tone={ob.status === 'completed' ? 'teal' : 'amber'} />
          </div>
          <div className="p-4 rounded-xl bg-neutral-50 text-xs space-y-1.5">
            <p><span className="text-neutral-500">Exit Reason:</span> <strong className="text-neutral-900">{String(ob.exit_reason || '—')}</strong></p>
            {Boolean(ob.hr) && (
              <p><span className="text-neutral-500">Assigned HR:</span> <strong className="text-neutral-900">{String((ob.hr as { name?: string }).name || 'HR Team')}</strong></p>
            )}
          </div>
          <div className="grid grid-cols-5 gap-2 pt-2 text-center">
            {['Submitted', 'HR Review', 'Notice Period', 'Clearance', 'F&F'].map((step, idx) => {
              const activeIdx = ob.status === 'completed' ? 4 : ob.status === 'in_progress' ? 2 : 0
              return (
                <div key={step} className="space-y-1">
                  <div className={`h-1.5 rounded-full ${idx <= activeIdx ? 'bg-primary-600' : 'bg-neutral-200'}`} />
                  <p className={`text-[10px] font-semibold ${idx <= activeIdx ? 'text-primary-700' : 'text-neutral-400'}`}>{step}</p>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-2xl border border-neutral-200/80 shadow-2xs max-w-2xl space-y-4">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">Submit Resignation Notice</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Submitting sends a formal notice to HR. Standard notice periods apply per your offer letter.
            </p>
          </div>
          <FormField label="Proposed Last Working Day" required>
            <Input type="date" value={exitDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setExitDate(e.target.value)} />
          </FormField>
          <FormField label="Primary Reason" required>
            <Select value={exitReason} onChange={(e) => setExitReason(e.target.value)}>
              {EXIT_REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Additional Comments">
            <Textarea rows={4} value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Any transition notes or comments for HR..." />
          </FormField>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={!exitDate || !exitReason}>
              Review & Submit Resignation
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        title="Confirm Resignation Submission"
        message={`Are you sure you want to submit your resignation with proposed last working day ${exitDate}?`}
        confirmLabel="Submit Notice"
        tone="danger"
        loading={submitMutation.isPending}
        onConfirm={() => submitMutation.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}
