import type { CrmUserProfile, CRMFeature, OrganizationPermission } from '@shared/types/user'
import { canUserViewCallHistory, canUserViewDeals, canUserViewLeads } from './crmAccess'
import { hasTeamVisibility } from './teamVisibility'

/**
 * The Reports menu of every module: the name of each report, where it is and
 * who may open it. The sidebars, quick search, tab titles and the report page
 * read this list. The page finds the report by the last part of its address.
 */
export interface ReportMenuItem {
  to: string
  label: string
  icon: string
  /** Any one of these opens the report. Empty: everybody in the module. */
  permissions: OrganizationPermission[]
  /** Opens it without a permission. */
  roles?: string[]
  /** The part of the module the organization must have. */
  feature?: CRMFeature
  /** Only for people who look after others. Every employee has these permissions for their own record. */
  team?: boolean
  /** CRM only: the same rule as the list the report is about. */
  crm?: 'leads' | 'deals' | 'calls'
  keywords?: string
  end: true
}

export type ReportModule = 'crm' | 'hrms' | 'accounts' | 'hospital' | 'factory'

export interface ReportAccess {
  user: CrmUserProfile | null
  hasPermission: (permission: OrganizationPermission) => boolean
  hasFeature: (feature: CRMFeature) => boolean
}

type Rule = Pick<ReportMenuItem, 'permissions' | 'roles' | 'feature' | 'team' | 'crm'>

const PAYROLL: Rule = {
  permissions: ['manage_payroll_management', 'view_payroll', 'generate_payroll', 'configure_payroll', 'approve_payroll_admin', 'approve_payroll_org'],
  roles: ['hr'],
}
const EMPLOYEES: Rule = { permissions: ['view_employees', 'create_employees'], roles: ['hr'], feature: 'hrms_employees', team: true }
const ATTENDANCE: Rule = { permissions: ['manage_attendance'], feature: 'hrms_attendance', team: true }
const LEAVES: Rule = { permissions: ['approve_leaves'], feature: 'hrms_leaves', team: true }
const ASSETS: Rule = { permissions: ['view_hrms_asset_reports'], roles: ['hr'] }
const EVERYONE: Rule = { permissions: [] }
const BILLING: Rule = { permissions: ['access_hospital_billing', 'manage_hospital_billing'] }
const PHARMACY: Rule = { permissions: ['access_hospital_pharmacy', 'manage_hospital_pharmacy'] }
const APPOINTMENTS: Rule = { permissions: ['access_hospital_appointments', 'manage_hospital_appointments'] }
const LAB: Rule = { permissions: ['access_hospital_lab', 'manage_hospital_lab'] }
const IPD: Rule = { permissions: ['access_hospital_ipd', 'manage_hospital_ipd'] }
const FACTORY: Rule = {
  permissions: ['access_factory', 'manage_factory_store', 'manage_factory_production', 'manage_factory_orders', 'manage_factory_dispatch', 'manage_factory_wages', 'manage_factory'],
}
const DISPATCH: Rule = { permissions: ['manage_factory_dispatch', 'manage_factory'] }
const WAGES: Rule = { permissions: ['manage_factory_wages', 'manage_factory'] }
const MANAGE: Rule = { permissions: ['manage_factory'] }
const crm = (list: ReportMenuItem['crm']): Rule => ({ permissions: [], crm: list })

const menu = (home: string, reports: Array<[key: string, label: string, icon: string, rule: Rule, keywords?: string]>): ReportMenuItem[] =>
  reports.map(([key, label, icon, rule, keywords]) => ({ to: `${home}/${key}`, label, icon: `fa-solid ${icon}`, ...rule, keywords: `report print ${keywords ?? ''}`, end: true }))

export const REPORT_HOMES: Record<ReportModule, string> = {
  crm: '/crm/reports',
  hrms: '/hrms/reports',
  accounts: '/accounts/reports',
  hospital: '/hospital/reports',
  factory: '/factory/reports',
}

