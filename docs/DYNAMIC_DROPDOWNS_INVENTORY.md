# Dynamic Dropdown Inputs Inventory — All 4 Modules

> **Purpose:** Complete inventory of every database-backed / dynamic `<select>` and picker across **Hospital**, **Accounts**, **HRMS**, and **CRM**, mapped to the reusable [CreatableSelect.tsx](file:///d:/coding%20projects/my-web-base-project/Client/src/shared/components/ui/CreatableSelect.tsx) component (`+ Add new` & inline/modal `Edit`).

---

## Reusable Component Built

Import from `@shared/components/ui`:

```tsx
import { CreatableSelect } from '@shared/components/ui';
```

Supports two modes for every dropdown:
- **Inline mode** (`onCreateInline` + `onEditInline`) — quick single-name create/rename right inside the dropdown (best for Departments, Categories, Tags, Projects, Cost Centers).
- **Modal / Route mode** (`onAddNew` + `onEditOption`) — opens the full form modal or detail page when multiple fields are required (best for Doctors, Patients, Bank Ledgers, Employees, Leads).

**Live reference implementation:** [AppointmentListPage.tsx](file:///d:/coding%20projects/my-web-base-project/Client/src/modules/hospital/appointments/pages/AppointmentListPage.tsx) (`Status`, `Doctor`, and `Department` — Department has live inline **Add** + **Edit**).

---

## 1. Hospital Module (HMS) — Dynamic Dropdowns

| Dropdown / Field | File(s) | Source API / Table | Best Add/Edit Mode | Status |
| --- | --- | --- | --- | --- |
| **Doctor** | `AppointmentListPage.tsx`, `BookAppointmentModal.tsx`, `InvoiceBuilderModal.tsx`, `PrescriptionFormModal.tsx`, `NewLabOrderModal.tsx` | `hospitalDoctorApi.list()` (`hms_doctors`) | Modal/Route (`/hospital/doctors`, `/hospital/doctors/:id`) | **Wired** in `AppointmentListPage.tsx` |
| **Department** | `AppointmentListPage.tsx`, `BookAppointmentModal.tsx`, `ClinicalProfileFields.tsx` | `hospitalDepartmentApi.list()` (`hms_departments`) | **Inline** `create`/`update` | **Wired** in `AppointmentListPage.tsx` |
| **Patient** | `PatientPicker.tsx` (used in `LabOrderListPage`, `NewLabOrderModal`, `DispensePage`, `PrescriptionFormModal`, `PrescriptionListPage`) | `hospitalPatientApi.list()` (`hms_patients`) | Modal/Route (`/hospital/patients/new`, `/hospital/patients/:id`) | Pending |
| **Head Doctor** | `DepartmentFormModal.tsx` | `hms_doctors` / `users` | Modal/Route | Pending |
| **Lab Test Catalog** | `NewLabOrderModal.tsx` | `hospitalLabApi.listTests()` (`hms_lab_tests`) | Modal (`/hospital/lab/tests`) | Pending |
| **Inventory Item** | `ReceiveStockModal.tsx`, `InvoiceBuilderModal.tsx`, `DispensePage.tsx` | `hospitalPharmacyApi.listItems()` (`hms_inventory_items`) | Modal (`/hospital/pharmacy/items`) | Pending |
| **Appointment Link** | `InvoiceBuilderModal.tsx`, `PrescriptionFormModal.tsx` | `hms_appointments` | Route (`/hospital/appointments`) | Pending |
| **Appointment Status** | `AppointmentListPage.tsx` | Enum (`APPOINTMENT_STATUSES`) | Read-only styled select | **Wired** |
| **Gender / Blood Group / Marital Status** | `PatientFormPage.tsx`, `PatientEntry.tsx` | Static enum / configurable lookup | Styled select | Pending |
| **Payment Method / Invoice Item Type** | `PaymentModal.tsx`, `InvoiceBuilderModal.tsx` | Static enum | Styled select | Pending |

---

## 2. Accounts Module — Dynamic Dropdowns

| Dropdown / Field | File(s) | Source API / Table | Best Add/Edit Mode |
| --- | --- | --- | --- |
| **Bank Ledger** | `StatutoryDuesPage.tsx`, `EmployeeAdvancesPage.tsx`, `HospitalCashCounterPage.tsx`, `HospitalTpaClaimsPage.tsx`, `HospitalDoctorPayoutsPage.tsx`, `CrmCancellationsPage.tsx` | `accountsApi.listLedgers({ type: 'bank' })` (`acc_ledgers`) | Inline/Modal (`POST /api/accounts/ledgers` / `PUT /ledgers/:id`) |
| **Voucher Ledger (DR/CR lines)** | `AccountsFormModal.tsx`, `AccountsInvoiceModal.tsx` | `accountsApi.listLedgers()` (`acc_ledgers`) | Inline/Modal (`accountsApi.createLedger` / `updateLedger`) |
| **Party / Customer / Vendor Ledger** | `AccountsFormModal.tsx`, `AccountsInvoiceModal.tsx` | `acc_ledgers` (`customer` / `vendor`) | Inline/Modal |
| **CRM Project (Ad Spend / Demand)** | `CrmMarketingSpendPage.tsx`, `CrmDemandsPage.tsx` | `accountsApi.crmProjects()` (`projects`) | Modal/Route (`/projects`) |
| **Cost Center** | *(Ready via API: `/api/accounts/cost-centers`)* | `acc_cost_centers` | Inline `create` |
| **GST Rate Slab / Marketing Channel** | `CrmBrokeragePage.tsx`, `CrmDemandsPage.tsx`, `CrmMarketingSpendPage.tsx` | Config / static slabs (`0/1/5/12/18%`) | Styled select (or `acc_configurations`) |

---

## 3. HRMS Module — 121 `<select>` / `CustomSelect` Instances (Key Dynamic Ones)

| Dropdown / Field | Key File(s) | Source Table | Best Add/Edit Mode |
| --- | --- | --- | --- |
| **Department** | `Departments.tsx`, employee/onboarding/offboarding forms | `departments` / org settings | **Inline** Add + Edit |
| **Designation / Role** | Employee create/edit, recruitment forms | `users` / org metadata | **Inline** Add + Edit |
| **Reporting Manager / Supervisor** | Employee forms, team assignment | `users` | Route/Modal |
| **Employee Picker** | Attendance manual, leaves, loans, adjustments, offboarding (`CreateOffboarding.tsx`) | `users` | Route/Modal |
| **Salary Structure** | `AssignSalaryModal.tsx`, `SalaryAssignmentsTab.tsx` | `salary_structures` | Modal (`/hrms/payroll/masters/salary-setup`) |
| **Salary Component** | `SalaryStructureModal.tsx`, `AdvancesAndAdjustmentsTab.tsx` | `salary_components` | Modal (`SalaryComponentModal`) |
| **Working Shift / Day Plan** | Attendance & shift screens | `working_shifts` / `working_day_plans` | Modal |
| **Leave Type** | Leave apply & policy screens | Leave types config | **Inline** Add + Edit |

---

## 4. CRM Module — 103 `<select>` / `CustomSelect` Instances (Key Dynamic Ones)

| Dropdown / Field | Key File(s) | Source Table | Best Add/Edit Mode |
| --- | --- | --- | --- |
| **Project / Property** | `CreateLeads.tsx`, `DealQuotationModal.tsx`, `DealNegotiationPlotModal.tsx`, `InventoryDashboard.tsx`, `Leads.tsx` | `projects` | Modal/Route (`/projects`) |
| **Plot / Unit** | `DealNegotiationPlotModal.tsx`, `PlotHandlingModal.tsx`, `PlotDetailsModal.tsx` | `plots` | Modal |
| **Lead Status / Stage** | `Leads.tsx`, `LeadProfileHeader.tsx`, `DealQualifiedModal.tsx`, `DealClosedLostModal.tsx` | `organization_lead_statuses` (`LeadStatusManagement.tsx`) | **Inline** Add + Edit |
| **Lead Source** | `CreateLeads.tsx`, `ImportLeads.tsx`, `Leads.tsx` | Dynamic sources (`leads`) | **Inline** Add + Edit |
| **Assigned Agent / Manager** | `CreateAssignmentRule.tsx`, `LeadAssignmentModal.tsx`, `CreateTaskModal.tsx`, `Calls` filters | `users` | Modal/Route |
| **Call Disposition / Outcome** | `CallReviewModal.tsx`, `CallDescriptionModal.tsx`, `CallerDesk.tsx` | Config/enum | **Inline** Add + Edit |
| **Integration Platform / Rule** | `PlatformConfigModal.tsx`, `RuleSelectionModal.tsx`, `WebsiteConfigModal.tsx` | Integrations config | Modal |

---

## Recommended Rollout Order for Remaining Dropdowns
1. **Hospital forms:** Wire `CreatableSelect` into `BookAppointmentModal.tsx`, `ClinicalProfileFields.tsx`, `PrescriptionFormModal.tsx`, `NewLabOrderModal.tsx`, and `ReceiveStockModal.tsx`.
2. **Accounts bank/ledger pickers:** Replace native `<select>` for Bank Ledger in all 6 HRMS/Hospital/CRM linked Accounts pages with `CreatableSelect` (`accountsApi.createLedger` / `updateLedger`).
3. **CRM & HRMS config dropdowns:** Upgrade Department, Designation, Lead Source, and Lead Status dropdowns to inline `CreatableSelect`.
