import type { CrmUserProfile, CRMFeature } from '@shared/types/user'
import { SessionContextApi } from '@core/auth/sessionContextService'

// Features we explicitly hide from administrators (superadmins)
const ADMIN_BLOCKED_FEATURES: CRMFeature[] = ['calling']

// Feature descriptions for UI
export const FEATURE_DESCRIPTIONS: Partial<Record<CRMFeature, string>> = {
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
  personal_hrms: 'Employee self-service HRMS – view personal attendance, leaves, performance, and tasks',
  support_tickets: 'Create and manage support tickets for customer issues',
  live_messages: 'Real-time WhatsApp messages for all leads',
  hrms_employees: 'Manage employees, schedules, and profile status',
  hrms_attendance: 'Attendance records monitor and schedules',
  hrms_leaves: 'Manage leave requests and leave balances',
  hrms_performance: 'Track employee performance, KPIs, and goals',
  hrms_appraisal: 'Appraisal center for salary hikes and promotions',
  hrms_documents: 'Manage team documents and employee files',
  hrms_tasks: 'HRMS tasks assignment and workflows',
  hrms_recruitment: 'Manage recruitment pipelines and job applications',
  hrms_onboarding: 'Manage onboarding & offboarding processes',
  hrms_departments: 'Manage departments and organizational structure',
  hrms_payroll: 'Manage salary components, salary structures, approvals, payroll runs, and payslips',
  hospital: 'Patients, appointments, admissions, laboratory, pharmacy and hospital billing'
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
  personal_hrms: 'fas fa-user-clock',
  organizations_management: 'fas fa-building',
  support_tickets: 'fas fa-headset',
  live_messages: 'fab fa-whatsapp',
  hrms_employees: 'fas fa-id-card',
  hrms_attendance: 'fas fa-calendar-check',
  hrms_leaves: 'fas fa-calendar-times',
  hrms_performance: 'fas fa-chart-line',
  hrms_appraisal: 'fas fa-award',
  hrms_documents: 'fas fa-folder-open',
  hrms_tasks: 'fas fa-list-check',
  hrms_recruitment: 'fas fa-user-tie',
  hrms_onboarding: 'fas fa-user-plus',
  hrms_departments: 'fas fa-sitemap',
  hrms_payroll: 'fas fa-calculator',
  hospital: 'fas fa-house-medical'
}

export const CRM_FEATURES: CRMFeature[] = [
  'leads',
  'deals',
  'calling',
  'tasks',
  'integrations',
  'analytics',
  'team_management',
  'assignment_rules',
  'units',
  'support_tickets'
]

/** Bought the Hospital module and nothing else. Every organization has support tickets. */
export function isHospitalOnly(features: readonly string[]): boolean {
  return (
    features.includes('hospital') &&
    features.every((feature) => feature === 'hospital' || feature === 'support_tickets')
  )
}

export const HRMS_FEATURES: CRMFeature[] = [
  'hrms',
  'personal_hrms',
  'hrms_employees',
  'hrms_attendance',
  'hrms_leaves',
  'hrms_performance',
  'hrms_appraisal',
  'hrms_documents',
  'hrms_tasks',
  'hrms_recruitment',
  'hrms_onboarding',
  'hrms_departments',
  'hrms_payroll'
]

