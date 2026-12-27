import React, { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import { EssService } from '../api/essService'
import Avatar from '@shared/components/Avatar'
import { FormField } from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import PageHeader from '@shared/components/ui/PageHeader'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { toast } from 'sonner'
import { Button, Input, Modal, ModalActions, Textarea, EntryForm } from '@shared/components/ui'

function maskTail(val: unknown, keep = 4): string {
  const s = String(val ?? '').trim()
  if (!s) return 'Not on file'
  if (s.length <= keep) return '•'.repeat(s.length)
  return `${'•'.repeat(Math.max(4, s.length - keep))}${s.slice(-keep)}`
}

const APPROVAL_FIELD_OPTIONS = [
  { id: 'name', label: 'Legal Full Name' },
  { id: 'designation', label: 'Official Designation' },
  { id: 'department', label: 'Department' },
  { id: 'bank_account_number', label: 'Bank Account Number' },
  { id: 'bank_ifsc', label: 'Bank IFSC Code' },
  { id: 'bank_name', label: 'Bank Name' },
  { id: 'pan_number', label: 'PAN Number' },
  { id: 'aadhaar_number', label: 'Aadhaar Number' },
]

export default function MyProfile() {
  const queryClient = useQueryClient()
  const { data: profile, loading: profileLoading, refetch } = useProfile()
  const { data: portalSettings } = usePortalSettings()

  const workflows = portalSettings?.profile_workflows || {
    direct_edit_fields: [
      'phone',
      'emergency_contact_name',
      'emergency_contact_phone',
      'emergency_contact_relation',
      'address',
      'city',
      'state',
      'pincode',
    ],
    approval_required_fields: [
      'name',
      'bank_account_number',
      'bank_ifsc',
      'bank_name',
      'pan_number',
      'aadhaar_number',
      'designation',
      'department',
      'date_of_birth',
    ],
    approval_chain: ['reporting_manager', 'hr'],
  }

  const [formData, setFormData] = useState({
    phone: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relation: '',
  })

  const [savingDirect, setSavingDirect] = useState(false)
  const [requestModalField, setRequestModalField] = useState<{ id: string; label: string; currentValue: string } | null>(null)
  const [requestValue, setRequestValue] = useState('')
  const [requestReason, setRequestReason] = useState('')

  const { data: changeRequests = [], isLoading: reqsLoading } = useQuery({
    queryKey: ['ess-profile-requests', profile?.id],
    queryFn: () => EssService.getProfileRequests(),
    enabled: Boolean(profile?.id),
  })

  const submitRequestMutation = useMutation({
    mutationFn: (payload: { field: string; new_value: string; reason: string }) =>
      EssService.createProfileRequest(payload),
    onSuccess: () => {
      toast.success('Change request submitted to HR for approval')
      setRequestModalField(null)
      setRequestValue('')
      setRequestReason('')
      queryClient.invalidateQueries({ queryKey: ['ess-profile-requests'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to submit change request')
    },
  })

  const withdrawMutation = useMutation({
    mutationFn: (id: string) => EssService.withdrawRequest(id),
    onSuccess: () => {
      toast.success('Change request withdrawn')
      queryClient.invalidateQueries({ queryKey: ['ess-profile-requests'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to withdraw request')
    },
  })

  useEffect(() => {
    if (profile) {
      const p = profile as unknown as Record<string, unknown>
      setFormData({
        phone: String(p.phone || ''),
        address: String(p.address || ''),
        city: String(p.city || ''),
        state: String(p.state || ''),
        pincode: String(p.pincode || ''),
        emergency_contact_name: String(p.emergency_contact_name || ''),
        emergency_contact_phone: String(p.emergency_contact_phone || ''),
        emergency_contact_relation: String(p.emergency_contact_relation || ''),
      })
    }
  }, [profile])

  const isFieldDirect = (id: string) => workflows.direct_edit_fields.includes(id)
  const isFieldApproval = (id: string) => workflows.approval_required_fields.includes(id)

  const handleSaveDirect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile?.id) return

    const payload: Record<string, string> = {}
    for (const [k, v] of Object.entries(formData)) {
      if (isFieldDirect(k)) payload[k] = v
    }

    setSavingDirect(true)
    const toastId = toast.loading('Saving profile updates...')
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${profile.id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok || body.success === false) {
        throw new Error(body.error || 'Failed to update profile')
      }
      await refetch()
      toast.success('Profile updated successfully', { id: toastId })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile', { id: toastId })
    } finally {
      setSavingDirect(false)
    }
  }

  const handleSubmitApprovalRequest = (e: React.FormEvent) => {
    e.preventDefault()
    if (!requestModalField || !requestValue.trim() || !requestReason.trim()) return
    submitRequestMutation.mutate({
      field: requestModalField.id,
      new_value: requestValue.trim(),
      reason: requestReason.trim(),
    })
  }

  if (profileLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading your profile...</p>
      </div>
    )
  }

  const p = (profile || {}) as unknown as Record<string, unknown>
  const pendingCount = changeRequests.filter((r) => r.status === 'pending').length

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        subtitle="Manage your personal information, contact address, and HR-reviewed change requests."
        icon="fas fa-user-circle"
        actions={
          <button
            type="submit"
            form="my-profile-direct-form"
            disabled={savingDirect}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <i className={`fa-solid ${savingDirect ? 'fa-circle-notch fa-spin' : 'fa-floppy-disk'} text-xs`} />
            <span>{savingDirect ? 'Saving...' : 'Save Profile'}</span>
          </button>
        }
      />

      {pendingCount > 0 && (
        <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-clock text-amber-600" />
            <span>You have <strong>{pendingCount}</strong> pending profile change request{pendingCount > 1 ? 's' : ''} under HR review.</span>
          </div>
        </div>
      )}

      {/* Hero Summary Card */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200/80 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar name={profile?.name || 'Employee'} imageSrc={profile?.profile_image} size="xl" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-neutral-900 leading-tight">{profile?.name}</h2>
                <StatusBadge status="active" label={profile?.role || 'Staff'} size="sm" />
              </div>
              <p className="text-xs text-neutral-500 mt-0.5">{profile?.email}</p>
              <div className="flex items-center gap-3 text-xs text-neutral-600 mt-2 flex-wrap">
                <span className="inline-flex items-center gap-1 font-medium">
                  <i className="fa-solid fa-briefcase text-neutral-400" />
                  {String(p.designation || 'Team Member')}
                </span>
                {Boolean(p.department) && (
                  <span className="inline-flex items-center gap-1 font-medium">
                    <i className="fa-solid fa-sitemap text-neutral-400" />
                    {String(p.department)}
                  </span>
                )}
                {Boolean(p.employee_id) && (
                  <span className="inline-flex items-center gap-1 font-mono font-medium">
                    <i className="fa-solid fa-id-badge text-neutral-400" />
                    {String(p.employee_id)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right shrink-0 text-xs">
            <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Date of Joining</span>
            <span className="font-semibold text-neutral-800">
              {p.date_of_joining ? String(p.date_of_joining) : 'Not recorded'}
            </span>
          </div>
        </div>
      </div>

      {/* Form + Approval Required */}
      <EntryForm id="my-profile-direct-form" onSubmit={handleSaveDirect}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
            <div className="border-b border-neutral-100 pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Contact & Address</h3>
                <p className="text-[11px] text-neutral-500">Directly editable fields update immediately.</p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                Direct Edit
              </span>
            </div>

            <FormField label="Phone Number">
              <Input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                disabled={!isFieldDirect('phone')}
              />
            </FormField>

            <FormField label="Address">
              <Textarea
                rows={2}
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                disabled={!isFieldDirect('address')}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="City">
                <Input
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  disabled={!isFieldDirect('city')}
                />
              </FormField>
              <FormField label="State">
                <Input
                  value={formData.state}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  disabled={!isFieldDirect('state')}
                />
              </FormField>
              <FormField label="Pincode">
                <Input
                  value={formData.pincode}
                  onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  disabled={!isFieldDirect('pincode')}
                />
              </FormField>
            </div>

            <div className="pt-2 border-t border-neutral-100 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">Emergency Contact</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FormField label="Contact Name">
                  <Input
                    value={formData.emergency_contact_name}
                    onChange={(e) => setFormData({ ...formData, emergency_contact_name: e.target.value })}
                    disabled={!isFieldDirect('emergency_contact_name')}
                  />
                </FormField>
                <FormField label="Phone">
                  <Input
                    type="tel"
                    value={formData.emergency_contact_phone}
                    onChange={(e) => setFormData({ ...formData, emergency_contact_phone: e.target.value })}
                    disabled={!isFieldDirect('emergency_contact_phone')}
                  />
                </FormField>
                <FormField label="Relation">
                  <Input
                    value={formData.emergency_contact_relation}
                    onChange={(e) => setFormData({ ...formData, emergency_contact_relation: e.target.value })}
                    disabled={!isFieldDirect('emergency_contact_relation')}
                  />
                </FormField>
              </div>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
            <div className="border-b border-neutral-100 pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Identity, Statutory & Bank</h3>
                <p className="text-[11px] text-neutral-500">Sensitive fields require HR review before update.</p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                Approval Required
              </span>
            </div>

            {APPROVAL_FIELD_OPTIONS.map((f) => {
              const rawVal = p[f.id]
              const isSensitive = ['bank_account_number', 'pan_number', 'aadhaar_number'].includes(f.id)
              const display = isSensitive
                ? maskTail(rawVal)
                : String(rawVal || 'Not on file')
              return (
                <div key={f.id} className="p-3 bg-neutral-50 rounded-lg border border-neutral-200/80 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">{f.label}</span>
                    <div className={`text-xs font-bold text-neutral-900 mt-0.5 truncate ${isSensitive ? 'font-mono' : ''}`}>
                      {display}
                    </div>
                  </div>
                  {isFieldApproval(f.id) && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setRequestModalField({ id: f.id, label: f.label, currentValue: display })}
                      className="shrink-0"
                    >
                      Request Change
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </EntryForm>

      {/* Change Request History */}
      <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
        <h3 className="text-sm font-semibold text-neutral-900">Change Request History</h3>
        {reqsLoading ? (
          <p className="text-xs text-neutral-400">Loading history...</p>
        ) : changeRequests.length === 0 ? (
          <p className="text-xs text-neutral-500">No profile change requests submitted yet.</p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {changeRequests.map((r) => {
              const meta = (r.meta || {}) as Record<string, unknown>
              return (
                <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded">{r.ticket_number}</span>
                      <span className="font-semibold text-neutral-900">{r.subject}</span>
                    </div>
                    <p className="text-neutral-600">
                      <span className="text-neutral-400">{String(meta.old_value || '(empty)')}</span>
                      {' → '}
                      <span className="font-semibold text-neutral-900">{String(meta.new_value || '')}</span>
                    </p>
                    <p className="text-[11px] text-neutral-400">Reason: {String(meta.reason || '—')} • {new Date(r.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge
                      label={r.status === 'resolved' ? 'APPROVED' : r.status === 'cancelled' ? 'WITHDRAWN' : r.status.toUpperCase()}
                      tone={r.status === 'resolved' ? 'teal' : r.status === 'pending' ? 'amber' : 'neutral'}
                    />
                    {r.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => withdrawMutation.mutate(r.id)}
                        disabled={withdrawMutation.isPending}
                        className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-md transition cursor-pointer"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Request Change Modal */}
      {Boolean(requestModalField) && (
        <Modal
          isOpen
          onClose={() => setRequestModalField(null)}
          title={`Request Change: ${requestModalField?.label}`}
          subtitle="This update requires HR review and approval."
          size="sm"
          footer={
            <ModalActions>
              <Button type="button" onClick={() => setRequestModalField(null)} variant="secondary" size="sm">
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSubmitApprovalRequest}
                disabled={submitRequestMutation.isPending || !requestValue.trim() || !requestReason.trim()}
              >
                {submitRequestMutation.isPending ? 'Submitting...' : 'Submit for Approval'}
              </Button>
            </ModalActions>
          }
        >
          <form onSubmit={handleSubmitApprovalRequest} className="space-y-3">
            <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
              <span className="text-[11px] text-neutral-400 font-bold uppercase tracking-wider">Current Value</span>
              <div className="text-xs font-semibold text-neutral-700 mt-0.5">{requestModalField?.currentValue}</div>
            </div>
            <FormField label="Proposed New Value" required>
              <Input
                value={requestValue}
                onChange={(e) => setRequestValue(e.target.value)}
                placeholder={`Enter new ${requestModalField?.label}...`}
                required
              />
            </FormField>
            <FormField label="Reason for Change" required>
              <Textarea
                rows={2}
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                placeholder="Provide reason or document reference for HR..."
                required
              />
            </FormField>
          </form>
        </Modal>
      )}
    </div>
  )
}
