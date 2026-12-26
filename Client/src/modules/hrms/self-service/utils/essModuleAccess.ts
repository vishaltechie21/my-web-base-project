import type { EssModuleKey, PortalSettingsMap } from '@hrms/portal/types'

export function isEssModuleAllowed(
  settings: PortalSettingsMap | undefined,
  role: string | undefined,
  moduleKey: EssModuleKey
): boolean {
  // Default open while settings load / when absent so navigation never flashes empty
  const modules = settings?.modules_access
  if (!modules) return true

  const globalFlag = modules[moduleKey]
  if (globalFlag === false) return false

  // Administrators and organization owners always see enabled modules
  if (!role || role === 'administrator' || role === 'organization') return true

  const matrix = modules.role_matrix
  if (!matrix) return true

  const roleList = matrix[role]
  if (!Array.isArray(roleList)) return true

  // Treat 'loans' as covered by 'payslips' if older saved matrix lacks the key
  if (moduleKey === 'loans' && !roleList.includes('loans') && roleList.includes('payslips')) {
    return true
  }

  return roleList.includes(moduleKey)
}
