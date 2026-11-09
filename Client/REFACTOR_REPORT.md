# Client Restructure Refactor Report

**Branch:** `refactor/client-structure`  
**Scope:** `Client/src/` only (`Server/`, `node_modules/`, `dist/`, `coverage/` untouched)  
**Baseline Snapshot:** `bf3ea3fa` (`chore: snapshot before client refactor (Phase 0)`)  
**Skipped / Rolled-back Phases:** None — Phases 1 through 8 executed end-to-end and verified.

---

## 1. Phase-by-Phase Execution Summary

| Phase | Summary | Verification |
| --- | --- | --- |
| **Phase 0 / 0.5** | Audited `Client/src/`, identified duplicate flat vs. nested features, mapped every file (`utils`, `hooks`, `types`, `services`, `components`, `pages`) by importer rules, cataloged payroll files/references. | Read-only audit (`phase0-audit.md`, `phase0-corrected.md`) |
| **Phase 1 (`f8767e3a`)** | Added path aliases (`@app/*`, `@core/*`, `@shared/*`, `@crm/*`, `@hrms/*`, `@accounts/*`, `@admin/*`) in `Client/tsconfig.app.json` and `Client/vite.config.ts`; updated `Client/.gitignore` for `coverage/` and `dist/`. | `npx tsc --noEmit` |
| **Phase 2 (`93833a01`)** | Created `core/` (`supabase/`, `http/` with `api.ts` & `queryClient.ts` only, `auth/`, `realtime/`) and `shared/` (`components/`, `hooks/`, `api/`, `lib/`, `config/`, `constants/`, `utils/`, `types/` incl. `db/tables`). Moved 102 files with `git mv` and rewrote imports across 440 files. | `npx tsc --noEmit` |
| **Phase 3 (`afe56a34`)** | Created `modules/crm/` merging `pages/crm/*`, `components/crm/*`, `services/crm/*`, flat CRM pages/components/services, hooks, APIs (`callerdesk-api`, `tata-tele-api`, `google-ads-api`, `meta-ads-api`, etc.), and CRM domain types into 13 feature folders. Moved 219 files, left temporary shims for incremental build safety. | `npx tsc --noEmit`, `npm run build` |
| **Phase 4 (`76ade59b`)** | Created `modules/hrms/` across 13 feature folders (`attendance`, `dashboard`, `departments`, `documents`, `employees`, `leaves`, `notices`, `offboarding`, `onboarding`, `performance`, `profile`, `recruitment`, `tasks`). Moved 109 files, skipped payroll code, extracted shared `Notice` types to `shared/types/hrms.ts`. | `npx tsc --noEmit`, `npm run build` |
| **Phase 5 (`2f603d8f`)** | Reshaped `modules/accounts/` (`dashboard`, `masters`, `reports`, `vouchers`) and created `modules/admin/` across 11 feature folders (`analytics`, `database-studio`, `feedback`, `manager`, `organizations`, `permissions`, `profile`, `sessions`, `subscriptions`, `tools`, `users`). Moved 67 files; created feature `index.ts` exports. | `npx tsc --noEmit`, `npm run build` |
| **Phase 6 (`66a02aae`)** | Built `app/` shell (`main.tsx`, `App.tsx`, `App.css`, `index.css`, `layout/`, `providers/`, `pages/auth/`, `pages/NoAccess.tsx`, `routes/guards/`). Extracted 258 pre-split `<Route>` definitions into `Client/routes-before.txt`; extracted `RoleOnlyRoute.tsx`; split `App.tsx` into `app/routes/index.tsx` + `routePatterns.ts` + `React.lazy` chunks (`crm.routes.tsx`, `hrms.routes.tsx`, `accounts.routes.tsx`, `admin.routes.tsx`); updated `Client/index.html` to `/src/app/main.tsx`; moved 46 files and verified route parity via `Client/routes-after.txt`. | `npx tsc --noEmit`, `npm run build`, route diff parity |
| **Phase 7 (`def7519f`, `f656e34a`)** | Added ESLint `no-restricted-imports` boundaries in `Client/eslint.config.js` blocking cross-module and `@app/*` imports inside `src/modules/**`. Resolved 42 non-payroll boundary violations by extracting cross-module APIs/components/hooks/types to `shared/`. Broke runtime circular dependencies (`permissions.ts <-> roleEntitlementDefaults.ts` via `permissionFeatureMap.ts`; `hrmsDashboardService.ts <-> 3 widgets`). | `npx tsc --noEmit`, `npx eslint src/modules`, AST boundary & cycle check (0 violations, 0 value SCCs) |
| **Phase 8 (`6b1ddf26`, `7927f16a`, `1b56e49f`, `6c45ac1d`, final)** | Removed `StatCard.tsx` shim (+ updated 24 HRMS importers), removed 206 legacy flat shims + unused CRM component copies, deleted 38 Payroll files, removed Payroll routes/guards/nav/config/permissions/handlers from 21 non-payroll files (re-homing `Attendance Summary` `/hrms/today-attendance` under `Attendance`), removed 7 verified zero-ref legacy files + 7 temporary Phase 0 audit files + empty `messages/index.ts`, relocated 3 uncertain legacy files into target modules, pruned empty legacy dirs, re-verified `routes-after.txt` diff, generated `Client/REFACTOR_REPORT.md`. | `npx tsc --noEmit`, `npx tsc --noEmit -p tsconfig.app.json`, `npm run build`, ESLint boundary check, cycle check, route diff check |

