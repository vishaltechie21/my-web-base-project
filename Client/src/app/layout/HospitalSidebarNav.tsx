import React from 'react'
import DualRailModuleSidebar, { type SidebarSection } from './DualRailModuleSidebar'

const HOSPITAL_SECTIONS: SidebarSection[] = [
  {
    id: 'front_desk',
    title: 'FRONT DESK',
    shortLabel: 'Front Desk',
    icon: 'fa-solid fa-bell-concierge',
    items: [
      { to: '/hospital/dashboard', label: 'Dashboard', shortcut: 'F2', icon: 'fa-solid fa-gauge-high', end: true },
      { to: '/hospital/appointments/today', label: "Today's Queue", shortcut: 'F3', icon: 'fa-solid fa-list-check', end: true },
      { to: '/hospital/patients/new', label: 'Register Patient', shortcut: 'F4', icon: 'fa-solid fa-user-plus', end: true },
      { to: '/hospital/appointments', label: 'Appointments', shortcut: 'F5', icon: 'fa-solid fa-calendar-check', end: true },
      { to: '/hospital/appointments/calendar', label: 'Calendar View', icon: 'fa-solid fa-calendar-days', end: true },
    ],
  },
  {
    id: 'patients',
    title: 'PATIENTS & RX',
    shortLabel: 'Patients',
    icon: 'fa-solid fa-hospital-user',
    items: [
      { to: '/hospital/patients', label: 'All Patients', icon: 'fa-solid fa-users', end: true },
      { to: '/hospital/prescriptions', label: 'Prescriptions', icon: 'fa-solid fa-file-prescription', end: true },
      { to: '/hospital/prescriptions/follow-ups', label: 'Follow-ups Due', icon: 'fa-solid fa-calendar-plus', end: true },
    ],
  },
  {
    id: 'clinical',
    title: 'DOCTORS & DEPTS',
    shortLabel: 'Doctors',
    icon: 'fa-solid fa-user-doctor',
    items: [
      { to: '/hospital/doctors', label: 'Doctors', icon: 'fa-solid fa-stethoscope', end: true },
      { to: '/hospital/departments', label: 'Departments', icon: 'fa-solid fa-sitemap', end: true },
    ],
  },
  {
    id: 'ipd',
    title: 'IN-PATIENT',
    shortLabel: 'IPD',
    icon: 'fa-solid fa-bed-pulse',
    items: [
      { to: '/hospital/ipd/admissions', label: 'Admissions', icon: 'fa-solid fa-bed-pulse', end: true },
      { to: '/hospital/ipd/beds', label: 'Bed Board', icon: 'fa-solid fa-grip', end: true },
      { to: '/hospital/ipd/wards', label: 'Wards', icon: 'fa-solid fa-hospital', end: true },
    ],
  },
  {
    id: 'laboratory',
    title: 'LABORATORY',
    shortLabel: 'Laboratory',
    icon: 'fa-solid fa-flask-vial',
    items: [
      { to: '/hospital/lab/worklist', label: 'Worklist', shortcut: 'F7', icon: 'fa-solid fa-microscope', end: true },
      { to: '/hospital/lab/orders', label: 'Lab Orders', icon: 'fa-solid fa-vial-circle-check', end: true },
      { to: '/hospital/lab/tests', label: 'Test Catalog', icon: 'fa-solid fa-list-ul', end: true },
    ],
  },
  {
    id: 'pharmacy',
    title: 'PHARMACY & STOCK',
    shortLabel: 'Pharmacy',
    icon: 'fa-solid fa-pills',
    items: [
      { to: '/hospital/pharmacy/dispense', label: 'Dispense', shortcut: 'F8', icon: 'fa-solid fa-prescription-bottle-medical', end: true },
      { to: '/hospital/pharmacy/items', label: 'Item Master', icon: 'fa-solid fa-boxes-stacked', end: true },
      { to: '/hospital/pharmacy/low-stock', label: 'Low Stock', icon: 'fa-solid fa-triangle-exclamation', end: true },
      { to: '/hospital/pharmacy/expiring', label: 'Expiring Soon', icon: 'fa-solid fa-hourglass-end', end: true },
      { to: '/hospital/pharmacy/movements', label: 'Stock Ledger', icon: 'fa-solid fa-right-left', end: true },
    ],
  },
  {
    id: 'billing',
    title: 'BILLING',
    shortLabel: 'Billing',
    icon: 'fa-solid fa-file-invoice-dollar',
    items: [
      { to: '/hospital/billing/invoices', label: 'Invoices', shortcut: 'F9', icon: 'fa-solid fa-receipt', end: true },
      { to: '/hospital/billing/outstanding', label: 'Outstanding', icon: 'fa-solid fa-hand-holding-dollar', end: true },
      { to: '/hospital/billing/summary', label: 'Revenue Summary', icon: 'fa-solid fa-chart-line', end: true },
    ],
  },
]

export interface HospitalSidebarNavProps {
  onNavigate?: () => void
  isMobile?: boolean
}

export const HospitalSidebarNav: React.FC<HospitalSidebarNavProps> = ({
  onNavigate,
  isMobile = false,
}) => (
  <DualRailModuleSidebar
    sections={HOSPITAL_SECTIONS}
    tagline="Hospital (HMS)"
    homePath="/hospital/dashboard"
    storageKey="hospital-sidebar"
    defaultCategoryId="front_desk"
    isMobile={isMobile}
    onNavigate={onNavigate}
  />
)

export default HospitalSidebarNav