export const REPORT_MENUS: Record<ReportModule, ReportMenuItem[]> = {
  crm: menu(REPORT_HOMES.crm, [
    ['leads', 'Lead List', 'fa-users', crm('leads'), 'enquiry'],
    ['lead-sources', 'Leads by Source', 'fa-bullseye', crm('leads'), 'campaign channel'],
    ['lead-status', 'Leads by Status', 'fa-filter', crm('leads'), 'follow up hot cold'],
    ['lead-people', 'Leads by Person', 'fa-user-check', crm('leads'), 'agent team performance'],
    ['deals', 'Deal List', 'fa-handshake', crm('deals'), 'pipeline'],
    ['deal-stages', 'Deals by Stage', 'fa-layer-group', crm('deals'), 'pipeline won lost'],
    ['sales', 'Sales', 'fa-indian-rupee-sign', crm('deals'), 'sold booking'],
    ['calls', 'Call List', 'fa-phone', crm('calls'), 'log'],
    ['call-people', 'Calls by Person', 'fa-headset', crm('calls'), 'agent team'],
  ]),
  hrms: menu(REPORT_HOMES.hrms, [
    ['employees', 'Employee List', 'fa-address-book', EMPLOYEES, 'staff directory'],
    ['attendance', 'Attendance Summary', 'fa-calendar-check', ATTENDANCE, 'present absent late muster month'],
    ['leaves', 'Leave Requests', 'fa-calendar-minus', LEAVES, 'holiday off'],
    ['payroll', 'Salary Register', 'fa-money-check-dollar', PAYROLL, 'payroll wages net pay'],
    ['departments', 'Salary by Department', 'fa-sitemap', PAYROLL, 'payroll cost'],
    ['pf', 'PF Statement', 'fa-shield-halved', PAYROLL, 'epf provident fund'],
    ['esi', 'ESI Statement', 'fa-notes-medical', PAYROLL, 'esic insurance'],
    ['pt', 'Professional Tax', 'fa-landmark', PAYROLL, 'pt'],
    ['bank', 'Bank Payment List', 'fa-building-columns', PAYROLL, 'neft salary transfer'],
    ['assets', 'Asset List', 'fa-laptop', ASSETS, 'device register'],
  ]),
  accounts: menu(REPORT_HOMES.accounts, [
    ['trial-balance', 'Trial Balance', 'fa-scale-balanced', EVERYONE, 'debit credit'],
    ['profit-loss', 'Profit & Loss', 'fa-file-invoice-dollar', EVERYONE, 'income expense pnl'],
    ['balance-sheet', 'Balance Sheet', 'fa-building', EVERYONE, 'assets liabilities equity'],
    ['cash-flow', 'Cash Flow', 'fa-money-bill-transfer', EVERYONE, 'cash bank book'],
    ['day-book', 'Day Book', 'fa-calendar-check', EVERYONE, 'vouchers journal'],
    ['ledger', 'Ledger Statement', 'fa-book', EVERYONE, 'party account khata'],
    ['receivables-ageing', 'Receivables Ageing', 'fa-clock', EVERYONE, 'customers owe udhar outstanding'],
    ['payables-ageing', 'Payables Ageing', 'fa-hand-holding-dollar', EVERYONE, 'suppliers vendors outstanding'],
  ]),
  hospital: menu(REPORT_HOMES.hospital, [
    ['daily', 'Day by Day Sales', 'fa-chart-column', BILLING, 'collection revenue'],
    ['closing', 'Day Closing', 'fa-cash-register', BILLING, 'cash handover staff'],
    ['doctors', 'Billing by Doctor', 'fa-user-doctor', BILLING, 'consultation'],
    ['gst', 'GST by HSN', 'fa-percent', BILLING, 'gstr tax'],
    ['outstanding', 'Outstanding Dues', 'fa-hand-holding-dollar', BILLING, 'unpaid udhar'],
    ['medicines', 'Medicines Sold', 'fa-pills', BILLING, 'profit pharmacy'],
    ['stock', 'Medicine Stock', 'fa-boxes-stacked', PHARMACY, 'inventory'],
    ['low-stock', 'Low Stock', 'fa-triangle-exclamation', PHARMACY, 'reorder'],
    ['expiring', 'Expiring Stock', 'fa-hourglass-end', PHARMACY, 'expiry batch'],
    ['suppliers', 'Supplier Dues', 'fa-truck', PHARMACY, 'distributor payable'],
    ['drug-register', 'Drug Register', 'fa-book-medical', PHARMACY, 'schedule h1 inspector'],
    ['appointments', 'Appointments', 'fa-calendar-check', APPOINTMENTS, 'opd visits'],
    ['lab', 'Lab Orders', 'fa-flask-vial', LAB, 'tests pathology'],
    ['admissions', 'Admissions', 'fa-bed-pulse', IPD, 'ipd discharge'],
  ]),
  factory: menu(REPORT_HOMES.factory, [
    ['sales', 'Sales Bills', 'fa-file-invoice', DISPATCH, 'gst credit note'],
    ['purchases', 'Supplier Bills', 'fa-cart-shopping', DISPATCH, 'purchase input gst'],
    ['hsn', 'GST by HSN', 'fa-percent', DISPATCH, 'gstr tax'],
    ['costs', 'Cost of Production', 'fa-calculator', MANAGE, 'material wages job work'],
    ['profit', 'Profit by Product', 'fa-chart-line', MANAGE, 'margin'],
    ['materials', 'Material Stock', 'fa-layer-group', FACTORY, 'inventory low'],
    ['products', 'Product Stock', 'fa-cubes', FACTORY, 'finished goods'],
    ['orders', 'Pending Customer Orders', 'fa-file-signature', FACTORY, 'sales order'],
    ['work-orders', 'Open Work Orders', 'fa-clipboard-list', FACTORY, 'wip production'],
    ['job-work', 'Pending Job Work', 'fa-truck-fast', FACTORY, 'outside challan'],
    ['wages', 'Wages to Pay', 'fa-hand-holding-dollar', WAGES, 'piece rate workers'],
  ]),
}

const LEADERS = ['administrator', 'organization', 'hr', 'manager']
const CRM_LISTS = { leads: canUserViewLeads, deals: canUserViewDeals, calls: canUserViewCallHistory }

function canOpenReport({ permissions, roles, feature, team, crm: list }: ReportMenuItem, { user, hasPermission, hasFeature }: ReportAccess): boolean {
  // The CRM of an organization is closed to the administrator, who has no leads of their own.
  if (list) return user?.role !== 'administrator' && CRM_LISTS[list](user, hasPermission, hasFeature)
  if (feature && !hasFeature(feature)) return false
  if (team && !LEADERS.includes(user?.role ?? '') && !hasTeamVisibility(user)) return false
  return permissions.length === 0 || permissions.some(hasPermission) || Boolean(user && roles?.includes(user.role))
}

export const visibleReports = (module: ReportModule, access: ReportAccess): ReportMenuItem[] =>
  REPORT_MENUS[module].filter((item) => canOpenReport(item, access))

export const findReportPage = (pathname: string): ReportMenuItem | undefined =>
  Object.values(REPORT_MENUS).flat().find(({ to }) => to === pathname)

/** The address that opens the first report of a module. The factory has an older page of its own there. */
export const isReportsHome = (pathname: string): boolean =>
  pathname !== REPORT_HOMES.factory && Object.values(REPORT_HOMES).includes(pathname)
