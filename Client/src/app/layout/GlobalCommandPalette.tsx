import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { usePermissions } from '@core/auth/permissions-context'
import { visibleFactoryNav } from '@shared/utils/factoryNav'
import { visibleHospitalNav } from '@shared/utils/hospitalNav'
import { visibleReports, type ReportModule } from '@shared/utils/reportMenus'
import { useFeatures } from '@shared/hooks/useFeatures'
import type { ModuleType } from '@app/providers/module-context'

export interface CommandItem {
  id: string
  label: string
  path: string
  module: ModuleType
  section: string
  icon: string
  keywords?: string
}

const MODULE_META: Record<
  ModuleType,
  { label: string; iconBg: string; iconColor: string; pillCls: string }
> = {
  crm: {
    label: 'CRM',
    iconBg: 'bg-sky-50',
    iconColor: 'text-sky-700',
    pillCls: 'bg-sky-50 text-sky-700',
  },
  hrms: {
    label: 'HRMS',
    iconBg: 'bg-violet-50',
    iconColor: 'text-violet-700',
    pillCls: 'bg-violet-50 text-violet-700',
  },
  accounts: {
    label: 'Accounts',
    iconBg: 'bg-primary-50',
    iconColor: 'text-primary',
    pillCls: 'bg-primary-50 text-primary-700',
  },
  hospital: {
    label: 'Hospital',
    iconBg: 'bg-emerald-50',
    iconColor: 'text-emerald-700',
    pillCls: 'bg-emerald-50 text-emerald-700',
  },
  factory: {
    label: 'Factory',
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-700',
    pillCls: 'bg-amber-50 text-amber-700',
  },
}

