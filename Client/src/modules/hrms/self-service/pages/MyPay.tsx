import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { EssService } from '../api/essService'
import MySalary from '@hrms/payroll/pages/MySalary'
import PageHeader from '@shared/components/ui/PageHeader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import FormField from '@shared/components/ui/FormField'
import { Button, Input, Modal, Select, Textarea } from '@shared/components/ui'
import { toast } from 'sonner'

function maskTail(val: unknown, keep = 4): string {
  const s = String(val ?? '').trim()
  if (!s) return 'Not on file'
  if (s.length <= keep) return '•'.repeat(s.length)
  return `${'•'.repeat(Math.max(4, s.length - keep))}${s.slice(-keep)}`
}

export default function MyPay() {
  const { data: profile } = useProfile()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'salary' | 'loans' | 'statutory'>('salary')

  const [loanModalOpen, setLoanModalOpen] = useState(false)
  const [loanForm, setLoanForm] = useState({
    kind: 'ADVANCE' as 'ADVANCE' | 'LOAN',
    amount: '',
    tenure_months: '3',
    reason: '',
  })

  const { data: loansData, isLoading: loansLoading } = useQuery({
    queryKey: ['ess-loans', profile?.id],
    queryFn: () => EssService.getLoans(),
    enabled: Boolean(profile?.id && tab === 'loans'),
  })

  const loanMutation = useMutation({
    mutationFn: () =>
      EssService.createLoanRequest({
        kind: loanForm.kind,
        amount: Number(loanForm.amount),
        tenure_months: Number(loanForm.tenure_months) || 1,
        reason: loanForm.reason.trim(),
      }),
    onSuccess: () => {
      toast.success('Loan / advance request submitted for approval')
      setLoanModalOpen(false)
      setLoanForm({ kind: 'ADVANCE', amount: '', tenure_months: '3', reason: '' })
      queryClient.invalidateQueries({ queryKey: ['ess-loans'] })
      queryClient.invalidateQueries({ queryKey: ['my-tickets-requests'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to submit request'),
  })

  const withdrawMutation = useMutation({
    mutationFn: (id: string) => EssService.withdrawRequest(id),
    onSuccess: () => {
      toast.success('Request withdrawn')
      queryClient.invalidateQueries({ queryKey: ['ess-loans'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to withdraw'),
  })

  const p = (profile || {}) as unknown as Record<string, unknown>
  const amt = Number(loanForm.amount) || 0
  const tenure = Math.max(1, Number(loanForm.tenure_months) || 1)
  const estEmi = amt > 0 ? Math.round((amt / tenure) * 100) / 100 : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Pay & Loans"
        subtitle="Payslips, salary structure, statutory IDs, and employee loan/advance requests."
        icon="fas fa-wallet"
        actions={
          <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
            {([
              { id: 'salary', label: 'Payslips & Salary' },
              { id: 'loans', label: 'Loans & Advances' },
              { id: 'statutory', label: 'Statutory IDs' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                  tab === t.id ? 'bg-white text-primary-700 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />

      {tab === 'salary' && <MySalary embedded />}

      {tab === 'loans' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900">Loans & Salary Advances</h3>
              <p className="text-xs text-neutral-500">View active deductions, repayment history, or submit a new request.</p>
            </div>
            <Button size="sm" onClick={() => setLoanModalOpen(true)}>
              <i className="fa-solid fa-plus text-xs" />
              <span>Request Advance / Loan</span>
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">Active & Past Loans</h4>
            {loansLoading ? (
              <p className="text-xs text-neutral-400">Loading loans...</p>
            ) : (loansData?.loans || []).length === 0 ? (
              <p className="text-xs text-neutral-500 py-2">No active or past loans on record.</p>
            ) : (
              <div className="space-y-3">
                {loansData?.loans.map((loan) => (
                  <div key={loan.id} className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/60 space-y-2 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <p className="font-bold text-neutral-900">
                          Principal: ₹{Number(loan.principal).toLocaleString('en-IN')} • EMI: ₹{Number(loan.emi).toLocaleString('en-IN')}/mo
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          Start: {loan.start_month}/{loan.start_year} • Outstanding: <strong>₹{Number(loan.outstanding).toLocaleString('en-IN')}</strong>
                        </p>
                      </div>
                      <StatusBadge
                        label={loan.status.toUpperCase()}
                        tone={loan.status === 'active' ? 'teal' : loan.status === 'paused' ? 'amber' : 'neutral'}
                      />
                    </div>
                    {loan.reason && <p className="text-neutral-600">{loan.reason}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">My Loan / Advance Requests</h4>
            {(loansData?.requests || []).length === 0 ? (
              <p className="text-xs text-neutral-500 py-2">No loan or advance requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {loansData?.requests.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-neutral-900">
                        <span className="font-mono text-primary-700 mr-2">{r.ticket_number}</span>
                        {r.subject}
                      </p>
                      <p className="text-[11px] text-neutral-500">{new Date(r.created_at).toLocaleDateString()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={r.status === 'resolved' ? 'APPROVED' : r.status === 'cancelled' ? 'WITHDRAWN' : r.status.toUpperCase()}
                        tone={r.status === 'resolved' ? 'teal' : r.status === 'pending' ? 'amber' : 'neutral'}
                      />
                      {r.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => withdrawMutation.mutate(r.id)}
                          className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'statutory' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { label: 'PAN Number', value: maskTail(p.pan_number), icon: 'fa-id-card' },
            { label: 'Aadhaar Number', value: maskTail(p.aadhaar_number), icon: 'fa-fingerprint' },
            { label: 'UAN (PF)', value: String(p.uan_number || 'Not on file'), icon: 'fa-piggy-bank' },
            { label: 'ESI Number', value: String(p.esi_number || 'Not on file'), icon: 'fa-notes-medical' },
            { label: 'Bank Account', value: maskTail(p.bank_account_number), icon: 'fa-building-columns' },
            { label: 'Bank IFSC / Name', value: `${String(p.bank_ifsc || '—')} ${p.bank_name ? `(${String(p.bank_name)})` : ''}`, icon: 'fa-money-check' },
          ].map((item) => (
            <div key={item.label} className="bg-white p-4 rounded-xl border border-neutral-200/80 shadow-2xs space-y-1">
              <div className="flex items-center gap-2 text-xs text-neutral-500 font-semibold">
                <i className={`fa-solid ${item.icon} text-primary-600`} />
                <span>{item.label}</span>
              </div>
              <p className="text-sm font-mono font-bold text-neutral-900">{item.value}</p>
            </div>
          ))}
        </div>
      )}

      {loanModalOpen && (
        <Modal isOpen onClose={() => setLoanModalOpen(false)} title="Request Salary Advance / Loan" subtitle="Submitted to HR & Finance for review." size="sm">
          <form onSubmit={(e) => { e.preventDefault(); loanMutation.mutate() }} className="space-y-3">
            <FormField label="Type" required>
              <Select value={loanForm.kind} onChange={(e) => setLoanForm({ ...loanForm, kind: e.target.value as 'ADVANCE' | 'LOAN' })}>
                <option value="ADVANCE">Salary Advance</option>
                <option value="LOAN">Employee Loan</option>
              </Select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Amount (₹)" required>
                <Input type="number" min="1" value={loanForm.amount} onChange={(e) => setLoanForm({ ...loanForm, amount: e.target.value })} required />
              </FormField>
              <FormField label="Tenure (Months)" required>
                <Input type="number" min="1" max="60" value={loanForm.tenure_months} onChange={(e) => setLoanForm({ ...loanForm, tenure_months: e.target.value })} required />
              </FormField>
            </div>
            {estEmi > 0 && (
              <div className="p-2.5 rounded-lg bg-primary-50 border border-primary-100 text-xs text-primary-900">
                Estimated monthly EMI: <strong>₹{estEmi.toLocaleString('en-IN')}</strong>
              </div>
            )}
            <FormField label="Reason" required>
              <Textarea rows={3} value={loanForm.reason} onChange={(e) => setLoanForm({ ...loanForm, reason: e.target.value })} required placeholder="Reason for advance or loan..." />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setLoanModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={loanMutation.isPending || amt <= 0 || !loanForm.reason.trim()}>
                {loanMutation.isPending ? 'Submitting...' : 'Submit Request'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