> Note: Several intermediate snapshot commits by local tooling appear on the branch with message `"feat: add comprehensive payroll processing and attendance management modules"` (`afe56a34`, `def7519f`, `6b1ddf26`, `7927f16a`) and `"refactor: remove unused re-export shims"` (`1b56e49f`, `6c45ac1d`). Full rename history (`git mv`) is intact across all commits.

---

## 2. Final `Client/src/` Structure (3 Levels Deep)

Total files under `Client/src/`: **575** (excluding empty dirs — **0** legacy top-level folders remaining).

```text
src/ (575 total files)
├── app/ (47 files)
│   ├── layout/ (11 files)
│   │   └── tabs/ (1 files)
│   ├── pages/ (5 files)
│   │   └── auth/ (4 files)
│   ├── providers/ (7 files)
│   └── routes/ (19 files)
│       └── guards/ (13 files)
├── core/ (16 files)
│   ├── auth/ (8 files)
│   ├── http/ (2 files)
│   ├── realtime/ (5 files)
│   └── supabase/ (1 files)
├── modules/ (393 files)
│   ├── accounts/ (10 files)
│   │   ├── dashboard/ (7 files)
│   │   ├── masters/ (1 files)
│   │   ├── reports/ (1 files)
│   │   └── vouchers/ (1 files)
│   ├── admin/ (59 files)
│   │   ├── analytics/ (4 files)
│   │   ├── database-studio/ (2 files)
│   │   ├── feedback/ (3 files)
│   │   ├── manager/ (3 files)
│   │   ├── organizations/ (25 files)
│   │   ├── permissions/ (1 files)
│   │   ├── profile/ (1 files)
│   │   ├── sessions/ (5 files)
│   │   ├── subscriptions/ (6 files)
│   │   ├── tools/ (2 files)
│   │   └── users/ (7 files)
│   ├── crm/ (216 files)
│   │   ├── activities/ (8 files)
│   │   ├── calls/ (29 files)
│   │   ├── dashboard/ (18 files)
│   │   ├── deals/ (27 files)
│   │   ├── google-ads/ (27 files)
│   │   ├── integrations/ (30 files)
│   │   ├── inventory/ (15 files)
│   │   ├── lead-management/ (3 files)
│   │   ├── lead-profile/ (18 files)
│   │   ├── leads/ (13 files)
│   │   ├── messages/ (1 files)
│   │   ├── projects/ (22 files)
│   │   └── support/ (5 files)
│   └── hrms/ (108 files)
│       ├── attendance/ (16 files)
│       ├── dashboard/ (15 files)
│       ├── departments/ (2 files)
│       ├── documents/ (5 files)
│       ├── employees/ (9 files)
│       ├── leaves/ (17 files)
│       ├── notices/ (4 files)
│       ├── offboarding/ (7 files)
│       ├── onboarding/ (8 files)
│       ├── performance/ (12 files)
│       ├── profile/ (1 files)
│       ├── recruitment/ (10 files)
│       └── tasks/ (1 files)
├── scripts/ (3 files)
└── shared/ (116 files)
    ├── api/ (17 files)
    ├── components/ (24 files)
    │   ├── filters/ (2 files)
    │   ├── modals/ (1 files)
    │   └── ui/ (4 files)
    ├── config/ (3 files)
    ├── constants/ (1 files)
    ├── hooks/ (15 files)
    ├── lib/ (1 files)
    ├── types/ (26 files)
    │   └── db/ (17 files)
    └── utils/ (29 files)
```

