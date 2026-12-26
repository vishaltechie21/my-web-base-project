import { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalHelpdeskNotifications } from '../types'
import { FormField } from '@shared/components/ui/FormField'
import PageHeader from '@shared/components/ui/PageHeader'
import { Input } from '@shared/components/ui'

export default function PortalHelpdeskNotifications() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'helpdesk_notifications'>()

  const [config, setConfig] = useState<PortalHelpdeskNotifications>({
    categories: ['IT & Hardware', 'HR & Payroll', 'Administration', 'Facilities'],
    sla_hours: { low: 48, medium: 24, high: 8, urgent: 4 },
    default_assignee_role: 'hr',
    email_notifications: true,
    in_app_notifications: true,
  })

  const [newCatInput, setNewCatInput] = useState('')

  useEffect(() => {
    if (settings?.helpdesk_notifications) {
      setConfig(settings.helpdesk_notifications)
    }
  }, [settings?.helpdesk_notifications])

  const handleAddCategory = () => {
    if (!newCatInput.trim()) return
    if (config.categories.includes(newCatInput.trim())) return
    setConfig({
      ...config,
      categories: [...config.categories, newCatInput.trim()],
    })
    setNewCatInput('')
  }

  const handleRemoveCategory = (cat: string) => {
    setConfig({
      ...config,
      categories: config.categories.filter(c => c !== cat),
    })
  }

  const handleSave = async () => {
    await updateMutation.mutateAsync({
      key: 'helpdesk_notifications',
      value: config,
    })
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading helpdesk configuration...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Helpdesk & Notifications"
        subtitle="Configure support inquiry categories, resolution SLAs, and alert delivery."
        icon="fas fa-headset"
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

      {/* 1. Ticket Categories */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Ticket Categories</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Define inquiry categories available when employees raise support tickets.</p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            value={newCatInput}
            onChange={e => setNewCatInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCategory() } }}
            placeholder="Add new category (e.g. Software Licenses)..."
            className="max-w-sm"
          />
          <button
            type="button"
            onClick={handleAddCategory}
            className="px-3.5 py-2 text-xs font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-lg transition-colors cursor-pointer border border-neutral-300"
          >
            Add
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          {config.categories.map(cat => (
            <div
              key={cat}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary-50 text-primary-800 border border-primary-200 text-xs font-semibold"
            >
              <span>{cat}</span>
              <button
                type="button"
                onClick={() => handleRemoveCategory(cat)}
                className="text-neutral-400 hover:text-error transition-colors p-0.5"
                title="Remove category"
              >
                <i className="fa-solid fa-xmark text-xs" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 2. SLA Hours & Escalations */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Resolution SLA Deadlines (Hours)</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Maximum target hours allowed to resolve tickets by priority.</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <FormField label="Low Priority SLA (Hours)">
            <Input
              type="number"
              min={1}
              value={config.sla_hours.low}
              onChange={e => setConfig({ ...config, sla_hours: { ...config.sla_hours, low: parseInt(e.target.value) || 48 } })}
              className="font-mono"
            />
          </FormField>

          <FormField label="Medium Priority SLA">
            <Input
              type="number"
              min={1}
              value={config.sla_hours.medium}
              onChange={e => setConfig({ ...config, sla_hours: { ...config.sla_hours, medium: parseInt(e.target.value) || 24 } })}
              className="font-mono"
            />
          </FormField>

          <FormField label="High Priority SLA">
            <Input
              type="number"
              min={1}
              value={config.sla_hours.high}
              onChange={e => setConfig({ ...config, sla_hours: { ...config.sla_hours, high: parseInt(e.target.value) || 8 } })}
              className="font-mono"
            />
          </FormField>

          <FormField label="Urgent Priority SLA">
            <Input
              type="number"
              min={1}
              value={config.sla_hours.urgent}
              onChange={e => setConfig({ ...config, sla_hours: { ...config.sla_hours, urgent: parseInt(e.target.value) || 4 } })}
              className="font-mono"
            />
          </FormField>
        </div>
      </div>

      {/* 2b. Grievance & POSH Rules */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Grievance & POSH Governance</h2>
            <p className="text-xs text-neutral-500 mt-0.5">Confidential grievances and POSH reports are strictly isolated from line managers.</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={config.allow_anonymous_grievance !== false}
              onChange={e => setConfig({ ...config, allow_anonymous_grievance: e.target.checked })}
              className="w-4 h-4 rounded text-primary-600"
            />
            <span>Allow Anonymous</span>
          </label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {([
            { id: 'received', label: 'Received SLA (h)', def: 24 },
            { id: 'investigation', label: 'Investigation SLA (h)', def: 240 },
            { id: 'resolution', label: 'Resolution SLA (h)', def: 72 },
            { id: 'satisfied', label: 'Confirmation SLA (h)', def: 168 },
          ] as const).map((s) => (
            <FormField key={s.id} label={s.label}>
              <Input
                type="number"
                min={1}
                value={config.grievance_sla_hours?.[s.id] ?? s.def}
                onChange={e =>
                  setConfig({
                    ...config,
                    grievance_sla_hours: {
                      received: config.grievance_sla_hours?.received ?? 24,
                      investigation: config.grievance_sla_hours?.investigation ?? 240,
                      resolution: config.grievance_sla_hours?.resolution ?? 72,
                      satisfied: config.grievance_sla_hours?.satisfied ?? 168,
                      [s.id]: parseInt(e.target.value, 10) || s.def,
                    },
                  })
                }
                className="font-mono"
              />
            </FormField>
          ))}
        </div>
      </div>

      {/* 3. Alerts & Notification Channels */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Notification Delivery Channels</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Control how ticket updates and status changes are dispatched.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 border border-neutral-200 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-sm shrink-0">
                <i className="fa-solid fa-envelope" />
              </div>
              <div>
                <div className="text-xs font-bold text-neutral-900">Email Notifications</div>
                <p className="text-[11px] text-neutral-500">Send email updates on ticket assignments and status replies.</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.email_notifications}
                onChange={e => setConfig({ ...config, email_notifications: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          <div className="p-4 border border-neutral-200 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm shrink-0">
                <i className="fa-solid fa-bell" />
              </div>
              <div>
                <div className="text-xs font-bold text-neutral-900">In-App Notification Centre</div>
                <p className="text-[11px] text-neutral-500">Push real-time bell badge and toast alerts in portal header.</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.in_app_notifications}
                onChange={e => setConfig({ ...config, in_app_notifications: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}
