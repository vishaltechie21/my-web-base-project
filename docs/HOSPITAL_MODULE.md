# Hospital Management (HMS) Module

A fourth module alongside CRM, HRMS and Accounts. It covers the OPD flow end to
end: patient registration, doctor scheduling and appointments, prescriptions,
laboratory, pharmacy stock, and billing.

---

## 1. Setup — do this first

The module will not work until its two migrations are applied.

**Via the Supabase Dashboard** (SQL Editor → New query → paste → Run), in order:

1. `Server/supabase/migrations_old/097_hospital_module_core_schema.sql`
2. `Server/supabase/migrations_old/098_hospital_inventory_stock_rollup.sql`

**Or via the CLI**, from the repo root:

```powershell
npm run db:push:dev
```

Then grant access. The module is gated by **both** a feature and a permission:

- Feature: `hospital`
- Permission: `module_access_hospital` (plus the finer ones below)

Administrators and organization owners see the module without an explicit
grant. Everyone else needs the `hospital` feature plus at least one hospital
permission; the per-route authorizers narrow it from there. Grants are managed
in the existing permission UI, which now shows a **Hospital Management** section.

---

## 2. Why the schema looks the way it does

### The user table is shared — as required

There is exactly one identity table, `users`, for every module. Hospital
**staff** (doctors, nurses, lab techs, pharmacists, cashiers) are ordinary
`users` rows. A doctor is a `users` row **plus** an `hms_doctors` clinical
profile holding registration number, specialization, qualifications and fees.
Creating a doctor attaches a profile to an existing user; it never inserts into
`users`. `hms_doctors.user_id` is `UNIQUE`, so a user cannot have two profiles.

### Patients are not users — and this was forced by the schema

`users` has `email NOT NULL UNIQUE` and a hierarchy-validation trigger on every
insert. Patients frequently share a phone number, often have no email, and have
no place in a reporting hierarchy. Putting them in `users` would mean
fabricating unique emails for walk-in patients. So patients live in
`hms_patients`, with an **optional** `user_id` for a future patient portal login.
Identity is `(organization_id, uhid)`, with the UHID generated server-side.

### Multi-tenancy

Every `hms_*` table carries `organization_id uuid NOT NULL REFERENCES users(id)`,
matching the convention the `acc_*` tables already use. Every index leads with
`organization_id`. Isolation is enforced in the service layer; RLS is enabled
with permissive policies, consistent with the rest of this codebase (see the
README note about RLS being deferred until production).

---

## 3. Problems in the reference system that were fixed here

The reference project (aNquest+) was read from Google Drive and used as the
domain model. These are the places this implementation deliberately diverges —
each one was a real defect that would have cost data quality later.

| Reference behaviour | Problem | What this module does |
|---|---|---|
| `patients.age` stored as an integer | Goes stale every birthday | Stores `date_of_birth` as the source of truth and computes age on read; `age_years` is only a fallback for walk-ins who don't know their DOB |
| `appointments.department` free-text | Needed a name resolver, can't be joined or reported on | Real `department_id` foreign key |
| `prescriptions.medications` one JSON blob | Cannot query "who is on drug X", cannot report | Normalised into `hms_prescription_items` |
| `invoices.items` one JSON blob | Same | Normalised into `hms_invoice_items` |
| `invoices.prescription_id UNIQUE` | Forces 1:1 invoice↔prescription, so a patient can never be billed for a lab order or an OTC pharmacy sale | Constraint removed; invoices carry an `encounter_type` instead |
| No `organization_id` on patients/inventory | Tenancy derived through a chain of `admin_id`/`parent_id` | `organization_id` on every table |

### Correctness guarantees added at the database level

- **Double-booking is impossible.** A partial unique index on
  `(doctor_id, scheduled_at)` excluding cancelled/no-show rows. The service
  catches the `23505` violation and returns `409` — it never does a
  SELECT-then-INSERT, which races under load.
- **`amount_due` is a generated column**, `grand_total - amount_paid`. It cannot
  drift and is never written by the application.
- **Stock is an append-only ledger.** Every movement writes an `hms_stock_movements`
  row and adjusts the batch through one private helper, so the ledger and the
  balance can't disagree.
- **FEFO dispensing** (first-expiry-first-out) via a partial index on
  `(organization_id, item_id, expiry_date) WHERE quantity_on_hand > 0`. If stock
  is short the request fails with `409` and **nothing is mutated**; partial
  allocations are rolled back by compensating writes.

### The inventory rollup (old migration 098)

PostgREST cannot `GROUP BY`, so listing items with their stock originally meant
loading every item and every batch into Node and aggregating in memory — on the
busiest screen in the module. Old migration 098 keeps `total_quantity`,
`batch_count` and `nearest_expiry` on the item row, maintained by a trigger on
`hms_inventory_batches`. Reads become one indexed, paginated, sortable query.

Two further columns are **generated** from those, because PostgREST cannot
filter or sort on a comparison between two columns either:

- `is_low_stock` — `reorder_level > 0 AND total_quantity <= reorder_level`
- `stock_deficit` — how far below the reorder level the item has fallen

So the low-stock screen is one query that Postgres filters, sorts (worst
shortfall first) and pages itself, served by
`idx_hms_inventory_items_low_stock`. The ordering is correct across page
boundaries, not just within a page.

All five columns are derived data: the trigger and the generated expressions
own them, and the application never writes them.

---

## 4. Tables

17 tables, all prefixed `hms_` (matching the `acc_` and `hrms_` conventions):

