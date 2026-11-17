import { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalModulesAccess } from '../types'
import StatusBadge from '@shared/components/ui/StatusBadge'
import PageHeader from '@shared/components/ui/PageHeader'

const AVAILABLE_MODULES = [
  { id: 'attendance', name: 'My Attendance', desc: 'Clock-in/out, monthly attendance spreadsheet, and shift hours.', icon: 'fa-clock' },
  { id: 'leaves', name: 'My Leaves', desc: 'Leave balance overview, leave application form, and leave history.', icon: 'fa-calendar-days' },
  { id: 'documents', name: 'My Documents', desc: 'Upload, categorize, and view personal & organizational documents.', icon: 'fa-folder-open' },
  { id: 'helpdesk', name: 'Helpdesk & Support', desc: 'Internal ticketing system for IT, HR, and administrative requests.', icon: 'fa-headset' },
  { id: 'directory', name: 'Employee Directory', desc: 'Browse organization colleagues, designations, and departments.', icon: 'fa-users' },
  { id: 'payslips', name: 'Payslips & Salary', desc: 'Salary slip generation (Locked: Payroll module removed).', icon: 'fa-file-invoice-dollar', locked: true },
] as const

const ROLES = [
  { id: 'agent', label: 'Agent / Sales Rep' },
  { id: 'user', label: 'Standard Employee' },
  { id: 'manager', label: 'Team Manager' },
  { id: 'hr', label: 'HR Executive' },
  { id: 'other', label: 'Other Staff' },
] as const

export default function PortalModulesAccess() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'modules_access'>()

  const [modules, setModules] = useState<PortalModulesAccess>({
    attendance: true,
    leaves: true,
    payslips: false,
    documents: true,
    helpdesk: true,
    directory: true,
    role_matrix: {
      agent: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      user: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      other: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      manager: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      hr: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
    },
  })

  useEffect(() => {
    if (settings?.modules_access) {
      setModules(settings.modules_access)
    }
  }, [settings?.modules_access])

  const toggleModuleGlobal = (moduleId: keyof Omit<PortalModulesAccess, 'role_matrix'>) => {
    if (moduleId === 'payslips') return // Locked
    setModules(prev => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }))
  }

  const toggleRoleModule = (roleId: string, moduleId: string) => {
    setModules(prev => {
      const currentRoleModules = prev.role_matrix[roleId] || []
      const hasModule = currentRoleModules.includes(moduleId)
      const nextRoleModules = hasModule
        ? currentRoleModules.filter(m => m !== moduleId)
        : [...currentRoleModules, moduleId]

      return {
        ...prev,
        role_matrix: {
          ...prev.role_matrix,
          [roleId]: nextRoleModules,
        },
      }
    })
  }

  const handleSave = async () => {
    await updateMutation.mutateAsync({
      key: 'modules_access',
      value: modules,
    })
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
    <div className="space-y-6">
      <PageHeader
        title="Modules & Access"
        subtitle="Enable self-service modules and configure role-based access permissions."
        icon="fas fa-toggle-on"
        actions={
          <button
            type="button"
            onClick={handleSave}
            disabled={updateMutation.isPending}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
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

      {/* 1. Global Module Toggles */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Module Visibility</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Toggle which feature tabs are active in the employee portal.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {AVAILABLE_MODULES.map(mod => {
            const isEnabled = mod.id === 'payslips' ? false : modules[mod.id as keyof Omit<PortalModulesAccess, 'role_matrix'>]
            const isLocked = Boolean('locked' in mod && mod.locked)

            return (
              <div
                key={mod.id}
                className={`p-4 rounded-xl border transition-all ${
                  isLocked
                    ? 'border-neutral-200 bg-neutral-50/70 opacity-60'
                    : isEnabled
                    ? 'border-primary/30 bg-primary-50/10 shadow-2xs'
                    : 'border-neutral-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs shrink-0 ${
                        isEnabled && !isLocked ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-400'
                      }`}
                    >
                      <i className={`fa-solid ${mod.icon}`} />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                        <span>{mod.name}</span>
                        {isLocked && <StatusBadge status="inactive" label="Disabled" size="sm" />}
                      </div>
                    </div>
                  </div>

                  {!isLocked && (
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={() => toggleModuleGlobal(mod.id as keyof Omit<PortalModulesAccess, 'role_matrix'>)}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
                    </label>
                  )}
                </div>
                <p className="text-[11px] text-neutral-500 mt-2.5 leading-normal">{mod.desc}</p>
              </div>
            )
          })}
        </div>
      </div>

      {/* 2. Role-Based Access Matrix */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Role Access Matrix</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Control which roles can access specific self-service modules when enabled.</p>
        </div>

        <div className="overflow-x-auto border border-neutral-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 min-w-[160px]">Role / Account Type</th>
                <th className="px-3 py-3 text-center">Attendance</th>
                <th className="px-3 py-3 text-center">Leaves</th>
                <th className="px-3 py-3 text-center">Documents</th>
                <th className="px-3 py-3 text-center">Helpdesk</th>
                <th className="px-3 py-3 text-center">Directory</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {ROLES.map(role => {
                const assignedModules = modules.role_matrix[role.id] || []

                return (
                  <tr key={role.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-neutral-800">
                      {role.label}
                    </td>
                    {['attendance', 'leaves', 'documents', 'helpdesk', 'directory'].map(modKey => {
                      const isChecked = assignedModules.includes(modKey)
                      const isGloballyEnabled = modules[modKey as keyof Omit<PortalModulesAccess, 'role_matrix'>]

                      return (
                        <td key={modKey} className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked && isGloballyEnabled}
                            disabled={!isGloballyEnabled}
                            onChange={() => toggleRoleModule(role.id, modKey)}
                            className="w-4 h-4 text-primary rounded border-neutral-300 focus:ring-primary/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
