# Employee Portal & Self-Service — Architecture Audit (Phase 0)

Date: 2026-11-15  
Branch: `feature-employee-portal`  
Status: Phase 0 Complete — Ready for Phase 1  

---

## 1. Employee Auth, Detection & Route Guarding Audit

| Mechanism | File Path | Description & Role Detection Details |
| :--- | :--- | :--- |
| **Auth Provider & Session** | `Client/src/core/auth/AuthProvider.tsx`<br>`Client/src/core/auth/auth-context.tsx` | Resolves authenticated session (`UnifiedSession`), JWT token, `user.id`, `user.email`, `user.role`. Restores session from localStorage / sessionStorage with timeout handling. |
| **Role Definition** | `Client/src/shared/types/db/enums.ts`<br>`Client/src/shared/types/user.ts` | `CrmRole = 'administrator' \| 'super_admin' \| 'sub_admin' \| 'user' \| 'organization' \| 'manager' \| 'agent' \| 'hr' \| 'other' \| 'channel_partner' \| 'independent_agent'`. |
| **Employee Role Detection** | `Client/src/app/layout/HRMSSidebarNav.tsx`<br>`Client/src/shared/utils/resolveHomeRoute.ts` | **Employee / Individual Contributor** is detected by:<br>• `isEmployeeRole = profile.role === 'user' \|\| profile.role === 'agent' \|\| profile.role === 'other'`<br>• `hasPersonalHrmsEntitlement(profile, hasFeature)`: Checks for explicit `personal_hrms` feature grant.<br>**Admin / HR roles**: `isAdministrator = profile.role === 'administrator'`, `isOrganization = profile.role === 'organization'`, `isHr = profile.role === 'hr'`. |
| **HRMS Module Guard** | `Client/src/app/routes/guards/HrmsModuleGuard.tsx` | Protects `/hrms/*` routes. Validates that user has `hrms` or `personal_hrms` feature entitlement before allowing access. |
| **Authorized Route Guard** | `Client/src/app/routes/guards/AuthorizedRoute.tsx` | Fine-grained route protection using permission checks (`hasPermission`) and feature checks (`hasFeature`). Admin portal routes (`/hrms/portal/*`) will require `admin_portal` check: `isAdministrator \|\| isOrganization \|\| isHr`. Employees are strictly blocked from `/hrms/portal/*`. |
| **HRMS Layout & Nav** | `Client/src/app/layout/HRMSSidebarNav.tsx`<br>`Client/src/app/layout/AppLayout.tsx` | App shell layout. HRMSSidebarNav conditionally renders sidebar tabs based on role. Portal setup will be under `/hrms/portal/*` (admin-only), and Employee Self-Service will be under `/hrms/me/*` (visible to all HRMS-entitled members). |

---

## 2. Feature & Page Status Audit

### (A) Admin Side: Portal Setup (`/hrms/portal/*`)

| # | Portal Setup Page | Status | File Path (Target / Existing) | What to Reuse / Implementation Plan |
| :- | :--- | :--- | :--- | :--- |
| **1** | **General & Branding** | `Missing` | Target: `@hrms/portal/pages/PortalGeneralBranding.tsx` | Reuse `@shared/components/Avatar`, `@shared/components/ui/PageBanner`, file upload endpoint `/api/upload`. Configure portal title, welcome message, primary/secondary brand colors, logo URL. |
| **2** | **Modules & Access** | `Missing` | Target: `@hrms/portal/pages/PortalModulesAccess.tsx` | Reuse toggle card and matrix patterns from `@admin/permissions/pages/PermissionsPage.tsx`. Configure visibility toggles for Attendance, Leave, Payslip (hidden placeholder), Documents, Helpdesk, Directory, and per-role permission access matrix. |
| **3** | **Profile Edit Rules & Approval Workflows** | `Missing` | Target: `@hrms/portal/pages/PortalProfileWorkflows.tsx` | Reuse field list from `Client/src/shared/types/user.ts`. Configure self-editable fields (phone, address, emergency contact) vs HR-approval-required fields (bank account, name, designation) and approval chains. |
| **4** | **Announcements & Policies** | `Partial` | Existing: `@hrms/notices/pages/ManageNotices.tsx`<br>`@hrms/notices/pages/CreateNotice.tsx`<br>Target: `@hrms/portal/pages/PortalAnnouncementsPolicies.tsx` | Reuse notice creation, pinning, expiration, audience targeting (department/branch) and document upload patterns from `@hrms/notices/` and `@hrms/documents/`. Add policy upload with mandatory acknowledgement flag. |
| **5** | **Helpdesk & Notifications** | `Partial` | Existing: `Server/src/controllers/supportTicketController.ts`<br>Target: `@hrms/portal/pages/PortalHelpdeskNotifications.tsx` | Reuse backend support ticket categories/priorities from `/api/support-tickets`. Configure ticket categories (IT, HR, Admin), SLA response times, default assignees, and email/in-app notification toggles. |
| **6** | **Dashboard Widgets & Calendar** | `Partial` | Existing: `@hrms/leaves/pages/HolidaysPage.tsx`<br>`@hrms/dashboard/components/UpcomingBirthdaysWidget.tsx`<br>Target: `@hrms/portal/pages/PortalDashboardCalendar.tsx` | Reuse holiday service `/api/holidays` and upcoming birthday/anniversary calculation logic. Configure toggles for Birthdays, Work Anniversaries, New Joiners, On-Leave widget, Quick Links. |
| **7** | **Audit Log** | `Missing` | Target: `@hrms/portal/pages/PortalAuditLog.tsx` | Reuse `@shared/components/ui/DataTable.tsx` for read-only event table displaying who changed which portal setting, old value, new value, and timestamp. |

