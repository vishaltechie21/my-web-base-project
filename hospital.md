# Hospital Management (HMS) — Optimized & Scalable Integration Plan

> **Purpose:** Actionable blueprint for completing and scaling the integration of the reference healthcare CRM (`aNquest+`, from Google Drive folder `18UqjelDQhcbJunlyGEKm1VOLGbToUwst`) into the **Vishray monorepo** (`d:\coding projects\my-web-base-project`).
>
> **Audience:** Developers & AI agents (including Claude, which is actively building the module). Read **Section 1 & 2** before writing new HMS files so we reuse what is already built and avoid introducing bottlenecks or duplicating existing platform services.

---

## 1. Current State Snapshot (Verified in Repo)

Claude has already established a strong core foundation that **intentionally improves upon** the reference `aNquest+` design:

### Already Built & Good to Keep
- **Database Schema (`097` & `098`)**:
  - [097_hospital_module_core_schema.sql](file:///d:/coding%20projects/my-web-base-project/Server/supabase/migrations/097_hospital_module_core_schema.sql) — 17 normalized `hms_*` tables, Postgres enums, `organization_id`-leading composite indexes, `pg_trgm` GIN indexes for fast patient/medicine search, partial indexes for live queue/lab worklist/FEFO/expiry/outstanding invoices, and `idx_hms_appointments_no_double_book`.
  - [098_hospital_inventory_stock_rollup.sql](file:///d:/coding%20projects/my-web-base-project/Server/supabase/migrations/098_hospital_inventory_stock_rollup.sql) — Trigger-maintained rollup columns (`total_quantity`, `batch_count`, `nearest_expiry`) on `hms_inventory_items` with partial indexes. `hospitalPharmacyService.ts` already consumes them.
- **Identity & Multi-Tenancy**:
  - Staff (doctors, nurses, lab techs, pharmacists, reception) reuse shared `public.users`. `hms_doctors` is a clinical profile extension (`UNIQUE (user_id)`), not a duplicate login table.
  - Patients live in `hms_patients` with optional `user_id` for future patient-portal accounts.
- **Authorization**:
  - Fine-grained `authz.hospital.*` wired in [moduleActionMap.ts](file:///d:/coding%20projects/my-web-base-project/Server/src/authorization/moduleActionMap.ts), [roleEntitlementDefaults.ts](file:///d:/coding%20projects/my-web-base-project/Server/src/authorization/roleEntitlementDefaults.ts), and [routeAuthorizers.ts](file:///d:/coding%20projects/my-web-base-project/Server/src/authorization/routeAuthorizers.ts) — all gated by feature `'hospital'`.
- **Backend API (`/api/hospital/*`)**:
  - Mounted in [server.ts](file:///d:/coding%20projects/my-web-base-project/Server/server.ts#L535-L543) across 9 route/controller/service trios (`dashboard`, `patients`, `appointments`, `doctors`, `departments`, `prescriptions`, `lab`, `pharmacy`, `billing`).
  - Money arithmetic in `hospitalBillingService.ts` already uses integer paisa math + Postgres generated column `amount_due`.
- **Frontend Module (`@hospital/*`)**:
  - Lazy-loaded routes defined in [hospital.routes.tsx](file:///d:/coding%20projects/my-web-base-project/Client/src/app/routes/hospital.routes.tsx), unified HTTP wrapper in [hospitalApi.ts](file:///d:/coding%20projects/my-web-base-project/Client/src/shared/api/hospitalApi.ts), and types mirrored in [Client/src/modules/hospital/types.ts](file:///d:/coding%20projects/my-web-base-project/Client/src/modules/hospital/types.ts).

### Not Yet Built on Frontend
`hospital.routes.tsx` declares ~25 lazy-loaded pages, but currently only these exist:
- `dashboard/pages/HospitalDashboard.tsx`
- `patients/pages/PatientListPage.tsx`
- `lab/pages/LabWorklistPage.tsx`, `LabOrderListPage.tsx`
- `billing/pages/InvoiceListPage.tsx`

*(All remaining routes—patient form/detail, appointments list/queue/calendar, doctors list/detail/schedule, departments, prescriptions, lab order detail/catalog, pharmacy pages, invoice detail/outstanding/summary—still need pages built.)*

---

## 2. Reference Project (`aNquest+`) Analysis — What to Adopt, Reuse, or Reject

### A. Adopt from `aNquest+` (High-Value Missing Features)
| Feature in `aNquest+` | Optimized Design for Vishray |
| --- | --- |
| Pathology / Lab rich reports (`parameter`, `culture`, `radiology` templates + printable PDF) | Add `hms_lab_report_templates` + `hms_lab_order_results_meta` (`jsonb` validated by Zod per template type) + server-rendered/print PDF template. Never allow direct frontend Supabase access (`supabase.ts` in `aNquest+`). |
| Medicine compositions, medical terms & prescription autocomplete | Add `hms_medicine_compositions` (shared global catalog + optional org overrides) and `hms_medical_terms` with `pg_trgm` indexes. Gate AI clinical suggestions behind existing `Server/src/config/ai/` and env flags. |
| Printable documents (Rx, Invoice, Appointment slip, Lab report) | Unified print/PDF templates on server (via existing `puppeteer`) or client (`jspdf`), caching generated PDFs in Cloudinary and storing URL in `pdf_url`. |
| Public shareable links (book appointment, view Rx / invoice / report) | Token-signed `/api/hospital/public/*` endpoints (short-lived HMAC or random high-entropy token stored hashed, read-only, rate-limited, tenant-scoped). |
| Patient Portal / Mobile App (`patient/` Expo app) | Build separate `/api/hospital/patient-portal/*` routes with OTP auth (`patient_accounts` + `patient_account_links` mapping phone/OTP login to one or more `hms_patients` rows for families). Do NOT mix patient tokens with staff JWTs. |
| Doctor Reviews & Portfolio analytics | Add `hms_doctor_reviews` + cached rating rollup on `hms_doctors` (trigger or view) when public booking launches. |
| Bulk Imports (CSV/Excel for lab catalog, medicine master, inventory, staff) | Async chunked import endpoint with Zod row validation + downloadable error report (avoid blocking HTTP thread on large files). |
| Notification workflows (Appointment reminders, Rx ready, Lab ready, Follow-ups) | Reuse existing Vishray services (`whatsappService.ts`, `emailService.ts`, `notificationService.ts`, `notificationSocketService.ts`) triggered via outbox/background jobs. |

### B. Reuse from Existing Vishray Platform (Do NOT Port from `aNquest+`)
- **Auth / Users / Roles / Hierarchy** -> Reuse `public.users`, `authenticateJWT`, `authz.*`. (Skip `aNquest+` `profiles`, `bcrypt`, duplicate JWT middleware.)
- **Subscriptions & Billing Plans** -> Reuse `Server/src/subscriptions/` and `orgSubscription.ts`. (Skip `aNquest+` `admin_wallets`, `admin_subscriptions`.)
- **WhatsApp / Email / Push / Socket.IO** -> Reuse `Server/src/services/whatsappService.ts`, `emailService.ts`, `notificationService.ts`, `notificationSocketService.ts`.
- **Frontend State & UI** -> Reuse `QueryClient` ([queryClient.ts](file:///d:/coding%20projects/my-web-base-project/Client/src/core/http/queryClient.ts)), `useDebounce`, `useSocketContext`, and `@shared/components/ui/*` (`DataTable`, `PageHeader`, `FilterBar`, `StatusBadge`, `ConfirmDialog`, `EmptyState`, `TableSkeleton`).

### C. Explicitly Reject from `aNquest+`
1. **Role-based folder/route naming** (`pages/admin/*`, `pages/super-admin/*`, `pages/user/*`, `/api/admin/*`) — keep Vishray's domain-modular `Client/src/modules/hospital/` and `/api/hospital/*` with `authz.hospital.*` permissions.
2. **Stored integer `age`** — keep `date_of_birth` + computed age.
3. **Free-text department / JSONB medications / 1:1 invoice-prescription** — keep normalized `097` schema.
4. **Direct frontend Supabase queries** (`Client/src/pages/lab/reports/supabase.ts`) — strictly prohibited; all DB access goes through the Express API.
5. **Migration rule without constraints/RPCs** (`aNquest+`'s `rules.mdc`) — financial and clinical modules require DB-level constraints, triggers, and atomic RPCs.
6. **Duplicated mobile/web logic** — share OpenAPI/Zod contracts and keep all business rules in server services/RPCs.

---

## 3. Target Scalable Architecture

```mermaid
flowchart LR
  subgraph Clients["Clients"]
    Web["Vishray Web (@hospital/*)\nReact Query + Socket.IO"]
    Public["Public Booking / Share Links\n(Signed Token, Rate-Limited)"]
    Mobile["Patient Mobile App (Expo)\nSeparate OTP JWT Scope"]
  end

  subgraph API["Express API (/api/hospital/*)"]
    Auth["authenticateJWT + authz.hospital.*\n+ Request Validation (Zod)"]
    Shared["hospitalCore (Shared Utils)\nScope, Pagination, Errors, Search"]
    Services["Domain Services\nPatients, Appts, Rx, Lab, Pharmacy, Billing"]
    Events["Domain Event Publisher\nSocket Rooms + Outbox Jobs"]
  end

  subgraph Data["Supabase / PostgreSQL"]
    Tables["hms_* Tables\n(Tenant-indexed + pg_trgm + Constraints)"]
    RPCs["Atomic Postgres RPCs\nSequences, Dispense FEFO, Billing Totals,\nReschedule, Dashboard Aggregates"]
    Triggers["Rollup & Audit Triggers\nInventory Rollup, Immutable Ledger"]
  end

  subgraph Infra["Shared Vishray Infra"]
    Socket["Socket.IO\n(hospital:{orgId} rooms)"]
    Jobs["Cron / Worker Queue\n(Reminders, Expiry, Reports)"]
    Media["Cloudinary\n(PDFs, Lab Scans, Avatars)"]
    Comms["WhatsApp / Email / FCM"]
  end

  Web --> Auth
  Public --> Auth
  Mobile --> Auth
  Auth --> Services
  Shared --> Services
  Services --> RPCs
  Services --> Tables
  RPCs --> Triggers
  Services --> Events
  Events --> Socket
  Events --> Jobs
  Jobs --> Comms
  Services --> Media
```

---

## 4. Critical Scalability & Integrity Fixes (Do Before Adding More Features)

These issues were verified directly in the current `Server/src/services/hospital*.ts` files and will hurt performance or correctness under real traffic:

### P0 — Database Atomicity & Race-Condition Elimination (Migration `099_hospital_atomic_rpcs.sql`)
1. **Atomic Document Sequence Table + RPC (`fn_hms_next_number`)**
   - *Current issue:* `hospitalPatientService.ts` (`UH`), `hospitalAppointmentService.ts` (`APT`), `hospitalBillingService.ts` (`INV`, `RCP`), etc. use `SELECT ... ORDER BY ... DESC LIMIT 1` + retry loops (`MAX_UHID_ATTEMPTS = 3`, `NUMBER_RETRIES = 3`). Under burst concurrency (front-desk + online booking), requests collide and fail with 409/500.
   - *Fix:* Add `hms_counters (organization_id, scope_key, period_key, last_value)` and `fn_hms_next_number(org_id, prefix, period)` using `INSERT ... ON CONFLICT DO UPDATE SET last_value = last_value + 1 RETURNING last_value`. Zero retries, O(1) lock time.
2. **Atomic FEFO Dispense & Stock Adjustment RPC (`fn_hms_dispense_stock`, `fn_hms_adjust_stock`)**
   - *Current issue:* [hospitalPharmacyService.ts](file:///d:/coding%20projects/my-web-base-project/Server/src/services/hospitalPharmacyService.ts) uses read-modify-write + manual compensating rollback in Node (`applyStockChange`). Two concurrent pharmacists dispensing the same batch can oversell or leave the ledger inconsistent if Node crashes mid-loop.
   - *Fix:* Move FEFO batch selection (`ORDER BY expiry_date ASC NULLS LAST FOR UPDATE`), batch decrement, `hms_stock_movements` insert, and optional `hms_prescription_items.is_dispensed = true` update into a single Postgres transaction RPC.
3. **Immutable Stock Ledger Trigger**
   - Add a `BEFORE UPDATE OR DELETE` trigger on `hms_stock_movements` rejecting mutations so the audit ledger is truly append-only.
4. **Atomic Invoice Create / Replace / Payment RPCs (`fn_hms_create_invoice`, `fn_hms_record_payment`)**
   - *Current issue:* [hospitalBillingService.ts](file:///d:/coding%20projects/my-web-base-project/Server/src/services/hospitalBillingService.ts) inserts `hms_invoices` and `hms_invoice_items` in separate HTTP calls with manual cleanup, updates items via delete-then-insert, and recomputes `amount_paid` by paging `hms_payments` in `FETCH_CHUNK = 1000` loops.
   - *Fix:* Atomic RPCs for create/update invoice with line items, and record payment/refund + recompute `amount_paid` + `payment_status` via SQL `SUM(...)` in one transaction.
5. **Atomic Appointment Reschedule RPC (`fn_hms_reschedule_appointment`)**
   - *Current issue:* [hospitalAppointmentService.ts](file:///d:/coding%20projects/my-web-base-project/Server/src/services/hospitalAppointmentService.ts#L697-L779) creates the replacement first, then cancels the original—if the cancel fails, two live appointments exist.
   - *Fix:* Single transaction RPC that inserts the new slot (relying on the unique/exclusion constraint) and marks the original cancelled atomically.
6. **Overlap-Safe Appointment Constraint**
   - *Current issue:* `idx_hms_appointments_no_double_book` only blocks identical `scheduled_at` timestamps; a 30-min visit at `10:00` and a 15-min visit at `10:15` both pass.
   - *Fix:* Add `btree_gist` extension + `EXCLUDE USING gist (doctor_id WITH =, tstzrange(scheduled_at, scheduled_at + make_interval(mins => duration_minutes)) WITH &&) WHERE (doctor_id IS NOT NULL AND status NOT IN ('cancelled', 'no_show'))`.
7. **Missing Foreign Key**
   - Add FK from `hms_prescription_items.inventory_item_id` -> `hms_inventory_items(id) ON DELETE SET NULL` (currently missing in `097`).

### P1 — Eliminate In-Memory Aggregation & Fix Dashboard Bugs
1. **`hospitalDashboardService.ts`** ([hospitalDashboardService.ts](file:///d:/coding%20projects/my-web-base-project/Server/src/services/hospitalDashboardService.ts)):
   - **Bug:** `low_stock_items` still scans `hms_inventory_batches` (`quantity_on_hand > 0`) instead of using migration `098`'s rollup columns on `hms_inventory_items`. Items with **0 open batches** and `reorder_level > 0` are silently **missed**!
   - **Bug:** Uses server local time (`start.setHours(0, 0, 0, 0)`) instead of organization timezone (e.g., `Asia/Kolkata`).
   - **Scale:** Pulls all `hms_payments` rows for today/month and all unpaid `hms_invoices` rows into Node memory to sum.
   - **Fix:** One SQL RPC `fn_hms_dashboard_stats(p_org_id, p_tz)` returning all 11 KPIs in a single database round trip using `FILTER (WHERE ...)` and `COALESCE(SUM(...), 0)`. Optionally cache per org for 15–30s or invalidate via Socket events.
2. **`hospitalBillingService.ts` `getSummary()`**:
   - *Current issue:* Loops in `FETCH_CHUNK = 1000` pulling raw invoices, payments, and outstanding rows into Node memory.
   - *Fix:* One SQL RPC `fn_hms_billing_summary(p_org_id, p_from, p_to)` using `SUM(...)` and `GROUP BY payment_method`.

### P2 — Remove Backend Duplication & Split Large Services
Right now the 9 HMS services total **7,317 lines** (`hospitalPharmacyService.ts`: 1,392; `hospitalBillingService.ts`: 1,343; `hospitalDoctorService.ts`: 964; `hospitalAppointmentService.ts`: 905; `hospitalLabService.ts`: 884) and repeat identical helpers across files.

- Create **`Server/src/services/hospital/hospitalCore.ts`** containing:
  - `HospitalServiceError` (single class with `statusCode`, `code`, `details`)
  - `resolveHospitalScope` & `requireOrganizationId`
  - `resolvePage` / `paginate`
  - `sanitizeSearchTerm`
  - `toNumber`, `toPaisa`, `fromPaisa`, `round2`
  - `handleHospitalError(res, error, fallback)` controller helper (replacing raw `console.error` in controllers like `hospitalDashboardController.ts` with structured logger `pino`).
- Add **Zod schemas** (`Server/src/validators/hospital/*.ts`) at route/controller boundaries instead of manual field picking inside each service.

### P3 — Frontend Performance, Consistency & Real-Time UX
1. **Adopt `@tanstack/react-query`** (already mounted globally in [main.tsx](file:///d:/coding%20projects/my-web-base-project/Client/src/app/main.tsx)):
   - Add `Client/src/modules/hospital/hooks/useHospitalQueries.ts` with centralized query keys (`hmsKeys.patients(orgId, filters)`, `hmsKeys.queue(orgId, date)`, `hmsKeys.dashboard(orgId)`, etc.).
   - Benefits: automatic deduplication, caching when switching tabs, background refetch, optimistic status updates on OPD queue (`check_in` -> `start` -> `complete`), and targeted invalidation on mutations.
2. **Consolidate Duplicate HMS UI Primitives**:
   - Currently `HospitalPager.tsx` and `HmsPagination.tsx` overlap; `StatCard.tsx`, `HospitalModal.tsx`, `PatientPicker.tsx`, and `*Format.ts` live scattered under sub-feature folders (`dashboard/`, `doctors/`, `appointments/`, `lab/`, `billing/`).
   - Move shared HMS widgets into **`Client/src/modules/hospital/shared/`** (and prefer `@shared/components/ui/*` wherever an app-wide primitive already exists).
3. **Real-Time Live Queues via Existing Socket.IO**:
   - Emit lightweight events (`hms:appointment.updated`, `hms:lab.updated`, `hms:stock.low`, `hms:invoice.paid`) to org room `hospital:${organizationId}` from backend services.
   - Hook in frontend calls `queryClient.invalidateQueries(...)` — zero polling, instant OPD waiting room & lab worklist updates.
4. **Keep URL-Driven Table Filters & Debounced Search**:
   - Sync page/search/status/date filters with `useSearchParams` + existing `@shared/hooks/useDebounce`.
   - Use **cursor/keyset pagination** later if any tenant crosses >100k rows on `hms_stock_movements`, `hms_appointments`, or `hms_invoices`.
5. **Type Parity Check**:
   - Add a lightweight CI/script check (or generate types from Zod/Supabase `gen:types`) so `Client/src/modules/hospital/types.ts` cannot drift from `Server/src/types/hospital.ts`.

### P4 — Security, RLS & Operational Readiness
- **Replace permissive RLS (`USING (true)`)** when hardening production with real tenant policies tied to `organization_id` / JWT claims (and verify `service_role` bypass only inside trusted server code).
- **Audit logging for sensitive clinical actions** (viewing/exporting medical history, modifying/cancelling invoices, issuing refunds, adjusting pharmacy stock, entering/editing lab results) — write append-only records to `hms_audit_logs` (or Vishray's existing activity log pipeline).
- **PHI/PII Protection**: Ensure signed short-lived URLs for uploaded lab reports/scans; never log patient names, mobiles, or diagnoses in info logs; rate-limit `/api/hospital/public/*` and OTP endpoints.

---

## 5. Phased Implementation Roadmap (For Claude & Team)

### Phase 1 — Stabilize Foundation & Eliminate Bottlenecks *(1–2 days)*
- [ ] Add migration `099_hospital_atomic_rpcs.sql` (`hms_counters`, `fn_hms_next_number`, `fn_hms_dispense_stock`, `fn_hms_adjust_stock`, `fn_hms_create_invoice`, `fn_hms_record_payment`, `fn_hms_reschedule_appointment`, `fn_hms_dashboard_stats`, `fn_hms_billing_summary`, overlap exclusion constraint, `inventory_item_id` FK, immutable stock-movement trigger).
- [ ] Extract `Server/src/services/hospital/hospitalCore.ts` and migrate existing 9 HMS services to reuse it + call the atomic RPCs.
- [ ] Replace `console.error` in HMS controllers with structured error handler + `pino`.
- [ ] Add unit/integration tests for: concurrent UHID/invoice numbering, double-booking overlap rejection, concurrent FEFO dispense, paisa rounding, and cross-tenant isolation.

### Phase 2 — Complete Core Web Pages & React Query Layer *(3–5 days)*
- [ ] Create `Client/src/modules/hospital/shared/` (dedupe `HospitalPager`/`HmsPagination`, `HospitalModal`, `PatientPicker`, formatters) and `hooks/useHospitalQueries.ts`.
- [ ] Complete remaining pages already wired in [hospital.routes.tsx](file:///d:/coding%20projects/my-web-base-project/Client/src/app/routes/hospital.routes.tsx):
  1. Patients: `PatientFormPage`, `PatientDetailPage` (unified timeline tab: visits, Rx, lab, invoices, contacts)
  2. Appointments: `AppointmentListPage`, `TodayQueuePage` (one-click check-in/start/complete), `AppointmentCalendarPage`
  3. Doctors & Departments: `DoctorListPage`, `DoctorDetailPage`, `DoctorSchedulePage`, `DepartmentListPage`
  4. Prescriptions: `PrescriptionListPage`, `PrescriptionDetailPage`, `FollowUpsPage`
  5. Lab: `LabOrderDetailPage` (result entry + abnormal flags), `LabTestCatalogPage`
  6. Pharmacy: `InventoryListPage`, `InventoryDetailPage`, `DispensePage`, `LowStockPage`, `ExpiringStockPage`, `StockMovementsPage`
  7. Billing: `InvoiceDetailPage` (print + payment/refund), `OutstandingPage`, `RevenueSummaryPage`
- [ ] Add Socket.IO room invalidation (`hospital:{orgId}`) for OPD queue, lab worklist, and dashboard stats.

### Phase 3 — High-Value `aNquest+` Feature Parity *(4–6 days)*
- [ ] **Rich Lab Reports**: `hms_lab_report_templates` + parameter/culture/radiology UI + printable PDF.
- [ ] **Medicine Master & Autocomplete**: `hms_medicine_compositions`, `hms_medical_terms`, `pg_trgm` autocomplete endpoint for prescription composer (with Redis/in-memory LRU caching on global catalog).
- [ ] **Unified Print/PDF Service**: Prescription, Invoice, Lab Report, Appointment Slip -> cached Cloudinary PDF (`pdf_url`).
- [ ] **Bulk CSV/Excel Import**: Lab tests, medicine catalog, inventory opening stock (validated via Zod, chunked inserts, row-level error report).
- [ ] **Notifications & Scheduled Jobs** (register under `Server/src/jobs/hospitalJobs.ts`, env-gated like existing jobs):
  - Appointment reminders (WhatsApp / Email / SMS via existing Vishray services)
  - Follow-up reminders
  - Daily low-stock & near-expiry digest to pharmacy managers
  - Lab result ready notification

### Phase 4 — External Surfaces (Public Links & Patient App) *(Optional / Post-MVP)*
- [ ] **Public Endpoints (`/api/hospital/public/*`)**: token-gated read-only Rx/Invoice/Lab PDF view + public doctor booking flow + doctor reviews/ratings.
- [ ] **Patient Mobile App API (`/api/hospital/patient-portal/*`)**: separate OTP JWT scope (`patient_accounts`, `patient_account_links` -> `hms_patients.user_id`), rate-limited, supporting family multi-profile switching.
- [ ] **Security & Scale Hardening**: real Postgres RLS policies, `hms_audit_logs`, keyset pagination for >100k-row tables, DB query `EXPLAIN ANALYZE` review, and load test (concurrent bookings + dispenses).

---

## 6. Performance & Scalability Targets

| Metric | Target | How Guaranteed |
| --- | --- | --- |
| Dashboard stats API | `< 120 ms` p95 | Single `fn_hms_dashboard_stats` RPC + optional 15–30s org cache |
| Patient/Drug typeahead | `< 80 ms` p95 | `pg_trgm` GIN indexes + `LIMIT 20` + 250ms debounce |
| Appointment double-booking / overlap | `0` race errors | GiST `tstzrange` exclusion constraint in Postgres |
| Document numbering collisions | `0` retries/errors | `hms_counters` atomic upsert RPC |
| Concurrent FEFO pharmacy dispense | `0` negative/drifted stock | `FOR UPDATE` row locking inside `fn_hms_dispense_stock` RPC + immutable ledger |
| Tenant isolation | `100%` scoped | `organization_id` required in every query/RPC + Phase 4 RLS |
| Client tab-switch latency | Near-instant | React Query cache + Socket.IO targeted invalidation |

---

## 7. Quick Checklist for Every New HMS PR / Task
1. Does it reuse `hospitalCore.ts`, `authz.hospital.*`, and existing Vishray infra (`whatsappService`, `emailService`, `notificationSocketService`, `queryClient`, `@shared/components/ui/*`)?
2. Are multi-row writes or financial/stock updates wrapped in a **single Postgres RPC** rather than sequential HTTP calls?
3. Does every table query lead with `organization_id` and avoid unbounded `FETCH_CHUNK` loops?
4. Are inputs validated with Zod at the route boundary and outputs stripped of unintended columns?
5. Are `Client/src/modules/hospital/types.ts` and `Server/src/types/hospital.ts` kept in sync?
6. Do `npm run lint` and `tsc --noEmit` / `npm run build` pass in both `Client` and `Server`?
