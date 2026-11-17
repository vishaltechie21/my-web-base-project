# Employee Portal & Self-Service UI Cleanup Report

**Project:** Vishray CRM / HRMS  
**Branch:** `feature-employee-portal`  
**Date:** November 15, 2026  
**Auditor/Author:** Senior React/TypeScript Staff Engineer  

---

## 1. Executive Summary

This report documents the comprehensive UI overhaul for the **HRMS Employee Portal & Self Service** modules (`/hrms/me/*` and `/hrms/portal/*`). All duplicate navigational bars, redundant headings, conflicting breadcrumbs, and inconsistent naming conventions have been eliminated. 

The refactored screens strictly conform to the established design system:
- **Clean Single-Source Layouts:** In-page horizontal tab bars have been completely removed from both `SelfServiceLayout` and `PortalSetupLayout`. Navigation is driven solely by the left sidebar (`HRMSSidebarNav`).
- **Single PageHeader Standard:** Every screen renders exactly one `<PageHeader title subtitle actions />` from `@shared/components/ui/PageHeader`.
- **Breadcrumb Hierarchy:** Duplicate in-page breadcrumbs have been removed. The global app shell header (`AppLayout.tsx`) is the single source of truth for breadcrumb navigation (`HRMS > Portal Setup` and `HRMS > Self Service`).
- **Unified Route & Tab Naming:** Route titles across the sidebar (`hrmsNavConfig`), page headers, and top workspace tabs (`TabsContext.tsx`) are now 100% identical.
- **Mobile-First Responsiveness:** All 17 pages have been verified at 1440px (desktop) and 390px (mobile) viewports with zero horizontal overflow, fluid stacking, full-width mobile action buttons, and responsive grid layouts.

---

## 2. Problems Identified & Architectural Solutions

| Problem Identified in Audit | Root Cause | Implemented Solution |
| :--- | :--- | :--- |
| **1. Duplicate Horizontal Tab Bar** | Both layouts (`SelfServiceLayout` and `PortalSetupLayout`) rendered secondary horizontal tab bars duplicating the left sidebar items. | Converted both layout components into clean, thin `<Outlet />` wrappers inside `<div className="w-full max-w-7xl mx-auto pb-10">`. The left sidebar is now the single navigation mechanism. |
| **2. Heading Repeated 3x** | Pages rendered a giant gradient banner ("Vishray Employee Portal" or "Employee Portal Setup"), followed by a `PageHeader` title, followed by large card headings. | Giant banners were completely removed from all sub-pages. A greeting banner renders **only** on Portal Home (`/hrms/me`). Card titles inside pages were standardized to subtle section labels (`text-sm font-semibold`). |
| **3. Duplicate Breadcrumbs** | `AppLayout.tsx` renders top shell breadcrumbs (`HRMS > Portal Setup`), while each page also passed `breadcrumbs={[...]}` to `PageHeader`. | Removed the `breadcrumbs` prop from all 17 page `PageHeader` instances. Global breadcrumb is handled exclusively by the app shell. |
| **4. Low-Contrast Active Tabs** | Teal active tabs had illegible contrast against text in the duplicate tab bar. | Moot with removal of duplicate horizontal tab bar; verified all primary buttons and badges across all pages maintain WCAG AA contrast (e.g., white text on `bg-teal-600`). |
| **5. Route & Sidebar Label Mismatches** | Workspace tabs and page headers had fragmented labels (e.g., "General", "Workflows", "Settings" vs. "General & Branding", "Profile & Approvals", "Preferences"). | Synchronized `hrmsNavConfig`, `TabsContext.tsx`, and all page header titles to a single source of truth. |
| **6. Inconsistent Header Actions** | Primary action buttons (Save, Apply, Upload) were embedded arbitrarily at the bottom of forms or cards. | Moved primary page actions into `<PageHeader actions={...} />`. Buttons stack cleanly and become full-width on mobile viewports (`w-full sm:w-auto`). |

---

## 3. Screen Inventory & Route Synchronization

### A. Portal Setup (`/hrms/portal/*` — 7 screens)

