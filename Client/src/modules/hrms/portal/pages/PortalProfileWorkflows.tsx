import { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalProfileWorkflows } from '../types'
import PageHeader from '@shared/components/ui/PageHeader'

const FIELD_CATALOG = [
  { id: 'phone', label: 'Phone Number', category: 'Contact' },
  { id: 'emergency_contact_name', label: 'Emergency Contact Name', category: 'Contact' },
  { id: 'emergency_contact_phone', label: 'Emergency Contact Phone', category: 'Contact' },
  { id: 'emergency_contact_relation', label: 'Emergency Contact Relation', category: 'Contact' },
  { id: 'address', label: 'Street Address', category: 'Personal' },
  { id: 'city', label: 'City', category: 'Personal' },
  { id: 'state', label: 'State', category: 'Personal' },
  { id: 'pincode', label: 'Pincode', category: 'Personal' },
  { id: 'name', label: 'Legal Full Name', category: 'Identity' },
  { id: 'date_of_birth', label: 'Date of Birth', category: 'Identity' },
  { id: 'bank_account_number', label: 'Bank Account Number', category: 'Financial' },
  { id: 'bank_ifsc', label: 'Bank IFSC Code', category: 'Financial' },
  { id: 'bank_name', label: 'Bank Name', category: 'Financial' },
  { id: 'pan_number', label: 'PAN Card Number', category: 'Financial' },
  { id: 'aadhaar_number', label: 'Aadhaar / National ID', category: 'Identity' },
  { id: 'designation', label: 'Designation & Title', category: 'Employment' },
  { id: 'department', label: 'Assigned Department', category: 'Employment' },
] as const

const APPROVAL_STEPS = [
  { id: 'reporting_manager', label: 'Reporting Manager (Level 1)' },
  { id: 'hr', label: 'HR Executive (Level 2)' },
  { id: 'administrator', label: 'Organization Administrator (Final)' },
] as const

export default function PortalProfileWorkflows() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'profile_workflows'>()

  const [workflows, setWorkflows] = useState<PortalProfileWorkflows>({
    direct_edit_fields: ['phone', 'emergency_contact_name', 'emergency_contact_phone', 'emergency_contact_relation', 'address', 'city', 'state', 'pincode'],
    approval_required_fields: ['name', 'bank_account_number', 'bank_ifsc', 'bank_name', 'pan_number', 'aadhaar_number', 'designation', 'department', 'date_of_birth'],
    approval_chain: ['reporting_manager', 'hr'],
  })

  useEffect(() => {
    if (settings?.profile_workflows) {
      setWorkflows(settings.profile_workflows)
    }
  }, [settings?.profile_workflows])

  const setFieldMode = (fieldId: string, mode: 'direct' | 'approval' | 'readonly') => {
    setWorkflows(prev => {
      const direct = prev.direct_edit_fields.filter(f => f !== fieldId)
      const approval = prev.approval_required_fields.filter(f => f !== fieldId)

      if (mode === 'direct') direct.push(fieldId)
      if (mode === 'approval') approval.push(fieldId)

      return {
        ...prev,
        direct_edit_fields: direct,
        approval_required_fields: approval,
      }
    })
  }

  const toggleApprovalChainStep = (stepId: string) => {
    setWorkflows(prev => {
      const exists = prev.approval_chain.includes(stepId)
      const nextChain = exists
        ? prev.approval_chain.filter(s => s !== stepId)
        : [...prev.approval_chain, stepId]
      return { ...prev, approval_chain: nextChain }
    })
  }

  const handleSave = async () => {
    await updateMutation.mutateAsync({
      key: 'profile_workflows',
      value: workflows,
    })
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading profile workflow rules...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Approvals"
        subtitle="Define direct employee edit permissions and approval workflow chains."
        icon="fas fa-user-shield"
        actions={
          <button
            type="button"
            onClick={handleSave}
            disabled={updateMutation.isPending}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {updateMutation.isPending ? (
              <>
                <i className="fa-solid fa-circle-notch fa-spin text-xs" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <i className="fa-solid fa-floppy-disk text-xs" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        }
      />

      {/* 1. Profile Field Edit Rules */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Field Edit Permissions</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Decide which fields employees can update directly vs. which require manager/HR approval.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {FIELD_CATALOG.map(field => {
            const isDirect = workflows.direct_edit_fields.includes(field.id)
            const isApproval = workflows.approval_required_fields.includes(field.id)
            const isReadonly = !isDirect && !isApproval

            return (
              <div
                key={field.id}
                className="flex items-center justify-between p-3.5 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-white transition-all gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-neutral-900 truncate">{field.label}</div>
                  <span className="text-[10px] text-neutral-400 font-semibold">{field.category}</span>
                </div>

                <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => setFieldMode(field.id, 'direct')}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                      isDirect ? 'bg-emerald-600 text-white shadow-2xs' : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                    title="Direct edit without approval"
                  >
                    Direct
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldMode(field.id, 'approval')}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                      isApproval ? 'bg-amber-600 text-white shadow-2xs' : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                    title="Requires HR or Manager Approval"
                  >
                    Approval
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldMode(field.id, 'readonly')}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                      isReadonly ? 'bg-neutral-600 text-white shadow-2xs' : 'text-neutral-500 hover:text-neutral-900'
                    }`}
                    title="Read-only (Admin only)"
                  >
                    Locked
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 2. Approval Chain Workflow */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Approval Hierarchy</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Select the verification stages required before profile updates are committed to the employee record.
          </p>
        </div>

        <div className="space-y-2.5">
          {APPROVAL_STEPS.map((step, index) => {
            const isIncluded = workflows.approval_chain.includes(step.id)

            return (
              <div
                key={step.id}
                onClick={() => toggleApprovalChainStep(step.id)}
                className={`flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer ${
                  isIncluded ? 'border-primary bg-primary-50/20' : 'border-neutral-200 bg-white hover:border-neutral-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isIncluded ? 'bg-primary text-white' : 'bg-neutral-200 text-neutral-600'
                    }`}
                  >
                    {index + 1}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-neutral-900">{step.label}</div>
                    <span className="text-[11px] text-neutral-500">
                      {isIncluded ? 'Required step in approval workflow' : 'Step bypassed'}
                    </span>
                  </div>
                </div>

                <input
                  type="checkbox"
                  checked={isIncluded}
                  readOnly
                  className="w-4 h-4 text-primary rounded border-neutral-300 pointer-events-none"
                />
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
