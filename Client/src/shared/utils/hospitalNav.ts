import type { OrganizationPermission } from '@shared/types/user'
import { REPORT_MENUS } from './reportMenus'

/**
 * Every hospital screen: its name, where it is, and who may open it.
 *
 * The sidebar, the quick search, the route guard and the landing page after
 * sign-in all read this list, so a screen has one name everywhere and is never
 * offered to someone the server would refuse.
 */
export interface HospitalNavItem {
  to: string
  label: string
  icon: string
  /** Any one of these opens the screen. */
  permissions: OrganizationPermission[]
  shortcut?: string
  end?: boolean
  /** Extra words the quick search matches. */
  keywords?: string
  /** Shown to practising doctors only, not to those who run the hospital. */
  doctorOnly?: boolean
}

export interface HospitalNavSection {
  id: string
  title: string
  shortLabel: string
  icon: string
  items: HospitalNavItem[]
}

type PermissionCheck = (permission: OrganizationPermission) => boolean

const PATIENTS: OrganizationPermission[] = ['access_hospital_patients', 'manage_hospital_patients']
const APPOINTMENTS: OrganizationPermission[] = ['access_hospital_appointments', 'manage_hospital_appointments']
const PRESCRIPTIONS: OrganizationPermission[] = ['access_hospital_prescriptions', 'manage_hospital_prescriptions']
const DOCTORS: OrganizationPermission[] = ['access_hospital_doctors', 'manage_hospital_doctors']
const DEPARTMENTS: OrganizationPermission[] = ['access_hospital_departments', 'manage_hospital_departments']
const IPD: OrganizationPermission[] = ['access_hospital_ipd', 'manage_hospital_ipd']
const LAB: OrganizationPermission[] = ['access_hospital_lab', 'manage_hospital_lab']
const PHARMACY: OrganizationPermission[] = ['access_hospital_pharmacy', 'manage_hospital_pharmacy']
const BILLING: OrganizationPermission[] = ['access_hospital_billing', 'manage_hospital_billing']

