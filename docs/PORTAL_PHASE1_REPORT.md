# HRMS Employee Portal & Self-Service — Phase 1 Report

## Executive Summary
This document summarizes the complete implementation of the **Employee Portal & Self-Service** area within the HRMS module (`src/modules/hrms`) on branch `feature-employee-portal`.

All UI components and pages have been aligned with the Vishray enterprise UI design system shown in the live screenshot:
- **Primary Color:** `#20AE9B` (`teal-600`, `hover:bg-teal-700`, `bg-teal-50`, `text-teal-700`)
- **Typography & Headers:** Clean hierarchical typography with `PageHeader` (breadcrumb, icon badge, title, subtitle, and primary actions).
- **Buttons:** Bold action pills with icons (`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 transition shadow-sm active:scale-95`).
- **Tables & Lists:** Clean `DataTable` headers (`uppercase tracking-wider text-[11px] font-semibold text-neutral-500 bg-neutral-50/80`), rounded card wrappers, and responsive mobile card fallbacks.
- **Modals & Drawers:** Responsive bottom-sheet (<768px) and centered dialog (≥768px) pattern.

---

## 1. Scope of Implementation

### A. Admin Side: "Portal Setup" (`/hrms/portal/*`)
Guarded by `PortalAdminGuard` (strictly allows only `administrator`, `organization`, and `hr` roles):
1. **General & Branding (`/hrms/portal/general`)**: Portal name, welcome banner message, primary color picker, company logo, support contact email.
2. **Modules & Access (`/hrms/portal/modules`)**: Toggles for attendance, leaves, documents, helpdesk, directory, plus role access matrix (`agent`, `user`, `manager`, `hr`).
3. **Profile Workflows (`/hrms/portal/workflows`)**: Direct edit fields vs. approval-required fields (with manager/HR chain).
4. **Announcements & Policies (`/hrms/portal/announcements`)**: Department targeting rules, pinned notices limit, and policy compliance upload manager.
5. **Helpdesk & Alerts (`/hrms/portal/helpdesk`)**: Category manager, SLA response hours by severity (low/med/high/urgent), notification channel toggles.
6. **Dashboard & Calendar (`/hrms/portal/dashboard`)**: Widget visibility toggles and holiday calendar preview.
7. **Audit Log (`/hrms/portal/audit`)**: Real-time read-only change history table showing changed keys, previous/new values, timestamps, and admin users.

### B. Employee Side: "Self-Service" (`/hrms/me/*`)
Accessible by all authenticated users:
1. **Home (`/hrms/me`)**: Active workspace greeting, live clock, one-click attendance check-in/out widget, KPI summary cards, quick action shortcuts, announcements, and compliance reminders.
2. **My Profile (`/hrms/me/profile`)**: Personal details, direct edit form (phone, bio, addresses), approval request modal for sensitive fields (name, bank account, PAN, Aadhaar).
3. **My Attendance (`/hrms/me/attendance`)**: Clock-in/out actions, monthly attendance summary cards, and calendar view.
4. **My Leaves (`/hrms/me/leaves`)**: Leave balance cards, history table, and responsive leave application modal.
5. **My Documents (`/hrms/me/documents`)**: Category pills, responsive upload modal, file previews, downloads, and deletion confirmation dialog.
6. **My Requests (`/hrms/me/requests`)**: Unified requests feed merging leaves and helpdesk tickets with status filtering and inspection modal.
7. **Helpdesk (`/hrms/me/helpdesk`)**: Ticket list, status/priority filters, raise ticket modal, and live conversation thread drawer.
8. **Directory (`/hrms/me/directory`)**: Searchable colleague directory with role filters, Table/Card views, and profile view modal.
9. **Policies (`/hrms/me/policies`)**: Official company handbook library, compliance status badges, PDF viewer links, and digital acknowledgement sign-off.
10. **Settings (`/hrms/me/settings`)**: Theme switcher, notification preferences, password update, and session controls.

---

## 2. Database Migration & Audit Trail

**File:** `Server/supabase/migrations/20261115_portal_settings.sql`

- **`portal_settings`**: Key-value JSONB store partitioned by `organization_id` with full RLS.
- **`portal_settings_audit`**: Audit trail recording `setting_key`, `old_value`, `new_value`, `changed_by`, `changed_at`.
- **`portal_settings_audit_logs`**: Backward-compatible view aliasing `portal_settings_audit`.
- **`policy_acknowledgements`**: Separate table (`id`, `organization_id`, `policy_id`, `user_id`, `acknowledged_at`, `unique(policy_id, user_id)`) with tenant-isolated RLS.
- **Timeline Integration**: Configuration updates in `portalSettingsController.ts` emit audit events to `portal_settings_audit` as well as the standard `timeline_events` audit table (`event_type: 'portal_settings_updated'`).

---

## 3. Server-Side Enforcement (Correction 5)

Enforced in `Server/src/controllers/userController.ts` (`updateEmployeeProfile`):
- When a caller with the `employee` role (or updating own profile without admin/HR role) attempts to update fields:
  - If field is in `approval_required_fields` (e.g. `bank_account`, `pan_number`, `name`): returns HTTP 403 (`{ success: false, error: "Modification requires management and HR approval", requires_approval: true }`).
  - If field is not in `direct_edit_fields`: returns HTTP 403 (`{ success: false, error: "Field is restricted by organization policy" }`).

---

## 4. Verification Results

| Target | Command | Result |
|---|---|---|
| **Client Type-Check & Bundle Build** | `cd Client; npm run build` (`tsc -b && vite build`) | **0 Errors (Exit Code 0)** — All 2,396 modules transformed cleanly |
| **Server Type-Check** | `cd Server; npm run type-check` (`tsc --noEmit`) | **0 Errors (Exit Code 0)** |
