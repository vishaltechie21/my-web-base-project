import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import { CRM_FEATURES, HRMS_FEATURES, checkFeatureMatching, isHospitalOnly } from '@shared/utils/features'
import { getAvailablePermissions, getPermissionsForFeature, isPermissionAvailableForFeatures } from '@shared/utils/permissions'
import type { ManagedOrganization, OrganizationAccessInput } from '../api/organizationAdminApi'

/**
 * What an administrator can give an organization: modules, and the permissions
 * inside each one. A module that is on gives everything in it, except what the
 * administrator unticks. New permissions show up here by themselves.
 */

export interface AccessGroup {
  title: string
  permissions: OrganizationPermission[]
}

export interface AccessModule {
  feature: CRMFeature
  groups: AccessGroup[]
  permissions: OrganizationPermission[]
}

export interface AccessArea {
  title: string
  icon: string
  modules: AccessModule[]
}

/** The modules that are on and the permissions that are ticked in them. */
export interface Access {
  modules: CRMFeature[]
  permissions: OrganizationPermission[]
}

/** Every organization has this one. */
export const ALWAYS_ON: CRMFeature = 'support_tickets'

/**
 * These narrow what one person sees or mark one person, so they mean nothing for a whole organization.
 * `assign_lead` is the exception: it goes with giving leads to the owner, see `accessInput`.
 */
const FOR_ONE_PERSON: OrganizationPermission[] = [
  'access_leads_readonly',
  'assign_lead',
  'view_only_added_units',
  'view_own_held_units',
  'view_own_strong_held_units',
  'view_own_booked_units',
]

/** Off until an administrator gives them; everything else is on with its module. */
const OFF_UNTIL_GIVEN: OrganizationPermission[] = ['assign_leads_to_organization', 'delete_lead_btn']

/** Not listed, but each opens the same page as the listed one, so they go off together. */
const GOES_OFF_WITH: Partial<Record<OrganizationPermission, OrganizationPermission[]>> = {
  access_leads: ['access_leads_readonly', 'assign_lead'],
}

const opensModule = (permission: OrganizationPermission) => permission.startsWith('module_access_')

/** Permissions that belong to no module of their own, and where they are listed. */
const EXTRA_GROUPS: Partial<Record<CRMFeature, AccessGroup[]>> = {
  units: [{ title: 'Dashboard', permissions: ['access_inventory_dashboard'] }],
  hrms_employees: [
    { title: 'Assets', permissions: getAvailablePermissions().filter((permission) => permission.includes('hrms_asset')) },
  ],
  support_tickets: [
    {
      title: 'Sign-ins and reports',
      permissions: ['access_team_sessions', 'revoke_team_sessions', 'access_performance_reports'],
    },
  ],
}

/** Splits long modules. The first match wins, and what matches nothing stays under "General". */
const GROUP_NAMES: Partial<Record<CRMFeature, Array<[title: string, match: RegExp]>>> = {
  units: [
    ['Available units', /_available$/],
    ['Units on hold', /_hold$/],
    ['Booked units', /_sold$/],
    ['Registered units', /_registry$/],
    ['Resale units', /_resell$/],
  ],
  hospital: [
    ['Wards and admissions', /ipd|admit|discharge/],
    ['Patients', /patients|medical_history/],
    ['Appointments', /appointments/],
    ['Doctors, staff and departments', /doctor|staff|departments/],
    ['Prescriptions', /prescriptions/],
    ['Laboratory', /_lab/],
    ['Pharmacy', /pharmacy|stock/],
    ['Billing', /billing|invoice|payment/],
  ],
}

function buildModule(feature: CRMFeature): AccessModule {
  const offered = getPermissionsForFeature(feature).filter(
    (permission) => !opensModule(permission) && !FOR_ONE_PERSON.includes(permission)
  )
  const names = GROUP_NAMES[feature] ?? []
  const nameOf = (permission: OrganizationPermission) => names.find(([, match]) => match.test(permission))?.[0] ?? 'General'
  const groups = ['General', ...names.map(([title]) => title)]
    .map((title) => ({ title, permissions: offered.filter((permission) => nameOf(permission) === title) }))
    .concat(EXTRA_GROUPS[feature] ?? [])
    .filter((group) => group.permissions.length > 0)
  return { feature, groups, permissions: groups.flatMap((group) => group.permissions) }
}

const HRMS_MODULES = HRMS_FEATURES.filter((feature) => feature !== 'hrms')

export const ACCESS_AREAS: AccessArea[] = [
  { title: 'CRM', icon: 'fas fa-users', modules: CRM_FEATURES.map(buildModule) },
  { title: 'HRMS', icon: 'fas fa-user-tie', modules: HRMS_MODULES.map(buildModule) },
  { title: 'Hospital', icon: 'fas fa-house-medical', modules: [buildModule('hospital')] },
  { title: 'Factory', icon: 'fas fa-industry', modules: [buildModule('factory')] },
]