const COMMAND_ITEMS: CommandItem[] = [
  // ── CRM ──
  { id: 'crm-dash', label: 'CRM Dashboard', path: '/dashboard', module: 'crm', section: 'Overview', icon: 'fa-chart-line', keywords: 'home sales overview' },
  { id: 'crm-leads', label: 'Leads', path: '/leads', module: 'crm', section: 'Sales', icon: 'fa-user-plus', keywords: 'enquiry prospect customers' },
  { id: 'crm-deals', label: 'Deals', path: '/deals', module: 'crm', section: 'Sales', icon: 'fa-handshake', keywords: 'pipeline bookings' },
  { id: 'crm-projects', label: 'Projects', path: '/projects', module: 'crm', section: 'Inventory', icon: 'fa-building', keywords: 'real estate properties' },
  { id: 'crm-inv', label: 'Inventory Dashboard', path: '/inventory/dashboard', module: 'crm', section: 'Inventory', icon: 'fa-boxes-stacked', keywords: 'units plots stock' },
  { id: 'crm-activities', label: 'Activities & Tasks', path: '/activities', module: 'crm', section: 'Work', icon: 'fa-list-check', keywords: 'followup reminders' },
  { id: 'crm-calls', label: 'Call Logs', path: '/calls', module: 'crm', section: 'Work', icon: 'fa-phone', keywords: 'callerdesk calling' },
  { id: 'crm-ads', label: 'Google Ads Dashboard', path: '/google-ads', module: 'crm', section: 'Marketing', icon: 'fa-bullhorn', keywords: 'campaigns meta ads' },
  { id: 'crm-integrations', label: 'Integrations', path: '/integrations', module: 'crm', section: 'Settings', icon: 'fa-plug', keywords: 'webhook whatsapp api' },
  { id: 'crm-wa-conv', label: 'WhatsApp Conversations', path: '/integrations/whatsapp/conversations', module: 'crm', section: 'WhatsApp', icon: 'fa-comments', keywords: 'whatsapp chat message inbox' },
  { id: 'crm-wa-templates', label: 'WhatsApp Templates', path: '/integrations/whatsapp/templates', module: 'crm', section: 'WhatsApp', icon: 'fa-file-lines', keywords: 'whatsapp template message' },
  { id: 'crm-wa-workflow', label: 'WhatsApp Workflow', path: '/integrations/whatsapp/workflow', module: 'crm', section: 'WhatsApp', icon: 'fa-diagram-project', keywords: 'whatsapp automation bot' },
  { id: 'crm-wa-demo', label: 'WhatsApp Demo Chat', path: '/integrations/whatsapp/demo-chat', module: 'crm', section: 'WhatsApp', icon: 'fa-vial', keywords: 'whatsapp test sandbox' },

  // ── HRMS ──
  { id: 'hrms-dash', label: 'HRMS Dashboard', path: '/hrms', module: 'hrms', section: 'Overview', icon: 'fa-user-tie', keywords: 'hr home workforce' },
  { id: 'hrms-emp', label: 'Employees', path: '/hrms/employees', module: 'hrms', section: 'People', icon: 'fa-users', keywords: 'staff directory team' },
  { id: 'hrms-att', label: 'Attendance', path: '/hrms/attendance', module: 'hrms', section: 'Time', icon: 'fa-clock', keywords: 'biometric checkin punch' },
  { id: 'hrms-att-today', label: "Today's Attendance", path: '/hrms/attendance/today', module: 'hrms', section: 'Time', icon: 'fa-calendar-day', keywords: 'present absent late' },
  { id: 'hrms-leaves', label: 'Leaves', path: '/hrms/leaves', module: 'hrms', section: 'Time', icon: 'fa-umbrella-beach', keywords: 'holiday approvals' },
  { id: 'hrms-payroll', label: 'Payroll Dashboard', path: '/hrms/payroll', module: 'hrms', section: 'Payroll', icon: 'fa-money-check-dollar', keywords: 'salary ctc' },
  { id: 'hrms-payroll-run', label: 'Monthly Payroll Run', path: '/hrms/payroll/monthly-run', module: 'hrms', section: 'Payroll', icon: 'fa-play', keywords: 'process calculate lock' },
  { id: 'hrms-salary-setup', label: 'Salary Setup', path: '/hrms/payroll/masters/salary-setup', module: 'hrms', section: 'Payroll', icon: 'fa-sliders', keywords: 'components structures pf esi' },
  { id: 'hrms-payslips', label: 'Payslips', path: '/hrms/payroll/payslips', module: 'hrms', section: 'Payroll', icon: 'fa-file-pdf', keywords: 'salary slip' },
  { id: 'hrms-form16', label: 'Form 16', path: '/hrms/payroll/form-16', module: 'hrms', section: 'Payroll', icon: 'fa-file-invoice', keywords: 'tds tax certificate form 130' },
  { id: 'hrms-onboard', label: 'Onboarding', path: '/hrms/onboarding', module: 'hrms', section: 'Lifecycle', icon: 'fa-door-open', keywords: 'joining checklist' },
  { id: 'hrms-offboard', label: 'Offboarding', path: '/hrms/offboarding', module: 'hrms', section: 'Lifecycle', icon: 'fa-door-closed', keywords: 'exit fnf resignation' },
  { id: 'hrms-recruit', label: 'Recruitment', path: '/hrms/recruitment', module: 'hrms', section: 'Lifecycle', icon: 'fa-briefcase', keywords: 'hiring jobs candidates' },
  { id: 'hrms-docs', label: 'HR Documents', path: '/hrms/documents', module: 'hrms', section: 'Docs', icon: 'fa-folder-open', keywords: 'files policies letters' },
  { id: 'hrms-dept', label: 'Departments', path: '/hrms/department', module: 'hrms', section: 'Org', icon: 'fa-sitemap', keywords: 'teams structure' },
  { id: 'hrms-portal', label: 'Portal Setup', path: '/hrms/portal', module: 'hrms', section: 'Settings', icon: 'fa-gear', keywords: 'self service config' },

  // ── Accounts ──
  { id: 'acc-dash', label: 'Accounts Dashboard', path: '/accounts/dashboard', module: 'accounts', section: 'Overview', icon: 'fa-wallet', keywords: 'ledger balance finance' },
  { id: 'acc-crm-demands', label: 'CRM Demands & Bookings', path: '/accounts/crm/demand-letters', module: 'accounts', section: 'CRM Link', icon: 'fa-file-signature', keywords: 'milestone gst quotation 194ia' },
  { id: 'acc-crm-rera', label: 'RERA 70/30 Escrow Monitor', path: '/accounts/crm/rera-escrow', module: 'accounts', section: 'CRM Link', icon: 'fa-vault', keywords: 'escrow bank split 26qb' },
  { id: 'acc-crm-brk', label: 'Brokerage (TDS 194H)', path: '/accounts/crm/brokerage-commissions', module: 'accounts', section: 'CRM Link', icon: 'fa-handshake', keywords: 'commission channel partner' },
  { id: 'acc-crm-cancel', label: 'Unit Cancellations & Refunds', path: '/accounts/crm/cancellations-refunds', module: 'accounts', section: 'CRM Link', icon: 'fa-ban', keywords: 'forfeiture release refund' },
  { id: 'acc-crm-ads', label: 'Marketing & Ad Spend', path: '/accounts/crm/marketing-spend', module: 'accounts', section: 'CRM Link', icon: 'fa-bullhorn', keywords: 'google meta 99acres roi' },
  { id: 'acc-hrms-pay', label: 'Payroll Posting Queue', path: '/accounts/hrms/payroll-posting', module: 'accounts', section: 'HRMS Link', icon: 'fa-file-invoice-dollar', keywords: 'salary journal voucher accrual' },
  { id: 'acc-hrms-stat', label: 'Statutory Dues (PF/ESI/TDS)', path: '/accounts/hrms/statutory-dues', module: 'accounts', section: 'HRMS Link', icon: 'fa-landmark', keywords: 'epf pt 192 challan trrn' },
  { id: 'acc-hrms-loan', label: 'Staff Loans & Advances', path: '/accounts/hrms/employee-advances', module: 'accounts', section: 'HRMS Link', icon: 'fa-hand-holding-dollar', keywords: 'emi employee advance' },
  { id: 'acc-hrms-reimb', label: 'Reimbursements & Claims', path: '/accounts/hrms/reimbursements', module: 'accounts', section: 'HRMS Link', icon: 'fa-receipt', keywords: 'expense adjustments bonus' },
  { id: 'acc-hms-rev', label: 'Hospital Daily Revenue Sync', path: '/accounts/hospital/revenue-posting', module: 'accounts', section: 'Hospital Link', icon: 'fa-file-invoice', keywords: 'hms gst exempt opd ipd room' },
  { id: 'acc-hms-cash', label: 'Shift Cash & Counter Close', path: '/accounts/hospital/cash-counter', module: 'accounts', section: 'Hospital Link', icon: 'fa-cash-register', keywords: 'deposit contra upi card' },
  { id: 'acc-hms-tpa', label: 'TPA & Insurance Claims', path: '/accounts/hospital/tpa-claims', module: 'accounts', section: 'Hospital Link', icon: 'fa-shield-heart', keywords: 'cashless disallowance settlement' },
  { id: 'acc-hms-doc', label: 'Doctor Payouts (194J)', path: '/accounts/hospital/doctor-payouts', module: 'accounts', section: 'Hospital Link', icon: 'fa-user-doctor', keywords: 'consultant tds fee' },
  { id: 'acc-hms-pharm', label: 'Pharmacy Payables & Expiry', path: '/accounts/hospital/pharmacy-payables', module: 'accounts', section: 'Hospital Link', icon: 'fa-pills', keywords: 'supplier grn writeoff' },
  { id: 'acc-v-pay', label: 'Payment Vouchers (F5)', path: '/accounts/vouchers/payment', module: 'accounts', section: 'Vouchers', icon: 'fa-arrow-up-right-from-square', keywords: 'pv f5 payout' },
  { id: 'acc-v-rec', label: 'Receipt Vouchers (F6)', path: '/accounts/vouchers/receipt', module: 'accounts', section: 'Vouchers', icon: 'fa-arrow-down-left-and-up-right-to-center', keywords: 'rv f6 collection' },
  { id: 'acc-v-con', label: 'Contra Vouchers (F4)', path: '/accounts/vouchers/contra', module: 'accounts', section: 'Vouchers', icon: 'fa-right-left', keywords: 'cv f4 bank cash transfer' },
  { id: 'acc-v-jrn', label: 'Journal Vouchers (F7)', path: '/accounts/vouchers/journal', module: 'accounts', section: 'Vouchers', icon: 'fa-book-journal-whills', keywords: 'jv f7 entry' },
  { id: 'acc-s-inv', label: 'Sales Invoice (F8)', path: '/accounts/sales/sales-invoice', module: 'accounts', section: 'Sales', icon: 'fa-file-invoice-dollar', keywords: 'si f8 billing' },
  { id: 'acc-p-inv', label: 'Purchase Invoice (F9)', path: '/accounts/purchase/purchase-invoice', module: 'accounts', section: 'Purchase', icon: 'fa-file-invoice', keywords: 'pi f9 vendor bill' },
  { id: 'acc-m-led', label: 'Ledgers (Chart of Accounts)', path: '/accounts/masters/ledgers', module: 'accounts', section: 'Masters', icon: 'fa-address-book', keywords: 'coa seed accounts' },
  { id: 'acc-m-bank', label: 'Bank Ledgers', path: '/accounts/masters/banks', module: 'accounts', section: 'Masters', icon: 'fa-building-columns', keywords: 'hdfc icici rera' },
]