`hms_departments`, `hms_doctors`, `hms_patients`, `hms_patient_contacts`,
`hms_doctor_availability`, `hms_appointments`, `hms_prescriptions`,
`hms_prescription_items`, `hms_lab_tests`, `hms_lab_orders`,
`hms_lab_order_items`, `hms_inventory_items`, `hms_inventory_batches`,
`hms_stock_movements`, `hms_invoices`, `hms_invoice_items`, `hms_payments`.

Server-generated identifiers, all per-organization and retried on collision:
UHID `UH######`, appointment `APP` + date + sequence, prescription `RX` + date +
sequence, lab order `LAB` + date + sequence.

---

## 5. API

All routes are under `/api/hospital`, all require a JWT, and every route is
gated by an `authz.hospital.*` middleware.

| Group | Endpoints |
|---|---|
| `dashboard` | `GET /stats` |
| `patients` | `GET /` · `POST /` · `GET /:id` · `PUT /:id` · `DELETE /:id` (soft) · `GET /:id/history` · `POST /:id/contacts` · `PUT /contacts/:contactId` · `DELETE /contacts/:contactId` |
| `appointments` | `GET /` · `POST /` · `GET /today` · `GET /:id` · `PUT /:id` · `POST /:id/status` · `POST /:id/reschedule` · `POST /:id/cancel` |
| `doctors` | `GET /` · `POST /` · `GET /:id` · `PUT /:id` · `DELETE /:id` · `GET /:id/availability` · `POST /:id/availability` · `PUT /availability/:availId` · `DELETE /availability/:availId` · `GET /:id/slots?date=` |
| `departments` | `GET /` · `POST /` · `GET /:id` · `PUT /:id` · `DELETE /:id` |
| `prescriptions` | `GET /` · `POST /` · `GET /follow-ups` · `GET /:id` · `PUT /:id` · `POST /:id/status` |
| `lab` | `GET|POST /tests` · `PUT|DELETE /tests/:id` · `GET /orders` · `POST /orders` · `GET /orders/worklist` · `GET /orders/:id` · `POST /orders/:id/status` · `PUT /orders/items/:itemId/result` |
| `pharmacy` | `GET|POST /items` · `GET|PUT|DELETE /items/:id` · `GET /items/low-stock` · `POST /batches` · `GET /batches/expiring` · `POST /dispense` · `POST /stock-adjust` · `GET /movements` |
| `billing` | `GET /invoices` · `POST /invoices` · `GET /invoices/outstanding` · `GET /invoices/:id` · `PUT /invoices/:id` · `POST /invoices/:id/cancel` · `POST /invoices/:id/payments` · `POST /invoices/:id/refund` · `GET /summary` |

Responses follow the existing envelope: `{ success: true, data }` or
`{ success: false, error }`. Lists are paginated (default 25, capped 100) and
return `{ data, total, page, limit }`.

Conventions worth knowing:

- Static segments are always registered before `/:id`, so `/today`,
  `/follow-ups`, `/worklist`, `/outstanding` and `/low-stock` resolve correctly.
- Appointment status changes go only through `/status`, `/cancel` and
  `/reschedule`. `PUT /:id` cannot write `status`, so validation can't be bypassed.
- Reschedule inserts the replacement **before** cancelling the original, so a
  slot conflict leaves the existing booking intact.
- Administrators may target another organization with `?organizationId=`;
  every other role is pinned to their own. The organization is never read from
  the request body for scoping.

---

## 6. Client

- Module lives in `Client/src/modules/hospital/`, alias `@hospital`.
- Routes in `Client/src/app/routes/hospital.routes.tsx`, paths listed in
  `routePatterns.ts` as `HOSPITAL_ROUTE_PATHS`.
- Sidebar: `Client/src/app/layout/HospitalSidebarNav.tsx`.
- API client: `Client/src/shared/api/hospitalApi.ts` — returns unwrapped `data`
  and throws on failure.
- Types: `Client/src/modules/hospital/types.ts`, mirroring
  `Server/src/types/hospital.ts` (this project duplicates types rather than
  sharing a package).

**One shape worth knowing, because the two sides must agree:** a doctor returns
its identity **nested**, as `doctor.user.name`, not flattened to
`doctor.user_name`. A doctor has no identity of its own — the name, email and
phone live on the shared `users` row — so the nested object says where they
come from, and `doctor.name` is never a valid read. Appointments go the other
way and *are* flattened (`patient_name`, `doctor_name`), because there the
fields are a denormalised convenience on a list row rather than a whole
identity. If you change either, change both files together.

---

## 7. Known limits and deliberate omissions

- **No IPD.** The reference system is OPD/clinic only — it has no wards, beds or
  admissions, so none were invented here. `hms_invoices.encounter_type` already
  accepts `'ipd'`, so that extension is clean when wanted.
- **Lab worklist priority ordering.** `priority` is text and PostgREST cannot
  `ORDER BY` a `CASE`, so ordering is exact within a page but a `stat` can trail
  an `urgent` across a page boundary. A Postgres enum for priority would fix it.
- **Slot generation assumes UTC.** `hms_doctor_availability.start_time` is a bare
  `time` and no clinic timezone is stored, so wall-clock times are anchored to
  the requested date in UTC. If a clinic timezone is ever stored,
  `expandRecurring` in `hospitalDoctorService.ts` is the one place to change.
- **No database transactions.** The Supabase JS client has none, so multi-row
  writes (prescription + items, invoice + items, dispense) use compensating
  deletes on failure. Moving these to Postgres functions would make them atomic.
- **`head_doctor_id` is not validated** against the organization on department
  create/update.
- **The patient form is stricter than the database.** The DB requires *at least*
  one of `date_of_birth` / `age_years`; the form asks for exactly one, since
  storing both is redundant. A record that already carries both (an import, or
  a write from another client) therefore opens with the date kept and the age
  dropped, so it stays editable rather than failing its own validation.
