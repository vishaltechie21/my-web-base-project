# Client Build Fix Plan (Safe, Non-Breaking)

Goal: Fix all Client build errors without changing business behavior.

## Safety Principles

1. Prefer type-level fixes over logic changes.
2. Keep existing user flows unchanged.
3. Fix in small batches and rebuild after each batch.
4. Add narrow runtime guards only when types prove optional values.
5. Avoid broad type assertions (`as any`) unless unavoidable and documented.

## Execution Plan

## Phase 1: Quick Mechanical Fixes (low risk)

Target files:
- src/pages/hrms/Leaves.tsx
- src/pages/projects/EditProject.tsx
- src/pages/users/ManageChannelPartners.tsx
- src/services/dashboardConfigService.ts

Actions:
- Add missing `useCallback` import in leaves page.
- Add missing reducer/state initializers (`{}` / `[]` / `0`) where typed values currently resolve to `void`.
- Fix `reduce` calls by providing initial accumulator.
- Fix state setter invocations requiring arguments.

Validation:
- run `npm run build` in `Client` after Phase 1

---

## Phase 2: Strict Null Safety in Forms (low-medium risk)

Target files:
- src/pages/projects/CreateProject.tsx
- src/pages/users/ManageChannelPartners.tsx

Actions:
- Ensure `errors` and `blockFormErrors` are initialized with stable default objects.
- Replace optional object access patterns with safe defaults where render assumes existence.
- Keep form UX identical (only typing and safe access changes).

Validation:
- focused manual check: Create Project form validations
- run `npm run build`

---

## Phase 3: Role Union Alignment (medium risk)

Target files:
- src/pages/users/UsersList.tsx
- src/pages/hrms/AppraisalDashboard.tsx
- shared role type definitions (if needed)

Actions:
- Align app role union with DB-generated role literals, or normalize DB role values before assignment.
- Prefer explicit role-normalizer function at API boundary to avoid UI-wide type widening.

Validation:
- Users List page load
- HRMS Appraisal Dashboard page load
- run `npm run build`

---

## Phase 4: Service Contract Fixes with Supabase Types (medium-high risk)

Target files:
- src/services/documentService.ts
- src/services/hrmsTaskService.ts
- src/services/GoogleAdsManagementService.ts

Actions:
- Conform payloads to generated Supabase insert types.
- Convert `metadata` payloads to valid `Json` shape.
- Ensure required fields are non-null before insert (or branch logic for missing values).
- For headers, use `Headers` object / typed helper rather than indexing `HeadersInit` directly.

Validation:
- manual smoke: document upload, HRMS task creation, ads request entry points
- run `npm run build`

---

## Phase 5: Missing Method / API Surface Consistency (medium-high risk)

Target files:
- src/pages/projects/EditProject.tsx
- corresponding project service file

Actions:
- Implement `uploadProjectLogo` in `ProjectService` if truly required, or switch to existing upload API used elsewhere.
- Ensure `grid_rows` / `grid_cols` payload matches service DTO contract exactly.

Validation:
- manual smoke: Edit Project save + logo upload
- run `npm run build`

---

## Phase 6: Final Verification

1. Run:
- `npm run build` (Client)
- `npm run lint` (Client, if available)

2. Smoke test critical flows:
- Projects: create/edit/inventory
- HRMS: leaves, tasks, appraisal dashboard
- Users: users list, channel partners
- Documents upload

3. Create changelog note of all type-contract adjustments.

## Suggested Work Order (commit-by-commit)

1. Mechanical + initializer fixes
2. Form null-safety fixes
3. Role normalization fixes
4. Supabase service payload fixes
5. Project service method alignment
6. Final cleanup and docs update

This order minimizes regression risk and keeps each patch easy to test/revert.