export const HOSPITAL_NAV: HospitalNavSection[] = [
  {
    id: 'front_desk',
    title: 'FRONT DESK',
    shortLabel: 'Front Desk',
    icon: 'fa-solid fa-bell-concierge',
    items: [
      { to: '/hospital/dashboard', label: 'Dashboard', shortcut: 'F2', icon: 'fa-solid fa-gauge-high', end: true, permissions: ['access_hospital_dashboard'], keywords: 'hms home clinic overview' },
      { to: '/hospital/my-day', label: 'My Day', shortcut: 'F2', icon: 'fa-solid fa-user-doctor', end: true, permissions: ['manage_hospital_prescriptions'], doctorOnly: true, keywords: 'doctor consultations schedule leave' },
      { to: '/hospital/appointments/today', label: "Today's Queue", shortcut: 'F3', icon: 'fa-solid fa-list-check', end: true, permissions: APPOINTMENTS, keywords: 'waiting room checkin opd' },
      { to: '/hospital/patients/new', label: 'Register Patient', shortcut: 'F4', icon: 'fa-solid fa-user-plus', end: true, permissions: ['manage_hospital_patients'], keywords: 'add new patient uhid' },
      { to: '/hospital/appointments', label: 'Appointments', shortcut: 'F5', icon: 'fa-solid fa-calendar-check', end: true, permissions: APPOINTMENTS, keywords: 'booking slots opd' },
      { to: '/hospital/appointments/calendar', label: 'Appointment Calendar', icon: 'fa-solid fa-calendar-days', end: true, permissions: APPOINTMENTS, keywords: 'month schedule' },
    ],
  },
  {
    id: 'patients',
    title: 'PATIENTS',
    shortLabel: 'Patients',
    icon: 'fa-solid fa-hospital-user',
    items: [
      { to: '/hospital/patients', label: 'Patients', icon: 'fa-solid fa-users', permissions: PATIENTS, end: true, keywords: 'uhid directory' },
      { to: '/hospital/prescriptions', label: 'Prescriptions', icon: 'fa-solid fa-file-prescription', end: true, permissions: PRESCRIPTIONS, keywords: 'medicines rx' },
      { to: '/hospital/prescriptions/follow-ups', label: 'Follow-ups', icon: 'fa-solid fa-calendar-plus', end: true, permissions: PRESCRIPTIONS, keywords: 'revisit reminders due' },
    ],
  },
  {
    id: 'ipd',
    title: 'IN-PATIENT (IPD)',
    shortLabel: 'IPD',
    icon: 'fa-solid fa-bed-pulse',
    items: [
      { to: '/hospital/ipd/admissions', label: 'Admissions', icon: 'fa-solid fa-bed-pulse', end: true, permissions: IPD, keywords: 'admit discharge transfer inpatient' },
      { to: '/hospital/ipd/beds', label: 'Bed Board', icon: 'fa-solid fa-grip', end: true, permissions: IPD, keywords: 'occupancy free beds' },
      { to: '/hospital/ipd/wards', label: 'Wards', icon: 'fa-solid fa-hospital', end: true, permissions: IPD, keywords: 'rooms floor' },
    ],
  },
  {
    id: 'laboratory',
    title: 'LABORATORY',
    shortLabel: 'Laboratory',
    icon: 'fa-solid fa-flask-vial',
    items: [
      { to: '/hospital/lab/worklist', label: 'Lab Worklist', shortcut: 'F7', icon: 'fa-solid fa-microscope', end: true, permissions: LAB, keywords: 'samples results pathology' },
      { to: '/hospital/lab/orders', label: 'Lab Orders', icon: 'fa-solid fa-vial-circle-check', end: true, permissions: LAB, keywords: 'tests diagnostics' },
      { to: '/hospital/lab/tests', label: 'Lab Tests', icon: 'fa-solid fa-list-ul', end: true, permissions: LAB, keywords: 'catalog price list panels' },
    ],
  },
  {
    id: 'pharmacy',
    title: 'PHARMACY',
    shortLabel: 'Pharmacy',
    icon: 'fa-solid fa-pills',
    items: [
      { to: '/hospital/pharmacy/pos', label: 'Billing Counter', icon: 'fa-solid fa-cash-register', end: true, permissions: ['dispense_hospital_pharmacy'], keywords: 'pos sale barcode scan medicine bill' },
      { to: '/hospital/pharmacy/dispense', label: 'Dispense Medicine', shortcut: 'F8', icon: 'fa-solid fa-prescription-bottle-medical', end: true, permissions: ['dispense_hospital_pharmacy'], keywords: 'issue stock counter' },
      { to: '/hospital/pharmacy/items', label: 'Medicines & Stock', icon: 'fa-solid fa-boxes-stacked', end: true, permissions: PHARMACY, keywords: 'inventory item master batches' },
      { to: '/hospital/pharmacy/purchases', label: 'Purchase Bills', icon: 'fa-solid fa-truck-ramp-box', end: true, permissions: PHARMACY, keywords: 'supplier bill grn receive stock return debit note upload csv' },
      { to: '/hospital/pharmacy/suppliers', label: 'Suppliers', icon: 'fa-solid fa-truck', end: true, permissions: PHARMACY, keywords: 'distributor ledger payment owed' },
      { to: '/hospital/pharmacy/low-stock', label: 'Low Stock', icon: 'fa-solid fa-triangle-exclamation', end: true, permissions: PHARMACY, keywords: 'reorder alert' },
      { to: '/hospital/pharmacy/expiring', label: 'Expiring Stock', icon: 'fa-solid fa-hourglass-end', end: true, permissions: PHARMACY, keywords: 'expiry batches fefo' },
      { to: '/hospital/pharmacy/movements', label: 'Stock Movements', icon: 'fa-solid fa-right-left', end: true, permissions: PHARMACY, keywords: 'ledger purchase writeoff' },
      { to: '/hospital/pharmacy/drug-register', label: 'Drug Register', icon: 'fa-solid fa-book-medical', end: true, permissions: PHARMACY, keywords: 'schedule h h1 x inspector' },
    ],
  },
  {
    id: 'billing',
    title: 'BILLING',
    shortLabel: 'Billing',
    icon: 'fa-solid fa-file-invoice-dollar',
    items: [
      { to: '/hospital/billing/invoices', label: 'Invoices', shortcut: 'F9', icon: 'fa-solid fa-receipt', end: true, permissions: BILLING, keywords: 'bills receipts' },
      { to: '/hospital/billing/outstanding', label: 'Outstanding Dues', icon: 'fa-solid fa-hand-holding-dollar', end: true, permissions: BILLING, keywords: 'unpaid aging' },
      { to: '/hospital/billing/reports', label: 'Sales Reports', icon: 'fa-solid fa-chart-column', end: true, permissions: BILLING, keywords: 'day closing daybook gst gstr hsn doctor profit excel' },
      { to: '/hospital/billing/summary', label: 'Revenue Summary', icon: 'fa-solid fa-chart-line', end: true, permissions: BILLING, keywords: 'collections report' },
    ],
  },
  {
    id: 'clinical',
    title: 'DOCTORS & STAFF',
    shortLabel: 'Staff',
    icon: 'fa-solid fa-user-doctor',
    items: [
      { to: '/hospital/doctors', label: 'Doctors', icon: 'fa-solid fa-stethoscope', end: true, permissions: DOCTORS, keywords: 'consultants specialists' },
      { to: '/hospital/departments', label: 'Departments', icon: 'fa-solid fa-sitemap', end: true, permissions: DEPARTMENTS, keywords: 'specialties' },
      { to: '/hospital/staff', label: 'Staff Logins', icon: 'fa-solid fa-id-badge', end: true, permissions: ['manage_hospital_staff'], keywords: 'users nurse receptionist password access' },
    ],
  },
  { id: 'reports', title: 'REPORTS', shortLabel: 'Reports', icon: 'fa-solid fa-chart-column', items: REPORT_MENUS.hospital },
]