export interface GlobalCommandPaletteProps {
  open: boolean
  onClose: () => void
  onSelect: (path: string, module: ModuleType) => Promise<void> | void
  allowedModules: Record<ModuleType, boolean>
}

export default function GlobalCommandPalette({
  open,
  onClose,
  onSelect,
  allowedModules,
}: GlobalCommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const activeItemRef = useRef<HTMLButtonElement | null>(null)

  const { user, hasPermission } = usePermissions()
  const { hasFeature } = useFeatures()

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    // Hospital screens come from the sidebar's own list, already narrowed to
    // what this login can open.
    const hospitalItems: CommandItem[] = visibleHospitalNav(hasPermission).flatMap((section) =>
      section.items.map((item) => ({
        id: item.to,
        label: item.label,
        path: item.to,
        module: 'hospital' as const,
        section: section.shortLabel,
        icon: item.icon.replace('fa-solid ', ''),
        keywords: item.keywords,
      }))
    )
    const factoryItems: CommandItem[] = visibleFactoryNav(hasPermission).flatMap((section) =>
      section.items.map((item) => ({
        id: item.to,
        label: item.label,
        path: item.to,
        module: 'factory' as const,
        section: section.shortLabel,
        icon: item.icon.replace('fa-solid ', ''),
        keywords: item.keywords,
      }))
    )
    // The reports of the hospital and the factory are in their own lists above.
    const reportItems: CommandItem[] = (['crm', 'hrms', 'accounts'] satisfies ReportModule[]).flatMap((module) =>
      visibleReports(module, { user, hasPermission, hasFeature }).map((item) => ({
        id: item.to,
        label: item.label,
        path: item.to,
        module,
        section: 'Reports',
        icon: item.icon.replace('fa-solid ', ''),
        keywords: item.keywords,
      }))
    )
    const sharedItems: CommandItem[] = [
      {
        id: 'shared-whatsapp',
        label: 'WhatsApp',
        path: '/whatsapp',
        module: allowedModules.hospital && !allowedModules.crm ? 'hospital' : allowedModules.hrms && !allowedModules.crm ? 'hrms' : allowedModules.accounts && !allowedModules.crm ? 'accounts' : 'crm',
        section: 'Messaging',
        icon: 'fa-comments',
        keywords: 'whatsapp chat message inbox send',
      },
    ]
    const accessible = [
      ...sharedItems,
      ...[...COMMAND_ITEMS, ...reportItems, ...hospitalItems, ...factoryItems].filter((item) => allowedModules[item.module]),
    ]
    if (!q) return accessible.slice(0, 24)

    return accessible.filter((item) => {
      const hay = `${item.label} ${item.section} ${item.module} ${item.path} ${item.keywords ?? ''}`.toLowerCase()
      return q.split(/\s+/).every((part) => hay.includes(part))
    })
  }, [query, allowedModules, user, hasPermission, hasFeature])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      )
      return
    }
    if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault()
      const target = filtered[activeIndex]
      onClose()
      void onSelect(target.path, target.module)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[120] flex items-start justify-center px-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search menu"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            onKeyDown={handleKeyDown}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-2xl"
          >
            {/* Search input */}
            <div className="flex items-center gap-3 border-b border-neutral-100 px-4 py-3">
              <i className="fa-solid fa-magnifying-glass text-sm text-neutral-400" aria-hidden />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages across CRM, HRMS, Accounts, Hospital & Factory..."
                className="flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
              />
              <kbd className="hidden rounded-md border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-500 sm:inline">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-[380px] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="py-10 text-center">
                  <i className="fa-solid fa-magnifying-glass mb-2 text-xl text-neutral-300" />
                  <p className="text-sm font-medium text-neutral-600">No pages match &ldquo;{query}&rdquo;</p>
                  <p className="mt-0.5 text-xs text-neutral-400">
                    Try &ldquo;TDS&rdquo;, &ldquo;RERA&rdquo;, &ldquo;Payroll&rdquo;, &ldquo;Patients&rdquo;, or &ldquo;Leads&rdquo;
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  {filtered.map((item, idx) => {
                    const meta = MODULE_META[item.module]
                    const isSelected = idx === activeIndex
                    return (
                      <button
                        key={item.id}
                        ref={isSelected ? activeItemRef : undefined}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          onClose()
                          void onSelect(item.path, item.module)
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                          isSelected ? 'bg-primary-50/80' : 'hover:bg-neutral-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.iconBg} ${meta.iconColor}`}
                          >
                            <i className={`fa-solid ${item.icon} text-xs`} aria-hidden />
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-neutral-900">
                              {item.label}
                            </div>
                            <div className="truncate text-[11px] text-neutral-400">
                              {item.section} &middot; <span className="font-mono">{item.path}</span>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${meta.pillCls}`}
                        >
                          {meta.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Footer hints */}
            <div className="flex items-center justify-between border-t border-neutral-100 bg-neutral-50/70 px-4 py-2 text-[11px] text-neutral-500">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="rounded border border-neutral-200 bg-white px-1 py-0.5 font-mono text-[10px]">↑</kbd>{' '}
                  <kbd className="rounded border border-neutral-200 bg-white px-1 py-0.5 font-mono text-[10px]">↓</kbd> Navigate
                </span>
                <span>
                  <kbd className="rounded border border-neutral-200 bg-white px-1 py-0.5 font-mono text-[10px]">↵</kbd> Open
                </span>
              </div>
              <span>{filtered.length} result{filtered.length === 1 ? '' : 's'}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