// Cache for organization features to avoid repeated DB calls
const organizationFeaturesCache = new Map<string, { features: CRMFeature[], timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

/** Self-service HRMS pages granted by personal_hrms (not full admin HRMS). */
const PERSONAL_HRMS_FEATURES: CRMFeature[] = [
  'hrms_attendance',
  'hrms_leaves',
  'hrms_performance',
  'hrms_tasks',
]

function orgAllowsHrmsEntitlement(featuresList: CRMFeature[]): boolean {
  return (
    featuresList.includes('personal_hrms') ||
    featuresList.includes('hrms') ||
    featuresList.some((f) => f.startsWith('hrms_'))
  )
}

// Helper to check features with backward compatibility mapping
export function checkFeatureMatching(featuresList: CRMFeature[], targetFeature: CRMFeature): boolean {
  if (featuresList.includes(targetFeature)) {
    return true
  }
  // Legacy org rows may still store inventory_management while the UI uses units.
  if (
    (targetFeature === 'units' && featuresList.some((f) => (f as string) === 'inventory_management')) ||
    ((targetFeature as string) === 'inventory_management' && featuresList.includes('units'))
  ) {
    return true
  }
  // personal_hrms may be granted when the org has any HRMS entitlement
  if (targetFeature === 'personal_hrms' && orgAllowsHrmsEntitlement(featuresList)) {
    return true
  }
  // personal_hrms users get self-service HRMS sub-modules only (not master hrms)
  if (featuresList.includes('personal_hrms')) {
    if (
      targetFeature === 'hrms' ||
      targetFeature === 'hrms_employees' ||
      PERSONAL_HRMS_FEATURES.includes(targetFeature)
    ) {
      return true
    }
  }
  // If user has master 'hrms' feature, they have access to all hrms sub-features
  if (targetFeature.startsWith('hrms_') && featuresList.includes('hrms')) {
    return true
  }
  // If user is checking for master 'hrms' feature, they have access if they have any hrms sub-feature
  if (targetFeature === 'hrms' && (featuresList.includes('hrms') || featuresList.some(f => f.startsWith('hrms_')))) {
    return true
  }
  return false
}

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

// Read cached org features for sync permission resolution (empty if cache miss).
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
      return checkFeatureMatching(validatedFeatures, feature)
    }
    // Legacy behavior: if no features set, give all features except blocked ones
    return !ADMIN_BLOCKED_FEATURES.includes(feature)
  }

  if (user.role === 'hr') {
    return feature === 'hrms' || HRMS_FEATURES.includes(feature)
  }

  // Organizations get features from their own record
  if (user.role === 'organization') {
    // Organizations always have support_tickets feature by default
    if (feature === 'support_tickets') return true
    if (!user.features) return false
    const validatedFeatures = validateFeatures(user.features as string[])
    return checkFeatureMatching(validatedFeatures, feature)
  }

  if (['manager', 'agent', 'other'].includes(user.role)) {
    if (Array.isArray(user.features) && user.features.length > 0) {
      const userFeatures = validateFeatures(user.features as string[])
      return checkFeatureMatching(userFeatures, feature)
    }
    const orgFeatures = await getOrganizationFeatures(user.organization_id)
    return checkFeatureMatching(orgFeatures, feature)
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
      return checkFeatureMatching(validatedFeatures, feature)
    }
    // Legacy behavior: if no features set, give all features except blocked ones
    return !ADMIN_BLOCKED_FEATURES.includes(feature)
  }

  if (user.role === 'hr') {
    return feature === 'hrms' || HRMS_FEATURES.includes(feature)
  }

  // Organizations check their own features
  if (user.role === 'organization') {
    // Organizations always have support_tickets feature by default
    if (feature === 'support_tickets') return true
    if (!user.features) return false
    const validatedFeatures = validateFeatures(user.features as string[])
    return checkFeatureMatching(validatedFeatures, feature)
  }

  if (['manager', 'agent', 'other'].includes(user.role)) {
    if (Array.isArray(user.features) && user.features.length > 0) {
      const userFeatures = validateFeatures(user.features as string[])
      return checkFeatureMatching(userFeatures, feature)
    }

    if (orgFeatures) {
      return checkFeatureMatching(orgFeatures, feature)
    }

    if (user.organization_id) {
      const cached = organizationFeaturesCache.get(user.organization_id)
      if (cached) {
        return checkFeatureMatching(cached.features, feature)
      }
    }

    return false
  }

  return false
}

// Get all features for a user
export async function getUserFeatures(user: CrmUserProfile | null): Promise<CRMFeature[]> {
  if (!user) return []

  const resolveFeatures = (rawFeatures: CRMFeature[]): CRMFeature[] => {
    let resolved = [...rawFeatures]
    if (rawFeatures.includes('hrms')) {
      resolved = Array.from(new Set([...resolved, ...HRMS_FEATURES]))
    } else if (rawFeatures.some(f => f.startsWith('hrms_'))) {
      resolved = Array.from(new Set([...resolved, 'hrms']))
    }
    return resolved
  }

  // Administrator: check features from their profile if set, otherwise use all features (except blocked ones)
  if (user.role === 'administrator') {
    // If administrator has specific features set in DB, use those
    if (user.features && user.features.length > 0) {
      return resolveFeatures(validateFeatures(user.features as string[]))
    }
    // Legacy behavior: if no features set, give all features except blocked ones
    return resolveFeatures(getAvailableFeatures().filter(feature => !ADMIN_BLOCKED_FEATURES.includes(feature)))
  }

  if (user.role === 'hr') {
    return ['hrms', ...HRMS_FEATURES]
  }

  // Organizations get features from their own record
  if (user.role === 'organization') {
    const orgFeatures = validateFeatures((user.features || []) as string[])
    // Organizations always have support_tickets feature by default
    if (!orgFeatures.includes('support_tickets')) {
      orgFeatures.push('support_tickets')
    }
    return resolveFeatures(orgFeatures)
  }

  if (['manager', 'agent', 'other'].includes(user.role)) {
    if (Array.isArray(user.features) && user.features.length > 0) {
      return resolveFeatures(validateFeatures(user.features as string[]))
    }
    const orgFeatures = await getOrganizationFeatures(user.organization_id)
    return resolveFeatures(orgFeatures)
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
    'support_tickets',
    'hrms',
    'personal_hrms',
    'organizations_management',
    'hrms_employees',
    'hrms_attendance',
    'hrms_leaves',
    'hrms_performance',
    'hrms_appraisal',
    'hrms_documents',
    'hrms_tasks',
    'hrms_recruitment',
    'hrms_onboarding',
    'hrms_departments',
    'hrms_payroll',
    'hospital'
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
