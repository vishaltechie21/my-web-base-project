import { describe, expect, it } from 'vitest'
import { getAvailablePermissions } from '@shared/utils/permissions'
import { ACCESS_AREAS, accessInput, accessOf, closesOnSave, fullAccess, isModuleOn, withModules, withPermissions } from './accessCatalog'

const modules = ACCESS_AREAS.flatMap((area) => area.modules)
const find = (feature: string) => modules.find((module) => module.feature === feature)!
const organization = (features: string[], permissions: string[] = [], blocked_permissions: string[] = []) => ({
  features,
  permissions,
  blocked_permissions,
})

describe('organization access', () => {
  it('offers every permission once, apart from the ones for one person', () => {
    const offered = modules.flatMap((module) => module.permissions)
    expect(new Set(offered).size).toBe(offered.length)
    const left = new Set(getAvailablePermissions().filter((item) => !offered.includes(item) && !item.startsWith('module_access_')))
    expect([...left].sort()).toEqual([
      'access_leads_readonly',
      'assign_lead',
      'view_only_added_units',
      'view_own_booked_units',
      'view_own_held_units',
      'view_own_strong_held_units',
    ])
  })

  it('starts with everything in the active modules, as an owner has today', () => {
    const access = accessOf(organization(['leads']))
    expect(access.modules).toEqual(['leads', 'support_tickets'])
    expect(access.permissions).toContain('export_leads')
    expect(access.permissions).not.toContain('export_deals')
    // Owners only have this one when it was given.
    expect(access.permissions).not.toContain('delete_lead_btn')
    expect(accessOf(organization(['leads'], ['delete_lead_btn'])).permissions).toContain('delete_lead_btn')
  })

  it('blocks what is unticked and shows it unticked the next time', () => {
    const before = organization(['leads'])
    const saved = accessInput(before, withPermissions(accessOf(before), ['export_leads'], false))
    expect(saved.blockedPermissions).toContain('export_leads')
    expect(saved.permissions).not.toContain('export_leads')

    const after = organization(saved.features, saved.permissions, saved.blockedPermissions)
    expect(accessOf(after).permissions).not.toContain('export_leads')
    expect(accessInput(after, accessOf(after))).toEqual(saved)
  })

  it('gives a module with everything in it, and takes both away together', () => {
    const before = organization(['leads'])
    const on = accessInput(before, withModules(accessOf(before), [find('hospital')], true))
    expect(on.features).toContain('hospital')
    expect(on.permissions).toEqual(expect.arrayContaining(['module_access_hospital', ...find('hospital').permissions]))

    const off = accessInput(before, withModules(accessOf(before), [find('leads')], false))
    expect(off.features).toEqual(['support_tickets'])
    expect(off.permissions).not.toContain('access_leads')
    // A module that comes back later comes back complete.
    expect(off.blockedPermissions).not.toContain('access_leads')
  })

  it('can take one part out of a complete HRMS', () => {
    const before = organization(['hrms'])
    const access = accessOf(before)
    expect(isModuleOn(access, 'hrms_payroll')).toBe(true)
    expect(accessInput(before, access).features).toContain('hrms')

    const saved = accessInput(before, withModules(access, [find('hrms_payroll')], false))
    expect(saved.features).not.toContain('hrms')
    expect(saved.features).not.toContain('hrms_payroll')
    expect(saved.features).toContain('hrms_leaves')
    expect(saved.permissions).toContain('module_access_hrms')
  })

  it('does not read employee self-service as the full HRMS modules', () => {
    const access = accessOf(organization(['personal_hrms']))
    expect(access.modules).toEqual(['support_tickets', 'personal_hrms'])
  })

  it('keeps what the page does not show', () => {
    const before = organization(['leads', 'accounts', 'live_messages'], ['view_only_added_units'])
    const saved = accessInput(before, accessOf(before))
    expect(saved.features).toEqual(expect.arrayContaining(['accounts', 'live_messages']))
    expect(saved.permissions).toContain('view_only_added_units')
  })

  it('lets leads go to the owner only when that is ticked', () => {
    const before = organization(['leads'])
    const ticked = accessInput(before, withPermissions(accessOf(before), ['assign_leads_to_organization'], true))
    expect(ticked.permissions).toContain('assign_lead')
    expect(accessInput(organization(['leads'], ['assign_lead']), accessOf(before)).permissions).not.toContain('assign_lead')
  })

  it('closes the leads page completely when Access Leads is unticked', () => {
    const before = organization(['leads'], ['access_leads', 'access_leads_readonly', 'assign_lead'])
    const access = withPermissions(accessOf(before), ['assign_leads_to_organization'], true)
    const saved = accessInput(before, withPermissions(access, ['access_leads'], false))
    const waysIn = ['access_leads', 'access_leads_readonly', 'assign_lead']
    expect(saved.blockedPermissions).toEqual(expect.arrayContaining(waysIn))
    expect(saved.permissions.filter((permission) => waysIn.includes(permission))).toEqual([])

    // Ticking it again opens every way in.
    const after = organization(saved.features, saved.permissions, saved.blockedPermissions)
    const again = accessInput(after, withPermissions(accessOf(after), ['access_leads'], true))
    expect(again.blockedPermissions.filter((permission) => waysIn.includes(permission))).toEqual([])
  })

  it('warns about a module the owner opens without having it, until access is saved', () => {
    const neverSaved = { features: ['leads'], permissions: [], blocked_permissions: null }
    const access = accessOf(neverSaved)
    expect(closesOnSave(neverSaved, access, 'units')).toBe(true)
    expect(closesOnSave(neverSaved, access, 'deals')).toBe(false)
    expect(closesOnSave(neverSaved, withModules(access, [find('units')], true), 'units')).toBe(false)
    expect(closesOnSave(organization(['leads']), access, 'units')).toBe(false)
    expect(closesOnSave({ features: ['hospital'], blocked_permissions: null }, access, 'units')).toBe(false)
  })

  it('can give everything', () => {
    const saved = accessInput(organization([]), fullAccess())
    expect(saved.blockedPermissions).toEqual([])
    expect(saved.features).toEqual(expect.arrayContaining(['calling', 'units', 'hrms', 'hospital']))
  })
})