const ALL_ITEMS = HOSPITAL_NAV.flatMap((section) => section.items)

export function canOpenHospitalItem(item: HospitalNavItem, hasPermission: PermissionCheck): boolean {
  if (item.doctorOnly && hasPermission('manage_hospital_staff')) return false
  return item.permissions.some(hasPermission)
}

export function visibleHospitalNav(hasPermission: PermissionCheck): HospitalNavSection[] {
  return HOSPITAL_NAV.map((section) => ({
    ...section,
    items: section.items.filter((item) => canOpenHospitalItem(item, hasPermission)),
  })).filter((section) => section.items.length > 0)
}

/**
 * Whether this person may open a hospital URL. A record page such as
 * `/hospital/patients/123` follows the closest listed screen above it.
 */
export function canOpenHospitalPath(pathname: string, hasPermission: PermissionCheck): boolean {
  let closest: HospitalNavItem | null = null
  for (const item of ALL_ITEMS) {
    const matches = pathname === item.to || pathname.startsWith(`${item.to}/`)
    if (matches && item.to.length > (closest?.to.length ?? 0)) closest = item
  }
  return closest === null || canOpenHospitalItem(closest, hasPermission)
}

/** Where each job starts its day, in the order the checks are made. */
const HOME_ORDER = [
  '/hospital/dashboard',
  '/hospital/my-day',
  '/hospital/pharmacy/pos',
  '/hospital/billing/invoices',
]

/** The first hospital screen this person can use, or null if there is none. */
export function resolveHospitalHome(hasPermission: PermissionCheck): string | null {
  // The technician works from the results list; others with lab access only order.
  if (hasPermission('enter_hospital_lab_results') && !hasPermission('access_hospital_dashboard')) {
    return '/hospital/lab/worklist'
  }
  const open = (item: HospitalNavItem | undefined) =>
    item !== undefined && canOpenHospitalItem(item, hasPermission)

  const preferred = HOME_ORDER.find((path) => open(ALL_ITEMS.find((item) => item.to === path)))
  return preferred ?? ALL_ITEMS.find(open)?.to ?? null
}