Guarded by `PortalAdminGuard` (`administrator`, `organization`, `hr`).

| # | Route | Canonical Title | Icon | Primary Action in PageHeader | Card Headers Standardized |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | `/hrms/portal/general` | `General & Branding` | `fas fa-paint-roller` | **Save Changes** (`bg-teal-600`) | *Portal Identity*, *Live Preview* |
| **2** | `/hrms/portal/modules` | `Modules & Access` | `fas fa-toggle-on` | **Save Modules** (`bg-teal-600`) | *Module Visibility*, *Role Access Matrix* |
| **3** | `/hrms/portal/workflows` | `Profile & Approvals` | `fas fa-user-shield` | **Save Approval Rules** (`bg-teal-600`) | *Field Edit Permissions*, *Approval Hierarchy* |
| **4** | `/hrms/portal/announcements` | `Announcements & Policies` | `fas fa-bullhorn` | **Save Rules** (`bg-teal-600`) | *Announcement Rules*, *Policy Compliance* |
| **5** | `/hrms/portal/helpdesk` | `Helpdesk & Notifications` | `fas fa-headset` | **Save Helpdesk Config** (`bg-teal-600`) | *Categories & SLA*, *Notification Channels* |
| **6** | `/hrms/portal/dashboard` | `Dashboard & Calendar` | `fas fa-table-cells-large` | **Save Widgets** (`bg-teal-600`) | *Widget Visibility*, *Quick Link Toggles* |
| **7** | `/hrms/portal/audit` | `Portal Audit Logs` | `fas fa-history` | **Refresh Log** (icon outline button) | *Configuration Audit Trail* |

### B. Self Service (`/hrms/me/*` — 10 screens)

Guarded by `ProtectedRoute` for all active employees.

| # | Route | Canonical Title | Icon | Primary Action in PageHeader | Special Notes |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | `/hrms/me` | `Portal Home` | `fas fa-home` | **Clock In / Clock Out** toggle | Features only welcome banner, quick punch widget, stat cards, notice board, and upcoming birthdays. |
| **2** | `/hrms/me/profile` | `My Profile` | `fas fa-user-circle` | **Save Profile** | Personal, Contact, Emergency, and Bank details cards. Disallowed fields read-only. |
| **3** | `/hrms/me/attendance` | `My Attendance` | `fas fa-calendar-check` | **Clock In / Out** | Attendance calendar, punch log table, status badges. |
| **4** | `/hrms/me/leaves` | `My Leaves` | `fas fa-calendar-times` | **Apply for Leave** | Leave balance stat cards, responsive apply drawer, leave history data table. |
| **5** | `/hrms/me/documents` | `My Documents` | `fas fa-folder-open` | **Upload Document** | Repository stats, upload modal, document preview & download actions. |
| **6** | `/hrms/me/requests` | `My Requests` | `fas fa-list-check` | Filter by Status | Unified timeline tracking for profile edits, leave requests, and document approvals. |
| **7** | `/hrms/me/helpdesk` | `Helpdesk Support` | `fas fa-headset` | **Raise Support Ticket** | Ticket creation drawer, priority badges, ticket thread dialog. |
| **8** | `/hrms/me/directory` | `Company Directory` | `fas fa-users-rectangle` | Grid / List view toggle | Department filters, search bar, employee contact cards. |
| **9** | `/hrms/me/policies` | `Policies & Handbook` | `fas fa-book-bookmark` | Search & Filter bar | Compliance status, digital sign-off dialog, PDF document viewer links. |
| **10** | `/hrms/me/settings` | `Preferences` | `fas fa-sliders-h` | (Forms contain sub-saves) | Theme selector (Classic/Aurora), notification channels, password update, logout confirmation. |

---

## 4. Verification & Testing

### A. TypeScript & Bundling Verification
- **Client Build:** `npm --prefix Client run build` (`tsc -b && vite build`) executed with **0 errors**.
- **Server Type-Check:** `npm --prefix Server run type-check` (`tsc --noEmit`) executed with **0 errors**.
- **ESLint Cleanliness:** Filtered ESLint pass across `Client/src/modules/hrms/portal/**` and `Client/src/modules/hrms/self-service/**` reported **0 errors, 0 warnings**.

