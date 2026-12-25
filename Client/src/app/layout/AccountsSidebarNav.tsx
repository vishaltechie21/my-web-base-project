import React, { useState, useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

interface MenuItem {
  to: string;
  label: string;
  shortcut?: string;
  badge?: string;
  icon?: string;
}

interface MenuSection {
  id: string;
  title: string;
  icon: string;
  items: MenuItem[];
}

const ACCOUNTS_SECTIONS: MenuSection[] = [
  {
    id: 'crm_link',
    title: 'CRM (REAL ESTATE)',
    icon: 'fa-solid fa-building',
    items: [
      { to: '/accounts/crm/demand-letters', label: 'Demands & Bookings', badge: 'Live', icon: 'fa-solid fa-file-signature' },
      { to: '/accounts/crm/rera-escrow', label: 'RERA 70/30 Escrow', icon: 'fa-solid fa-vault' },
      { to: '/accounts/crm/brokerage-commissions', label: 'Brokerage (TDS 194H)', icon: 'fa-solid fa-handshake' },
      { to: '/accounts/crm/cancellations-refunds', label: 'Cancellations & Refunds', icon: 'fa-solid fa-ban' },
      { to: '/accounts/crm/marketing-spend', label: 'Marketing & Ad Spend', icon: 'fa-solid fa-bullhorn' }
    ]
  },
  {
    id: 'hrms_link',
    title: 'HRMS & PAYROLL',
    icon: 'fa-solid fa-users-gear',
    items: [
      { to: '/accounts/hrms/payroll-posting', label: 'Payroll Posting Queue', badge: 'Live', icon: 'fa-solid fa-file-invoice-dollar' },
      { to: '/accounts/hrms/statutory-dues', label: 'Statutory Dues (PF/ESI/TDS)', icon: 'fa-solid fa-landmark' },
      { to: '/accounts/hrms/employee-advances', label: 'Staff Loans & Advances', icon: 'fa-solid fa-hand-holding-dollar' },
      { to: '/accounts/hrms/reimbursements', label: 'Reimbursements & Claims', icon: 'fa-solid fa-receipt' }
    ]
  },
  {
    id: 'hospital_link',
    title: 'HOSPITAL (HMS)',
    icon: 'fa-solid fa-hospital',
    items: [
      { to: '/accounts/hospital/revenue-posting', label: 'Daily Revenue Sync', badge: 'Live', icon: 'fa-solid fa-file-invoice' },
      { to: '/accounts/hospital/cash-counter', label: 'Shift Cash & Counter Close', icon: 'fa-solid fa-cash-register' },
      { to: '/accounts/hospital/tpa-claims', label: 'TPA & Insurance Claims', icon: 'fa-solid fa-shield-heart' },
      { to: '/accounts/hospital/doctor-payouts', label: 'Doctor Payouts (194J)', icon: 'fa-solid fa-user-doctor' },
      { to: '/accounts/hospital/pharmacy-payables', label: 'Pharmacy Payables & Expiry', icon: 'fa-solid fa-pills' }
    ]
  },
  {
    id: 'accounting_vouchers',
    title: 'ACCOUNTING VOUCHERS',
    icon: 'fa-solid fa-receipt',
    items: [
      { to: '/accounts/vouchers/payment', label: 'Payment', shortcut: 'F5', icon: 'fa-solid fa-arrow-up-right-from-square' },
      { to: '/accounts/vouchers/receipt', label: 'Receipt', shortcut: 'F6', icon: 'fa-solid fa-arrow-down-left-and-up-right-to-center' },
      { to: '/accounts/vouchers/contra', label: 'Contra', shortcut: 'F4', icon: 'fa-solid fa-right-left' },
      { to: '/accounts/vouchers/journal', label: 'Journal', shortcut: 'F7', icon: 'fa-solid fa-book-journal-whills' },
      { to: '/accounts/vouchers/cheque-return', label: 'Cheque Return', icon: 'fa-solid fa-money-check' },
      { to: '/accounts/vouchers/reversing-journal', label: 'Reversing Journal', shortcut: 'F10', icon: 'fa-solid fa-rotate-left' },
      { to: '/accounts/vouchers/memorandum', label: 'Memorandum', icon: 'fa-solid fa-note-sticky' }
    ]
  },
  {
    id: 'sales',
    title: 'SALES',
    icon: 'fa-solid fa-bag-shopping',
    items: [
      { to: '/accounts/sales/sales-invoice', label: 'Sales Invoice', shortcut: 'F8', icon: 'fa-solid fa-file-invoice-dollar' },
      { to: '/accounts/sales/credit-note', label: 'Credit Note', icon: 'fa-solid fa-file-circle-minus' },
      { to: '/accounts/sales/sales-debit-note', label: 'Sales Debit Note', icon: 'fa-solid fa-file-circle-plus' }
    ]
  },
  {
    id: 'automation',
    title: 'AUTOMATION & BILL TOOLS',
    icon: 'fa-solid fa-wand-magic-sparkles',
    items: [
      { to: '/accounts/automation/capture-inbox', label: 'Capture Inbox', badge: 'AI', icon: 'fa-solid fa-inbox' },
      { to: '/accounts/automation/recurring-vouchers', label: 'Recurring Vouchers', icon: 'fa-solid fa-arrows-rotate' },
      { to: '/accounts/automation/bill-settlement', label: 'Bill Settlement & Adjustment', icon: 'fa-solid fa-scale-balanced' }
    ]
  },
  {
    id: 'purchase',
    title: 'PURCHASE',
    icon: 'fa-solid fa-cart-shopping',
    items: [
      { to: '/accounts/purchase/purchase-invoice', label: 'Purchase Invoice', shortcut: 'F9', icon: 'fa-solid fa-file-invoice' },
      { to: '/accounts/purchase/debit-note', label: 'Debit Note', icon: 'fa-solid fa-file-circle-exclamation' }
    ]
  },
  {
    id: 'banking',
    title: 'BANKING & PAYMENTS',
    icon: 'fa-solid fa-building-columns',
    items: [
      { to: '/accounts/banking/bank-statements', label: 'Bank Statements', icon: 'fa-solid fa-file-lines' },
      { to: '/accounts/banking/statement-rules', label: 'Statement Rules', icon: 'fa-solid fa-sliders' },
      { to: '/accounts/banking/statement-import-profiles', label: 'Statement Import Profiles', icon: 'fa-solid fa-file-arrow-up' },
      { to: '/accounts/banking/bank-connectors', label: 'Bank Connectors', icon: 'fa-solid fa-network-wired' },
      { to: '/accounts/banking/cheques-pdc', label: 'Cheques & PDC', icon: 'fa-solid fa-money-check-dollar' },
      { to: '/accounts/banking/payment-batches', label: 'Payment Batches', icon: 'fa-solid fa-layer-group' },
      { to: '/accounts/banking/petty-cash', label: 'Imprest / Petty Cash', icon: 'fa-solid fa-coins' },
      { to: '/accounts/banking/credit-control', label: 'Credit Control', icon: 'fa-solid fa-shield-halved' },
      { to: '/accounts/banking/treasury-dashboard', label: 'Treasury Dashboard', icon: 'fa-solid fa-vault' },
      { to: '/accounts/banking/loans', label: 'Loans & Borrowings', icon: 'fa-solid fa-landmark' },
      { to: '/accounts/banking/investments', label: 'Investments', icon: 'fa-solid fa-chart-line' },
      { to: '/accounts/banking/working-capital', label: 'Working Capital', icon: 'fa-solid fa-briefcase' }
    ]
  },
  {
    id: 'gst_compliance',
    title: 'GST & COMPLIANCE',
    icon: 'fa-solid fa-scale-unbalanced',
    items: [
      { to: '/accounts/gst/rcm', label: 'Reverse Charge (RCM)', icon: 'fa-solid fa-arrows-split-up-and-left' },
      { to: '/accounts/gst/hsn-summary', label: 'HSN / SAC Summary', icon: 'fa-solid fa-list-ol' },
      { to: '/accounts/gst/export-register', label: 'Export Register', icon: 'fa-solid fa-plane-departure' },
      { to: '/accounts/gst/import-register', label: 'Import Register (Bill of Entry)', icon: 'fa-solid fa-ship' },
      { to: '/accounts/gst/registrations', label: 'GST Registrations', icon: 'fa-solid fa-address-card' },
      { to: '/accounts/gst/rate-slabs', label: 'GST Rate Slabs', icon: 'fa-solid fa-percent' },
      { to: '/accounts/gst/tax-ledger-mapping', label: 'Tax Ledger Mapping', icon: 'fa-solid fa-diagram-project' },
      { to: '/accounts/gst/hsn-rates', label: 'HSN Rates & Items', icon: 'fa-solid fa-tags' }
    ]
  },
  {
    id: 'budgets',
    title: 'BUDGETS & COST CONTROL',
    icon: 'fa-solid fa-chart-pie',
    items: [
      { to: '/accounts/budgets/list', label: 'Budgets', icon: 'fa-solid fa-wallet' },
      { to: '/accounts/budgets/control-rules', label: 'Budget Control Rules', icon: 'fa-solid fa-lock' },
      { to: '/accounts/budgets/allocation-drivers', label: 'Allocation Drivers', icon: 'fa-solid fa-code-branch' },
      { to: '/accounts/budgets/budget-vs-actual', label: 'Budget vs Actual', icon: 'fa-solid fa-chart-column' },
      { to: '/accounts/budgets/variance-analysis', label: 'Variance Analysis', icon: 'fa-solid fa-arrow-trend-up' }
    ]
  },
  {
    id: 'period_close',
    title: 'PERIOD CLOSE',
    icon: 'fa-solid fa-calendar-check',
    items: [
      { to: '/accounts/period-close/financial-years', label: 'Financial Years & Year-End', icon: 'fa-solid fa-calendar-days' },
      { to: '/accounts/period-close/month-end', label: 'Period Close (Month-End)', icon: 'fa-solid fa-calendar-xmark' },
      { to: '/accounts/period-close/books-health', label: 'Books Health', icon: 'fa-solid fa-heart-pulse' },
      { to: '/accounts/period-close/accruals', label: 'Accrual & Deferral Schedules', icon: 'fa-solid fa-clock-rotate-left' }
    ]
  },
  {
    id: 'statutory_audit',
    title: 'STATUTORY & TAX AUDIT',
    icon: 'fa-solid fa-magnifying-glass-chart',
    items: [
      { to: '/accounts/audit/form-3cd', label: 'Form 3CD Data Pack (Tax Audit)', icon: 'fa-solid fa-file-contract' },
      { to: '/accounts/audit/caro-2020', label: 'CARO 2020 Data Pack', icon: 'fa-solid fa-stamp' },
      { to: '/accounts/audit/related-party', label: 'Related-Party Transactions (AS 18)', icon: 'fa-solid fa-people-arrows' },
      { to: '/accounts/audit/ledger-scrutiny', label: 'Ledger Scrutiny', icon: 'fa-solid fa-microscope' },
      { to: '/accounts/audit/mca-xbrl', label: 'MCA XBRL Export', icon: 'fa-solid fa-file-code' },
      { to: '/accounts/audit/audit-trail-pack', label: 'Audit-Trail Pack (Rule 3(1))', badge: 'MCA', icon: 'fa-solid fa-fingerprint' },
      { to: '/accounts/audit/msme-payables', label: 'MSME Payables (s.15 Overdue)', icon: 'fa-solid fa-clock' }
    ]
  },
  {
    id: 'audit_controls',
    title: 'AUDIT & CONTROLS',
    icon: 'fa-solid fa-user-shield',
    items: [
      { to: '/accounts/controls/risk-exceptions', label: 'Risk Exceptions (Case Log)', icon: 'fa-solid fa-triangle-exclamation' },
      { to: '/accounts/controls/reconciliation-center', label: 'Reconciliation Center', icon: 'fa-solid fa-handshake' },
      { to: '/accounts/controls/control-center', label: 'Control Center', icon: 'fa-solid fa-sliders' },
      { to: '/accounts/controls/audit-trail', label: 'Audit Trail & Edit Log', icon: 'fa-solid fa-clock-rotate-left' },
      { to: '/accounts/controls/approval-history', label: 'Approval History', icon: 'fa-solid fa-signature' }
    ]
  },
  {
    id: 'approvals',
    title: 'APPROVALS',
    icon: 'fa-solid fa-circle-check',
    items: [
      { to: '/accounts/approvals/my', label: 'My Approvals', icon: 'fa-solid fa-user-check' },
      { to: '/accounts/approvals/pending', label: 'Pending Approvals', badge: '3', icon: 'fa-solid fa-hourglass-half' }
    ]
  },
  {
    id: 'masters',
    title: 'MASTERS',
    icon: 'fa-solid fa-database',
    items: [
      { to: '/accounts/masters/account-groups', label: 'Account Groups', icon: 'fa-solid fa-sitemap' },
      { to: '/accounts/masters/ledgers', label: 'Ledgers', icon: 'fa-solid fa-address-book' },
      { to: '/accounts/masters/banks', label: 'Banks', icon: 'fa-solid fa-building-columns' },
      { to: '/accounts/masters/payment-terms', label: 'Payment Terms', icon: 'fa-solid fa-calendar-day' },
      { to: '/accounts/masters/narration-templates', label: 'Narration Templates', icon: 'fa-solid fa-quote-left' },
      { to: '/accounts/masters/voucher-series', label: 'Voucher Types & Series', icon: 'fa-solid fa-hashtag' },
      { to: '/accounts/masters/fixed-assets', label: 'Fixed Assets', icon: 'fa-solid fa-truck-ramp-box' }
    ]
  },
  {
    id: 'reports',
    title: 'REPORTS',
    icon: 'fa-solid fa-chart-line',
    items: [
      { to: '/accounts/reports/trial-balance', label: 'Trial Balance', icon: 'fa-solid fa-scale-balanced' },
      { to: '/accounts/reports/profit-loss', label: 'Profit & Loss', icon: 'fa-solid fa-file-invoice-dollar' },
      { to: '/accounts/reports/balance-sheet', label: 'Balance Sheet', icon: 'fa-solid fa-building' },
      { to: '/accounts/reports/cash-flow', label: 'Cash Flow Statement', icon: 'fa-solid fa-money-bill-transfer' },
      { to: '/accounts/reports/day-book', label: 'Day Book', icon: 'fa-solid fa-calendar-check' },
      { to: '/accounts/reports/ledger', label: 'Ledger Statement', icon: 'fa-solid fa-book' },
      { to: '/accounts/reports/receivables-ageing', label: 'Customer Receivables Ageing', icon: 'fa-solid fa-clock' },
      { to: '/accounts/reports/payables-ageing', label: 'Supplier Payables Ageing', icon: 'fa-solid fa-hand-holding-dollar' }
    ]
  },
  {
    id: 'settings',
    title: 'SETTINGS & COMMON',
    icon: 'fa-solid fa-gear',
    items: [
      { to: '/accounts/settings/tally-import', label: 'Import from Tally Prime', icon: 'fa-solid fa-file-import' },
      { to: '/accounts/settings/posting-rules', label: 'Posting Rules', icon: 'fa-solid fa-code-branch' },
      { to: '/accounts/settings/currencies', label: 'Currencies & Rates', icon: 'fa-solid fa-coins' },
      { to: '/accounts/settings/uom', label: 'Units of Measure', icon: 'fa-solid fa-weight-hanging' }
    ]
  }
];

export interface AccountsSidebarNavProps {
  onNavigate?: () => void;
  isMobile?: boolean;
}

export const AccountsSidebarNav: React.FC<AccountsSidebarNavProps> = ({
  onNavigate,
  isMobile = false
}) => {
  const location = useLocation();
  const [filterText, setFilterText] = useState('');
  
  // Default first 3 open
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    crm_link: true,
    hrms_link: true,
    hospital_link: true,
    accounting_vouchers: true,
    sales: true,
    purchase: true,
    banking: false,
    masters: true,
    reports: true
  });

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const collapseAll = () => {
    setOpenSections({});
  };

  const expandAll = () => {
    const all: Record<string, boolean> = {};
    ACCOUNTS_SECTIONS.forEach((s) => {
      all[s.id] = true;
    });
    setOpenSections(all);
  };

  // Filter sections by search text
  const filteredSections = useMemo(() => {
    if (!filterText.trim()) return ACCOUNTS_SECTIONS;
    const q = filterText.toLowerCase().trim();

    return ACCOUNTS_SECTIONS.map((sec) => {
      const matchingItems = sec.items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.shortcut && item.shortcut.toLowerCase().includes(q))
      );
      if (matchingItems.length > 0 || sec.title.toLowerCase().includes(q)) {
        return {
          ...sec,
          items: matchingItems.length > 0 ? matchingItems : sec.items
        };
      }
      return null;
    }).filter(Boolean) as MenuSection[];
  }, [filterText]);

  return (
    <aside
      className={`flex flex-col h-full bg-white border-r border-neutral-200/80 select-none ${
        isMobile ? 'w-full' : 'w-72'
      }`}
    >
      {/* Workspace Header Badge */}
      <div className="shrink-0 border-b border-neutral-200/80 px-4 py-3 bg-gradient-to-r from-neutral-50 via-white to-neutral-50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <i className="fa-solid fa-wallet text-xs" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Workspace
              </div>
              <div className="text-xs font-bold text-neutral-900">Accounts & Ledger</div>
            </div>
          </div>
          <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-600">
            FY 2026-27
          </span>
        </div>

        {/* Quick Menu Filter Input */}
        <div className="relative mt-2.5">
          <i className="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter menu... (Press /)"
            className="w-full rounded-md border border-neutral-200 bg-white py-1 pl-7 pr-2 text-xs text-neutral-800 placeholder-neutral-400 focus:border-primary focus:outline-none"
          />
          {filterText && (
            <button
              onClick={() => setFilterText('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 hover:text-neutral-600"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          )}
        </div>

        {/* Collapse / Expand toggle button */}
        <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500">
          <button
            onClick={() => {
              const anyOpen = Object.values(openSections).some(Boolean);
              if (anyOpen) collapseAll();
              else expandAll();
            }}
            className="hover:text-primary transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-angles-up text-[9px] mr-1" />
            <span>Collapse / Expand all</span>
          </button>
        </div>
      </div>

      {/* Accordion Menu List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1 custom-scrollbar">
        {filteredSections.map((section) => {
          const isOpen = filterText.trim() ? true : !!openSections[section.id];
          return (
            <div key={section.id} className="rounded-lg overflow-hidden">
              {/* Section Header Button */}
              <button
                type="button"
                onClick={() => toggleSection(section.id)}
                className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-bold transition-colors cursor-pointer rounded-md ${
                  isOpen
                    ? 'text-neutral-900 bg-neutral-100/70'
                    : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <i className={`${section.icon} text-[11px] text-neutral-400 w-4 text-center`} />
                  <span className="truncate text-[11px] tracking-wider uppercase">
                    {section.title}
                  </span>
                </div>
                <i
                  className={`fa-solid fa-chevron-down text-[9px] text-neutral-400 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Sub-menu items */}
              {isOpen && (
                <div className="ml-3 border-l border-neutral-200/70 pl-2 py-1 space-y-0.5">
                  {section.items.map((item) => {
                    const isActive = location.pathname === item.to;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={onNavigate}
                        className={`flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-primary/10 text-primary font-bold'
                            : 'text-neutral-600 hover:bg-neutral-100/60 hover:text-neutral-900'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          {item.icon && (
                            <i
                              className={`${item.icon} text-[10px] ${
                                isActive ? 'text-primary' : 'text-neutral-400'
                              } w-3 text-center`}
                            />
                          )}
                          <span className="truncate">{item.label}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.badge && (
                            <span className="rounded bg-primary/10 px-1 py-0.2 text-[9px] font-bold text-primary">
                              {item.badge}
                            </span>
                          )}
                          {item.shortcut && (
                            <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[9px] font-mono text-neutral-500">
                              {item.shortcut}
                            </span>
                          )}
                        </div>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

export default AccountsSidebarNav;