const MODULES = ACCESS_AREAS.flatMap((area) => area.modules)
const OFFERED = MODULES.flatMap((module) => module.permissions)

const isHrmsPart = (feature: CRMFeature) => feature.startsWith('hrms_')

/** On without being ticked: it cannot be switched off by itself. */
export function comesWithTheRest(access: Access, feature: CRMFeature): boolean {
  if (feature === ALWAYS_ON) return true
  return feature === 'personal_hrms' && access.modules.some(isHrmsPart)
}

export const isModuleOn = (access: Access, feature: CRMFeature) =>
  access.modules.includes(feature) || comesWithTheRest(access, feature)

/** Owners open parts of these without having them, until their access is saved here for the first time. */
const OPEN_UNTIL_SAVED: CRMFeature[] = ['units', 'integrations', 'hrms_payroll']

/** True when saving with this module off takes something away that the owner opens today. */
export function closesOnSave(
  organization: Pick<ManagedOrganization, 'features' | 'blocked_permissions'>,
  access: Access,
  feature: CRMFeature
): boolean {
  return (
    organization.blocked_permissions === null &&
    OPEN_UNTIL_SAVED.includes(feature) &&
    !isHospitalOnly(organization.features as CRMFeature[]) &&
    !isModuleOn(access, feature)
  )
}

export function fullAccess(): Access {
  return { modules: MODULES.map((module) => module.feature), permissions: OFFERED }
}

/** What an organization has today. */
export function accessOf(
  organization: Pick<ManagedOrganization, 'features' | 'permissions' | 'blocked_permissions'>
): Access {
  const stored = organization.features as CRMFeature[]
  // Employee self-service opens a few HRMS pages, which does not make those modules active.
  const withoutSelfService = stored.filter((feature) => feature !== 'personal_hrms')
  const modules = MODULES.map((module) => module.feature).filter((feature) => {
    if (feature === ALWAYS_ON) return true
    if (feature === 'personal_hrms') return stored.includes(feature)
    return checkFeatureMatching(withoutSelfService, feature)
  })
  const permissions = MODULES.filter((module) => modules.includes(module.feature))
    .flatMap((module) => module.permissions)
    .filter(
      (permission) =>
        !organization.blocked_permissions?.includes(permission) &&
        (!OFF_UNTIL_GIVEN.includes(permission) || organization.permissions.includes(permission))
    )
  return { modules, permissions }
}

/** Switches modules on with everything in them, or off. */
export function withModules(access: Access, modules: AccessModule[], on: boolean): Access {
  const features = modules.map((module) => module.feature).filter((feature) => feature !== ALWAYS_ON)
  const permissions = modules
    .filter((module) => features.includes(module.feature))
    .flatMap((module) => module.permissions)
  return {
    modules: on
      ? [...new Set([...access.modules, ...features])]
      : access.modules.filter((feature) => !features.includes(feature)),
    permissions: withPermissions(access, permissions, on).permissions,
  }
}

export function withPermissions(access: Access, permissions: OrganizationPermission[], on: boolean): Access {
  return {
    ...access,
    permissions: on
      ? [...new Set([...access.permissions, ...permissions])]
      : access.permissions.filter((permission) => !permissions.includes(permission)),
  }
}

/** What is saved. Anything stored that this page does not show is kept as it is. */
export function accessInput(
  organization: Pick<ManagedOrganization, 'features' | 'permissions'>,
  access: Access
): OrganizationAccessInput {
  const active = MODULES.filter((module) => module.feature === ALWAYS_ON || access.modules.includes(module.feature))
  const features = active.map((module) => module.feature)
  // One name that stands for all of HRMS, so it is only true while every part is on.
  if (HRMS_MODULES.filter(isHrmsPart).every((feature) => features.includes(feature))) features.push('hrms')

  const shown = [...MODULES.map((module) => module.feature as string), 'hrms', 'inventory_management']
  const listed = active.flatMap((module) => module.permissions)
  const given = listed.filter((permission) => access.permissions.includes(permission))
  const openers = getAvailablePermissions().filter(
    (permission) => opensModule(permission) && isPermissionAvailableForFeatures(permission, features)
  )
  // Leads can only go to a login that opens them and has both of these.
  const takesLeads: OrganizationPermission[] =
    given.includes('assign_leads_to_organization') && given.includes('access_leads') ? ['assign_lead'] : []
  const blocked = listed
    .filter((permission) => !access.permissions.includes(permission))
    .flatMap((permission) => [permission, ...(GOES_OFF_WITH[permission] ?? [])])
  const handled: string[] = [...OFFERED, ...blocked, 'assign_lead']
  const notShown = organization.permissions.filter(
    (permission) => !handled.includes(permission) && !permission.startsWith('module_access_')
  )

  return {
    features: [...features, ...organization.features.filter((feature) => !shown.includes(feature))],
    permissions: [...given, ...takesLeads, ...openers, ...notShown],
    blockedPermissions: blocked,
  }
}