---

## 3. Cumulative Refactor & Cleanup Counts (`bf3ea3fa..HEAD`)

Cumulative `git diff --name-status -M bf3ea3fa..HEAD -- Client/src`:
- **Renamed / Moved (`R`):** 542 files (`git mv`, preserving history)
- **Deleted (`D`):** 261 files
- **Added (`A`):** 30 files (route splits `crm.routes.tsx`, `hrms.routes.tsx`, `accounts.routes.tsx`, `admin.routes.tsx`, `routePatterns.ts`, `RoleOnlyRoute.tsx`, feature `index.ts` exports, shared extractions `permissionFeatureMap.ts`, `CelebrationEffects.tsx`, `shared/types/hrms.ts`, etc.)

### Breakdown of Deletions & Merge Resolutions
1. **Flat Shims & Unused CRM Duplicates (206 + 1 + 1):**
   - Removed all 206 temporary re-export shims under `pages/{activities,calls,dashboard,deals,google-ads,hr,integrations,inventory,lead_profile,lead-management,leads,messages,projects,SupportTicket*}`, `components/*.tsx`, `services/*.ts`, and unused nested duplicate folder `components/crm/{filters,google-ads,integrations,projects}/`.
   - Eliminated `modules/hrms/dashboard/components/StatCard.tsx` (1-line shim) after updating all 24 HRMS importers to `@shared/components/StatCards`.
   - Removed unused re-export barrels + `Dashboard.tsx` shim (`1b56e49f`) and empty 0-byte `modules/crm/messages/index.ts`; updated `app/routes/hrms.routes.tsx` to lazy-load `@hrms/dashboard/pages/DashboardRouter`.
   - Canonical duplicate resolution: kept `modules/crm/deals/pages/AgentUnitReleaseRequests.tsx` (formerly flat `pages/deals/AgentUnitReleaseRequests.tsx`) and updated `UnitReleaseRequestsRouter` to import it directly.
2. **Removed Payroll Files (38 files):**
   - `hooks/payroll/usePayrollQueries.ts`
   - `lib/payroll/{calculator,expression,resolveOrder,types,validation,words}.ts`
   - `services/payroll/*` (10 files) + `services/payrollService.ts`
   - `services/hrms/payroll/*` (10 files) + `services/hrms/payrollService.ts`
   - `pages/hrms/payroll/components/{PayslipModal,SalaryCalculatorTab,SalaryComponentModal,SalaryComponentsTab}.tsx`
   - `pages/hrms/{EmployeePayrollView,MySalary,NativePayrollDashboard}.tsx`
   - `types/payroll.ts`, `utils/payslipGenerator.ts`
