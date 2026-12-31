# Unified Accounts Module Plan — Integrating CRM, HRMS & Hospital (HMS)

> **Goal:** Turn Vishray's Accounts module (`Client/src/modules/accounts/` + `migrations_old/095_accounts_module_core_schema.sql`) into the **single source of financial truth** connected to **CRM (Real Estate)**, **HRMS (Payroll & Workforce)**, and **Hospital Management (HMS)** — backed by verified Indian accounting, GST, TDS (incl. Budget 2025 updates), and RERA rules.

---

## 1. Current Codebase Audit (Verified)

| Module | What Already Exists | Exact Integration Gap |
| --- | --- | --- |
| **Accounts** (`migrations_old/095_accounts_module_core_schema.sql`) | 7 lean Postgres tables: `acc_ledgers`, `acc_vouchers`, `acc_voucher_lines`, `acc_bill_allocations`, `acc_bank_transactions`, `acc_configurations`, `acc_audit_logs` (MCA Rule 3(1)). Tally-style sidebar in [AccountsSidebarNav.tsx](file:///d:/coding%20projects/my-web-base-project/Client/src/app/layout/AccountsSidebarNav.tsx) & routes in [accounts.routes.tsx](file:///d:/coding%20projects/my-web-base-project/Client/src/app/routes/accounts.routes.tsx). | **No `/api/accounts` backend exists yet.** `AccountsDashboard.tsx` and `VoucherListPage.tsx` use mock arrays, and ~10 sidebar sections reuse the same generic `VoucherListPage`. **No dedicated pages** link to CRM, HRMS, or Hospital. |
| **CRM (Real Estate)** (`leads`, `quotations`, `projects`, `deals`, `unit-release-requests`, `google-ads`, `facebookLeadAds`) | Lead `deal_value`, `quotations` + `quotation_items`, projects/units inventory, ad integrations. | No booking-to-ledger posting, no milestone/demand-letter ledger sync, no RERA 70/30 escrow split, no brokerage/194H tracking, no ad-spend expense sync. |
| **HRMS & Payroll** (`091`, `092`, `migrations_old/096_consolidate_payroll_schema.sql`) | `payroll_settings`, `salary_components`, `salary_structures`, `employee_salary_assignments`, `payroll_runs` (`total_gross`, `total_deductions`, `total_contributions`, `total_net`), `payroll_run_employees`, `payroll_adjustments`, `employee_loans` (+ repayments JSONB), `payroll_audit_log`. | Approved/locked `payroll_runs` do **not** generate double-entry salary journals, statutory payable ledgers (PF/ESI/PT/TDS), loan recovery credits, reimbursement vouchers, or F&F settlement entries. |
| **Hospital (HMS)** (`097`, `098`, [HOSPITAL_MODULE.md](file:///d:/coding%20projects/my-web-base-project/docs/HOSPITAL_MODULE.md)) | `hms_departments`, `hms_doctors` (extends `users`), `hms_patients` (separate from `users`), `hms_invoices` + `hms_invoice_items` (with `encounter_type`, `gst_rate`, `tax_amount`), `hms_payments` (`payment_method`, `is_refund`), `hms_inventory_batches` + `hms_stock_movements` (append-only FEFO ledger). | `hms_invoices` & `hms_payments` stay isolated inside HMS — they do **not** post to `acc_vouchers`/`acc_ledgers`. No TPA/insurance claim receivable split, no visiting-doctor TDS 194J payout flow, no pharmacy purchase-bill AP flow, no room-rent GST > ₹5,000/day rule. |

---

## 2. Verified Indian Statutory & Billing Rules (Web-Verified, incl. Budget 2025)

### A. Hospital Management (HMS) Billing & Tax
- **Exempt Healthcare Services** *(Notification No. 12/2017-CT (Rate), Sl. No. 74)*: OPD consultations, diagnostics/lab, surgeries, IPD treatment, **ICU/CCU/ICCU/NICU** (any rent), and medicines/consumables bundled in IPD care are **GST-exempt**.
- **Taxable Room Rent**: Non-ICU IPD room rent **> ₹5,000/day/patient** attracts **5% GST without ITC** on the **full room charge** (not just the excess above ₹5,000).
- **Taxable OPD / Walk-in Pharmacy**: Retail counter medicine sales are supply of goods — **taxable GST** (e.g., 5% / 12% per HSN slab) with eligible ITC.
- **Mixed-Supply ITC Reversal**: Common inputs/capital goods cannot claim full ITC when mixed with exempt clinical revenue (Rule 42/43 tracking).
- **Doctor Payouts (TDS)**:
  - **Visiting / Consultant Doctors** (not on payroll) → **TDS Sec 194J @ 10%**, annual threshold **₹50,000** *(raised from ₹30,000 in Budget 2025)*.
  - **Salaried Doctors** (on HRMS payroll) → **TDS Sec 192** (via Payroll).
- **TPA / Cashless Insurance**: Bill full amount to TPA receivable; on settlement record bank receipt + **TDS Receivable** (typically 10%) + **Disallowance / Short-Settlement Write-off**.

### B. Real Estate CRM Billing, Tax & RERA
- **GST on Real Estate**:
  - Under-construction **Affordable Housing** (≤60 sq m metro / 90 sq m non-metro, ≤₹45L): **1% GST** (no ITC).
  - Under-construction **Standard Residential**: **5% GST** (no ITC).
  - **Commercial** property: **12% GST** (with ITC).
  - **Completed** property (post-OC/CC): **0% GST**.
- **TDS Sec 194-IA (Buyer → Developer)**: Buyer deducts **1% TDS** when property consideration exceeds **₹50 Lakh** (deposited via **Form 26QB**; developer tracks as **TDS Receivable / Form 26AS**).
- **TDS Sec 194H (Developer → Channel Partner / Brokerage)**: **2% TDS** *(amended rate)*, annual threshold **₹20,000** *(raised from ₹15,000 in Budget 2025)*, plus 18% GST on brokerage invoice.
- **RERA 70/30 Escrow Mandate** *(Sec 4(2)(l)(D))*: **70%** of customer collections must go into a **project-specific RERA Escrow Bank Account** and **30%** into Free Operations Bank Account. Withdrawals align to Architect/Engineer/CA completion % certificates.

### C. HRMS & Payroll Accounting
- **Monthly Salary Accrual** (last day of wage month): Gross DR → Employee PF (12%), Employee ESI (0.75% if gross ≤ ₹21,000), State PT, TDS u/s 192, Loan/Advance recovery, Net Salary Payable CR.
- **Employer Contributions**: Employer PF (12% split: EPS 8.33% + EPF 3.67% + Admin/EDLI ~0.5% + 0.5%) and Employer ESI (3.25% on eligible gross).
- **Statutory Due Dates**: **TDS → 7th**, **PF & ESI → 15th** of next month, **PT → state-specific**.
- **Reimbursements & Loans**: Mid-month advances are **Asset (`Loans & Advances to Employees`)**; recovered via payroll credit. Non-taxable approved claims post directly to expense ledgers; taxable ones route through gross salary/TDS.
- **Full & Final (F&F) Settlement**: Accrue unpaid salary, leave encashment, gratuity provision, offset notice-pay/loan/asset recoveries → Net F&F Payable → Bank payout.

---

## 3. Target Cross-Module Architecture (Single Ledger Engine)

All 3 operational modules remain **source systems**; Accounts owns the **double-entry posting engine** (`acc_vouchers` + `acc_voucher_lines` + `acc_bill_allocations` + `acc_audit_logs`). No duplicate accounting tables are created.

```mermaid
flowchart LR
  subgraph Sources["Operational Modules (Source of Truth)"]
    CRM["CRM (Real Estate)\nBookings, Quotations, Demands,\nBrokerage, Ad Spend"]
    HRMS["HRMS & Payroll\nPayroll Runs, Loans, Claims,\nF&F Settlements"]
    HMS["Hospital (HMS)\nOPD/IPD Invoices, Pharmacy,\nLab, TPA, Doctor Fees"]
  end

  subgraph Bridge["Accounts Integration Hub (/api/accounts/integrations/*)"]
    Rules["Posting Rules Engine\n(acc_configurations: posting_rule)"]
    Idem["Idempotent Auto-Poster\n(UNIQUE source_module + type + id)"]
    Tax["India Tax Engine\n(GST Exempt/Taxable, RCM,\nTDS 192 / 194H / 194J / 194-IA)"]
  end

  subgraph Core["Accounts Core (095 Tables)"]
    Ledgers["acc_ledgers\n(Parties, Banks, RERA Escrow,\nDuties & Taxes, Cost Centers)"]
    Vouchers["acc_vouchers + lines\n(Balanced Dr = Cr)"]
    Alloc["acc_bill_allocations\n(Ageing & Settlement)"]
    BRS["acc_bank_transactions\n(BRS & Reconciliation)"]
    Audit["acc_audit_logs\n(MCA Rule 3(1) Hash Trail)"]
  end

  CRM --> Rules
  HRMS --> Rules
  HMS --> Rules
  Rules --> Tax --> Idem
  Idem --> Vouchers
  Vouchers --> Ledgers
  Vouchers --> Alloc
  Vouchers --> Audit
  BRS --> Vouchers
```

---

## 4. Complete Accounts Module Page Map (Every Page You Need)

Keep all existing core pages (Dashboard, Vouchers, Sales, Purchase, Masters, Banking, GST, Period Close, Audit, Reports) **and** wire real APIs + add the **Cross-Module Integration Pages** below so everything across CRM, HRMS, and Hospital can be managed from Accounts.

### A. Accounts Core (Upgrade Existing Mock Pages → Real API)
| Route | Page | Purpose |
| --- | --- | --- |
| `/accounts/dashboard` | Executive Dashboard | Live cash/bank + RERA balance, today's revenue split (**CRM / HMS / Other**), receivables & payables aging, upcoming statutory dues (7th TDS, 15th PF/ESI), unposted sync queue count. |
| `/accounts/vouchers/:type` | Voucher Register & Entry | Real CRUD for Payment (F5), Receipt (F6), Contra (F4), Journal (F7), Cheque Return, Reversing Journal, Memorandum with balanced Dr/Cr validation & bill allocations. |
| `/accounts/sales/:type` | Sales Invoice / CN / DN | Direct B2B/B2C invoicing + read-only synced view of CRM & HMS invoices (badge shows source module + link back). |
| `/accounts/purchase/:type` | Purchase Invoice / Debit Note | Vendor bills for **Hospital Pharmacy/Lab suppliers**, **CRM contractors/brokers**, and **office vendors** + TDS auto-deduction. |
| `/accounts/masters/:entity` | Masters (Ledgers, Groups, Banks, Cost Centers, Voucher Series, Fixed Assets) | Add **Cost Center** master (`project`, `hms_department`, `hrms_department`) + party sync flags (`is_crm_customer`, `is_channel_partner`, `is_patient_tpa`, `is_visiting_doctor`, `is_employee`). |
| `/accounts/reports/:reportId` | Financial Reports | Trial Balance, P&L (**filterable by Module / Cost Center / Project / Hospital Dept**), Balance Sheet, Cash Flow, Day Book, Ledger Statement, Receivables & Payables Ageing. |

### B. NEW — **CRM (Real Estate) Linked Pages** (`/accounts/crm/*`)
| Route | Page | Linked CRM Data | Key Actions |
| --- | --- | --- | --- |
| `/accounts/crm/bookings-advances` | Bookings & Customer Advances | `leads`, `quotations`, unit bookings | Convert accepted quotation/booking → Customer Ledger + Booking Advance Receipt voucher; track advance liability vs recognized revenue. |
| `/accounts/crm/demand-letters` | Milestone Demands & Billing | `projects`, units, `quotations` | Raise CLP/time-linked GST demand notes (1% / 5% / 12% / 0%); auto-create `sales_invoice` + `acc_bill_allocations`; track overdue interest. |
| `/accounts/crm/rera-escrow` | RERA 70/30 Escrow Monitor | `acc_bank_transactions`, `projects` | Auto-split every customer receipt **70% RERA Escrow / 30% Free Ops** per project; track Architect/Engineer/CA certified withdrawal limits. |
| `/accounts/crm/tds-194ia` | Buyer TDS (Sec 194-IA / 26QB) | Customer receipts ≥ ₹50L | Track 1% TDS deducted by buyers, Form 26QB challan numbers, and reconcile against Form 26AS. |
| `/accounts/crm/brokerage-commissions` | Channel Partner Brokerage | `deals`, `projects`, agent/partner profiles | Approve commission bills (18% GST), auto-deduct **2% TDS Sec 194H** (₹20k threshold), release payout batches. |
| `/accounts/crm/cancellations-refunds` | Cancellations & Refunds | `unit-release-requests` | Generate Credit Notes, forfeit deduction calculation, GST adjustment, and refund payment voucher on unit cancellation. |
| `/accounts/crm/marketing-spend` | Ad Spend & Lead Costing | `googleAds`, `facebookLeadAds` | Post monthly ad-spend purchase invoices (Google/Meta/portals) by project cost center to compute **Cost Per Booking / ROI**. |

### C. NEW — **HRMS & Payroll Linked Pages** (`/accounts/hrms/*`)
| Route | Page | Linked HRMS Data | Key Actions |
| --- | --- | --- | --- |
| `/accounts/hrms/payroll-posting` | Payroll Run Posting Queue | `payroll_runs`, `payroll_run_employees` | Review locked/approved payroll run → preview exact Gross-to-Net + Employer Contrib Journal Voucher → **Post to Ledger** (idempotent) + trigger Bank Salary Batch. |
| `/accounts/hrms/statutory-dues` | Statutory Remittances (PF / ESI / PT / TDS) | `payroll_runs`, `statutory_config` | Live payable balances, due-date countdown (TDS **7th**, PF/ESI **15th**), record challan numbers (TRRN/BSR/CIN) & clear liabilities. |
| `/accounts/hrms/employee-advances` | Staff Loans & Advances | `employee_loans` (+ repayments) | Disburse advance/loan from bank (`Loans & Advances` Asset), view employee sub-ledger balance, auto-reconcile monthly payroll EMI deductions. |
| `/accounts/hrms/reimbursements` | Expense Reimbursements | `payroll_adjustments` / claims | Approve travel/medical/conveyance claims → post expense vs payable voucher (taxable vs non-taxable routing) → mark paid. |
| `/accounts/hrms/fnf-settlements` | Full & Final (F&F) Settlements | HRMS `offboarding`, `employee_loans` | Verify final settlement journal (unpaid salary, leave encashment, gratuity provision, notice/asset/loan recovery) → release bank payout. |
| `/accounts/hrms/department-cost` | Dept / Cost-Center Payroll | `hrms_departments`, `payroll_run_employees` | Allocate salary cost across **CRM Sales, Hospital Clinical Depts, Admin** for true departmental P&L. |

### D. NEW — **Hospital (HMS) Linked Pages** (`/accounts/hospital/*`)
| Route | Page | Linked HMS Data | Key Actions |
| --- | --- | --- | --- |
| `/accounts/hospital/revenue-posting` | Daily HMS Revenue Sync | `hms_invoices`, `hms_payments` | Auto-post (or batch-review) OPD, IPD, Lab & Pharmacy bills split into **GST-Exempt Healthcare**, **Taxable Room > ₹5,000/day (5%)**, and **Taxable OP Pharmacy**. |
| `/accounts/hospital/cash-counter` | Shift Cash & Counter Close | `hms_payments` (cash/card/UPI) | Cashier shift handover: expected vs physical cash, UPI/card gateway settlement clearing, auto-post `contra` deposit to bank. |
| `/accounts/hospital/tpa-claims` | TPA & Insurance Receivables | `hms_invoices` (`payment_method='insurance'`) | Track Claim Submitted → Query → Approved → Settled; record bank receipt + **TDS Receivable** + **Disallowance/Write-off** journal. |
| `/accounts/hospital/doctor-payouts` | Consultant Doctor Payouts (194J) | `hms_doctors`, `hms_appointments`, `hms_invoices` | Calculate revenue-share/per-visit fees for **visiting doctors**, auto-deduct **10% TDS Sec 194J** (₹50k threshold), post liability & bank payout. *(Salaried doctors route via HRMS Payroll.)* |
| `/accounts/hospital/pharmacy-payables` | Pharmacy & Lab Supplier Bills | `hms_inventory_batches`, `hms_stock_movements` | Match GRN/batch receipts (`purchase`) → Supplier Purchase Invoice (ITC tracking) → credit terms & ageing payments; expiry write-off journal. |
| `/accounts/hospital/patient-advances` | Patient Deposits & Refunds | `hms_patients`, `hms_payments` | Track IPD/procedure advance deposits as liability, adjust against final bill, process refund vouchers cleanly. |
| `/accounts/hospital/department-pl` | Hospital Dept P&L | `hms_departments` + cost centers | Revenue (consult/lab/pharmacy) vs direct cost (doctor fees/consumables/staff payroll) per clinical department. |

### E. Shared Cross-Module Control & Sync Pages (`/accounts/integrations/*` & Compliance)
| Route | Page | Purpose |
| --- | --- | --- |
| `/accounts/integrations/posting-queue` | Auto-Posting Queue & Sync Exceptions | Central inbox showing **Posted / Pending / Failed** events from CRM, HRMS, and HMS (missing ledger mapping, locked period, tax mismatch) with one-click Retry / Manual Override. |
| `/accounts/integrations/ledger-mapping` | Module-to-Ledger Posting Rules | Visual mapping UI backed by `acc_configurations (category='posting_rule')` — map every event (e.g., `hms.pharmacy_sale_gst5`, `hrms.pf_employer`, `crm.brokerage_194h`) to Debit/Credit ledgers. |
| `/accounts/gst/returns-tds` | Unified GST (GSTR-1/3B/ITC) & TDS Center (192 / 194H / 194J / 194-IA) | Consolidated monthly tax filing pack across all 3 modules — explicitly flagging **Exempt vs Taxable Healthcare** + Rule 42/43 ITC reversal + Real Estate 1%/5%/12%. |
| `/accounts/audit/source-trace` | Drill-Down Source Audit | From any `acc_vouchers` row, jump directly to its originating `payroll_run`, `hms_invoice`, `hms_batch`, or CRM `quotation`/`unit` (MCA Rule 3(1) traceability). |

---

## 5. Exact Double-Entry Journal Blueprint

| Event (Source) | Debit (DR) | Credit (CR) | Notes / Tax Rule |
| --- | --- | --- | --- |
| **HMS: OPD / IPD Exempt Bill** | Patient / Cash / Bank / TPA Control | OPD/IPD Healthcare Revenue (Exempt) | GST = 0% (Notif. 12/2017 Sl. 74) |
| **HMS: Non-ICU Room > ₹5,000/day** | Patient / TPA Control | Room Rent Revenue + Output GST 5% (CGST 2.5% + SGST 2.5%) | 5% on **full** room charge, no ITC |
| **HMS: OPD Retail Pharmacy Sale** | Cash / Card / UPI Clearing | Pharmacy Retail Sales + Output GST (5%/12%) | Standard taxable goods |
| **HMS: Pharmacy Purchase (GRN)** | Pharmacy Inventory / Purchase + Input GST | Supplier Ledger (`Sundry Creditors`) | Match against `hms_inventory_batches` |
| **HMS: Stock Expiry Write-Off** | Expiry Loss / Write-off Expense | Pharmacy Inventory A/c | Triggered by `hms_stock_movements` (`expiry_writeoff`) |
| **HMS: TPA Claim Settlement** | Bank + TDS Receivable (10%) + TPA Disallowance Exp | TPA / Insurance Receivable | Clears full claim bill ref |
| **HMS: Visiting Doctor Payout** | Consultant Doctor Fee Exp | Doctor Payable + **TDS Payable 194J (10%)** | Annual threshold ₹50,000 |
| **CRM: Milestone Demand Note** | Customer Control A/c | Contract Revenue / Advance + Output GST (1%/5%/12%) | 0% if post-OC/CC |
| **CRM: Customer Receipt (RERA + 194-IA)** | Bank RERA Escrow (70%) + Bank Free Ops (30%) + **TDS Receivable 194-IA (1%)** | Customer Control A/c | 194-IA applies if value > ₹50L |
| **CRM: Brokerage Bill** | Brokerage Exp + Input GST (18%) | Channel Partner Payable + **TDS Payable 194H (2%)** | Threshold ₹20,000/yr |
| **CRM: Cancellation / Refund** | Sales Return / Advance Liability + Output GST Adj | Forfeiture Income + Customer Payable → Bank | Linked to `unit-release-requests` |
| **CRM: Google/Meta Ad Spend** | Project Marketing Exp (Cost Center) + Input GST | Ad Vendor Payable / Credit Card | Enables Cost-per-Lead/Booking |
| **HRMS: Monthly Payroll Accrual** | Salaries & Wages Exp (Gross) | Emp PF + Emp ESI + PT + **TDS 192** + Staff Loans/Adv + **Net Salary Payable** | One voucher per locked `payroll_run` |
| **HRMS: Employer Contributions** | Employer PF & ESI Expense | PF Payable (EPS/EPF/Admin/EDLI) + ESI Payable | Separate entry on payroll lock |
| **HRMS: Salary / Statutory Payout** | Net Salary / PF / ESI / PT / TDS Payable | Bank A/c | Challan ref saved in `reference_no` |
| **HRMS: Employee Advance Given** | Loans & Advances to Employees (Asset) | Bank A/c | Auto-recovered in payroll accrual |
| **HRMS: F&F Settlement** | Unpaid Salary + Leave Encash + Gratuity Prov | Notice/Asset/Loan Recovery + TDS + **F&F Payable** | Then DR F&F Payable / CR Bank |

---

## 6. Minimal Database Changes Needed (No Duplicate Tables!)

Extend `migrations_old/095_accounts_module_core_schema.sql` with **one lean migration** (use `npm run migration:new -- accounts_cross_module_links` so numbering stays duplicate-free!):

1. **Idempotent Source-Link Columns on `public.acc_vouchers`:**
   - `source_module TEXT CHECK (source_module IN ('manual', 'crm', 'hrms', 'hospital')) NOT NULL DEFAULT 'manual'`
   - `source_entity_type TEXT NULL` (e.g., `'hms_invoice'`, `'hms_payment'`, `'payroll_run'`, `'employee_loan'`, `'crm_quotation'`, `'crm_demand'`, `'crm_cancellation'`)
   - `source_entity_id UUID NULL`
   - **Unique partial index** on `(organization_id, source_module, source_entity_type, source_entity_id)` `WHERE source_entity_id IS NOT NULL AND is_cancelled = false` → **guarantees zero duplicate auto-postings** even if retries or webhooks fire twice!
2. **Cost Centers Table (`public.acc_cost_centers`):**
   - `id`, `organization_id`, `name`, `code`, `cost_center_type` (`'project' | 'hms_department' | 'hrms_department' | 'branch' | 'general'`), `source_ref_id UUID NULL`, `is_active`.
   - Add FK from existing `acc_voucher_lines.cost_center_id` → `acc_cost_centers(id)`.
3. **Sync Event / Outbox Queue (`public.acc_integration_events`):**
   - `id`, `organization_id`, `source_module`, `event_type`, `source_entity_type`, `source_entity_id`, `payload JSONB`, `status` (`'pending' | 'posted' | 'failed' | 'ignored'`), `voucher_id UUID NULL REFERENCES acc_vouchers(id)`, `error_message TEXT NULL`, `attempts INT`, `created_at`, `processed_at`.
   - Operational modules stay **fast and decoupled**: even if a ledger mapping is missing or a period is locked, HMS checkout or payroll lock doesn't crash — it lands in `/accounts/integrations/posting-queue` for accountant review!
4. **Auto-balance DB Guarantee:**
   - Postgres RPC `fn_acc_post_voucher(...)` verifies `SUM(DR) = SUM(CR)`, rejects posting into a locked period (`acc_configurations` `category='period_lock'`), updates `acc_ledgers.current_balance` atomically, and writes `acc_audit_logs` with tamper hash.
5. **Default Chart of Accounts Seeder:**
   - Seed an Indian multi-module CoA template per org (Assets, Liabilities, Income, Expenses, GST Output/Input slabs, Exempt Healthcare Revenue, RERA Escrow Bank, TDS 192 / 194H / 194J / 194-IA, PF/ESI/PT Payables, TPA Receivables, Staff Loans).

---

## 7. Phased Rollout Plan

| Phase | Scope | Why First / Dependencies |
| --- | --- | --- |
| **Phase 0 — Accounts Backend Core** | Migration `accounts_cross_module_links` + `Server/src/{routes,controllers,services}/accounts*` + `fn_acc_post_voucher` RPC + Default Indian CoA seeder + wire existing Dashboard, Masters, Vouchers, Reports off mock data. | Unblocks **all** 3 module integrations cleanly. |
| **Phase 1 — HRMS & Payroll Link** | `/accounts/hrms/*` pages + posting rules for `payroll_runs` (Accrual + Employer Contrib), Statutory Dues (7th/15th), Employee Loans, Reimbursements, F&F. | Highest ROI & cleanest data: 1 batch voucher/month eliminates manual Tally work immediately. |
| **Phase 2 — Hospital (HMS) Link** | `/accounts/hospital/*` pages + daily/realtime posting from `hms_invoices`, `hms_payments`, `hms_inventory_batches` + TPA Claims + Visiting Doctor **194J** + Shift Cash Close + GST exempt vs taxable split. | Directly supports the active HMS rollout (once migrations `097` & `098` are applied). |
| **Phase 3 — CRM (Real Estate) Link** | `/accounts/crm/*` pages + Bookings/Advances + CLP Milestone Demands + **RERA 70/30 Escrow** split + **194-IA** buyer TDS + **194H** Brokerage + Cancellations/Refunds + Ad Spend costing. | Completes end-to-end Lead → Booking → Cash → Statutory P&L. |
| **Phase 4 — Unified Compliance & Controls** | Unified GST/TDS filing center, BRS auto-match, MSME s.15 overdue tracking, MCA Rule 3(1) Audit Pack, cross-module Department/Project P&L, Tally XML export. | Turns Vishray into a full CA/audit-ready ERP. |

---

## 8. Key Principle for Building This Cleanly
- **Never duplicate operational screens in Accounts.** Keep patient clinical edits in HMS, lead/unit status changes in CRM, and attendance/salary calculation in HRMS.
- **Accounts only owns financial postings, tax compliance, banking/escrow, payables/receivables, and audit trails** — linked bidirectionally by `source_module` + `source_entity_id` with drill-down links in both directions.
