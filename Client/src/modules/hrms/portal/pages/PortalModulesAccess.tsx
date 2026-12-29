import { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalModulesAccess } from '../types'
import StatusBadge from '@shared/components/ui/StatusBadge'
import PageHeader from '@shared/components/ui/PageHeader'

const AVAILABLE_MODULES = [
  { id: 'attendance', name: 'My Attendance', desc: 'Clock-in/out, geofencing, regularisation, and shift roster.', icon: 'fa-clock' },
  { id: 'leaves', name: 'My Leaves', desc: 'Live leave balances, applications, and history.', icon: 'fa-calendar-days' },
  { id: 'payslips', name: 'Payslips & Salary', desc: 'Monthly payslips, salary structure, statutory IDs & PDF downloads.', icon: 'fa-file-invoice-dollar' },
  { id: 'loans', name: 'Loans & Advances', desc: 'Active loan repayment status and salary advance requests.', icon: 'fa-hand-holding-dollar' },
  { id: 'documents', name: 'My Documents', desc: 'Upload, categorize, and view personal & company documents.', icon: 'fa-folder-open' },
  { id: 'requests', name: 'My Requests', desc: 'Unified tracker for leaves, regularisations, profile changes, loans & tickets.', icon: 'fa-list-check' },
  { id: 'helpdesk', name: 'Helpdesk & Grievance', desc: 'IT/HR queries, confidential grievances, POSH & DPDP data requests.', icon: 'fa-headset' },
  { id: 'directory', name: 'Company Directory', desc: 'Privacy-safe colleague directory with work contacts only.', icon: 'fa-users' },
  { id: 'policies', name: 'Policies & Handbook', desc: 'Published policies with digital sign-off tracking.', icon: 'fa-book-bookmark' },
  { id: 'resignation', name: 'Resignation & Exit', desc: 'Self-service resignation notice and clearance tracker.', icon: 'fa-door-open' },
  { id: 'assets', name: 'My Assets', desc: 'Assigned company devices, digital acknowledgement & asset requests.', icon: 'fa-laptop' },
  { id: 'team', name: 'My Team', desc: 'Manager live team attendance and upcoming away calendar.', icon: 'fa-people-group' },
  { id: 'approvals', name: 'Approvals Inbox', desc: 'Unified manager/HR approvals queue with SoD enforcement.', icon: 'fa-inbox' },
] as const

type ToggleableModuleId = (typeof AVAILABLE_MODULES)[number]['id']

const ROLES = [
  { id: 'agent', label: 'Agent / Sales' },
  { id: 'user', label: 'Employee' },
  { id: 'manager', label: 'Manager' },
  { id: 'hr', label: 'HR Executive' },
  { id: 'other', label: 'Other Staff' },
] as const

export default function PortalModulesAccess() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'modules_access'>()

  const [modules, setModules] = useState<PortalModulesAccess>({
    attendance: true,
    leaves: true,
    payslips: true,
    documents: true,
    helpdesk: true,
    directory: true,
    policies: true,
    requests: true,
    resignation: true,
    loans: true,
    tasks: true,
    appraisal: true,
    assets: true,
    team: true,
    approvals: true,
    role_matrix: {
      agent: ['attendance', 'leaves', 'payslips', 'loans', 'documents', 'requests', 'helpdesk', 'directory', 'policies', 'resignation', 'assets'],
      user: ['attendance', 'leaves', 'payslips', 'loans', 'documents', 'requests', 'helpdesk', 'directory', 'policies', 'resignation', 'assets'],
      other: ['attendance', 'leaves', 'payslips', 'loans', 'documents', 'requests', 'helpdesk', 'directory', 'policies', 'resignation', 'assets'],
      manager: AVAILABLE_MODULES.map((m) => m.id),
      hr: AVAILABLE_MODULES.map((m) => m.id),
    },
  })

  useEffect(() => {
    if (settings?.modules_access) {
      setModules((prev) => ({
        ...prev,
        ...settings.modules_access,
        role_matrix: {
          ...prev.role_matrix,
          ...(settings.modules_access.role_matrix || {}),
        },
      }))
    }
  }, [settings?.modules_access])

  const toggleModuleGlobal = (moduleId: ToggleableModuleId) => {
    setModules((prev) => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }))
  }

  const toggleRoleModule = (roleId: string, moduleId: string) => {
    setModules((prev) => {
      const current = prev.role_matrix[roleId] || []
      const has = current.includes(moduleId)
      return {
        ...prev,
        role_matrix: {
          ...prev.role_matrix,
          [roleId]: has ? current.filter((m) => m !== moduleId) : [...current, moduleId],
        },
      }
    })
  }

  const handleSave = async () => {
    await updateMutation.mutateAsync({ key: 'modules_access', value: modules })
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading module permissions...</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <PageHeader
        title="Modules & Access"
        subtitle="Enable self-service modules (including Payslips & Loans) and configure role-based visibility."
        icon="fas fa-toggle-on"
        actions={
          <button
            type="button"
            onClick={handleSave}
            disabled={updateMutation.isPending}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <i className={`fa-solid ${updateMutation.isPending ? 'fa-circle-notch fa-spin' : 'fa-floppy-disk'} text-xs`} />
            <span>{updateMutation.isPending ? 'Saving...' : 'Save Changes'}</span>
          </button>
        }
      />

      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Global Module Toggles</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Turn self-service modules on or off across your organization.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {AVAILABLE_MODULES.map((m) => {
            const enabled = Boolean(modules[m.id] ?? true)
            return (
              <div
                key={m.id}
                className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 transition ${
                  enabled ? 'border-primary-500/30 bg-primary-50/15' : 'border-neutral-200 bg-white'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs shrink-0 ${enabled ? 'bg-primary-600 text-white' : 'bg-neutral-100 text-neutral-400'}`}>
                    <i className={`fa-solid ${m.icon}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-neutral-900 truncate">{m.name}</span>
                      <StatusBadge label={enabled ? 'ON' : 'OFF'} tone={enabled ? 'teal' : 'neutral'} />
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">{m.desc}</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggleModuleGlobal(m.id)}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-neutral-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary-600" />
                </label>
              </div>
            )
          })}
        </div>
      </div>

      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4 overflow-x-auto">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Role Access Matrix</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Fine-tune which roles can see each enabled ESS module.</p>
        </div>
        <table className="w-full text-xs border-collapse min-w-[600px]">
          <thead>
            <tr className="border-b border-neutral-200 text-neutral-500">
              <th className="text-left py-2.5 px-3 font-semibold">Module</th>
              {ROLES.map((r) => (
                <th key={r.id} className="text-center py-2.5 px-2 font-semibold">{r.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {AVAILABLE_MODULES.map((m) => (
              <tr key={m.id} className="hover:bg-neutral-50">
                <td className="py-2.5 px-3 font-medium text-neutral-800">{m.name}</td>
                {ROLES.map((r) => {
                  const checked = (modules.role_matrix[r.id] || []).includes(m.id)
                  return (
                    <td key={r.id} className="text-center py-2.5 px-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!modules[m.id]}
                        onChange={() => toggleRoleModule(r.id, m.id)}
                        className="w-4 h-4 rounded text-primary-600 border-neutral-300 focus:ring-primary-500 disabled:opacity-40 cursor-pointer"
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
