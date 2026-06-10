import type { CrmUserProfile, CRMFeature } from '../types/user'
import { SessionContextApi } from '../services/sessionContextService'

// Features we explicitly hide from administrators (superadmins)
const ADMIN_BLOCKED_FEATURES: CRMFeature[] = ['calling']

// Feature descriptions for UI
export const FEATURE_DESCRIPTIONS: Record<CRMFeature, string> = {
  leads: 'Manage and track all leads in your organization',
  deals: 'Track deals from lead to conversion',
  calling: 'Make and receive calls, view call history',
  tasks: 'Create and manage tasks and activities',
  integrations: 'Connect with ad platforms and external services',
  analytics: 'View reports and performance analytics',
  team_management: 'Manage managers and agents in your team',
  assignment_rules: 'Configure automated lead assignment rules',
  units: 'Manage real estate projects and plot inventory',
  hrms: 'Complete HRMS with employee management, attendance, leaves, performance, and payroll',
  organizations_management: 'Create and manage organizations under administrator (Administrator-only)',
  live_messages: 'Real-time WhatsApp messages for all leads'
}

// Feature icons for UI
export const FEATURE_ICONS: Record<CRMFeature, string> = {
  leads: 'fas fa-chart-bar',
  deals: 'fas fa-handshake',
  calling: 'fas fa-phone',
  tasks: 'fas fa-tasks',
  integrations: 'fas fa-plug',
  analytics: 'fas fa-chart-line',
  team_management: 'fas fa-users-cog',
  assignment_rules: 'fas fa-sitemap',
  units: 'fas fa-warehouse',
  hrms: 'fas fa-user-tie',
  organizations_management: 'fas fa-building',
  live_messages: 'fab fa-whatsapp'
}

// Cache for organization features to avoid repeated DB calls
const organizationFeaturesCache = new Map<string, { features: CRMFeature[], timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

// Get organization features from database with caching
async function getOrganizationFeatures(organizationId: string | null): Promise<CRMFeature[]> {
  if (!organizationId) return []

  // Check cache first
  const cached = organizationFeaturesCache.get(organizationId)
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.features
  }

  try {
    const raw = await SessionContextApi.getOrganizationFeatures(organizationId)
    const asStrings = (Array.isArray(raw) ? raw : []).map((f) => String(f))
    const features = validateFeatures(asStrings) as CRMFeature[]

    // Update cache
    organizationFeaturesCache.set(organizationId, {
      features,
      timestamp: Date.now()
    })

    return features
  } catch (error) {
    console.error('Error fetching organization features:', error)
    return []
  }
}

/** Read cached org features for sync permission resolution (empty if cache miss). */
export function getCachedOrganizationFeatures(organizationId: string): CRMFeature[] {
  const cached = organizationFeaturesCache.get(organizationId)
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.features
  }
  return []
}

// Clear cache for a specific organization
export function clearOrganizationFeaturesCache(organizationId: string) {
  organizationFeaturesCache.delete(organizationId)
}

// Clear all feature caches
export function clearAllFeatureCaches() {
  organizationFeaturesCache.clear()
}

// Check if user has access to a specific feature (async version)
export async function hasFeature(user: CrmUserProfile | null, feature: CRMFeature): Promise<boolean> {
  if (!user) return false

  // Administrator checks features from their profile if set, otherwise gets all features (except blocked ones)
  if (user.role === 'administrator') {
    // If administrator has specific features set in DB, use those
    if (user.features && user.features.length > 0) {
      const validatedFeatures = validateFeatures(user.features as string[])
      return validatedFeatures.includes(feature)
    }
    // Legacy behavior: if no features set, give all features except blocked ones
    return !ADMIN_BLOCKED_FEATURES.includes(feature)
  }

  if (user.role === 'hr') {
    return feature === 'hrms'
  }

  // Organizations get features from their own record
  if (user.role === 'organization') {
    if (!user.features) return false
    const validatedFeatures = validateFeatures(user.features as string[])
    return validatedFeatures.includes(feature)
  }

  if (['manager', 'agent', 'other'].includes(user.role)) {
    if (Array.isArray(user.features) && user.features.length > 0) {
      const userFeatures = validateFeatures(user.features as string[])
      return userFeatures.includes(feature)
    }
    const orgFeatures = await getOrganizationFeatures(user.organization_id)
    return orgFeatures.includes(feature)
  }

  return false
}

