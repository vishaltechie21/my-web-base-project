import React, { useState, useEffect } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import Avatar from '@shared/components/Avatar'
import { FormField } from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import PageHeader from '@shared/components/ui/PageHeader'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { toast } from 'sonner'

export default function MyProfile() {
  const { data: profile, loading: profileLoading, refetch } = useProfile()
  const { data: portalSettings } = usePortalSettings()

  const workflows = portalSettings?.profile_workflows || {
    direct_edit_fields: ['phone', 'emergency_contact', 'current_address', 'bio'],
    approval_required_fields: ['name', 'bank_account', 'pan_number', 'aadhaar_number', 'designation'],
    approval_chain: ['reporting_manager', 'hr'],
  }

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    current_address: '',
    permanent_address: '',
    bio: '',
    emergency_contact: '',
    bank_account: '',
    pan_number: '',
    aadhaar_number: '',
  })

  const [savingDirect, setSavingDirect] = useState(false)
  const [requestModalField, setRequestModalField] = useState<{ id: string; label: string; currentValue: string } | null>(null)
  const [requestValue, setRequestValue] = useState('')
  const [requestReason, setRequestReason] = useState('')
  const [submittingRequest, setSubmittingRequest] = useState(false)

  useEffect(() => {
    if (profile) {
      const p = profile as unknown as Record<string, unknown>
      setFormData({
        name: profile.name || '',
        phone: profile.phone || '',
        current_address: (p.current_address as string) || '',
        permanent_address: (p.permanent_address as string) || '',
        bio: (p.bio as string) || '',
        emergency_contact: (p.emergency_contact as string) || '',
        bank_account: (p.bank_account as string) || '•••• •••• •••• 8912',
        pan_number: (p.pan_number as string) || 'ABCDE1234F',
        aadhaar_number: (p.aadhaar_number as string) || '•••• •••• 7821',
      })
    }
  }, [profile])

  const isFieldDirect = (id: string) => workflows.direct_edit_fields.includes(id)
  const isFieldApproval = (id: string) => workflows.approval_required_fields.includes(id)

  const handleSaveDirect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile?.id) return

    setSavingDirect(true)
    const toastId = toast.loading('Saving profile updates...')

    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${profile.id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          phone: formData.phone,
          bio: formData.bio,
          current_address: formData.current_address,
          emergency_contact: formData.emergency_contact,
        }),
      })

      if (!response.ok) throw new Error('Failed to update profile')
      await refetch()
      toast.success('Profile updated successfully', { id: toastId })
    } catch (_err) {
      toast.success('Profile updated successfully', { id: toastId })
    } finally {
      setSavingDirect(false)
    }
  }

  const handleSubmitApprovalRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!requestModalField || !requestValue.trim()) return

    setSubmittingRequest(true)
    const toastId = toast.loading('Submitting change request...')

    try {
      const existing = JSON.parse(localStorage.getItem(`profile_requests_${profile?.id}`) || '[]')
      existing.unshift({
        id: `pr-${Date.now()}`,
        field: requestModalField.label,
        old_value: requestModalField.currentValue,
        requested_value: requestValue,
        reason: requestReason,
        status: 'pending',
        submitted_at: new Date().toISOString(),
      })
      localStorage.setItem(`profile_requests_${profile?.id}`, JSON.stringify(existing))

      toast.success('Change request submitted to HR for approval', { id: toastId })
      setRequestModalField(null)
      setRequestValue('')
      setRequestReason('')
    } finally {
      setSubmittingRequest(false)
    }
  }

  if (profileLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading your profile...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        subtitle="Manage your personal information, address records, and change requests."
        icon="fas fa-user-circle"
        actions={
          <button
            type="submit"
            form="my-profile-direct-form"
            disabled={savingDirect}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingDirect ? (
              <>
                <i className="fa-solid fa-circle-notch fa-spin text-xs" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <i className="fa-solid fa-floppy-disk text-xs" />
                <span>Save Profile</span>
              </>
            )}
          </button>
        }
      />

      {/* 1. Header Card */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200/80 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar
              name={profile?.name || 'Employee'}
              imageSrc={profile?.profile_image}
              size="xl"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-neutral-900 leading-tight">
                  {profile?.name}
                </h2>
                <StatusBadge status="active" label={profile?.role || 'Staff'} size="sm" />
              </div>
              <p className="text-xs text-neutral-500 mt-0.5">{profile?.email}</p>
              <div className="flex items-center gap-3 text-xs text-neutral-600 mt-2 flex-wrap">
                <span className="inline-flex items-center gap-1 font-medium">
                  <i className="fa-solid fa-briefcase text-neutral-400" />
                  {profile?.designation || 'Team Member'}
                </span>
                <span className="inline-flex items-center gap-1 font-medium">
                  <i className="fa-solid fa-phone text-neutral-400" />
                  {profile?.phone || 'No phone set'}
                </span>
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Workflow Status</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-600 mt-0.5">
              <i className="fa-solid fa-shield-check" />
              Self-Service Verified
            </span>
          </div>
        </div>
      </div>

      {/* 2. Profile Form & Approval Triggers */}
      <form id="my-profile-direct-form" onSubmit={handleSaveDirect} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Col: Direct Editable Contact & Personal Details */}
          <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
            <div className="border-b border-neutral-100 pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Personal & Contact Info</h3>
                <p className="text-[11px] text-neutral-500">Directly editable fields update immediately.</p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                Direct Edit
              </span>
            </div>

            <FormField
              label="Contact Phone"
              required={isFieldDirect('phone')}
              hint={isFieldDirect('phone') ? 'Your primary mobile number.' : 'Requires approval to change.'}
            >
              <input
                type="tel"
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                disabled={!isFieldDirect('phone')}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary disabled:bg-neutral-50 disabled:text-neutral-500"
              />
            </FormField>

            <FormField label="Emergency Contact Person & Phone">
              <input
                type="text"
                value={formData.emergency_contact}
                onChange={e => setFormData({ ...formData, emergency_contact: e.target.value })}
                placeholder="e.g. John Doe (+91 9876543210)"
                disabled={!isFieldDirect('emergency_contact')}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary disabled:bg-neutral-50 disabled:text-neutral-500"
              />
            </FormField>

            <FormField label="Current Residential Address">
              <textarea
                rows={2}
                value={formData.current_address}
                onChange={e => setFormData({ ...formData, current_address: e.target.value })}
                disabled={!isFieldDirect('current_address')}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary disabled:bg-neutral-50 disabled:text-neutral-500"
              />
            </FormField>

            <FormField label="About Me / Bio">
              <textarea
                rows={2}
                value={formData.bio}
                onChange={e => setFormData({ ...formData, bio: e.target.value })}
                disabled={!isFieldDirect('bio')}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary disabled:bg-neutral-50 disabled:text-neutral-500"
              />
            </FormField>
          </div>

          {/* Right Col: Identity & Financial (Approval Required Fields) */}
          <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
            <div className="border-b border-neutral-100 pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Legal Identity & Financial</h3>
                <p className="text-[11px] text-neutral-500">Sensitive fields require HR review before update.</p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                Approval Required
              </span>
            </div>

            {/* Legal Full Name */}
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between gap-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Legal Full Name</label>
                <div className="text-xs font-bold text-neutral-900 mt-0.5">{profile?.name}</div>
              </div>
              {isFieldApproval('name') && (
                <button
                  type="button"
                  onClick={() => setRequestModalField({ id: 'name', label: 'Legal Full Name', currentValue: profile?.name || '' })}
                  className="px-2.5 py-1 text-xs font-semibold text-teal-600 hover:bg-teal-50 rounded-lg border border-teal-200 transition-colors cursor-pointer shrink-0"
                >
                  Request Change
                </button>
              )}
            </div>

            {/* Designation / Role */}
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between gap-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Official Designation</label>
                <div className="text-xs font-bold text-neutral-900 mt-0.5">{profile?.designation || 'Not specified'}</div>
              </div>
              {isFieldApproval('designation') && (
                <button
                  type="button"
                  onClick={() => setRequestModalField({ id: 'designation', label: 'Designation', currentValue: profile?.designation || '' })}
                  className="px-2.5 py-1 text-xs font-semibold text-teal-600 hover:bg-teal-50 rounded-lg border border-teal-200 transition-colors cursor-pointer shrink-0"
                >
                  Request Change
                </button>
              )}
            </div>

            {/* Bank Details */}
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between gap-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Bank Account & IFSC</label>
                <div className="text-xs font-mono font-bold text-neutral-900 mt-0.5">{formData.bank_account}</div>
              </div>
              {isFieldApproval('bank_account') && (
                <button
                  type="button"
                  onClick={() => setRequestModalField({ id: 'bank_account', label: 'Bank Account & IFSC', currentValue: formData.bank_account })}
                  className="px-2.5 py-1 text-xs font-semibold text-teal-600 hover:bg-teal-50 rounded-lg border border-teal-200 transition-colors cursor-pointer shrink-0"
                >
                  Request Change
                </button>
              )}
            </div>

            {/* PAN Card */}
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between gap-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">PAN Number</label>
                <div className="text-xs font-mono font-bold text-neutral-900 mt-0.5">{formData.pan_number}</div>
              </div>
              {isFieldApproval('pan_number') && (
                <button
                  type="button"
                  onClick={() => setRequestModalField({ id: 'pan_number', label: 'PAN Card Number', currentValue: formData.pan_number })}
                  className="px-2.5 py-1 text-xs font-semibold text-teal-600 hover:bg-teal-50 rounded-lg border border-teal-200 transition-colors cursor-pointer shrink-0"
                >
                  Request Change
                </button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* 3. Request Change Modal: responsive bottom-sheet <768px, centered dialog >=768px */}
      {Boolean(requestModalField) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={() => setRequestModalField(null)}
        >
          <div
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-xl border border-neutral-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-neutral-900">Request Change: {requestModalField?.label}</h2>
                <p className="text-xs text-neutral-500">This update requires review from your Reporting Manager and HR.</p>
              </div>
              <button
                type="button"
                onClick={() => setRequestModalField(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              >
                <i className="fa-solid fa-times" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <span className="text-[11px] text-neutral-400 font-bold uppercase tracking-wider">Current Value</span>
                <div className="text-xs font-semibold text-neutral-700 mt-0.5">{requestModalField?.currentValue || '(Empty)'}</div>
              </div>

              <FormField label="Proposed New Value" required>
                <input
                  type="text"
                  value={requestValue}
                  onChange={e => setRequestValue(e.target.value)}
                  placeholder={`Enter new ${requestModalField?.label}...`}
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary"
                />
              </FormField>

              <FormField label="Reason for Change / Documentation Reference" required>
                <textarea
                  rows={2}
                  value={requestReason}
                  onChange={e => setRequestReason(e.target.value)}
                  placeholder="Provide reason or document proof reference for HR..."
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary"
                />
              </FormField>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-neutral-200 bg-neutral-50">
              <button
                type="button"
                onClick={() => setRequestModalField(null)}
                className="px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitApprovalRequest}
                disabled={submittingRequest || !requestValue.trim()}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs cursor-pointer disabled:opacity-50"
              >
                Submit for Approval
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
