import React, { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalAnnouncementsPolicies } from '../types'
import { FormField } from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import PageHeader from '@shared/components/ui/PageHeader'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { toast } from 'sonner'

interface PolicyDocument {
  id: string
  title: string
  category: string
  document_url: string
  requires_acknowledgement: boolean
  acknowledgement_count?: number
  created_at: string
}

const DEFAULT_POLICIES: PolicyDocument[] = [
  { id: 'pol-1', title: 'Employee Code of Conduct 2026', category: 'General', document_url: '#', requires_acknowledgement: true, acknowledgement_count: 42, created_at: '2026-01-10' },
  { id: 'pol-2', title: 'Leave & Attendance Regularization Policy', category: 'HR', document_url: '#', requires_acknowledgement: true, acknowledgement_count: 38, created_at: '2026-02-01' },
  { id: 'pol-3', title: 'Information Security & Data Protection', category: 'IT & Security', document_url: '#', requires_acknowledgement: true, acknowledgement_count: 45, created_at: '2026-03-15' },
]

export default function PortalAnnouncementsPolicies() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'announcements_policies'>()

  const [config, setConfig] = useState<PortalAnnouncementsPolicies>({
    allow_department_targeting: true,
    require_policy_acknowledgement: true,
    pinned_announcements_limit: 3,
  })

  const [policies, setPolicies] = useState<PolicyDocument[]>(() => {
    const saved = localStorage.getItem('hrms_portal_policies')
    if (saved) {
      try { return JSON.parse(saved) } catch { /* ignore */ }
    }
    return DEFAULT_POLICIES
  })

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [newPolicy, setNewPolicy] = useState({
    title: '',
    category: 'General',
    document_url: '',
    requires_acknowledgement: true,
  })
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (settings?.announcements_policies) {
      setConfig(settings.announcements_policies)
    }
  }, [settings?.announcements_policies])

  const handleSaveConfig = async () => {
    await updateMutation.mutateAsync({
      key: 'announcements_policies',
      value: config,
    })
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    const toastId = toast.loading('Uploading policy file...')

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch(`${API_BASE_URL}/api/upload`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      })

      if (!response.ok) throw new Error('Upload failed')
      const result = await response.json()
      const url = result.url || result.data?.url || ''

      setNewPolicy(prev => ({ ...prev, document_url: url }))
      toast.success('Policy document uploaded', { id: toastId })
    } catch (err) {
      console.error(err)
      toast.error('Upload failed', { id: toastId })
    } finally {
      setUploading(false)
    }
  }

  const handleAddPolicy = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPolicy.title) return

    const created: PolicyDocument = {
      id: `pol-${Date.now()}`,
      title: newPolicy.title,
      category: newPolicy.category,
      document_url: newPolicy.document_url || '#',
      requires_acknowledgement: newPolicy.requires_acknowledgement,
      acknowledgement_count: 0,
      created_at: new Date().toISOString().split('T')[0],
    }

    const next = [created, ...policies]
    setPolicies(next)
    localStorage.setItem('hrms_portal_policies', JSON.stringify(next))
    setIsAddModalOpen(false)
    setNewPolicy({ title: '', category: 'General', document_url: '', requires_acknowledgement: true })
    toast.success('Policy published successfully')
  }

  const handleDeletePolicy = (id: string) => {
    const next = policies.filter(p => p.id !== id)
    setPolicies(next)
    localStorage.setItem('hrms_portal_policies', JSON.stringify(next))
    toast.success('Policy removed')
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading policies & announcements...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Policies"
        subtitle="Control broadcast notice rules and publish company compliance policies."
        icon="fas fa-bullhorn"
        actions={
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-plus text-xs" />
              <span>Upload Policy</span>
            </button>
            <button
              type="button"
              onClick={handleSaveConfig}
              disabled={updateMutation.isPending}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {updateMutation.isPending ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin text-xs" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-floppy-disk text-xs" />
                  <span>Save Rules</span>
                </>
              )}
            </button>
          </div>
        }
      />

      {/* 1. Announcements Rules */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Announcement Rules</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Control how broadcast notices appear on employee dashboards.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 border border-neutral-200 rounded-xl flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-neutral-900">Department / Branch Targeting</div>
              <p className="text-[11px] text-neutral-500 mt-0.5">Allow notices to be addressed to specific departments only.</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.allow_department_targeting}
                onChange={e => setConfig({ ...config, allow_department_targeting: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          <div className="p-3.5 border border-neutral-200 rounded-xl flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-neutral-900">Max Pinned Notices</div>
              <p className="text-[11px] text-neutral-500 mt-0.5">Maximum announcements featured at top of home board.</p>
            </div>
            <input
              type="number"
              min={1}
              max={10}
              value={config.pinned_announcements_limit}
              onChange={e => setConfig({ ...config, pinned_announcements_limit: parseInt(e.target.value) || 3 })}
              className="w-16 text-center text-xs px-2 py-1.5 border border-neutral-300 rounded-lg outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

      {/* 2. Organization Policies & Acknowledgements */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Company Policies</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Compliance handbooks and policies that employees must read and digitally sign.
          </p>
        </div>

        {/* Policies Table */}
        <div className="overflow-x-auto border border-neutral-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">Policy Title</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3 text-center">Mandatory Sign</th>
                <th className="px-3 py-3 text-center">Acknowledged</th>
                <th className="px-3 py-3">Published Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {policies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                    No policies published yet. Click "Upload Policy" to add one.
                  </td>
                </tr>
              ) : (
                policies.map(policy => (
                  <tr key={policy.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-neutral-900">
                      <div className="flex items-center gap-2">
                        <i className="fa-solid fa-file-shield text-teal-600 text-sm" />
                        <span>{policy.title}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-neutral-600">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-neutral-100 text-[10px] font-semibold text-neutral-700">
                        {policy.category}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      {policy.requires_acknowledgement ? (
                        <StatusBadge status="active" label="Required" size="sm" />
                      ) : (
                        <span className="text-neutral-400 text-[11px]">Optional</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-neutral-700">
                      <span className="font-bold text-teal-600">{policy.acknowledgement_count || 0}</span> employees
                    </td>
                    <td className="px-3 py-3 text-neutral-500 font-mono text-[11px]">{policy.created_at}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeletePolicy(policy.id)}
                        className="text-neutral-400 hover:text-error transition-colors p-1"
                        title="Delete policy"
                      >
                        <i className="fa-solid fa-trash text-xs" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Policy Modal: responsive bottom-sheet <768px, centered dialog >=768px */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-xl border border-neutral-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-neutral-900">Upload New Policy Document</h2>
                <p className="text-xs text-neutral-500">Publish a handbook or compliance standard to the Employee Portal.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              >
                <i className="fa-solid fa-times" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <FormField label="Policy Document Title" required>
                <input
                  type="text"
                  value={newPolicy.title}
                  onChange={e => setNewPolicy({ ...newPolicy, title: e.target.value })}
                  placeholder="e.g. Workplace Safety & Fire Drill Protocol"
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary"
                />
              </FormField>

              <FormField label="Category">
                <select
                  value={newPolicy.category}
                  onChange={e => setNewPolicy({ ...newPolicy, category: e.target.value })}
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg outline-none focus:border-primary bg-white"
                >
                  <option value="General">General & Workplace</option>
                  <option value="HR">HR & Benefits</option>
                  <option value="IT & Security">IT & Information Security</option>
                  <option value="Health & Safety">Health & Safety</option>
                </select>
              </FormField>

              <FormField label="PDF / Document File">
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 transition-colors cursor-pointer border border-neutral-300">
                    <i className="fa-solid fa-cloud-arrow-up text-xs" />
                    <span>{uploading ? 'Uploading...' : 'Choose File'}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={handleFileUpload}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                  {newPolicy.document_url && (
                    <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                      <i className="fa-solid fa-check text-xs" /> File uploaded
                    </span>
                  )}
                </div>
              </FormField>

              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-neutral-800">Mandatory Acknowledgement</div>
                  <p className="text-[11px] text-neutral-500">Employee must read and click "Acknowledge" on their portal.</p>
                </div>
                <input
                  type="checkbox"
                  checked={newPolicy.requires_acknowledgement}
                  onChange={e => setNewPolicy({ ...newPolicy, requires_acknowledgement: e.target.checked })}
                  className="w-4 h-4 text-primary rounded border-neutral-300 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-neutral-200 bg-neutral-50">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddPolicy}
                disabled={!newPolicy.title}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs cursor-pointer disabled:opacity-50"
              >
                Publish Policy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