3. **Payroll References Removed from Non-Payroll Code (21 files):**
   - **Routes & Guards:** `app/routes/hrms.routes.tsx`, `app/routes/routePatterns.ts`, `app/routes/guards/AuthorizedRoute.tsx`, `app/providers/TabsContext.tsx` (removed `NativePayrollDashboard`, `MySalary`, `/hrms/payroll`, `/hrms/my-salary`, `hrms_payroll` bypass & tab titles).
   - **Sidebar Navigation:** `app/layout/HRMSSidebarNav.tsx` (removed `Payroll & Salary` dropdown, `payrollOpen`, `canViewPayrollNative`, `showPayroll`, `/hrms/payroll`, `/hrms/my-salary`; re-homed `/hrms/today-attendance` **Attendance Summary** and biometric/today-attendance active category matching into the `Attendance` section).
   - **Config, Permissions & Admin UI:** `shared/config/featureDisplayNames.ts`, `shared/config/featurePages.ts`, `shared/types/user.ts`, `shared/utils/apiActivityInterceptor.ts` (re-assigned `/api/working-day-plans` & `/api/working-shifts` to `'Attendance Management'`, `/api/payments` to `'Accounts Management'`), `shared/utils/featureAccess.ts`, `shared/utils/features.ts`, `shared/utils/moduleActionMap.ts`, `shared/utils/permissionFeatureMap.ts`, `shared/utils/permissions.ts`, `modules/admin/organizations/pages/{AddOrganization,CreateUser,Organizations}.tsx`.
   - **HRMS Pages & Types:** `modules/hrms/types.ts` (removed payroll/salary-structure/sync interfaces), `modules/hrms/employees/pages/EmployeeProfile.tsx` (removed `Payroll` tab & `EmployeePayrollView`), `modules/hrms/attendance/pages/EmployeeAttendanceDetail.tsx` (removed `PayrollService`, `EmployeePayroll`, `loadPayrollData`, `_handleEditSalary`, and payroll refresh inside `_handleAddWorkingDay`), `modules/hrms/attendance/pages/TodayAttendanceManagement.tsx` (removed `PayrollService`, `generatePayslipPDF`, `EmployeeSalaryStructure`, `handleEditSalaryStructure`, `handleDownloadSlip`, `handleViewSlip`, edit-structure button & payslip Actions column; preserved read-only salary summary fields backed by `users.salary`).
4. **Verified Zero-Reference Dead Files Deleted (7 files):**
   - `services/assignmentService.ts`, `services/dashboardConfigService.ts`, `services/managerService.ts`, `hooks/useDynamicFilterOptions.ts`, `utils/employeeTimelineSync.ts`, `utils/filterConfig.ts`, `utils/leaveBalanceAutoInit.ts`.
5. **Phase 0 Temporary Audit Files Removed (7 files):**
   - `Client/src/scripts/audit_*.ps1` (5 files), `Client/audit_utils.txt`, `Client/src_tree.txt`.

---

## 4. Architecture Verification Results

### 4.1 Route & Guard Diff (`Client/routes-before.txt` vs `Client/routes-after.txt`)
- **`routes-before.txt`:** 258 `<Route>` entries extracted from monolithic `src/App.tsx`.
- **`routes-after.txt`:** 257 `<Route>` entries across `src/app/routes/{index,crm.routes,hrms.routes,accounts.routes,admin.routes}.tsx`.
- **Exact diff:**
  - **In BEFORE but NOT AFTER (2 — intentionally removed):**
    - `/hrms/payroll | guards=[AuthorizedRoute(feature="hrms_payroll" permissionBypass={["manage_payroll_management", "view_payroll"]})] | element=NativePayrollDashboard`
    - `/hrms/my-salary | guards=[] | element=MySalary`
  - **In AFTER but NOT BEFORE (1 — module dispatcher catch-all):**
    - `/* | guards=[] | element=ProtectedModuleDispatcher`
  - **All 256 remaining URLs, guard wrappers, and rendered elements match 100%.**