---

### (B) Employee Side: Self Service (`/hrms/me/*`)

| # | Self Service Page | Status | File Path (Target / Existing) | What to Reuse / Implementation Plan |
| :- | :--- | :--- | :--- | :--- |
| **1** | **Employee Home** | `Partial` | Existing: `@hrms/dashboard/pages/OtherDashboard.tsx`<br>`@hrms/attendance/components/AttendanceSummaryWidget.tsx`<br>`@hrms/notices/components/NoticeBoard.tsx`<br>Target: `@hrms/self-service/pages/MyHome.tsx` | Reuse quick clock-in/out logic, `AttendanceSummaryWidget`, `NoticeBoard`, `UpcomingBirthdaysWidget`, and quick action cards (Apply Leave, View Documents, Helpdesk). |
| **2** | **My Profile** | `Partial` | Existing: `@hrms/profile/pages/ProfileSettings.tsx`<br>`@hrms/employees/pages/EmployeeProfileOverview.tsx`<br>Target: `@hrms/self-service/pages/MyProfile.tsx` | Reuse employee profile views, personal details, contact info, emergency contacts. Obey `portal_settings` edit rules (direct edit vs request change). |
| **3** | **My Attendance** | `Partial` | Existing: `@hrms/attendance/pages/MonthlyAttendanceSpreadsheet.tsx`<br>`@hrms/attendance/pages/MyAttendanceView.tsx`<br>Target: `@hrms/self-service/pages/MyAttendance.tsx` | Reuse `MonthlyAttendanceSpreadsheet` component, monthly calendar view, daily punch times, working hours, and shift timings. |
| **4** | **My Leaves** | `Partial` | Existing: `@hrms/leaves/pages/LeaveBalance.tsx`<br>`@hrms/leaves/pages/LeaveApply.tsx`<br>`@hrms/leaves/pages/Leaves.tsx`<br>Target: `@hrms/self-service/pages/MyLeaves.tsx` | Reuse `LeaveBalance` cards (casual, sick, earned), `LeaveApply` modal/form, and personal leave history table with status badges. |
| **5** | **My Documents** | `Partial` | Existing: `@hrms/documents/pages/EmployeeDocuments.tsx`<br>Target: `@hrms/self-service/pages/MyDocuments.tsx` | Reuse `EmployeeDocuments` categorized list (ID proofs, contracts, educational certificates, company letters), upload trigger, and download actions. |
| **6** | **My Requests** | `Missing` | Target: `@hrms/self-service/pages/MyRequests.tsx` | Aggregates all employee requests in one clean table/list: Leave applications (`/api/leaves`), Attendance regularizations (`/api/attendance`), Support tickets (`/api/support-tickets`), Profile update requests. Filterable by type and status. |
| **7** | **Helpdesk** | `Partial` | Existing: Backend `/api/support-tickets`<br>Target: `@hrms/self-service/pages/MyHelpdesk.tsx` | Employee-facing ticket portal: list my tickets, filter by status, create ticket modal, ticket chat drawer reusing `/api/support-tickets` and Socket.IO `ticket:${id}` room. |
| **8** | **Directory / Org Chart** | `Partial` | Existing: `@hrms/employees/pages/Employees.tsx`<br>Target: `@hrms/self-service/pages/MyDirectory.tsx` | Reuse employee list query `/api/users`. Search by name, department, designation; compact team cards with email, phone, and role details. |
| **9** | **Policies** | `Missing` | Target: `@hrms/self-service/pages/MyPolicies.tsx` | View published company policies, download PDF/doc, and acknowledge button with timestamp recording in portal settings/acknowledgements. |
| **10** | **Settings** | `Partial` | Existing: Auth change password & `@app/providers/ThemeContext`<br>Target: `@hrms/self-service/pages/MySettings.tsx` | Self-service password change, notification toggles (email / push / in-app), and theme preferences (light / dark / system). |
| **--** | **Payslip / Salary** | `Excluded` | N/A | **DO NOT BUILD** (payroll removed as per rule). Hidden toggle placeholder only in Modules & Access settings. |

---

## 3. Shared Components Audit (`@shared/ui`)

Rule 2 specifies using shared UI only from `@shared`. Missing components will be unified once in `src/shared/ui/`:

| Component | Status in `@shared` | Location | Usage in Portal & Self-Service |
| :--- | :--- | :--- | :--- |
| **PageHeader** | `Missing` | Create: `src/shared/ui/PageHeader.tsx` | Inline clean heading with title, subtitle, breadcrumbs, back button, and action buttons for every portal screen. |
| **DataTable** | `Exists` | `src/shared/components/ui/DataTable.tsx`<br>Re-export in `src/shared/ui/DataTable.tsx` | Responsive data table with search, pagination, column sorting, and mobile card fallback (`mobileFallback={true}`). |
| **StatCard / StatCardRow** | `Exists` | `src/shared/components/StatCards.tsx`<br>Re-export in `src/shared/ui/StatCard.tsx` | Top KPI cards for Leave balance, Attendance hours, Pending requests, Open tickets. |
| **EmptyState** | `Exists` | `src/shared/components/ui/EmptyState.tsx`<br>Re-export in `src/shared/ui/EmptyState.tsx` | Standardized zero-data states with icon, title, description, and action button. |
| **StatusBadge** | `Exists` | `src/shared/components/ui/StatusBadge.tsx`<br>Re-export in `src/shared/ui/StatusBadge.tsx` | Badges for statuses (`pending`, `approved`, `rejected`, `open`, `closed`, `in_progress`). |
| **FormField** | `Missing` | Create: `src/shared/ui/FormField.tsx` | Accessible form input wrapper: label, required asterisk, input/select/textarea, error message, helper text. |
| **ConfirmDialog** | `Missing` | Create: `src/shared/ui/ConfirmDialog.tsx` | Confirmation modal for critical actions (canceling leave, deleting request, resetting portal settings). |
| **Modal / Drawer** | `Missing` | Create: `src/shared/ui/Modal.tsx`<br>`src/shared/ui/Drawer.tsx` | Accessible dialogs that adapt to **bottom-sheets** on mobile (<768px) and center modals on desktop. |

---

## 4. Backend Endpoints & Database Tables Audit

| Feature | Existing Backend Route | Existing Tables | Status / What Needs Adding |
| :--- | :--- | :--- | :--- |
| **Portal Settings** | *None* | *None* | **NEW:** Create `portal_settings` table (migration SQL provided in `Server/supabase/migrations/portal_settings.sql`).<br>**NEW:** Add `Server/src/routes/portalSettings.ts` with `GET /api/portal-settings`, `PUT /api/portal-settings/:key`, `GET /api/portal-settings/audit-logs`. Protected by org admin / HR check. |
| **Attendance** | `Server/src/routes/attendance.ts`<br>`/api/attendance/*` | `attendance`, `attendance_logs`, `working_shifts` | Exists and fully functional (clock-in, clock-out, monthly logs, today status). |
| **Leaves** | `Server/src/routes/leaves.ts`<br>`/api/leaves/*` | `leave_requests`, `leave_balances`, `leave_types` | Exists and fully functional (balances, apply leave, cancel leave, leave history). |
| **Documents** | `Server/src/routes/hrmsDocument.ts`<br>`/api/hrms-documents/*` | `hrms_documents` | Exists and fully functional (upload, list by user, delete, download URL). |
| **Notices & Announcements** | `Server/src/routes/notice.ts`<br>`/api/notices/*` | `notices` | Exists (author, title, content, target roles/departments, pin, expiration). |
| **Helpdesk / Tickets** | `Server/src/routes/supportTicket.ts`<br>`/api/support-tickets/*` | `support_tickets`, `support_ticket_messages` | Exists and fully functional with real-time socket events (`ticket:${id}`). |
| **Employees / Directory** | `Server/src/routes/users.ts`<br>`/api/users/*` | `users`, `departments` | Exists (list org users, filter by department, search, designation). |
| **Holidays** | `Server/src/routes/holidays.ts`<br>`/api/holidays/*` | `holidays` | Exists (org holidays list, dates, descriptions). |

---

## 5. Duplicate Check & Consolidation Strategy
1. **Support Tickets:** Instead of creating a duplicate ticket service in `@hrms`, create `@shared/api/supportTicketService.ts` or reuse `/api/support-tickets` via a clean `@hrms/self-service/api/helpdeskService.ts` so no business logic is duplicated.
2. **Attendance Spreadsheet:** Rather than building a new calendar table, reuse `@hrms/attendance/pages/MonthlyAttendanceSpreadsheet.tsx` in `@hrms/self-service/pages/MyAttendance.tsx`.
3. **Leave Apply Form:** Reuse `@hrms/leaves/pages/LeaveApply.tsx` logic inside `@hrms/self-service/pages/MyLeaves.tsx` as a responsive Drawer.
4. **Documents:** Reuse document categorization from `@hrms/documents/pages/EmployeeDocuments.tsx` inside `@hrms/self-service/pages/MyDocuments.tsx`.
5. **Notice Board:** Reuse `@hrms/notices/components/NoticeBoard.tsx` in Employee Home.
