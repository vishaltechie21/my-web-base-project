import { afterEach, describe, expect, it } from 'vitest'
import type { CRMFeature, CrmUserProfile, OrganizationPermission } from '@shared/types/user'
import { canUserExportLeads, canUserViewDeals, canUserViewLeads, canUserViewLiveCalls } from './crmAccess'
import { hasFeatureSync } from './features'
import { hasPermission, hasPermissionSync, setBlockedPermissions } from './permissions'
import { getSidebarAccess } from './navAccess'

const user = (role: string, extra: Partial<CrmUserProfile> = {}) =>
  ({ id: `${role}-1`, name: role, role, status: 'active', features: [], permissions: [], ...extra }) as CrmUserProfile

const administrator = user('administrator')

afterEach(() => setBlockedPermissions(null))

describe('administrator', () => {
  it('has every permission and every module without being given any', async () => {
    expect(hasPermissionSync(administrator, 'delete_lead_btn')).toBe(true)
    expect(hasPermissionSync(administrator, 'approve_payroll_org')).toBe(true)
    expect(hasPermissionSync(administrator, 'access_live_calls')).toBe(true)
    expect(await hasPermission(administrator, 'manage_payroll_management')).toBe(true)
    expect(hasFeatureSync(administrator, 'hospital')).toBe(true)
    expect(hasFeatureSync(administrator, 'hrms_payroll')).toBe(true)
  })

  it('does not get the permissions that hide units from a user', () => {
    expect(hasPermissionSync(administrator, 'view_only_added_units')).toBe(false)
    expect(hasPermissionSync(administrator, 'view_own_booked_units')).toBe(false)
  })

  it('is not held back by what is switched off for an organization', () => {
    setBlockedPermissions(['export_leads'])
    expect(hasPermissionSync(administrator, 'export_leads')).toBe(true)
  })
})

describe('permissions switched off for an organization', () => {
  const owner = user('organization', { features: ['leads'] })

  it('are refused to the owner', async () => {
    expect(hasPermissionSync(owner, 'export_leads')).toBe(true)
    setBlockedPermissions(['export_leads'])
    expect(hasPermissionSync(owner, 'export_leads')).toBe(false)
    expect(await hasPermission(owner, 'export_leads')).toBe(false)
    expect(hasPermissionSync(owner, 'access_leads')).toBe(true)
  })

  it('close the page or button for the owner, who otherwise has everything in a module', () => {
    const hasPermission = (permission: OrganizationPermission) => hasPermissionSync(owner, permission)
    const hasModule = () => true
    const open = () =>
      [canUserViewLeads, canUserExportLeads, canUserViewDeals, canUserViewLiveCalls].map((check) =>
        check(owner, hasPermission, hasModule)
      )

    expect(open()).toEqual([true, true, true, true])
    setBlockedPermissions(['export_leads', 'access_live_calls'])
    expect(open()).toEqual([true, false, true, false])
    setBlockedPermissions(['access_leads'])
    expect(open()).toEqual([false, false, true, true])
  })

  it('leave the owner only its own modules once an administrator has set the access', () => {
    const menu = (features: CRMFeature[]) => {
      const user = { ...owner, features }
      const access = getSidebarAccess(
        user,
        (permission) => hasPermissionSync(user, permission),
        (feature) => hasFeatureSync(user, feature),
        () => false
      )
      return [access.hasInventoryManagementFeature, access.canAccessWhatsapp]
    }

    // Never set: the owner keeps what it could always open.
    expect(menu(['leads'])).toEqual([true, true])
    setBlockedPermissions([])
    expect(menu(['leads'])).toEqual([false, false])
    expect(menu(['leads', 'units', 'integrations'])).toEqual([true, true])
  })

  it('are refused to staff who were given them', () => {
    const agent = user('agent', { organization_id: 'organization-1' })
    expect(hasPermissionSync(agent, 'export_leads', ['export_leads'])).toBe(true)
    setBlockedPermissions(['export_leads'])
    expect(hasPermissionSync(agent, 'export_leads', ['export_leads'])).toBe(false)
  })
})
