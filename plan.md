---
name: Enterprise Permission Refactor
overview: Transform Vishray CRM from a hardcoded 11-role enum + frontend-heavy permission strings model into a 3-tier system role architecture (administrator / organization / user) with designations, scoped permissions (own/team/org/global), a dedicated organizations table, unified manager_id hierarchy, and a central authorization engine—migrated incrementally on the existing Express + Supabase stack with zero breakage for all existing production users. channel_partner and independent_agent are explicitly OUT OF SCOPE for this refactor; they remain a separate partner access model with legacy handling preserved.
todos:
  - id: schema-foundation
    content: "Create migration 080: organizations, modules, permission_definitions, designations, permission_grants, reporting_closure tables + seed data from existing 57 permission keys and 12 features"
    status: pending
  - id: data-migration
    content: Build scripts to extract organizations from users, map crm_role → system_role + designation (internal users only; exclude channel_partner and independent_agent), migrate features[] and permissions[] to new tables, populate reporting_closure from parent_id/reporting_manager_id
    status: pending
  - id: parity-validation
    content: Build permission parity test suite — for every production user, assert legacy effective access matches new AuthorizationService.can() output; block org rollout until 100% parity
    status: pending
  - id: compat-layer
    content: Implement LegacyCompatLayer (JWT dual-read, login/session response backward fields, API v1 shims, URL redirects, ERP-Mobile response shape) so active sessions and stale clients never break
    status: pending
  - id: authz-engine
    content: Implement Server/src/authorization/ (AuthorizationService, ScopeResolver, EntitlementService, HierarchyService, PartnerAccessAdapter for channel_partner/independent_agent, Redis cache, authorize middleware)
    status: pending
  - id: leads-pilot
    content: "Refactor leads module end-to-end: LeadAccessService, repository tenant filters, authorize middleware, v2 API endpoints"
    status: pending
  - id: frontend-authz
    content: Add AuthorizationProvider, Can component, DynamicSidebar, AuthorizedRoute; dual-run alongside existing PermissionProvider
    status: pending
  - id: route-consolidation
    content: Collapse role-prefixed routes in App.tsx to single permission-driven route tree for internal users; keep channel-partner and independent-agent routes/pages separate; remove RoleGuard and roleBasedRoutes for internal roles only
    status: pending
  - id: security-hardening
    content: Add auth to open routes (payments, payroll, biometric, upload), JWT refresh tokens, Socket.IO JWT handshake, remove dev header bypass
    status: pending
  - id: phase4-cleanup
    content: "Phase 4 (simplified): code cleanup only — keep users.role, permissions[], features[], parent_id; remove dead role guards, finish can() migration in pages, org auth_mode new_only; optional RLS; NO permission_grants tables, NO column drops"
    status: pending
isProject: false
---

# Vishray CRM Enterprise Permission-Driven Refactor

## Architecture Vision

Evolve Vishray from a **role-enum CRM** (11 `crm_role` values, ~200+ frontend role checks, ~50 backend role checks, permissions enforced mostly in [`Client/src/utils/permissions.ts`](Client/src/utils/permissions.ts)) into an **enterprise multi-tenant SaaS** where:

- **3 system roles** gate platform vs tenant vs member access
- **Designations** (Manager, HR, Agent, Trainer, etc.) are labels + default permission templates—not security primitives
- **Permissions + scopes** are the sole authorization primitive for actions
- **Hierarchy** (`manager_id`) drives team visibility—not role names
- **Organizations** are first-class tenants with hard `organization_id` isolation on every domain table

**Explicitly out of scope for this refactor:**
- **`channel_partner`** — external distribution partner; separate onboarding, approval, and lead-access model ([`ManageChannelPartners.tsx`](Client/src/pages/users/ManageChannelPartners.tsx), [`/channel-partner/*`](Client/src/App.tsx) routes, ERP-Mobile login gate)
- **`independent_agent`** — externally recruited agent outside org hierarchy; requires `is_approved`, managed via [`ManageIndependentTeam.tsx`](Client/src/pages/users/ManageIndependentTeam.tsx)

These are **not** designations and **not** folded into the `user` + `manager_id` hierarchy. They keep their existing identity and access paths until a dedicated **Partner Access** initiative (future phase).

```mermaid
flowchart TB
    subgraph platform [Platform Layer]
        Admin[administrator]
    end
    subgraph tenant [Tenant Layer]
        Org[organization role user]
        OrgRecord[organizations table]
        OrgPolicy[org_module_entitlements]
    end
    subgraph members [Member Layer]
        User[user role members]
        Desig[designations]
        Tree[manager_id hierarchy]
        Grants[permission_grants]
    end
    subgraph engine [Authorization Engine]
        CanFn["can(user, module, action)"]
        ScopeResolver[scope resolver]
        LeadEngine[lead visibility engine]
    end
    Admin --> OrgRecord
    Org --> OrgRecord
    User --> Desig
    User --> Tree
    User --> Grants
    OrgPolicy --> CanFn
    Grants --> CanFn
    Tree --> ScopeResolver
    ScopeResolver --> LeadEngine
    CanFn --> API[API + UI]
```