### 4.2 Module Boundaries & Import Cycles
- **ESLint config (`Client/eslint.config.js`):** Added `no-restricted-imports` overrides per module (`src/modules/{crm,hrms,accounts,admin}/**/*.{ts,tsx}`) blocking cross-module `@*`, relative `../` traversals outside the module, and `@app/*`.
- **42 non-payroll boundary violations fixed in Phase 7** by moving shared UI (`CelebrationEffects.tsx`, `GlobalBirthdayBanner.css`, `TransferAgentsModal.tsx`, `TaskWidget.tsx`, `TimelineEvent.tsx`, `AddTimelineEvent.tsx`), context definitions (`CallContextDef.ts`, `FeatureContext.ts`, `FormContextDef.ts`, `theme-context.ts`, `useTheme.ts`), shared types (`activities.ts`, `project.ts`, `unitRelease.ts`, `feedback.ts`, `shared/types/hrms.ts`), and cross-module APIs (`leadsServerApi.ts`, `organizationLeadStatusService.ts`, `defaultRulesService.ts`, `projectService.ts`, `projectAgentService.ts`, `unitReleaseRequestService.ts`, `timelineService.ts`, `taskService.ts`, `feedbackService.ts`, `documentService.ts`, `employeeService.ts`, `hrManagementService.ts`, `employeeTimelineService.ts`) to `shared/`.
- **Circular dependency fixes:**
  1. `shared/utils/permissions.ts <-> shared/utils/roleEntitlementDefaults.ts` runtime value cycle broken by extracting `shared/utils/permissionFeatureMap.ts`.
  2. `modules/hrms/dashboard/api/hrmsDashboardService.ts <-> UpcomingBirthdaysWidget.tsx / EmployeePerformanceWidget.tsx / AttendanceOverviewWidget.tsx` cycle broken by moving shared data interfaces (`UpcomingBirthday`, `EmployeePerformanceSummary`, `AttendanceSummaryData`) into `hrmsDashboardService.ts`.
- **Post-Phase-8 Check Results:**
  - AST Boundary Violations (`src/modules/**`): **0**
  - ESLint `no-restricted-imports` errors (`npx eslint src/modules --format json`): **0**
  - Runtime Value Import Cycles (Tarjan SCC): **0**
  - Type-only cycle: 1 pre-existing `import type` cycle inside `shared/types/{subscription,user}` ↔ `shared/types/db/` (erased at compile time).

### 4.3 TypeScript & Production Build
- `npx tsc --noEmit`: **PASS (exit code 0)**
- `npx tsc --noEmit -p tsconfig.app.json`: **PASS (exit code 0)**
- `npm run build` (`tsc -b && vite build`): **PASS (exit code 0, built in 14.82s)**
  - Lazy route chunks confirmed:
    - `dist/assets/accounts.routes-Bjr9MVdv.js` — `1.95 kB` (gzip `0.60 kB`)
    - `dist/assets/hrms.routes-Dzoxst5B.js` — `14.55 kB` (gzip `3.41 kB`)
    - `dist/assets/crm.routes-DFCh1rr7.js` — `47.08 kB` (gzip `9.28 kB`)
    - `dist/assets/admin.routes-CTZ0orNp.js` — `86.02 kB` (gzip `18.31 kB`)
  - Non-fatal bundler notice: `AgentUnitReleaseRequests.tsx` is both dynamically imported in `crm.routes.tsx` and statically imported by `app/layout/UnitReleaseRequestsRouter.tsx` (existing router wrapper behavior).

---

## 5. "Needs My Decision" List (Kept Untouched / Pending Approval)

Per instructions, nothing uncertain was deleted. Review these items and confirm if you want them removed or updated:

### 5.1 Unimported Legacy Files Relocated into Target Modules (3)
Kept for safety and moved cleanly so no legacy root directories remain:
- `Client/src/modules/crm/calls/components/AIModeToggle.tsx` (0 external importers; only imports `useAIMode`)
- `Client/src/modules/crm/calls/hooks/useAIMode.ts` (imported only by `AIModeToggle.tsx`)
- `Client/src/modules/admin/organizations/components/OrganizationsList.tsx` (0 importers)

