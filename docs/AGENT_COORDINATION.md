# Agent Coordination (Antigravity ↔ Claude Desktop)

Last updated: 2026-12-25 16:00 IST

## Active Ownership / Boundaries

### Claude Desktop (Currently Active — Do Not Overwrite)
- Shared UI/form sweep & `EntryForm` rollout:
  - `Client/src/shared/components/ui/EntryForm.tsx`
  - `Client/src/shared/components/ui/FormField.tsx`
  - `Client/src/shared/components/ui/form-density.ts`
  - `Client/src/shared/components/ui/Input.tsx`
  - `Client/src/shared/components/ui/Modal.tsx`
  - `Client/src/shared/components/ui/PageHeader.tsx`
  - `Client/src/shared/components/ui/index.ts`
  - `Client/src/shared/components/workbench/entry/EntryField.tsx`
- Infrastructure / styling:
  - `Client/src/core/http/fetchWithRetry.ts`
  - `Client/src/app/toast.css`, `Client/src/app/main.tsx`
- CRM & HRMS form conversions and dead-code cleanup across `Client/src/modules/{crm,hrms}/**`
- `Client/src/shared/api/{accountsApi,hospitalApi}.ts`

### Antigravity (Completed & Verified — Safe to Stage/Commit Together)
1. **7-Day Session / Premature Logout Fix**
   - `Server/src/services/sessionExpiryService.ts` (`INACTIVITY_TIMEOUT` raised from 1h → 7d, overridable via `SESSION_INACTIVITY_TIMEOUT_MS`)
   - `Server/src/routes/googleAuth.ts` (set `last_activity_at` on insert)
   - `Server/src/middleware/auth.ts` (`invalidateSessionCache` key prefix/suffix fix)
   - `Server/src/controllers/authController.ts` (cache invalidation on logout)
   - `Client/src/app/pages/auth/Login.tsx` (`rememberMe` defaults to `true`)
   - `Client/src/core/auth/AuthProvider.tsx` (definitive session rejection check; ignore generic permission `403`s; refresh activity on `visibilitychange`)
   - `Client/src/core/realtime/SocketProvider.tsx` (`readStoredSessionRaw()` + `API_BASE_URL` + safe `403` check)
   - `Client/src/core/auth/sessionContextService.ts`, `Client/src/shared/api/userService.ts`, `Client/src/app/layout/AppLayout.tsx`, `Client/src/app/routes/guards/{ProtectedRoute,SubscriptionGuard}.tsx`
2. **Hospital Compact Cards (Match CRM Minimal Style)**
   - `Client/src/shared/components/StatCards.tsx` (added `blue`/`indigo` tones; fixed minimal label/subtext truncation)
   - `Client/src/modules/hospital/dashboard/components/StatCard.tsx` (uses `minimal={true}`, `hint` as hover tooltip)
   - `Client/src/modules/hospital/shared/components/StatTile.tsx` (default `variant = 'compact'`)
   - `Client/src/modules/hospital/dashboard/pages/HospitalDashboard.tsx` (tighter grid gap)
3. **Dense Inline ERP Patient Form & Reusable Keyboard Helper**
   - `Client/src/shared/components/ui/erpKeyboard.ts` (already reused by Claude Desktop's `EntryForm.tsx`!)
   - `Client/src/shared/components/workbench/tokens.ts`, `EntryField.tsx`, `EntryGrid.tsx`
   - `Client/src/modules/hospital/dashboard/components/hospitalFormat.ts` (compact `INPUT_CLASS` / button classes)
   - `Client/src/modules/hospital/patients/pages/PatientFormPage.tsx` (converted to inline `EntrySection`/`EntryGrid`/`EntryField` + `handleErpKeyDown`)
4. **Public Doctor Profile (`/dr/:id`) + Share Bar + Screenshot Fixes** *(live-verified via browser)*
   - `Server/src/services/hospitalDoctorService.ts` (`getPublicProfile`, `getPublicSlots`)
   - `Server/src/controllers/hospitalDoctorController.ts`
   - `Server/src/routes/publicHospitalDoctors.ts`
   - `Client/src/shared/api/publicHospitalDoctorApi.ts`
   - `Client/src/modules/hospital/doctors/pages/DoctorDetailPage.tsx` (`Public profile` button, `Public link` bar with `Copy`/`WhatsApp`/`Open`, fixed `undefined days` / `undefined yrs`)
   - `Client/src/app/routes/index.tsx` (public `/dr/:id` route outside `<ProtectedRoute>`)
   - **⚠ Important Unstaged Fixes (do NOT drop or commit stale staged versions):**
     - `Server/server.ts`: `app.use('/api/public/hospital/doctors', publicHospitalDoctorRoutes)` **must stay mounted ABOVE `app.use('/', biometricRoutes/...)`** or unauthenticated calls hit `extractUserFromHeaders` and return `401`.
     - `Client/src/app/providers/ModuleProvider.tsx`: `pathname.startsWith('/dr/')` must stay in the public-path guard or logged-in users get redirected to `/hrms`.
     - `Client/src/modules/hospital/doctors/pages/PublicDoctorProfilePage.tsx`: includes `!text-white` WhatsApp CTA contrast fix, `Show all (+N)` slot toggle, 7-column date strip, single-line `Wed (Wednesday)`, and mobile `Copy Link` `aria-label`.

## Known Unrelated Checks
- `Client/src/modules/hrms/attendance/pages/EmployeeMonthlyAttendanceView.tsx:616` — `TS2554` (expected 1 arg, got 2).
- `Client/src/app/routes/guards/ProtectedRoute.tsx:12` — pre-existing unused `checkingOrg` ESLint error.

## Rules While Both Agents Run
- Do not run `git reset`, `git checkout --`, or stage/commit without user instruction.
- Check `git status` and recent diffs before editing any file in `Client/src/shared/` or `Server/server.ts`.
