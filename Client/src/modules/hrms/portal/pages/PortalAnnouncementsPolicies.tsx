import React, { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import { PortalSettingsService } from '../api/portalSettingsService'
import type { PortalAnnouncementsPolicies, PolicyDocument } from '../types'
import { FormField } from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import PageHeader from '@shared/components/ui/PageHeader'
import ConfirmDialog from '@shared/components/ui/ConfirmDialog'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { toast } from 'sonner'
import { Button, Input, Modal, ModalActions, Select, Textarea } from '@shared/components/ui'

export default function PortalAnnouncementsPolicies() {
  const queryClient = useQueryClient()
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'announcements_policies'>()

  const [config, setConfig] = useState<PortalAnnouncementsPolicies>({
    allow_department_targeting: true,
    require_policy_acknowledgement: true,
    pinned_announcements_limit: 3,
  })

  const { data: policies = [], isLoading: policiesLoading } = useQuery<PolicyDocument[]>({
    queryKey: ['portal-policies'],
    queryFn: () => PortalSettingsService.getPolicies(),
  })

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PolicyDocument | null>(null)
  const [uploading, setUploading] = useState(false)
  const [newPolicy, setNewPolicy] = useState({
    title: '',
    category: 'General',
    version: '1.0',
    summary: '',
    document_url: '',
    file_name: '',
    file_size: 0,
    mime_type: 'application/pdf',
    requires_acknowledgement: true,
  })

  useEffect(() => {
    if (settings?.announcements_policies) {
      setConfig(settings.announcements_policies)
    }
  }, [settings?.announcements_policies])

  const createMutation = useMutation({
    mutationFn: () => PortalSettingsService.createPolicy(newPolicy),
    onSuccess: () => {
      toast.success('Policy published to database')
      setIsAddModalOpen(false)
      setNewPolicy({
        title: '',
        category: 'General',
        version: '1.0',
        summary: '',
        document_url: '',
        file_name: '',
        file_size: 0,
        mime_type: 'application/pdf',
        requires_acknowledgement: true,
      })
      queryClient.invalidateQueries({ queryKey: ['portal-policies'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to publish policy'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => PortalSettingsService.deletePolicy(id),
    onSuccess: () => {
      toast.success('Policy deleted')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['portal-policies'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to delete policy'),
  })

  const handleSaveConfig = async () => {
    await updateMutation.mutateAsync({ key: 'announcements_policies', value: config })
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
      setNewPolicy((prev) => ({
        ...prev,
        document_url: url,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || 'application/pdf',
      }))
      toast.success('Policy file uploaded', { id: toastId })
    } catch {
      toast.error('Upload failed', { id: toastId })
    } finally {
      setUploading(false)
    }
  }

  if (isLoading) {
    return <div className="p-8 text-center bg-white rounded-xl border border-neutral-200 text-xs text-neutral-500">Loading settings...</div>
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Policies"
        subtitle="Manage announcement rules and publish compliance policies backed by hrms_documents."
        icon="fas fa-bullhorn"
        actions={
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button variant="secondary" size="sm" onClick={() => setIsAddModalOpen(true)}>
              <i className="fa-solid fa-plus text-xs" /> Publish Policy
            </Button>
            <Button size="sm" disabled={updateMutation.isPending} onClick={handleSaveConfig}>
              {updateMutation.isPending ? 'Saving...' : 'Save Rules'}
            </Button>
          </div>
        }
      />

      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <h2 className="text-sm font-semibold text-neutral-900">Announcement Rules</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="p-3.5 border border-neutral-200 rounded-xl flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-neutral-900">Department Targeting</div>
              <p className="text-[11px] text-neutral-500">Target announcements to departments.</p>
            </div>
            <input
              type="checkbox"
              checked={config.allow_department_targeting}
              onChange={(e) => setConfig({ ...config, allow_department_targeting: e.target.checked })}
              className="w-4 h-4 rounded text-primary-600"
            />
          </label>
          <label className="p-3.5 border border-neutral-200 rounded-xl flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-neutral-900">Mandatory Ack Default</div>
              <p className="text-[11px] text-neutral-500">Require employees to sign off policies.</p>
            </div>
            <input
              type="checkbox"
              checked={config.require_policy_acknowledgement}
              onChange={(e) => setConfig({ ...config, require_policy_acknowledgement: e.target.checked })}
              className="w-4 h-4 rounded text-primary-600"
            />
          </label>
          <FormField label="Pinned Notices Limit">
            <Input
              type="number"
              min={1}
              max={10}
              value={config.pinned_announcements_limit}
              onChange={(e) => setConfig({ ...config, pinned_announcements_limit: parseInt(e.target.value, 10) || 3 })}
            />
          </FormField>
        </div>
      </div>

      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Published Policies</h2>
            <p className="text-xs text-neutral-500">Stored in `hrms_documents` with sign-offs tracked in `policy_acknowledgements`.</p>
          </div>
          <Button size="sm" onClick={() => setIsAddModalOpen(true)}>New Policy</Button>
        </div>

        {policiesLoading ? (
          <p className="text-xs text-neutral-400 py-4">Loading policies...</p>
        ) : policies.length === 0 ? (
          <p className="text-xs text-neutral-500 py-6 text-center">No policies published yet. Click "Publish Policy" to add one.</p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {policies.map((p) => (
              <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-neutral-900">{p.title}</span>
                    <StatusBadge label={`v${p.version}`} tone="neutral" />
                    <StatusBadge label={p.mandatory ? 'MANDATORY' : 'OPTIONAL'} tone={p.mandatory ? 'rose' : 'neutral'} />
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    {p.category} • {p.acknowledgement_count ?? 0} acknowledgement{(p.acknowledgement_count ?? 0) === 1 ? '' : 's'}
                    {p.effective_date ? ` • Effective ${p.effective_date}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {p.file_url && (
                    <a href={p.file_url} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-md bg-primary-50 text-primary-700 font-semibold hover:bg-primary-100">
                      View File
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="px-2.5 py-1 rounded-md text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isAddModalOpen && (
        <Modal
          isOpen
          onClose={() => setIsAddModalOpen(false)}
          title="Publish Company Policy"
          size="md"
          footer={
            <ModalActions>
              <Button type="button" variant="secondary" size="sm" onClick={() => setIsAddModalOpen(false)}>Cancel</Button>
              <Button size="sm" disabled={createMutation.isPending || uploading || !newPolicy.title.trim()} onClick={() => createMutation.mutate()}>
                {createMutation.isPending ? 'Publishing...' : 'Publish Policy'}
              </Button>
            </ModalActions>
          }
        >
          <div className="space-y-3">
            <FormField label="Policy Title" required>
              <Input value={newPolicy.title} onChange={(e) => setNewPolicy({ ...newPolicy, title: e.target.value })} placeholder="e.g. Code of Conduct 2026" />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Category">
                <Select value={newPolicy.category} onChange={(e) => setNewPolicy({ ...newPolicy, category: e.target.value })}>
                  <option value="General">General</option>
                  <option value="HR & Benefits">HR & Benefits</option>
                  <option value="IT & Security">IT & Security</option>
                  <option value="Workplace Safety">Workplace Safety</option>
                  <option value="Compliance">Compliance</option>
                </Select>
              </FormField>
              <FormField label="Version">
                <Input value={newPolicy.version} onChange={(e) => setNewPolicy({ ...newPolicy, version: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Summary">
              <Textarea rows={2} value={newPolicy.summary} onChange={(e) => setNewPolicy({ ...newPolicy, summary: e.target.value })} placeholder="Brief overview of policy..." />
            </FormField>
            <FormField label="Upload PDF / Document">
              <input type="file" accept=".pdf,.doc,.docx,.png,.jpg" onChange={handleFileUpload} className="w-full text-xs text-neutral-600" />
              {newPolicy.document_url && <p className="text-[11px] text-emerald-600 mt-1">Uploaded: {newPolicy.file_name}</p>}
            </FormField>
            <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newPolicy.requires_acknowledgement}
                onChange={(e) => setNewPolicy({ ...newPolicy, requires_acknowledgement: e.target.checked })}
                className="w-4 h-4 rounded text-primary-600"
              />
              <span>Require mandatory employee acknowledgement</span>
            </label>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Policy"
        message={`Delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => { if (deleteTarget) deleteMutation.mutate(deleteTarget.id) }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