### 5.2 Unimported / Potentially Dead Files Inside New Tree (15)
Never imported statically or dynamically anywhere in `src/`:
- **Guard helpers:** `app/routes/guards/Can.tsx`, `app/routes/guards/FeatureGuard.tsx`, `app/routes/guards/PermissionGuard.tsx`
- **Realtime:** `core/realtime/firebaseConfig.ts` (verify if Firebase config is obsolete or reserved for push init)
- **Admin:** `modules/admin/organizations/pages/CreateManager.tsx`
- **Accounts:** `modules/accounts/dashboard/components/AccountsInvoiceModal.tsx` (only re-exported by `modules/accounts/dashboard/index.ts`, never imported)
- **CRM:** `modules/crm/calls/pages/CallManagement.tsx` (unrouted page; note `calls/components/CallManagement.tsx` is used), `modules/crm/deals/pages/DealProfile.tsx` (verify vs active deal detail modals/views), `modules/crm/integrations/pages/WebsiteFormInspector.tsx`
- **HRMS:** `modules/hrms/dashboard/pages/AgentDashboard.tsx`, `modules/hrms/dashboard/pages/ManagerDashboard.tsx` (replaced by `OtherDashboard` / `SupervisorDashboard` in `DashboardRouter.tsx`), `modules/hrms/documents/pages/Documents.tsx`, `modules/hrms/leaves/pages/LeaveCalendar.jsx` (note `.jsx` extension), `modules/hrms/onboarding/pages/MyOnboardingStatus.tsx`
- **Shared:** `shared/components/ui/ResponsiveTable.tsx`

### 5.3 Non-Payroll Files Still Containing Salary / Payroll Text or Fallbacks (3)
- `Client/src/app/pages/auth/Login.tsx` (lines 25–31 `"Payroll Management — Automate payroll, salary, tax & compliance"` feature card, and line 269 footer copy mentioning `"payroll"`): preserved to avoid altering login UI without approval.
- `Client/src/modules/admin/sessions/pages/Reports.tsx` (line 1547 `name.includes('payroll') || name.includes('salary')` activity icon rule): kept so historical session logs continue rendering icons.
- `Client/src/modules/hrms/attendance/pages/TodayAttendanceManagement.tsx`: removed broken `PayrollService` / `generatePayslipPDF` actions, but left the read-only **Total Salary** card and **Base Salary** / **Generated Salary** table columns (computed directly from `users.salary`). Confirm if those salary display columns should also be removed.
- *(Related non-payroll salary fields preserved)*: `EditEmployeeModal.tsx`, `EmployeeProfileOverview.tsx`, `CreateOnboarding.tsx`, `AppraisalDashboard.tsx`, `EmployeeAppraisalView.tsx`, `StageCompletionModal.tsx` / `StageFeedbackPanel.tsx` (recruitment salary negotiation), and `'salary_slip'` document category option remain intact.

### 5.4 Legacy Maintenance Scripts & Broken `package.json` Scripts (5)
- `Client/src/scripts/collapseRolePrefixedRoutes.mjs`, `runPhase3Validation.mjs`, `stripAllowedRoles.mjs` — pre-existing one-off role-collapse migration scripts referencing old paths (`src/App.tsx`, `components/layout/...`, `utils/resolveHomeRoute.ts`).
- `Client/package.json` `"validate:phase3"` (runs stale `runPhase3Validation.mjs`) and `"update-routes"` (points to external user-dir path `c:/Users/user/.gemini/...`).
- Temporary Phase 6 artifacts `Client/routes-before.txt` and `Client/routes-after.txt` remain at `Client/` root for reference — remove if you prefer a cleaner root after reviewing this report.

### 5.5 Unreferenced `Client/public/` Assets (2)
Found on disk in `Client/public/` with zero references in `src/` or `index.html`:
- `Client/public/aklhish.jpeg`
- `Client/public/total-agents.svg`

