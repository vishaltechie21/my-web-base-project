# Client Build Errors Report

Generated from: `Client -> npm run build`
Date: 2026-03-31

## Summary

The Client build is currently failing with TypeScript errors across multiple modules. Error patterns are mostly:

- strict null checks (`TS18048` possibly undefined)
- state typing / reducer initializer mistakes (`TS2322`, `TS2554`, `TS7053`)
- API/service type mismatches against Supabase generated types (`TS2769`)
- role union drift (`TS2322`, incompatible role literals)
- missing service method or wrong API contract (`TS2339`, `TS2353`)

## Error List By File

### 1) src/pages/projects/CreateProject.tsx
- `TS18048`: `errors` possibly undefined
- `TS18048`: `blockFormErrors` possibly undefined (multiple lines)

Impact:
- form rendering/validation compile failures

---

### 2) src/pages/projects/EditProject.tsx
- `TS2339`: `ProjectService.uploadProjectLogo` does not exist
- `TS2353`: `grid_rows` not assignable in object literal (shape mismatch)
- `TS2322`: `const counts: Record<string, number> =` inferred from `void`

Impact:
- edit-project flow breaks at compile time

---

### 3) src/pages/users/ManageChannelPartners.tsx
- `TS2554`: `setPartnerAgentCounts()` called with no argument
- `TS2554`: `reduce` missing initial value
- `TS7053`: dynamic key indexing on wrong type
- `TS2345`: setting state with wrong object type
- `TS18048`: `partnerAgents`, `partnerAgentCounts`, `partnerAgentsErrors` possibly undefined

Impact:
- channel partner management page type safety broken

---

### 4) src/pages/users/UsersList.tsx
- `TS2322`: role union from DB includes values not accepted by `CrmRole` (e.g. `super_admin`, `user`)

Impact:
- users list mapping fails

---

### 5) src/pages/hrms/AppraisalDashboard.tsx
- `TS2345`: `setEmployees(data || [])` incompatible due to role union mismatch (`user` not in `CrmRole`)

Impact:
- HRMS appraisal dashboard compile failure

---

### 6) src/pages/hrms/Leaves.tsx
- `TS2304`: `useCallback` not found (missing import)

Impact:
- leaves calendar compile failure

---

### 7) src/services/dashboardConfigService.ts
- `TS2322`: typed `layout` assigned from `void`

Impact:
- dashboard config service compile failure

---

### 8) src/services/documentService.ts
- `TS2769`: Supabase `.insert` overload mismatch, especially `metadata` typed as `Json`

Impact:
- document insert payload incompatible with generated DB types

---

### 9) src/services/GoogleAdsManagementService.ts
- `TS7053`: indexing `HeadersInit` with `'X-User-Id'`

Impact:
- request header handling typing failure

---

### 10) src/services/hrmsTaskService.ts
- `TS2769`: Supabase `.insert` payload mismatch (`organization_id` nullable vs required)

Impact:
- HRMS task creation compile failure

## Notes

- Build output indicates broad type-contract drift between application types and Supabase generated types.
- Several errors are mechanical (missing initializers/imports), but service layer errors should be fixed carefully to avoid runtime regressions.