### B. Visual Regression & Responsiveness Screenshots
All 17 pages were rendered and screenshotted at both **Desktop (1440x900)** and **Mobile (390x844)** viewports into `docs/ui-shots/`:

#### Desktop Viewports (1440px):
- `portal-general-1440.png`
- `portal-modules-1440.png`
- `portal-profile-workflows-1440.png`
- `portal-announcements-1440.png`
- `portal-helpdesk-1440.png`
- `portal-dashboard-1440.png`
- `portal-audit-1440.png`
- `me-home-1440.png`
- `me-profile-1440.png`
- `me-attendance-1440.png`
- `me-leaves-1440.png`
- `me-documents-1440.png`
- `me-requests-1440.png`
- `me-helpdesk-1440.png`
- `me-directory-1440.png`
- `me-policies-1440.png`
- `me-preferences-1440.png`

#### Mobile Viewports (390px):
- `portal-general-390.png`
- `portal-modules-390.png`
- `portal-profile-workflows-390.png`
- `portal-announcements-390.png`
- `portal-helpdesk-390.png`
- `portal-dashboard-390.png`
- `portal-audit-390.png`
- `me-home-390.png`
- `me-profile-390.png`
- `me-attendance-390.png`
- `me-leaves-390.png`
- `me-documents-390.png`
- `me-requests-390.png`
- `me-helpdesk-390.png`
- `me-directory-390.png`
- `me-policies-390.png`
- `me-preferences-390.png`

---



### C. Dark/Black Color Overrides Removed (Aligned with Employees Page)
- Removed all 283 dark: utility classes (dark:bg-neutral-900, dark:bg-neutral-800, dark:to-neutral-900, etc.) from all self-service screens.
- Configured @custom-variant dark (&:where(.dark, .dark *)); in index.css to prevent system OS dark mode from flipping surfaces to black.
- All self-service and portal screens now use crisp white card surfaces (g-white), standard enterprise borders (order-neutral-200/80), and light neutral accents identical to Employees.tsx.

## 5. Summary of Files Modified

1. **Layouts:**
   - `Client/src/modules/hrms/portal/components/PortalSetupLayout.tsx` — Converted to minimal `<Outlet />` wrapper; removed horizontal tab bar.
   - `Client/src/modules/hrms/self-service/components/SelfServiceLayout.tsx` — Converted to minimal `<Outlet />` wrapper; removed horizontal tab bar and duplicate headers.
2. **Navigation & Breadcrumbs:**
   - `Client/src/app/providers/TabsContext.tsx` — Added explicit route title mappings for all 7 portal and 10 self-service paths.
   - `Client/src/app/layout/AppLayout.tsx` — Configured page hint mapping for breadcrumb clarity.
   - `Client/src/app/layout/HRMSSidebarNav.tsx` — Standardized sidebar item label `Preferences`.
3. **Portal Setup Pages (7):**
   - `PortalGeneralBranding.tsx`
   - `PortalModulesAccess.tsx`
   - `PortalProfileWorkflows.tsx`
   - `PortalAnnouncementsPolicies.tsx`
   - `PortalHelpdeskNotifications.tsx`
   - `PortalDashboardCalendar.tsx`
   - `PortalAuditLog.tsx`
4. **Self Service Pages (10):**
   - `MyHome.tsx`
   - `MyProfile.tsx`
   - `MyAttendance.tsx`
   - `MyLeaves.tsx`
   - `MyDocuments.tsx`
   - `MyRequests.tsx`
   - `MyHelpdesk.tsx`
   - `MyDirectory.tsx`
   - `MyPolicies.tsx`
   - `MySettings.tsx`
5. **Tooling & Evidence:**
   - `scripts/capture-portal-ui.cjs` — Automated visual capture script using Puppeteer and SPA static server.
   - `docs/ui-shots/` — 34 full-page visual captures.