**Default assumptions** (no clarifications received):
- **Backend**: Incremental refactor on existing **Express** monolith ([`Server/server.ts`](Server/server.ts)); NestJS optional Phase 4+.
- **Module gating**: **Three-tier** — subscription/plan → org entitlements → user permission grants (preserves today's `features[]` + `permissions[]` semantics, unified under one engine).

---

## Core Design Philosophy

| Principle | Today (problem) | Target |
|-----------|-----------------|--------|
| Authorization primitive | `if (role === 'manager')` in ~90 Client files, ~45 Server files | `can(user, 'leads', 'view', { scope })` |
| Tenant model | Org = `users` row with `role='organization'` | `organizations` table; org owner is a `user` with `system_role='organization'` |
| Hierarchy | `parent_id`, `reporting_manager_id`, `hr_manager_id` used inconsistently ([`leadAccess.ts`](Server/src/services/leadAccess.ts), [`userController.ts`](Server/src/controllers/userController.ts)) | Single `manager_id` for reporting tree; optional `hr_manager_id` for HRMS workflows only |
| Permissions storage | `users.permissions text[]` — 57 opaque strings, catalog only in frontend | Normalized `permissions` + `permission_grants` with scopes |
| UI routing | ~100 `RoleGuard` usages + duplicate `/agent/*`, `/manager/*` trees in [`App.tsx`](Client/src/App.tsx) | Permission-driven routes + single route tree |
| Backend enforcement | Only `recruitment` + minimal checks server-side | Every mutating API calls authorization engine |

**Non-negotiable engineering rules:**
1. No new `role === 'agent'` or `role === 'manager'` checks after Phase 1 (internal users only)
2. All **internal user** authorization flows through `AuthorizationService`
3. JWT carries identity + tenant context only—not permission lists (permissions loaded + cached server-side)
4. Every domain query includes `organization_id` filter (except `administrator` with explicit global scope)
5. **Do not** migrate `channel_partner` or `independent_agent` into designations or `reporting_closure`

---

## External Partner Model (Out of Scope)

`channel_partner` and `independent_agent` are a **parallel account class**, not part of the internal org hierarchy refactor.

### How they differ from internal users

| Aspect | Internal users (`system_role: user`) | Partners (`channel_partner`, `independent_agent`) |
|--------|--------------------------------------|---------------------------------------------------|
| Purpose | Employees/members inside an org tenant | External sales/distribution network |
| Hierarchy | `manager_id` + `reporting_closure` tree | **No** manager tree; flat or org-linked only |
| Designations | Manager, HR, Agent, Trainer, etc. | **None** — not job titles within org |
| Permission engine | Full `can(module, action, scope)` | **Legacy paths preserved** — own-leads-only, approval gates |
| Frontend routes | Single permission-driven tree (`/leads`, `/deals`, …) | Keep separate routes (`/channel-partner/*`, independent team mgmt) |
| ERP-Mobile | N/A for internal CRM web | Allowed login types ([`ERP-Mobile/src/hooks/useAuth.ts`](ERP-Mobile/src/hooks/useAuth.ts)) |
| Lead visibility | Scope-based (own/team/org) | **Own assigned leads only** ([`leadAccess.ts`](Server/src/services/leadAccess.ts)) |
| Approval | Standard user creation | `is_approved` required for independent agents |

### Database handling during migration

Add `account_class` enum on `users`:

```sql
account_class: 'internal' | 'channel_partner' | 'independent_agent'
```

| Legacy `crm_role` | `system_role` | `account_class` | In this refactor? |
|-------------------|---------------|-----------------|-------------------|
| `administrator` | `administrator` | `internal` | Yes |
| `organization` | `organization` | `internal` | Yes |
| `manager`, `agent`, `hr`, `other`, … | `user` | `internal` | Yes |
| `channel_partner` | **unchanged** | `channel_partner` | **No** — legacy compat only |
| `independent_agent` | **unchanged** | `independent_agent` | **No** — legacy compat only |

- Partners **retain** `legacy_role` (`crm_role` value) for the lifetime of this project phase
- Partners are **excluded** from `designations`, `designation_permission_templates`, and `reporting_closure`
- Partners **do not** receive `permission_grants` migration in Phase 1 — existing `users.permissions[]` stays until Partner Access phase
- `AuthorizationService.can()` delegates to `PartnerAccessAdapter` when `account_class !== 'internal'`

### Partner access adapter (minimal change)

```typescript
// AuthorizationService.ts
async can(ctx: AuthContext, module: string, action: string, resource?: ResourceRef) {
  if (ctx.accountClass === 'channel_partner' || ctx.accountClass === 'independent_agent') {
    return PartnerAccessAdapter.can(ctx, module, action, resource) // wraps existing leadAccess logic
  }
  // ... standard internal user resolution
}
```

### Frontend handling

- **Do not** collapse `/channel-partner/dashboard`, `/channel-partner/leads`, etc. into the internal permission-driven route tree
- **Do not** remove [`ManageChannelPartners.tsx`](Client/src/pages/users/ManageChannelPartners.tsx) or [`ManageIndependentTeam.tsx`](Client/src/pages/users/ManageIndependentTeam.tsx)
- Internal [`SidebarNav.tsx`](Client/src/components/layout/SidebarNav.tsx) refactor applies only when `account_class === 'internal'`
- Partner UIs continue using existing role checks until Partner Access initiative

### Future: Partner Access initiative (not this plan)

Separate follow-up to design:
- Partner-specific permission templates (e.g. `leads.view` scope=own only)
- Partner onboarding and approval workflows
- Optional partner org linkage vs platform-wide partners
- ERP-Mobile alignment

---

## Database Refactor

### Phase 0: New core tables

#### `organizations`
Purpose: First-class tenant. Replaces "organization user row IS the tenant."

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | Migrate from existing org-user ids |
| `name` | text | |
| `slug` | text UNIQUE | `Vishray`, `abc-realty` |
| `status` | enum | `active`, `suspended`, `inactive` |
| `settings` | jsonb | Lead statuses, branding, timezone |
| `organization_token` | text UNIQUE | Webhook token (moved from users) |
| `subscription_id` | uuid FK | → `user_subscriptions` or new `org_subscriptions` |
| `created_at` | timestamptz | |

Indexes: `(status)`, `(slug)`, GIN on `settings` if queried.

#### `users` (refactored)
Strip tenant identity from user row; keep person identity.

| Column | Change |
|--------|--------|
| `system_role` | enum: `administrator`, `organization`, `user` — replaces `crm_role` for **internal** accounts only |
| `account_class` | enum: `internal`, `channel_partner`, `independent_agent` — partners stay outside hierarchy refactor |
| `organization_id` | FK → `organizations.id` (required for `user` and `organization` roles) |
| `manager_id` | FK → `users.id` — **single hierarchy field** |
| `designation_id` | FK → `designations.id` |
| `hr_manager_id` | Keep for HRMS-only routing (leave approval chain) |
| `permissions` | **Deprecated** → migrate to `permission_grants` |
| `features` | **Deprecated** → migrate to `organization_module_entitlements` |
| `parent_id` | **Deprecated** after migration |
| `role` | Keep temporarily as `legacy_role` for compat layer |

Constraints:
- `system_role = 'organization'` → user is org owner; `organization_id` must match their org
- `system_role = 'administrator'` → `organization_id IS NULL`
- `system_role = 'user'` + `account_class = 'internal'` → `organization_id NOT NULL`, `manager_id` optional
- `account_class IN ('channel_partner', 'independent_agent')` → **excluded** from `manager_id` hierarchy triggers and `reporting_closure`
- Trigger: `manager_id` must reference user in same `organization_id` (internal users only; prevent cross-tenant hierarchy)

#### `designations`
Org-scoped job titles—not security roles.

| Column | Type |
|--------|------|
| `id` | uuid PK |
| `organization_id` | uuid FK (NULL = system template) |
| `name` | text — "Sales Head", "Agent", "HR", "Trainer" |
| `slug` | text |
| `department_id` | uuid FK nullable |
| `is_active` | boolean |
| `is_system_template` | boolean — seeded templates copied on org creation |

Unique: `(organization_id, slug)`.

**Migration mapping from current `crm_role` (internal users only):**

| Legacy `crm_role` | `system_role` | `account_class` | Default designation |
|-------------------|---------------|-----------------|---------------------|
| `administrator` | `administrator` | `internal` | Platform Administrator |
| `organization`, `super_admin` | `organization` | `internal` | Organization Owner |
| `manager`, `sub_admin` | `user` | `internal` | Manager |
| `agent`, `user`, `employee` | `user` | `internal` | Sales Agent |
| `hr` | `user` | `internal` | HR Executive |
| `other` | `user` | `internal` | Trainer (or map from `profile_type`) |
| `channel_partner` | — | `channel_partner` | **Not migrated** — keep `legacy_role` |
| `independent_agent` | — | `independent_agent` | **Not migrated** — keep `legacy_role` |

#### `modules`
Platform module registry (replaces hardcoded `CRMFeature` union).

| Column | Example |
|--------|---------|
| `key` | `leads`, `deals`, `hrms`, `calling` |
| `name` | Lead Management |
| `category` | `crm`, `hrms`, `platform` |
| `is_core` | boolean |

Seed from [`Client/src/types/user.ts`](Client/src/types/user.ts) `CRMFeature` + HRMS groupings.

#### `permission_definitions`
Canonical permission catalog (moves catalog from frontend to DB).

| Column | Example |
|--------|---------|
| `id` | uuid |
| `module_key` | `leads` |
| `action` | `view`, `create`, `edit`, `delete`, `export`, `assign` |
| `key` | `leads.view` (unique) |
| `description` | |
| `default_scope` | `team` |
| `supports_scopes` | `['own','team','organization']` |

Migrate all 57 keys from [`Client/src/utils/permissions.ts`](Client/src/utils/permissions.ts):
- `access_leads` → `leads.view` (scope: organization)
- `access_leads_readonly` → `leads.view` (scope: organization, metadata: read_only)
- `export_leads` → `leads.export`
- `module_access_leads` → **remove** — replaced by org entitlement + `leads.view` scope
- `module_access_hrms` invert logic → `hrms.view` deny override pattern (see Authorization Engine)

#### `organization_module_entitlements`
What modules an org has purchased/enabled (replaces `users.features[]` on org row).

| Column | Notes |
|--------|-------|
| `organization_id` | FK |
| `module_key` | FK → modules |
| `enabled` | boolean |
| `limits` | jsonb — seats, API quotas |
| `source` | `subscription`, `manual`, `trial` |

#### `designation_permission_templates`
Default permission bundle when assigning a designation.

| Column | Notes |
|--------|-------|
| `designation_id` | FK |
| `permission_key` | FK → permission_definitions |
| `scope` | `own`, `team`, `organization` |
| `effect` | `allow` / `deny` |

Example: designation "Sales Agent" template:
- `leads.view` → `own`
- `leads.edit` → `own`
- `tasks.view` → `own`

Example: designation "Team Lead" template:
- `leads.view` → `team`
- `leads.assign` → `team`

#### `permission_grants` (user-level overrides)
The runtime source of truth for member users.

| Column | Notes |
|--------|-------|
| `id` | uuid PK |
| `organization_id` | FK — denormalized for fast tenant queries |
| `user_id` | FK → users (NULL if org-level grant) |
| `permission_key` | FK |
| `scope` | `own`, `team`, `organization`, `global` |
| `effect` | `allow` / `deny` |
| `granted_by` | uuid |
| `expires_at` | nullable |

Unique: `(user_id, permission_key)` where not expired.

**Resolution order** (deny wins):
1. `administrator` → global allow (minus platform policy)
2. `organization` role → all permissions within entitled modules for their org
3. Org not entitled to module → deny
4. User `permission_grants` (explicit)
5. `designation_permission_templates`
6. Default deny

#### `reporting_closure` (materialized hierarchy)
For performant team queries at scale.

| Column | Notes |
|--------|-------|
| `ancestor_id` | manager up the chain |
| `descendant_id` | report |
| `organization_id` | tenant |
| `depth` | int |

Maintained by trigger on `users.manager_id` changes — **internal users only** (`account_class = 'internal'`). Partners are never inserted into `reporting_closure`. Replaces recursive CTEs in hot paths ([`leadAccess.ts`](Server/src/services/leadAccess.ts) `getManagerAgentIds`) for internal hierarchy only.

#### Audit & activity (extend existing)

| Table | Purpose |
|-------|---------|
| `user_activity_logs` | Exists ([`069_user_activity_logs.sql`](Server/supabase/migrations/069_user_activity_logs.sql)) — add `permission_key`, `resource_type`, `resource_id` |
| `authorization_audit_log` (new) | Every denied access + privilege grant/revoke |
| `user_sessions` | Keep ([`072_session_management.sql`](Server/supabase/migrations/072_session_management.sql)) |

### Domain table hardening

~30 migrations already have `organization_id` (leads, projects, assignment_rules, etc.). **Audit remaining 48 migrations** for missing `organization_id`:

Priority tables lacking or nullable `organization_id`:
- Review `ad_accounts`, `call_logs`, `plots`, `sales`, `quotations`
- Add `NOT NULL` + FK after backfill

**Every new table rule:**
```sql
organization_id uuid NOT NULL REFERENCES organizations(id),
CONSTRAINT tenant_isolation CHECK (organization_id IS NOT NULL)
```
Plus composite indexes: `(organization_id, <common_filter>)` on leads, deals, tasks, call_logs.

### ER diagram (target)

```mermaid
erDiagram
    organizations ||--o{ users : has
    organizations ||--o{ organization_module_entitlements : entitles
    organizations ||--o{ designations : defines
    designations ||--o{ designation_permission_templates : defaults
    users ||--o{ permission_grants : overrides
    users ||--o| users : manager_id
    users }o--|| designations : has
    modules ||--o{ permission_definitions : contains
    permission_definitions ||--o{ permission_grants : granted
    permission_definitions ||--o{ designation_permission_templates : templated
    organizations ||--o{ leads : owns
    users ||--o{ leads : assigned_to
    reporting_closure }o--|| users : ancestor
    reporting_closure }o--|| users : descendant
```

---

## Authorization Engine

### Location
New server module: [`Server/src/authorization/`](Server/src/authorization/)

```
authorization/
  AuthorizationService.ts      # can(), canMany(), assert()
  PermissionResolver.ts        # grant resolution + deny precedence
  ScopeResolver.ts             # own | team | org | global
  EntitlementService.ts        # org module gates
  HierarchyService.ts            # reporting_closure queries
  LeadAccessService.ts           # replaces leadAccess.ts (internal users)
  PartnerAccessAdapter.ts        # channel_partner + independent_agent (legacy rules, out of scope)
  types.ts
  cache/
    PermissionCache.ts           # Redis-backed
  middleware/
    authorize.ts                 # authorize('leads', 'edit')
```

### Core API

```typescript
type Scope = 'own' | 'team' | 'organization' | 'global'
type Effect = 'allow' | 'deny'

interface AuthContext {
  userId: string
  systemRole: 'administrator' | 'organization' | 'user'
  accountClass: 'internal' | 'channel_partner' | 'independent_agent'
  organizationId: string | null
  designationId: string | null
  legacyRole?: string // populated for partner accounts only
}

// Primary entry point
can(ctx: AuthContext, module: string, action: string, resource?: ResourceRef): Promise<boolean>

// Throws 403 — use in controllers
assert(ctx, module, action, resource?): Promise<void>

// Batch for UI bootstrap
getEffectivePermissions(ctx): Promise<Record<string, { allowed: boolean; scope: Scope }>>
```

### Scoped permission evaluation

Example effective grant for a Team Lead:
```json
{
  "leads": { "view": "team", "edit": "team", "create": "team", "delete": false, "export": "team" },
  "deals": { "view": "team", "edit": "own" },
  "hrms": { "view": false }
}
```

**Scope resolution rules:**

| Scope | SQL filter pattern |
|-------|-------------------|
| `own` | `assigned_to = :userId` OR `created_by = :userId` |
| `team` | `assigned_to IN (:descendantIds)` via `reporting_closure` |
| `organization` | `organization_id = :orgId` |
| `global` | No org filter (administrator only) |

**`can()` algorithm:**
0. If `accountClass` is `channel_partner` or `independent_agent` → delegate to `PartnerAccessAdapter` (legacy rules; no designation/scope resolution)
1. Load entitlements — is module enabled for org?
2. If `systemRole === 'organization'` and module entitled → allow (org admin)
3. If `systemRole === 'administrator'` → allow with `global` scope (configurable policy)
4. Resolve permission grant for `module.action`
5. If `effect === 'deny'` → false
6. If no resource provided → return boolean grant exists
7. If resource provided → apply scope filter against resource ownership

### Middleware (replaces [`authorizeRole`](Server/src/middleware/auth.ts))

```typescript
// Before
router.post('/agents', authorizeRole(['administrator', 'organization', 'manager']), ...)

// After
router.post('/users', authenticateJWT, authorize('users', 'create'), ...)
router.get('/leads', authenticateJWT, authorize('leads', 'view'), ...)
router.put('/leads/:id', authenticateJWT, authorize('leads', 'edit', { loadResource: loadLead }), ...)
```

Keep [`authenticateJWT`](Server/src/middleware/auth.ts) — extend JWT claims:

```typescript
{
  sub: userId,
  systemRole: 'user',
  organizationId: 'uuid',
  sessionId: 'uuid'
  // NO permissions in JWT
}
```

### Caching (Redis)

| Key | TTL | Invalidation |
|-----|-----|--------------|
| `perm:{userId}` | 5 min | User grant change, designation change |
| `entitle:{orgId}` | 15 min | Subscription/plan change |
| `tree:{orgId}:{userId}` | 10 min | `manager_id` change |
| `closure:{orgId}` | 30 min | Hierarchy restructure |

On permission update: publish invalidation event via Redis pub/sub → all API instances flush.

### Map legacy permissions → new keys (compat shim)

During migration, `PermissionCompatLayer` accepts old keys:

| Legacy | New |
|--------|-----|
| `access_leads` | `leads.view` scope=organization |
| `access_leads_readonly` | `leads.view` + `metadata.read_only=true` |
| `manage_attendance` | `hrms.attendance.manage` scope=organization |
| `recruitment` | `hrms.recruitment.manage` scope=organization |

Shim lives server-side for 2 phases; frontend migrates to new keys in Phase 3.

---

## Lead Access Engine

Replace [`Server/src/services/leadAccess.ts`](Server/src/services/leadAccess.ts) with `LeadAccessService`.

### Visibility model

```mermaid
flowchart TD
    Request[GET /leads/:id] --> AuthZ[can user leads view]
    AuthZ --> Scope{resolved scope}
    Scope -->|own| OwnFilter["assigned_to = userId"]
    Scope -->|team| TeamFilter["assigned_to IN descendants"]
    Scope -->|organization| OrgFilter["organization_id = orgId"]
    Scope -->|global| AllFilter["no org filter"]
    OwnFilter --> Return[lead row]
    TeamFilter --> Return
    OrgFilter --> Return
    AllFilter --> Return
```

### List vs single-resource

- **List endpoints**: Apply scope as SQL WHERE clause in repository layer—not post-filter in JS
- **Single resource**: `assertCanViewLead` → `can(ctx, 'leads', 'view', { type: 'lead', id })`

### Assignment flow

Assignment requires `leads.assign` permission:
- Scope `team` → can only assign to descendants
- Scope `organization` → can assign to any user in org
- Validate assignee `users.organization_id === ctx.organizationId`

### Manager visibility without roles

CEO → Sales Head → Team Lead → Agent chain is **purely** `manager_id` + `reporting_closure` for **internal users only**:
- Sales Head sees all leads assigned to anyone in their subtree
- No `role === 'manager'` check anywhere for internal users

### Partner lead access (unchanged in this refactor)

`channel_partner` and `independent_agent` continue using existing own-leads-only rules via `PartnerAccessAdapter`:
- `lead.assigned_to === userId` (same as today in [`leadAccess.ts`](Server/src/services/leadAccess.ts))
- No team/org scope expansion for partners
- `independent_agent` still requires `is_approved === true` at login

### Performance

- Use `reporting_closure` for team scope (O(1) join vs recursive CTE)
- Index: `leads(organization_id, assigned_to, status)`
- For 100k users/org: partition `reporting_closure` by `organization_id`

---

## Frontend Refactor

### Target state structure

```
Client/src/
  auth/
    AuthProvider.tsx          # session only (keep)
    useAuth.ts
  authorization/
    AuthorizationProvider.tsx  # replaces PermissionProvider + FeatureProvider
    useAuthorization.ts        # can(), canScope(), permissions map
    useEntitlements.ts         # module gates
    Can.tsx                    # <Can module="leads" action="create">
    CanScope.tsx
    withAuthorization.tsx
    permissionKeys.ts          # generated from API / shared package
  routing/
    ProtectedRoute.tsx         # auth only
    AuthorizedRoute.tsx        # permission + module check
    routePermissions.ts        # single map: path → { module, action }
  layout/
    DynamicSidebar.tsx         # built from entitlements + permissions
    AppLayout.tsx              # remove role-based CRM/HRMS toggle logic
```

### `<Can>` component

```tsx
<Can module="leads" action="create">
  <CreateLeadButton />
</Can>

<Can module="leads" action="export" fallback={null}>
  <ExportButton />
</Can>
```

`Can` reads from `AuthorizationProvider` context—no role checks.

### Bootstrap flow

1. Login → JWT stored (unchanged)
2. `GET /api/auth/me` → user profile + designation
3. `GET /api/auth/permissions` → effective permission map (cached in memory + sessionStorage, TTL 5 min)
4. `AuthorizationProvider` exposes `can('leads', 'view')`

Remove dual `hasPermission`/`hasFeature` sync-async paradox from [`permissions.ts`](Client/src/utils/permissions.ts) (administrator async=false issue).

### Dynamic sidebar

Build menu from config:

```typescript
const NAV_ITEMS = [
  { label: 'Leads', path: '/leads', module: 'leads', action: 'view' },
  { label: 'Deals', path: '/deals', module: 'deals', action: 'view' },
  { label: 'HRMS', path: '/hrms', module: 'hrms', action: 'view' },
]
// Filter: entitlements[module] && can(module, action)
```

Delete 38 role checks in [`SidebarNav.tsx`](Client/src/components/layout/SidebarNav.tsx).

### Route consolidation

**Delete** duplicate role-prefixed route trees in [`App.tsx`](Client/src/App.tsx) for **internal roles only** (`/agent/leads`, `/manager/leads`, `/organization/leads`, etc.).

Single route for internal users:
```
/leads → AuthorizedRoute({ module: 'leads', action: 'view' }) → Leads
```

**Keep separate** partner route trees (do not merge):
- `/channel-partner/*` — channel partner dashboard and pages
- Independent agent flows via [`ManageIndependentTeam.tsx`](Client/src/pages/users/ManageIndependentTeam.tsx) and existing partner entry points

Remove [`RoleGuard`](Client/src/components/layout/RoleGuard.tsx), [`RoleBasedRedirect`](Client/src/components/layout/RoleBasedRedirect.tsx), [`roleBasedRoutes.ts`](Client/src/utils/roleBasedRoutes.ts) for **internal roles only** after migration. Partner routes may retain `RoleGuard` until Partner Access initiative.

Replace [`crmAccess.ts`](Client/src/utils/crmAccess.ts) role shortcuts with thin wrappers over `can()`.

### Page-level migration pattern

```tsx
// Before (Leads.tsx — 75 role checks)
if (profile.role === 'manager' || profile.role === 'organization') ...

// After
const { can } = useAuthorization()
const canExport = can('leads', 'export')
const canAssign = can('leads', 'assign')
const isReadOnly = can('leads', 'view') && !can('leads', 'edit')
```

### Performance

- Permission map loaded once per session; invalidate on WebSocket `permissions.updated` event
- Memoize `can()` with stable permission map reference
- Sidebar/menu computed once per permission change (useMemo)
- Avoid per-button API calls

---

## Backend Refactor

### Target folder structure (Express modular monolith)

```
Server/src/
  app.ts                    # express setup
  server.ts                 # entry
  modules/
    auth/
      auth.routes.ts
      auth.controller.ts
      auth.service.ts
    organizations/
    users/
    leads/
      leads.routes.ts
      leads.controller.ts
      leads.service.ts
      leads.repository.ts
    deals/
    hrms/
    ...
  authorization/            # shared engine (above)
  shared/
    middleware/
      authenticate.ts
      validate.ts
      tenantContext.ts
    repositories/
    errors/
    events/
  infrastructure/
    database.ts
    redis.ts
    queue.ts
```

### Layer responsibilities

| Layer | Responsibility |
|-------|----------------|
| **routes** | HTTP mapping, call `authorize()` middleware |
| **controllers** | Request/response, no business logic |
| **services** | Business rules, call `AuthorizationService` |
| **repositories** | Supabase queries, always accept `organizationId` |
| **authorization** | All access decisions |

### Tenant context middleware

After `authenticateJWT`, inject:
```typescript
req.auth = { userId, systemRole, organizationId, designationId }
req.tenant = { organizationId } // required for user/org roles
```

Repository base class enforces:
```typescript
query.eq('organization_id', ctx.organizationId)
```

### API versioning

Introduce `/api/v2/` for new permission-native endpoints while `/api/v1/` runs compat shim (3-month window).

Example v2 endpoints:
- `GET /api/v2/auth/permissions`
- `GET /api/v2/leads` (scope-aware)
- `PUT /api/v2/users/:id/permissions`
- `GET /api/v2/designations`
- `POST /api/v2/designations/:id/apply-template`

### Close security gaps (from audit)

Add `authenticateJWT` + `authorize()` to currently open routes:
- [`payments.ts`](Server/src/routes/payments.ts)
- [`payroll.ts`](Server/src/routes/payroll.ts)
- [`biometric.ts`](Server/src/routes/biometric.ts)
- [`upload.ts`](Server/src/routes/upload.ts)
- [`adminAnalytics.ts`](Server/src/routes/adminAnalytics.ts)

### Socket.IO auth

[`server.ts`](Server/server.ts) lines 137-143: require JWT in handshake, verify before `socket.join(`user:${userId}`)`.

---

## Migration Plan

### Production zero-breakage guarantee

**Requirement:** Every existing production user (all orgs, all internal roles, all partners) must continue working exactly as today through every deployment until their org is explicitly opted into the new engine—and even then, effective access must be **identical** to pre-migration behavior.

#### What must not break

| Surface | Today | During migration | After org cutover |
|---------|-------|------------------|-------------------|
| Active JWT sessions (24h) | Valid until expiry | **Remain valid** — middleware accepts old JWT shape (`role`, `userId`) and new shape (`systemRole`, `accountClass`) | Same |
| `localStorage` `user_session` | Used by web client | **No forced logout** — old session shape still parsed; refreshed profile adds new fields additively | New shape via gradual refresh |
| Login (`POST /api/auth/login`) | Returns `role`, `permissions[]` | Response **includes all old fields** plus new `system_role`, `designation`, `account_class` | Old fields kept until Phase 4 |
| `GET /api/auth/session` | Validates active users | Same — never reject user solely because new columns populated | Same |
| Bookmarked URLs (`/agent/leads`, `/manager/dashboard`) | Role-prefixed routes | **Redirects preserved** via `RoleBasedRedirect` until Phase 3 complete for that org | Canonical `/leads` |
| ERP-Mobile (`AsyncStorage user_session`) | Old API contract | **Unchanged response shape** via compat shim | Shim until mobile app updated |
| Partner users (`channel_partner`, `independent_agent`) | Own-leads, approval gates | **Zero behavior change** — `PartnerAccessAdapter` only | Separate future initiative |
| Org permissions UI ([`PermissionsPage.tsx`](Client/src/components/PermissionsPage.tsx)) | Edits `users.permissions[]` | Dual-write to old column **and** `permission_grants` during transition | New UI only after cutover |
| Realtime permission updates (Supabase) | `users` table subscription | Keep working — both old and new columns updated on save | Same |
| Webhooks (`organization_token`) | Token on org user row | **Token preserved** — copied to `organizations.organization_token`; old location kept until Phase 4 | Migrated |
| Integrations (CallerDesk, Meta, Google Ads) | Org-scoped configs | No config migration that changes tokens/keys | Same |

#### Migration modes per organization

```mermaid
stateDiagram-v2
    [*] --> LegacyOnly: production today
    LegacyOnly --> ShadowMode: Phase1 data migrated
    ShadowMode --> DualEnforce: parity 100% passed
    DualEnforce --> NewOnly: org flag enabled
    NewOnly --> [*]: Phase4 cleanup
    ShadowMode --> LegacyOnly: rollback flag
    DualEnforce --> LegacyOnly: rollback flag
```

| Mode | `organizations.settings.auth_mode` | User experience |
|------|--------------------------------------|-----------------|
| `legacy_only` | Default at deploy | Identical to today — new tables exist but unused for enforcement |
| `shadow` | After data migration | Identical to today — new engine runs in background, logs mismatches only |
| `dual` | After parity tests pass | Identical access — new engine enforces but legacy path still available as fallback |
| `new_only` | Per-org opt-in | New UI/routes; legacy shims still respond for API compat |
| `rollback` | Emergency | Instant revert to `legacy_only` without DB rollback |

**Rule:** No org moves to `dual` or `new_only` without signed-off parity report for **every user in that org**.

#### Permission parity validation (mandatory gate)

Before enabling new authorization for any org, run automated parity suite:

```typescript
for (const user of orgUsers) {
  for (const legacyPerm of LEGACY_PERMISSION_KEYS) {
    const oldResult = legacyHasPermission(user, legacyPerm)      // current permissions.ts logic
    const newResult = await authz.can(user, mapLegacyToNew(legacyPerm))
    assert(oldResult === newResult, { userId: user.id, perm: legacyPerm })
  }
  for (const scenario of LEAD_ACCESS_SCENARIOS) {
    const oldLeads = await legacyLeadQuery(user, scenario)
    const newLeads = await newLeadQuery(user, scenario)
    assert(setEquals(oldLeads, newLeads))
  }
}
```

Run against **production snapshot** (anonymized copy) before each phase. Store results in `migration_parity_reports` table.

#### Per-user data migration (production users)

Every existing `users` row is migrated **additively** — nothing deleted until Phase 4:

| User type | Migration actions | What user sees |
|-----------|-------------------|----------------|
| Organization owner | Create `organizations` row; set `system_role=organization`, `account_class=internal`; copy `features[]` → entitlements; copy `permissions[]` → grants | No change |
| Manager | `system_role=user`, designation=Manager; merge org+user permissions → grants; `manager_id` from `COALESCE(reporting_manager_id, parent_id)` | No change |
| Agent | `system_role=user`, designation=Sales Agent; inherit org permissions → grants; `manager_id` from manager | No change |
| HR | `system_role=user`, designation=HR Executive; own `permissions[]` → grants | No change |
| Other/Trainer | `system_role=user`, designation from `profile_type`; own permissions only (no org inheritance) | No change |
| Administrator | `system_role=administrator`; map features to entitlements | No change |
| Channel partner | `account_class=channel_partner`; **no** system_role/designation change; keep `legacy_role` | No change |
| Independent agent | `account_class=independent_agent`; keep `is_approved`, `legacy_role` | No change |

**Inactive/suspended users** are migrated the same way — status fields unchanged.

#### JWT and session backward compatibility

Existing production JWTs contain `{ userId, role, organizationId }`. Middleware must support **both**:

```typescript
// authenticateJWT — dual-read during Phases 1-4
req.userRole = decoded.systemRole ?? decoded.role           // new || old
req.accountClass = decoded.accountClass ?? inferFromRole(decoded.role)
req.organizationId = decoded.organizationId
```

- **Do not invalidate** existing tokens on deploy
- **Do not require** clients to re-login after migration
- New logins get enriched JWT (additive claims only)
- Optional: on session poll (`GET /api/auth/session`), return migrated profile so client upgrades `user_session` gradually

#### API backward compatibility layer

`LegacyCompatLayer` wraps all breaking changes:

| Old endpoint / behavior | Compat strategy |
|------------------------|-----------------|
| `GET /api/users/permissions/:role` | Shim reads `permission_grants` + designation; returns old `permissions[]` string array |
| `PUT /api/users/permissions/:role` | Dual-write: updates `permission_grants` **and** `users.permissions[]` |
| `GET /api/session-context/organization/:id/permissions` | Unchanged response shape; reads from new tables internally |
| `GET /api/session-context/organization/:id/features` | Unchanged; reads from `organization_module_entitlements` |
| Login response `user.role` | Populated from `legacy_role` or mapped designation slug for display |
| Login response `user.permissions` | Computed from new engine but returned as old string[] |
| All existing `/api/*` routes (v1) | **No URL changes** — behavior identical until org `auth_mode >= dual` |

New endpoints live under `/api/v2/*` only — nothing existing is removed.

#### Frontend backward compatibility

Phases 1-2 (backend migration):
- **No frontend deploy required** — existing [`PermissionProvider`](Client/src/components/layout/PermissionProvider.tsx), [`RoleGuard`](Client/src/components/layout/RoleGuard.tsx), and role-prefixed routes keep working

Phase 3 (frontend migration):
- **Dual-run**: `AuthorizationProvider` + `PermissionProvider` both active; if `can()` disagrees with `hasPermission()`, log warning and **use legacy result** until org is `new_only`
- **No forced route change**: old URLs redirect, never 404
- **Sidebar**: if new dynamic sidebar hides an item the old sidebar showed, treat as **parity failure** — block cutover

Phase 4 (simplified — **legacy columns stay authoritative**):
- **No** `permission_grants` / `modules` / `permission_definitions` tables (deferred indefinitely)
- **No** dropping `users.role`, `users.permissions[]`, `users.features[]`, or `users.parent_id`
- Code cleanup: remove dead compat paths, finish page-level `can()` where still using role-only gates
- Per org: `auth_mode` → `new_only` when parity clean (still reads same DB columns)
- Optional: Supabase RLS, security hardening, ERP-Mobile stays on v1 permission shape

#### Deployment safety checklist (every release)

1. DB migration is **additive only** (new tables/columns, no drops)
2. Parity suite passes on staging copy of production data
3. Smoke test: login as one user per role type per pilot org
4. Rollback script tested: `auth_mode = legacy_only` via admin API
5. Monitor: `authorization_parity_mismatches` metric must be zero before org cutover
6. Active session count stable post-deploy (no mass logout spike)

#### Rollback without data loss

| Trigger | Action | User impact |
|---------|--------|-------------|
| Parity mismatch detected | Set org `auth_mode = legacy_only` | None — instant |
| New engine bug in production | Deploy previous API build + `legacy_only` flag | None |
| Bad data migration | Re-run migration script (idempotent); old columns still authoritative | None if `legacy_only` |
| Phase 4 regression | Set org `auth_mode = legacy_only` + redeploy previous build | None — columns unchanged |

**Never drop** `users.role`, `users.permissions[]`, `users.features[]`, `users.parent_id` in the simplified model — they remain the source of truth.

### Guiding principles
- **Zero big-bang** — old and new systems run in parallel via compat layer
- **Production users first** — no existing user loses access or is forced to re-onboard
- **Additive database** — new columns/tables only until Phase 4 sign-off
- **Prove parity before enforce** — shadow mode → parity tests → per-org cutover
- **Database first, then API, then UI**
- **Feature flags** per org: `organizations.settings.auth_mode` (`legacy_only` | `shadow` | `dual` | `new_only`)

### Phase 1 — Foundation (Weeks 1-3)

1. Create new tables: `organizations`, `modules`, `permission_definitions`, `designations`, `designation_permission_templates`, `organization_module_entitlements`, `permission_grants`, `reporting_closure`
2. **Data migration script:**
   - Insert `organizations` from `users WHERE role='organization'`
   - Set `users.system_role` + `account_class` from legacy `role` mapping (**skip** `channel_partner` and `independent_agent` for system_role/designation migration)
   - Copy `users.features[]` → `organization_module_entitlements`
   - Copy `users.permissions[]` → `permission_grants` with inferred scopes (**internal users only**)
   - Populate `designations` from distinct **internal** legacy roles per org (manager, agent, hr, other — not partners)
   - Build `reporting_closure` from `COALESCE(manager_id, parent_id, reporting_manager_id)` where `account_class = 'internal'`
   - Set `account_class = 'channel_partner' | 'independent_agent'` on partner rows; preserve `legacy_role`
3. Deploy `AuthorizationService` + `LegacyCompatLayer` + `PartnerAccessAdapter` (enforce nothing — `auth_mode = legacy_only` for all orgs)
4. Run **parity suite** on production snapshot; fix mapping gaps before any org moves to `shadow`
5. Add `GET /api/v2/auth/permissions` (opt-in; old clients ignore)
6. Enable `auth_mode = shadow` per pilot org — log mismatches only
7. **No breaking changes** — all existing endpoints, JWTs, sessions, and login responses unchanged

### Phase 2 — Backend enforcement (Weeks 4-7)

Priority order (highest risk first):
1. **Leads** — [`leadsController.ts`](Server/src/controllers/leadsController.ts), [`leadsService.ts`](Server/src/services/leadsService.ts), [`leadsPageService.ts`](Server/src/services/leadsPageService.ts)
2. **Users** — [`userController.ts`](Server/src/controllers/userController.ts)
3. **Deals** — dealsBoard services
4. **HRMS** — leave, attendance, payroll, recruitment
5. **Projects/Inventory**
6. **Integrations** (org-scoped configs)

Per module:
- Add `authorize()` middleware gated by org `auth_mode` (no-op when `legacy_only`)
- When `auth_mode >= dual`: use `can()`; on failure fall back to legacy check and log mismatch
- Replace inline role checks with `can()` only after parity confirmed for that module
- Add integration tests: **legacy behavior === new behavior** per user fixture

Keep `legacy_role`, `permissions[]`, `features[]`, `parent_id` columns as authoritative until Phase 4. Dual-write on all permission edits.

### Phase 3 — Frontend migration (Weeks 8-11)

1. Add `AuthorizationProvider` alongside existing `PermissionProvider` (dual-run with **legacy wins on conflict**)
2. Per-org frontend cutover only when backend `auth_mode >= dual` for that org
3. Migrate [`SidebarNav.tsx`](Client/src/components/layout/SidebarNav.tsx), [`AppLayout.tsx`](Client/src/components/layout/AppLayout.tsx) — verify menu parity vs old sidebar before enabling
4. Migrate high-traffic pages: Leads, Deals, Dashboard, HRMS — page-by-page with parity checks
5. Replace `RoleGuard` → `AuthorizedRoute` per org (keep `RoleBasedRedirect` for bookmarked URLs)
6. Collapse role-prefixed routes to single tree per org after cutover
7. Update [`PermissionsPage.tsx`](Client/src/components/PermissionsPage.tsx) → designation + grant editor (dual-write during transition)
8. **Do not remove** `PermissionProvider`, `FeatureProvider`, `permissions.ts`, `features.ts`, `crmAccess.ts` until all orgs are `new_only`

### Phase 4 — Stabilize & cleanup (simplified; Weeks 12-13)

**Decision:** Keep existing `users` columns as the **only** permission/feature store. Skip migrations `083`/`084` (no `permission_grants` catalog). Phase 4 is **code + ops**, not schema teardown.

#### 4.1 — Per-org cutover (test DB first, then second DB)

1. Run `npm run validate:phase2` and `npm run validate:phase3` — both green
2. Manual smoke: org, manager, agent, HRMS-only, `personal_hrms` users
3. When satisfied on DB-1, repeat env + `migrate:auth-data` + smoke on DB-2
4. Set org to enforced new engine (columns unchanged):

```sql
UPDATE organizations
SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{auth_mode}', '"new_only"')
WHERE id = '<ORG_UUID>';
```

Rollback anytime: `'legacy_only'` or `'dual'`.

#### 4.2 — Backend cleanup (no column drops)

| Task | Detail |
|------|--------|
| Finish `authorize()` on remaining routes | Leads, users, deals, HRMS controllers still with raw `role ===` |
| Single permission path | `auth_mode >= dual`: `can()` only; remove duplicate legacy branch when org is `new_only` |
| Keep `PermissionResolver` on `users.permissions[]` | Do **not** add DB grant tables |
| Keep `EntitlementService` on `users.features[]` | Org row = module entitlements |
| Parity script | `npm run migrate:auth-parity` before each org `new_only` |

#### 4.3 — Frontend cleanup (no PermissionProvider removal)

| Task | Detail |
|------|--------|
| Page-level role gates | Replace remaining `profile.role === 'manager'` **access** checks with `can()` / `Can` where they gate UI (not data scoping) |
| Remove dead code | Unused `RoleGuard`, duplicate role-prefixed routes (done in Phase 3) |
| Keep `permissions.ts` + `features.ts` | Catalog stays in code — intentional |
| `PermissionsPage` | Continues editing `users.permissions[]` via API — no dual-write to grant tables |

#### 4.4 — Optional hardening (recommended, not blocking)

- Open route auth audit (payroll, biometric, uploads) — **application layer only**
- Socket JWT handshake
- Remove dev header bypass in production

**Out of scope for this project (do not add):**
- Supabase RLS policies
- DB triggers / trigger functions
- New Postgres functions for auth or hierarchy (use app code + existing columns)

#### 4.5 — Explicitly out of Phase 4 (do not do)

- Drop `users.role`, `users.permissions[]`, `users.features[]`, `users.parent_id`
- Create `permission_grants`, `modules`, `permission_definitions` tables
- Remove `role` from login/session JSON (ERP-Mobile + web still need it)
- Force all orgs to `new_only` in one release — one org at a time

#### 4.6 — Done criteria

- [ ] All target orgs on `new_only` with zero parity mismatches for 14+ days
- [ ] `validate:phase2` + `validate:phase3` pass on release branch
- [ ] No user loses access vs pre-refactor checklist
- [ ] Both DBs (test + production) migrated with same steps

### Rollback strategy

- `organizations.settings.auth_mode = 'legacy_only'` reverts to legacy code paths **instantly** (no deploy required)
- Keep `permissions[]` + `features[]` + `parent_id` + `role` as authoritative **permanently** in simplified model
- DB migrations stay additive-only (080 foundation OK; no 083/084 grant catalog)
- Pre-cutover export: `users` permission/feature columns → CSV backup
- API rollback: previous Docker image + `legacy_only` flag on all orgs

### Backward compatibility API

All existing clients (web, ERP-Mobile, integrations) continue using v1 endpoints unchanged:

`GET /api/users/permissions/:role` continues to work via shim that:
1. Maps `:role` → designation (or `legacy_role` for partners)
2. Returns grants in old string format for stale clients (ERP-Mobile)

Login/session responses always include:
```json
{
  "user": {
    "user_id": "...",
    "role": "manager",
    "permissions": ["access_leads", "..."],
    "organization_id": "...",
    "system_role": "user",
    "account_class": "internal",
    "designation": { "id": "...", "name": "Manager" }
  }
}
```
Old clients read `role` + `permissions`; new clients read `system_role` + designation. Both work simultaneously.

---

## Scalability Plan

### Target scale
- 100+ organizations
- 100k+ users
- 10M+ leads

### Database
- **Postgres (Supabase)** — primary store; partition large tables by `organization_id` at 50M+ rows
- **Composite indexes** on all tenant queries
- **`reporting_closure`** maintained incrementally (not full rebuild)
- Read replicas for analytics dashboards

### Redis
- Permission cache, entitlement cache, hierarchy cache
- Rate limiting per org
- Pub/sub for cache invalidation across API instances

### Queue (BullMQ / pg-boss)
- Hierarchy rebuild jobs
- Bulk permission propagation (designation template change → re-apply to N users)
- Audit log writes (async)
- Payroll, subscription expiry (already have [`subscriptionJobs.ts`](Server/src/jobs/subscriptionJobs.ts))

### Search
- Leads/deals full-text: Postgres `tsvector` per org initially
- At scale: OpenSearch/Typesense with `organization_id` as mandatory filter

### WebSocket
- Room per `organization:{id}` + `user:{id}`
- Auth via JWT handshake
- Events: `permissions.updated`, `lead.assigned`, `entitlements.changed`

### Future extensibility

| Capability | Design hook |
|------------|-------------|
| Custom modules | `modules` table + plugin manifest registering permissions |
| Workflow engine | Triggers check `can()` before step execution |
| ABAC hybrid | Add `policies` table with JSON conditions on resource attributes |
| Custom fields | Field-level permissions via `permission_definitions.resource_type` |
| Multi-org users | `user_organization_memberships` junction (not Phase 1) |

---

## Security Plan

### Tenant isolation
- **Application layer**: mandatory `organization_id` in every repository query
- **JWT**: `organizationId` claim validated against user's current org on every request
- **Prevent cross-tenant**: `manager_id` FK trigger same-org; assignee validation in lead assignment
- **Future**: Supabase RLS policies as belt-and-suspenders

### Privilege escalation prevention
- Only `organization` role can grant permissions within their org
- `administrator` grants logged in `authorization_audit_log`
- Users cannot modify their own `permission_grants`
- `designation_permission_templates` changes require `users.admin` permission
- Deny rules override allow

### JWT hardening
- Remove dev header bypass in production ([`auth.ts`](Server/src/middleware/auth.ts) lines 41-51)
- Remove default JWT secret fallback
- Add refresh tokens (7-day refresh, 1-hour access token)
- Rotate `session_token` on refresh; keep `user_sessions` revocation

### Audit trails
- Log: grant create/revoke, denied access (sampled), role/designation changes, org suspension
- Immutable append-only `authorization_audit_log`

### Service role key
- Long-term: migrate hot paths to user-scoped Supabase client with RLS
- Short-term: repository layer enforces tenant filter (lint rule: no `.from()` without `organization_id`)

---

## Recommended Technical Stack

| Concern | Recommendation |
|---------|----------------|
| Primary DB | PostgreSQL (Supabase) — keep |
| Cache | **Redis** (permissions, hierarchy, rate limits) |
| Queue | **BullMQ** + Redis (or pg-boss if avoiding new infra) |
| API | Express modular monolith → optional NestJS later |
| Frontend | React + TanStack Query for permission/profile caching |
| Shared types | `@Vishray/permissions` package (permission keys, types) shared by Client + Server |
| Realtime | Socket.IO with JWT auth + Redis adapter for multi-instance |
| Search | Postgres FTS → OpenSearch at 10M+ leads |
| Migrations | Supabase migrations (additive phases) |
| Feature flags | `organizations.settings` + LaunchDarkly optional |

---

## Final Enterprise Architecture

### Ideal hierarchy (runtime)

```
Platform Administrator (system_role: administrator, account_class: internal)
└── Organization: Vishray (organizations table)
    ├── Org Owner (system_role: organization, designation: Owner)
    └── Internal Users (system_role: user, account_class: internal)
        ├── CEO (designation, manager_id: null)
        │   └── Sales Head (manager_id: CEO)
        │       └── Team Lead (manager_id: Sales Head)
        │           └── Agent (manager_id: Team Lead)
        └── HR Manager (designation: HR, hr_manager_id for HRMS chain)

── Separate from above (NOT in hierarchy tree) ──
Channel Partner (account_class: channel_partner, legacy_role preserved)
Independent Agent (account_class: independent_agent, legacy_role preserved, is_approved gate)
```

### Permission flow (end-to-end)

```mermaid
sequenceDiagram
    participant UI as React UI
    participant API as Express API
    participant AuthZ as AuthorizationService
    participant Redis as Redis Cache
    participant DB as PostgreSQL

    UI->>API: GET /leads (Bearer JWT)
    API->>API: authenticateJWT
    API->>AuthZ: can(ctx, leads, view)
    AuthZ->>Redis: get perm:userId
    alt cache miss
        AuthZ->>DB: grants + entitlements + designation template
        AuthZ->>Redis: set perm:userId TTL 5m
    end
    AuthZ-->>API: allowed, scope=team
    API->>DB: SELECT leads WHERE org_id AND assigned_to IN descendants
    API-->>UI: leads[]
```

### Ideal folder structure (summary)

**Server:** `modules/*` + `authorization/*` + `shared/*` + `infrastructure/*`

**Client:** `auth/*` + `authorization/*` + `routing/*` + `pages/*` (no role-specific page duplicates)

### Enterprise best practices applied
- **Salesforce-style**: three-tier entitlements (plan → org → user)
- **HubSpot-style**: scoped visibility (own/team/org)
- **Notion-style**: explicit deny + override grants
- **Zoho-style**: designation templates with per-user overrides
- **Monday.com-style**: module-based feature gates independent of job title

### Success metrics
- **100% permission parity** for all production users before any org cutover (automated gate)
- **Zero forced logouts** during any deployment (monitor active session count)
- **Zero access regression tickets** in 30-day soak per org after cutover
- Zero `role === 'manager'` grep results in **internal user** code paths (after full migration)
- 100% mutating API routes for internal users use `authorize()` (when `auth_mode >= dual`)
- Partner accounts continue functioning via `PartnerAccessAdapter` with zero regression
- Permission bootstrap < 50ms (cached) for internal users
- Lead list query < 200ms at 100k leads/org with closure indexes
- Single route tree in App.tsx for internal users; partner routes remain isolated

### Effort estimate
| Phase | Duration | Team |
|-------|----------|------|
| Phase 1 Foundation | 3 weeks | 2 backend |
| Phase 2 Backend | 4 weeks | 2 backend + 1 QA |
| Phase 3 Frontend | 4 weeks | 2 frontend + 1 backend |
| Phase 4 Stabilize | 1-2 weeks | backend + frontend |
| **Total** | **~13 weeks** | 3-4 engineers |

---

## Immediate next steps (when approved)

1. Write migration `080_organizations_and_authorization.sql` with new tables (**additive only**)
2. Build production data migration script (idempotent; dry-run on prod snapshot first)
3. Build `AuthorizationService` + `LegacyCompatLayer` + permission seed from existing 57 keys
4. Build **parity test suite** — run against all production users before any enforcement
5. Migrate one pilot org in `shadow` mode → fix gaps → promote to `dual` → then `new_only`
6. Pilot Leads module end-to-end on pilot org only before rolling to remaining orgs
7. Frontend dual-run only after pilot org backend parity is signed off
