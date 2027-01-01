import { describe, expect, it } from 'vitest'
import { ACCOUNTS_REPORTS } from '@accounts/reports/accountsReports'
import { CRM_REPORTS } from '@crm/reports/crmReports'
import { FACTORY_REPORTS } from '@factory/reports/factoryReports'
import { HOSPITAL_REPORTS } from '@hospital/reports/hospitalReports'
import { hrmsReports } from '@hrms/reports/hrmsReports'
import type { CrmUserProfile, OrganizationPermission } from '@shared/types/user'
import { REPORT_HOMES, REPORT_MENUS, findReportPage, visibleReports, type ReportModule } from './reportMenus'

const user = (role: string) => ({ id: 'u1', role, organization_id: 'o1' }) as unknown as CrmUserProfile
const REPORTS: Record<ReportModule, object> = {
  accounts: ACCOUNTS_REPORTS,
  crm: CRM_REPORTS,
  factory: FACTORY_REPORTS,
  hospital: HOSPITAL_REPORTS,
  hrms: hrmsReports(user('hr')),
}
const modules = Object.keys(REPORTS) as ReportModule[]
const access = (role: string, permissions: OrganizationPermission[], features = true) => ({
  user: user(role),
  hasPermission: (permission: OrganizationPermission) => permissions.includes(permission),
  hasFeature: () => features,
})
const labels = (module: ReportModule, ...rest: Parameters<typeof access>) => visibleReports(module, access(...rest)).map(({ label }) => label)

describe('report menus', () => {
  it.each(modules)('every report in the menu of %s is written, and every written report is in the menu', (module) => {
    const keys = REPORT_MENUS[module].map(({ to }) => to.replace(`${REPORT_HOMES[module]}/`, ''))
    expect(new Set(keys).size).toBe(keys.length)
    expect([...keys].sort()).toEqual(Object.keys(REPORTS[module]).sort())
  })

  it('shows only what the person may see', () => {
    expect(labels('hospital', 'other', ['access_hospital_lab'])).toEqual(['Lab Orders'])
    expect(labels('factory', 'other', ['access_factory'])).not.toContain('Profit by Product')
    expect(labels('hrms', 'agent', [])).toEqual([])
    expect(labels('hrms', 'other', ['view_employees', 'manage_attendance'])).toEqual([])
    expect(labels('hrms', 'hr', [])).toContain('Salary Register')
    expect(labels('hrms', 'manager', ['manage_attendance'])).toEqual(['Attendance Summary'])
    expect(labels('hrms', 'manager', ['manage_attendance'], false)).toEqual([])
  })

  it('has no CRM reports for the administrator, who has no leads', () => {
    expect(labels('crm', 'administrator', [])).toEqual([])
    expect(labels('crm', 'agent', ['access_leads'])).toContain('Lead List')
    expect(labels('crm', 'agent', ['access_leads'])).not.toContain('Deal List')
  })

  it('finds a report by its address', () => {
    expect(findReportPage('/accounts/reports/ledger')?.label).toBe('Ledger Statement')
    expect(findReportPage('/factory/reports')).toBeUndefined()
  })
})
