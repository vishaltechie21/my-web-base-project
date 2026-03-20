# Feature-Based Permission System

## Overview

The Maxpine CRM now uses a **feature-based permission system** that allows administrators to control which modules and features are available to each organization. This replaces the previous role-based conditional system with a more flexible, scalable approach.

## Architecture

### Core Components

1. **Database Layer** (`users.features` column)
   - Stores an array of enabled features for each organization
   - Type: `text[]`
   - Indexed with GIN for fast lookups

2. **Type Definitions** (`client/src/types/user.ts`)
   - `CRMFeature`: Union type of all available features
   - `CrmUserProfile`: Extended to include `features` field

3. **Feature Utilities** (`src/utils/features.ts`)
   - `hasFeature()`: Async feature check with org lookup
   - `hasFeatureSync()`: Synchronous feature check with caching
   - `getUserFeatures()`: Get all features for a user
   - Feature caching mechanism for performance

4. **Feature Context** (`client/src/components/layout/FeatureProvider.tsx`)
   - React context for feature access throughout the app
   - `useFeatures()`: Hook to access feature checks
   - Automatic feature loading for managers/agents from their organization

5. **Feature Guards** (`client/src/components/layout/FeatureGuard.tsx`)
   - `FeatureGuard`: Route-level feature protection
   - `MultiFeatureGuard`: Multiple feature requirements

## Available Features

| Feature | Description | Icon |
|---------|-------------|------|
| `leads` | Lead Management Module | `fas fa-users` |
| `deals` | Deal Management Module | `fas fa-handshake` |
| `calling` | Call Management Module | `fas fa-phone` |
| `tasks` | Task Management Module | `fas fa-tasks` |
| `integrations` | Platform Integrations Module | `fas fa-plug` |
| `analytics` | Analytics & Reports Module | `fas fa-chart-line` |
| `team_management` | Team Management Module | `fas fa-users-cog` |
| `assignment_rules` | Assignment Rules Module | `fas fa-sitemap` |

## How It Works

### For Organizations

Organizations have features stored directly in their `users` record:

```typescript
{
  id: "org-uuid",
  role: "organization",
  features: ["leads", "deals", "calling", "tasks"]
}
```

### For Managers and Agents

Managers and agents **inherit** features from their organization:

```typescript
// Manager/Agent record
{
  id: "user-uuid",
  role: "manager",
  organization_id: "org-uuid",
  features: null  // Not stored, inherited from organization
}
```

The system automatically fetches the organization's features when checking access.

### For Administrators

Administrators have access to **all features** by default, regardless of the features array.

## Usage Examples

### In Components

```typescript
import { useFeatures } from '../components/layout/FeatureProvider'

function MyComponent() {
  const { hasFeature, features, isLoading } = useFeatures()
  
  if (isLoading) return <div>Loading...</div>
  
  return (
    <div>
      {hasFeature('leads') && <LeadsSection />}
      {hasFeature('deals') && <DealsSection />}
      {hasFeature('calling') && <CallsSection />}
    </div>
  )
}
```

### In Routes

```typescript
import { FeatureGuard } from './components/layout/FeatureGuard'

<Route path="/leads" element={
  <FeatureGuard feature="leads">
    <Leads />
  </FeatureGuard>
} />
```

### Multiple Feature Requirements

```typescript
import { MultiFeatureGuard } from './components/layout/FeatureGuard'

<MultiFeatureGuard 
  features={['leads', 'calling']} 
  requireAll={true}
>
  <LeadCallingComponent />
</MultiFeatureGuard>
```

### Async Feature Checks

```typescript
import { hasFeature } from '../utils/features'

async function checkAccess(user) {
  const canAccessLeads = await hasFeature(user, 'leads')
  if (canAccessLeads) {
    // Proceed with leads access
  }
}
```

## Creating Organizations with Features

### Step-by-Step Process

1. **Organization Details** - Name, email, password
2. **Features Selection** - Choose which modules to enable
3. **Permissions** - Set action-level permissions
4. **Team Structure** - Add managers and agents
5. **Review & Create** - Confirm and create

### Features Step

The features selection step shows all available features with:
- Feature icon
- Feature name
- Feature description
- Enabled/Disabled status

Organizations can be created with any combination of features.

## Enabling Features for Existing Organizations

Use the provided script to enable all features for existing organizations:

```bash
node scripts/testing/enable-all-features-for-existing-orgs.mjs
```

This script:
- Fetches all organizations from the database
- Updates each organization with all available features
- Provides progress feedback

## Performance Optimization

### Feature Caching

The system includes a caching mechanism to avoid repeated database queries:

```typescript
// Cache duration: 5 minutes
const organizationFeaturesCache = new Map<string, { 
  features: CRMFeature[], 
  timestamp: number 
}>()
```

### Cache Management

```typescript
import { clearOrganizationFeaturesCache, clearAllFeatureCaches } from '../utils/features'

// Clear cache for specific organization
clearOrganizationFeaturesCache(organizationId)

// Clear all caches
clearAllFeatureCaches()
```

## Migration from Role-Based System

### Before (Role-Based)

```typescript
// Hard-coded role checks
{profile?.role === 'organization' && <IntegrationsSection />}
{profile?.role === 'manager' && <TeamSection />}
```

### After (Feature-Based)

```typescript
// Dynamic feature checks
{hasFeature('integrations') && <IntegrationsSection />}
{hasFeature('team_management') && <TeamSection />}
```

## Benefits

1. **Flexibility**: Enable/disable features per organization
2. **Scalability**: Easy to add new features
3. **Customization**: Tailor CRM to each client's needs
4. **Revenue**: Different pricing tiers based on features
5. **Maintainability**: Centralized feature management
6. **Performance**: Caching reduces database queries

## Database Schema

### Migration

```sql
-- Add features column
ALTER TABLE users ADD COLUMN features text[] DEFAULT ARRAY[]::text[];

-- Create index for fast lookups
CREATE INDEX idx_users_features ON users USING GIN (features);
```

### Example Data

```sql
-- Organization with all features
UPDATE users 
SET features = ARRAY[
  'leads', 'deals', 'calling', 'tasks', 
  'integrations', 'analytics', 'team_management', 'assignment_rules'
]
WHERE role = 'organization' AND id = 'org-uuid';

-- Organization with limited features
UPDATE users 
SET features = ARRAY['leads', 'tasks']
WHERE role = 'organization' AND id = 'other-org-uuid';
```

## Testing

### Manual Testing Checklist

- [ ] Create organization with specific features
- [ ] Verify sidebar shows only enabled features
- [ ] Verify routes are protected by features
- [ ] Test manager inherits org features
- [ ] Test agent inherits org features
- [ ] Test administrator has all features
- [ ] Test feature caching works
- [ ] Test feature updates reflect immediately

### Test Script

```bash
# Enable all features for testing
node scripts/testing/enable-all-features-for-existing-orgs.mjs

# Check organization features in database
psql $DATABASE_URL -c "SELECT name, features FROM users WHERE role = 'organization';"
```

## Troubleshooting

### Features Not Showing

1. Check organization has features enabled in database
2. Clear feature cache: `clearOrganizationFeaturesCache(orgId)`
3. Verify `FeatureProvider` wraps your app
4. Check browser console for errors

### Managers/Agents Can't Access Features

1. Verify `organization_id` is set correctly
2. Check organization has features enabled
3. Ensure feature inheritance is working
4. Clear cache and reload

### Performance Issues

1. Check cache is working (5-minute TTL)
2. Monitor database queries
3. Consider increasing cache duration
4. Use `hasFeatureSync()` where possible

## Future Enhancements

1. **Feature Dependencies**: Some features require others
2. **Feature Limits**: Limit usage within features (e.g., max leads)
3. **Feature Analytics**: Track feature usage per organization
4. **Dynamic Feature Loading**: Load features from external config
5. **Feature Trials**: Time-limited feature access
6. **Feature Marketplace**: Allow organizations to purchase features

## API Reference

### `hasFeature(user, feature)`

Check if user has access to a feature (async).

```typescript
const canAccess = await hasFeature(user, 'leads')
```

### `hasFeatureSync(user, feature, orgFeatures?)`

Check if user has access to a feature (sync).

```typescript
const canAccess = hasFeatureSync(user, 'leads', cachedFeatures)
```

### `getUserFeatures(user)`

Get all features for a user.

```typescript
const features = await getUserFeatures(user)
// ['leads', 'deals', 'calling']
```

### `getAvailableFeatures()`

Get all available features in the system.

```typescript
const allFeatures = getAvailableFeatures()
// ['leads', 'deals', 'calling', 'tasks', ...]
```

### `validateFeatures(features)`

Validate and filter feature array.

```typescript
const valid = validateFeatures(['leads', 'invalid', 'deals'])
// ['leads', 'deals']
```

## Support

For questions or issues with the feature-based permission system:

1. Check this documentation
2. Review the code in `client/src/utils/features.ts`
3. Check the implementation in `client/src/components/layout/FeatureProvider.tsx`
4. Contact the development team

---

**Last Updated**: November 1, 2025  
**Version**: 1.0.0  
**Status**: Production Ready ✅