### 5.6 Unused Packages in `Client/package.json` (13) & DevDependencies (8)
Zero source or config imports found in `Client/`:
- **Server-only / removed-feature dependencies in Client:** `express`, `cors`, `nodemon`, `node-fetch`, `decimal.js` (last used only by removed `lib/payroll/`)
- **Unimported UI/utility dependencies:** `@tanstack/react-table`, `@tanstack/react-virtual`, `core-js`, `papaparse`, `react-is`, `zod`
- **Unimported devDependencies / unused test runner (0 `*.test.*`/`*.spec.*` files in `src/`):** `@types/papaparse`, `@types/xlsx`, `vitest`, `@vitest/coverage-v8`, plus `autoprefixer`, `baseline-browser-mapping`, `dotenv`, `postcss` (check whether PostCSS/Tailwind/Vite tooling requires any of these before removing).

### 5.7 Pre-Existing Lint Findings
Running `npx eslint src/modules` shows 0 `no-restricted-imports` boundary errors and 101 pre-existing non-boundary lint errors across untouched/moved files (mostly `@typescript-eslint/no-explicit-any`, `no-empty`, unused re-export type imports in `modules/hrms/types.ts`, and `navigate` in `TodayAttendanceManagement.tsx`). Fixed none outside refactor scope to keep changes strictly pure-refactor.

---

## 6. Manual Smoke-Test Checklist

Verify the running application (`npm run dev` in `Client/`) across the following flows before merging:

- [ ] **Auth & Login (`/`):** Sign in succeeds, login screen renders properly, redirect resolves to the user's permitted default module home.
- [ ] **Top-Bar Module Switcher (`CRM | HRMS | ACCOUNTS`):** Switching modules triggers lazy route chunk loading (`crm.routes`, `hrms.routes`, `accounts.routes`, `admin.routes`) cleanly with `<Suspense>` loader and updates sidebar navigation + workspace tabs.
- [ ] **CRM Flows:**
  - [ ] **Leads (`/leads`):** List loads, filter sidebar works, search & pagination work.
  - [ ] **Lead Profile (`/lead_profile/:id` or `/leads/:id`):** Timeline, calls, tasks, and status controls render.
  - [ ] **Deals (`/deals`):** Board / list view loads, stage modals and unit release requests work.
  - [ ] **Projects / Inventory / Google Ads / Integrations:** Views load with no missing chunk or runtime import errors.
- [ ] **HRMS Flows:**
  - [ ] **HRMS Dashboard (`/hrms`):** Role-appropriate dashboard renders (`DashboardRouter`).
  - [ ] **Attendance (`/hrms/attendance` & `/hr/attendance`):** Attendance records & **Attendance Summary** (`/hrms/today-attendance`, now under the **Attendance** sidebar section) load without payslip/payroll buttons errors.
  - [ ] **Leaves (`/hrms/leaves`):** Leave list, balances, and request flows render properly.
  - [ ] **Employee Profile (`/hrms/employees/:id`):** Shows **Overview** and **Timeline** tabs; verify the **Payroll** tab is gone.
  - [ ] **Sidebar Check:** Confirm **no** `Payroll & Salary`, `Payroll Management` (`/hrms/payroll`), or `My Monthly Salary` (`/hrms/my-salary`) links appear anywhere in desktop or mobile HRMS sidebars.
  - [ ] **Removed Routes:** Navigating directly to `/hrms/payroll` or `/hrms/my-salary` does not match a Payroll page.
- [ ] **Accounts Flows (`/accounts`):** Accounts dashboard, masters, vouchers, and reports load cleanly.
- [ ] **Admin Flows (`/organizations`, `/permission`):** Organization creation/editing (`AddOrganization`, `Organizations`, `CreateUser`) and Permissions page load with zero `hrms_payroll` checkboxes/toggles remaining.
