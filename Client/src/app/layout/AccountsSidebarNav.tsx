import React from 'react'
import DualRailModuleSidebar, { type SidebarSection } from './DualRailModuleSidebar'

const ACCOUNTS_SECTIONS: SidebarSection[] = [
  {
    id: 'overview',
    title: 'OVERVIEW',
    shortLabel: 'Overview',
    icon: 'fa-solid fa-chart-pie',
    items: [
      { to: '/accounts/dashboard', label: 'Dashboard', icon: 'fa-solid fa-gauge-high', end: true },
    ],
  },
  {
    id: 'crm_link',
    title: 'CRM (REAL ESTATE)',
    shortLabel: 'CRM Finance',
    icon: 'fa-solid fa-building',
    items: [
      { to: '/accounts/crm/demand-letters', label: 'Demands & Bookings', badge: 'Live', icon: 'fa-solid fa-file-signature' },
      { to: '/accounts/crm/rera-escrow', label: 'RERA 70/30 Escrow', icon: 'fa-solid fa-vault' },
      { to: '/accounts/crm/brokerage-commissions', label: 'Brokerage (TDS 194H)', icon: 'fa-solid fa-handshake' },
      { to: '/accounts/crm/cancellations-refunds', label: 'Cancellations & Refunds', icon: 'fa-solid fa-ban' },
      { to: '/accounts/crm/marketing-spend', label: 'Marketing & Ad Spend', icon: 'fa-solid fa-bullhorn' },
    ],
  },
  {
    id: 'hrms_link',
    title: 'HRMS & PAYROLL',
    shortLabel: 'HRMS Payroll',
    icon: 'fa-solid fa-users-gear',
    items: [
      { to: '/accounts/hrms/payroll-posting', label: 'Payroll Posting Queue', badge: 'Live', icon: 'fa-solid fa-file-invoice-dollar' },
      { to: '/accounts/hrms/statutory-dues', label: 'Statutory Dues (PF/ESI/TDS)', icon: 'fa-solid fa-landmark' },
      { to: '/accounts/hrms/employee-advances', label: 'Staff Loans & Advances', icon: 'fa-solid fa-hand-holding-dollar' },
      { to: '/accounts/hrms/reimbursements', label: 'Reimbursements & Claims', icon: 'fa-solid fa-receipt' },
    ],
  },
  {
    id: 'hospital_link',
    title: 'HOSPITAL (HMS)',
    shortLabel: 'Hospital Billing',
    icon: 'fa-solid fa-hospital',
    items: [
      { to: '/accounts/hospital/revenue-posting', label: 'Daily Revenue Sync', badge: 'Live', icon: 'fa-solid fa-file-invoice' },
      { to: '/accounts/hospital/cash-counter', label: 'Shift Cash & Counter Close', icon: 'fa-solid fa-cash-register' },
      { to: '/accounts/hospital/tpa-claims', label: 'TPA & Insurance Claims', icon: 'fa-solid fa-shield-heart' },
      { to: '/accounts/hospital/doctor-payouts', label: 'Doctor Payouts (194J)', icon: 'fa-solid fa-user-doctor' },
      { to: '/accounts/hospital/pharmacy-payables', label: 'Pharmacy Payables & Expiry', icon: 'fa-solid fa-pills' },
    ],
  },
  {
    id: 'vouchers',
    title: 'VOUCHERS & BILLS',
    shortLabel: 'Vouchers',
    icon: 'fa-solid fa-receipt',
    items: [
      { to: '/accounts/vouchers/payment', label: 'Payment', shortcut: 'F5', icon: 'fa-solid fa-arrow-up-right-from-square' },
      { to: '/accounts/vouchers/receipt', label: 'Receipt', shortcut: 'F6', icon: 'fa-solid fa-arrow-down-left-and-up-right-to-center' },
      { to: '/accounts/vouchers/contra', label: 'Contra', shortcut: 'F4', icon: 'fa-solid fa-right-left' },
      { to: '/accounts/vouchers/journal', label: 'Journal', shortcut: 'F7', icon: 'fa-solid fa-book-journal-whills' },
      { to: '/accounts/sales/sales-invoice', label: 'Sales Invoice', shortcut: 'F8', icon: 'fa-solid fa-file-invoice-dollar' },
      { to: '/accounts/sales/credit-note', label: 'Credit Note', icon: 'fa-solid fa-file-circle-minus' },
      { to: '/accounts/purchase/purchase-invoice', label: 'Purchase Invoice', shortcut: 'F9', icon: 'fa-solid fa-file-invoice' },
      { to: '/accounts/purchase/debit-note', label: 'Debit Note', icon: 'fa-solid fa-file-circle-exclamation' },
    ],
  },
  {
    id: 'banking_gst',
    title: 'BANKING & GST',
    shortLabel: 'Banking & GST',
    icon: 'fa-solid fa-building-columns',
    items: [
      { to: '/accounts/banking/bank-statements', label: 'Bank Statements', icon: 'fa-solid fa-file-lines' },
      { to: '/accounts/banking/cheques-pdc', label: 'Cheques & PDC', icon: 'fa-solid fa-money-check-dollar' },
      { to: '/accounts/banking/petty-cash', label: 'Petty Cash', icon: 'fa-solid fa-coins' },
      { to: '/accounts/gst/rcm', label: 'Reverse Charge (RCM)', icon: 'fa-solid fa-arrows-split-up-and-left' },
      { to: '/accounts/gst/hsn-summary', label: 'HSN / SAC Summary', icon: 'fa-solid fa-list-ol' },
      { to: '/accounts/gst/tax-ledger-mapping', label: 'Tax Ledger Mapping', icon: 'fa-solid fa-diagram-project' },
    ],
  },
  {
    id: 'masters',
    title: 'MASTERS',
    shortLabel: 'Masters',
    icon: 'fa-solid fa-database',
    items: [
      { to: '/accounts/masters/ledgers', label: 'Ledgers (CoA)', icon: 'fa-solid fa-address-book' },
      { to: '/accounts/masters/account-groups', label: 'Account Groups', icon: 'fa-solid fa-sitemap' },
      { to: '/accounts/masters/banks', label: 'Banks', icon: 'fa-solid fa-building-columns' },
      { to: '/accounts/masters/fixed-assets', label: 'Fixed Assets', icon: 'fa-solid fa-truck-ramp-box' },
      { to: '/accounts/masters/voucher-series', label: 'Voucher Series', icon: 'fa-solid fa-hashtag' },
      { to: '/accounts/settings/posting-rules', label: 'Posting Rules', icon: 'fa-solid fa-code-branch' },
    ],
  },
  {
    id: 'reports',
    title: 'REPORTS & AUDIT',
    shortLabel: 'Reports',
    icon: 'fa-solid fa-chart-line',
    items: [
      { to: '/accounts/reports/trial-balance', label: 'Trial Balance', icon: 'fa-solid fa-scale-balanced' },
      { to: '/accounts/reports/profit-loss', label: 'Profit & Loss', icon: 'fa-solid fa-file-invoice-dollar' },
      { to: '/accounts/reports/balance-sheet', label: 'Balance Sheet', icon: 'fa-solid fa-building' },
      { to: '/accounts/reports/cash-flow', label: 'Cash Flow', icon: 'fa-solid fa-money-bill-transfer' },
      { to: '/accounts/reports/day-book', label: 'Day Book', icon: 'fa-solid fa-calendar-check' },
      { to: '/accounts/reports/receivables-ageing', label: 'Receivables Ageing', icon: 'fa-solid fa-clock' },
      { to: '/accounts/reports/payables-ageing', label: 'Payables Ageing', icon: 'fa-solid fa-hand-holding-dollar' },
      { to: '/accounts/audit/audit-trail-pack', label: 'MCA Rule 3(1) Audit', badge: 'MCA', icon: 'fa-solid fa-fingerprint' },
    ],
  },
]

export interface AccountsSidebarNavProps {
  onNavigate?: () => void
  isMobile?: boolean
}

export const AccountsSidebarNav: React.FC<AccountsSidebarNavProps> = ({
  onNavigate,
  isMobile = false,
}) => (
  <DualRailModuleSidebar
    sections={ACCOUNTS_SECTIONS}
    tagline="Accounts & Ledger"
    homePath="/accounts/dashboard"
    storageKey="accounts-sidebar"
    defaultCategoryId="overview"
    isMobile={isMobile}
    onNavigate={onNavigate}
  />
)

export default AccountsSidebarNav