// Check if user has access to a specific feature (synchronous version)
// Note: For managers/agents, this only works if features are pre-loaded
export function hasFeatureSync(user: CrmUserProfile | null, feature: CRMFeature, orgFeatures?: CRMFeature[]): boolean {
  if (!user) return false

  // Administrator checks features from their profile if set, otherwise gets all features (except blocked ones)
  if (user.role === 'administrator') {
    // If administrator has specific features set in DB, use those
    if (user.features && user.features.length > 0) {
      const validatedFeatures = validateFeatures(user.features as string[])
      return validatedFeatures.includes(feature)
    }
    // Legacy behavior: if no features set, give all features except blocked ones
    return !ADMIN_BLOCKED_FEATURES.includes(feature)
  }

  if (user.role === 'hr') {
    return feature === 'hrms'
  }

  // Organizations check their own features
  if (user.role === 'organization') {
    if (!user.features) return false
    const validatedFeatures = validateFeatures(user.features as string[])
    return validatedFeatures.includes(feature)
  }

  if (['manager', 'agent', 'other'].includes(user.role)) {
    if (Array.isArray(user.features) && user.features.length > 0) {
      const userFeatures = validateFeatures(user.features as string[])
      return userFeatures.includes(feature)
    }

    if (orgFeatures) {
      return orgFeatures.includes(feature)
    }

    if (user.organization_id) {
      const cached = organizationFeaturesCache.get(user.organization_id)
      if (cached) {
        return cached.features.includes(feature)
      }
    }

    return false
  }

  return false
}

// Get all features for a user
export async function getUserFeatures(user: CrmUserProfile | null): Promise<CRMFeature[]> {
  if (!user) return []

  // Administrator: check features from their profile if set, otherwise use all features (except blocked ones)
  if (user.role === 'administrator') {
    // If administrator has specific features set in DB, use those
    if (user.features && user.features.length > 0) {
      return validateFeatures(user.features as string[])
    }
    // Legacy behavior: if no features set, give all features except blocked ones
    return getAvailableFeatures().filter(feature => !ADMIN_BLOCKED_FEATURES.includes(feature))
  }

  if (user.role === 'hr') {
    return ['hrms']
  }

  // Organizations get features from their own record
  if (user.role === 'organization') {
    return validateFeatures((user.features || []) as string[])
  }

  if (['manager', 'agent', 'other'].includes(user.role)) {
    if (Array.isArray(user.features) && user.features.length > 0) {
      return validateFeatures(user.features as string[])
    }
    return await getOrganizationFeatures(user.organization_id)
  }

  return []
}

// Get all available features
export function getAvailableFeatures(): CRMFeature[] {
  return [
    'leads',
    'deals',
    'calling',
    'tasks',
    'integrations',
    'analytics',
    'team_management',
    'assignment_rules',
    'units',
    'hrms',
    'organizations_management'
  ]
}

// Validate features array
export function validateFeatures(features: string[]): CRMFeature[] {
  const validFeatures: CRMFeature[] = []
  const availableFeatures = getAvailableFeatures()

  for (let feature of features) {
    // Backward compatibility: map old feature name to new one
    if (feature === 'inventory_management') {
      feature = 'units'
    }

    if (availableFeatures.includes(feature as CRMFeature)) {
      if (!validFeatures.includes(feature as CRMFeature)) {
        validFeatures.push(feature as CRMFeature)
      }
    }
  }

  return validFeatures
}

// Check if user has multiple features
export async function hasAllFeatures(user: CrmUserProfile | null, features: CRMFeature[]): Promise<boolean> {
  if (!user || features.length === 0) return false

  const checks = await Promise.all(features.map(f => hasFeature(user, f)))
  return checks.every(result => result)
}

// Check if user has at least one of the features
export async function hasAnyFeature(user: CrmUserProfile | null, features: CRMFeature[]): Promise<boolean> {
  if (!user || features.length === 0) return false

  const checks = await Promise.all(features.map(f => hasFeature(user, f)))
  return checks.some(result => result)
}
