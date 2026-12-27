import { useEffect, useState, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CrmRole, OrganizationPermission, CRMFeature } from '@shared/types/user'
import type { CreateSubscriptionInput, SubscriptionAddonModule, SubscriptionPlanTemplate, SubscriptionType } from '@shared/types/subscription'
import { CORE_PERMISSIONS, HRMS_PERMISSIONS, PERMISSION_DESCRIPTIONS, getRequiredFeatureForPermission } from '@shared/utils/permissions'
import { FEATURE_ICONS } from '@shared/utils/features'
import { stripPermissionsForFeatures } from '@shared/utils/permissions'
import FeaturePermissionsPanel from '@admin/organizations/components/FeaturePermissionsPanel'
import { sendOrganizationWelcomeNotification } from '@shared/utils/notifications'
import { DefaultRulesService } from '@shared/api/defaultRulesService'
import { UserService } from '@shared/api/userService'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import { UploadService } from '@shared/api/uploadService'
import { OrganizationLeadStatusService } from '@shared/api/organizationLeadStatusService'
import { NumberInput } from '@shared/components/NumberInput'
import { FaUserShield } from 'react-icons/fa'
import PasswordInput from '@shared/components/PasswordInput'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, validateEmailFormat, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, MAX_PHONE_LENGTH } from '@shared/utils/inputSanitizers'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import { formatCurrency, moduleDescription, moduleIcon, moduleLabel } from '@shared/utils/subscriptionUtils'
import { useProfile } from '@shared/hooks/useProfile'
import { useFormContext } from '@shared/hooks/useFormContext'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { readStoredSessionRaw } from '@core/http/api'


const AVAILABLE_STATUS_OPTIONS = OrganizationLeadStatusService.getAvailableStatusOptions()

const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const readFileAsDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Invalid file result'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'))
    reader.readAsDataURL(file)
  })
}

type OrganizationForm = {
  name: string
  email: string
  password: string
  profileImage: string | null
  _pendingFile?: File | null
  permissions: OrganizationPermission[]
  features: CRMFeature[]
  leadStatuses: string[]
}

type ManagerPlan = {
  id: string
  name: string
  email: string
  password: string
  phone: string
  profileImage: string | null
  _pendingFile?: File | null
  usersCount: number | undefined
}

type PlannedUser = {
  id: string
  managerId: string
  name: string
  email: string
  password?: string
  phone: string
  profileImage?: string | null
  _pendingFile?: File | null
}
type AddOrganizationStep = 1 | 2 | 3 | 4 | 5 | 6

type SubscriptionSetup = {
  subscriptionType: SubscriptionType
  planTemplateId: string
  durationDays: number
  gracePeriodDays: number
  addonModules: CRMFeature[]
}

const DEFAULT_SUBSCRIPTION_SETUP: SubscriptionSetup = {
  subscriptionType: 'trial',
  planTemplateId: '',
  durationDays: 14,
  gracePeriodDays: 7,
  addonModules: []
}

export default function AddOrganization() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { setIsFormActive, setFormType, setHasUserInteracted } = useFormContext()
  const { attemptNavigation } = useNavigationGuard()
  const [step, setStep] = useState<AddOrganizationStep>(1)
  const [organization, setOrganization] = useState<OrganizationForm>({
    name: '',
    email: '',
    password: '',
    profileImage: null,
    permissions: [],
    features: [],
    leadStatuses: []
  })
  const [managers, setManagers] = useState<ManagerPlan[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [responseMsg, setResponseMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [actorRole, setActorRole] = useState<CrmRole | null>(null)
  const [createdSummary, setCreatedSummary] = useState<{ organizationId: string; managers: Array<{ email: string; usersCreated: number }> } | null>(null)
  const [plannedUsers, setPlannedUsers] = useState<PlannedUser[]>([])
  const [showAllPermissions, setShowAllPermissions] = useState(false)
  const [showStatusOptions, setShowStatusOptions] = useState(false)
  const [activeFeatureTab, setActiveFeatureTab] = useState<'crm' | 'hrms'>('crm')
  const [subscriptionSetup, setSubscriptionSetup] = useState<SubscriptionSetup>(DEFAULT_SUBSCRIPTION_SETUP)
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlanTemplate[]>([])
  const [subscriptionAddons, setSubscriptionAddons] = useState<SubscriptionAddonModule[]>([])
  const [subscriptionCatalogLoading, setSubscriptionCatalogLoading] = useState(false)
  const [crmGroupExpanded, setCrmGroupExpanded] = useState<Record<string, boolean>>({
    hrms_employees: true,
    hrms_attendance: true,
    hrms_leaves: true,
    hrms_documents: true,
    hrms_departments: true,
    hrms_payroll: true,
    hrms_performance: true,
    hrms_tasks: true,
    hrms_recruitment: true,
    hrms_onboarding: true
  })
  const toggleCrmGroup = (key: string) =>
    setCrmGroupExpanded((prev) => ({ ...prev, [key]: !prev[key] }))
  const [managerNameErrors, setManagerNameErrors] = useState<Record<string, string | null>>({})
  const [managerEmailErrors, setManagerEmailErrors] = useState<Record<string, string | null>>({})
  const [managerPasswordErrors, setManagerPasswordErrors] = useState<Record<string, string | null>>({})
  const [managerPhoneErrors, setManagerPhoneErrors] = useState<Record<string, string | null>>({})
  const [managerEmailAvailability, setManagerEmailAvailability] = useState<Record<string, { available: boolean; checking: boolean }>>({})
  const [agentEmailAvailability, setAgentEmailAvailability] = useState<Record<string, { available: boolean; checking: boolean }>>({})
  const [organizationEmailValidationError, setOrganizationEmailValidationError] = useState<string | null>(null)
  const [organizationPasswordError, setOrganizationPasswordError] = useState<string | null>(null)
  const [isCheckingOrgEmail, setIsCheckingOrgEmail] = useState(false)
  const [orgEmailAvailable, setOrgEmailAvailable] = useState<boolean | null>(null)

  // Initialize form context for create form
  useEffect(() => {
    setFormType('create')
    setIsFormActive(false) // Start inactive until user interacts
    setHasUserInteracted(false)
    
    return () => {
      setIsFormActive(false)
      setFormType(null)
      setHasUserInteracted(false)
    }
  }, [setIsFormActive, setFormType, setHasUserInteracted])

  useEffect(() => {
    let isMounted = true
    async function loadSubscriptionCatalog(): Promise<void> {
      setSubscriptionCatalogLoading(true)
      try {
        const [plans, addons] = await Promise.all([
          SubscriptionService.getPlanTemplates(false),
          SubscriptionService.getAddonModules(false)
        ])
        if (!isMounted) return
        setSubscriptionPlans(plans)
        setSubscriptionAddons(addons)
      } catch (error) {
        if (isMounted) {
          setResponseMsg({ type: 'error', text: error instanceof Error ? error.message : 'Failed to load subscription plans.' })
        }
      } finally {
        if (isMounted) setSubscriptionCatalogLoading(false)
      }
    }
    void loadSubscriptionCatalog()
    return () => {
      isMounted = false
    }
  }, [])

  // Check if user has interacted with any input field
  const hasAnyInput = 
    organization.name.trim().length > 0 ||
    organization.email.trim().length > 0 ||
    organization.password.length > 0 ||
    organization.profileImage !== null ||
    subscriptionSetup.planTemplateId.length > 0 ||
    subscriptionSetup.subscriptionType !== DEFAULT_SUBSCRIPTION_SETUP.subscriptionType ||
    subscriptionSetup.durationDays !== DEFAULT_SUBSCRIPTION_SETUP.durationDays ||
    subscriptionSetup.gracePeriodDays !== DEFAULT_SUBSCRIPTION_SETUP.gracePeriodDays ||
    subscriptionSetup.addonModules.length > 0 ||
    managers.length > 0 ||
    plannedUsers.length > 0 ||
    organization.permissions.length > 0 ||
    organization.features.length > 0 ||
    organization.leadStatuses.length > 0

  // Update form active state based on user interaction
  useEffect(() => {
    if (hasAnyInput) {
      setHasUserInteracted(true)
      setIsFormActive(true)
    }
  }, [hasAnyInput, setHasUserInteracted, setIsFormActive])

  // Handle unsaved changes prompt
  useUnsavedChangesPrompt({
    active: hasAnyInput && !submitting && !createdSummary,
    message: 'You have unsaved changes. What would you like to do?',
    confirmText: 'Save Changes',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async () => {
      // Trigger form submission
      const formElement = document.querySelector('form') as HTMLFormElement | null
      if (formElement) {
        formElement.requestSubmit()
      }
      return false // Prevent navigation until form is submitted
    },
    onDeny: async (to, options) => {
      // Reset form and navigate
      setOrganization({ name: '', email: '', password: '', profileImage: null, permissions: [], features: [], leadStatuses: [] })
      setManagers([])
      setPlannedUsers([])
      setSubscriptionSetup(DEFAULT_SUBSCRIPTION_SETUP)
      setStep(1)
      setIsFormActive(false)
      setHasUserInteracted(false)
      
      // Always navigate to organizations list page (same behavior for browser back and page back button)
      // This ensures browser back discard goes to organizations list, not just one step back
      const targetPath = getRoleBasedRoute('/organizations', profile?.role)
      navigate(targetPath, options)
      // Return true to signal that navigation was handled, so guard doesn't call window.history.back()
      return true
    },
    beforeUnload: true
  })

  const trimmedOrganizationName = organization.name.trim()
  const trimmedOrganizationEmail = organization.email.trim()
  const isOrganizationNameEmail = trimmedOrganizationName.length > 0 && emailRegex.test(trimmedOrganizationName)
  const [organizationNameValidationError, setOrganizationNameValidationError] = useState<string | null>(null)
  const organizationNameError =
    trimmedOrganizationName.length === 0
      ? null
      : organizationNameValidationError
        ? organizationNameValidationError
        : isOrganizationNameEmail
          ? 'Organization name cannot be an email address.'
          : trimmedOrganizationName.length < 2
            ? 'Organization name must contain at least 2 characters.'
            : null
  const organizationEmailError =
    trimmedOrganizationEmail.length === 0
      ? null
      : organizationEmailValidationError
        ? organizationEmailValidationError
        : emailRegex.test(trimmedOrganizationEmail)
          ? null
          : 'Enter a valid email address.'

  const reportImageError = (message: string) => {
    setResponseMsg({ type: 'error', text: message })
  }

  const clearImageError = () => {
    if (responseMsg?.type === 'error' && responseMsg.text.includes('profile image')) {
      setResponseMsg(null)
    }
  }

  const handleOrganizationProfileImageChange = async (file?: File) => {
    if (!file) {
      setOrganization(prev => ({ ...prev, profileImage: null }))
      // Clear image error when removing image
      if (responseMsg?.type === 'error' && responseMsg.text.includes('profile image')) {
        setResponseMsg(null)
      }
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setOrganization(prev => ({ ...prev, profileImage: dataUrl, _pendingFile: file }))
      
      // Clear image error when valid image is successfully uploaded
      if (responseMsg?.type === 'error' && responseMsg.text.includes('profile image')) {
        setResponseMsg(null)
      }
    } catch (error) {
      console.error('Error reading organization profile image:', error)
      reportImageError('Unable to read profile image. Please try a different file.')
    }
  }

  const handleManagerProfileImageChange = async (managerId: string, file?: File) => {
    if (!file) {
      updateManager(managerId, { profileImage: null })
      // Clear image error when removing image
      if (responseMsg?.type === 'error' && responseMsg.text.includes('profile image')) {
        setResponseMsg(null)
      }
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      updateManager(managerId, { profileImage: dataUrl, _pendingFile: file })

      // Clear image error when valid image is successfully uploaded
      if (responseMsg?.type === 'error' && responseMsg.text.includes('profile image')) {
        setResponseMsg(null)
      }
    } catch (error) {
      console.error('Error reading manager profile image:', error)
      reportImageError('Unable to read profile image. Please try a different file.')
    }
  }

  const selectedSubscriptionPlan = useMemo(
    () => subscriptionPlans.find((plan) => plan.id === subscriptionSetup.planTemplateId) ?? null,
    [subscriptionPlans, subscriptionSetup.planTemplateId]
  )
  const selectedSubscriptionAddonRows = useMemo(
    () => subscriptionAddons.filter((addon) => subscriptionSetup.addonModules.includes(addon.module_key)),
    [subscriptionAddons, subscriptionSetup.addonModules]
  )
  const availableSubscriptionAddons = useMemo(() => {
    const includedModules = new Set<CRMFeature>(selectedSubscriptionPlan?.included_modules ?? [])
    return subscriptionAddons.filter((addon) => addon.is_active && !includedModules.has(addon.module_key))
  }, [selectedSubscriptionPlan, subscriptionAddons])
  const subscriptionAccessFeatures = useMemo(() => {
    const featureSet = new Set<CRMFeature>(selectedSubscriptionPlan?.included_modules ?? [])
    selectedSubscriptionAddonRows.forEach((addon) => featureSet.add(addon.module_key))
    if (Array.from(featureSet).some((feature) => feature.startsWith('hrms_'))) {
      featureSet.add('personal_hrms')
    }
    return Array.from(featureSet)
  }, [selectedSubscriptionAddonRows, selectedSubscriptionPlan])

  const addonPriceMap = useMemo(
    () => new Map(subscriptionAddons.map((addon) => [addon.module_key, addon.price])),
    [subscriptionAddons]
  )

  const planTotalPrice = useCallback(
    (plan: SubscriptionPlanTemplate) => {
      const addonSum = plan.included_modules.reduce(
        (sum, moduleKey) => sum + (addonPriceMap.get(moduleKey) ?? 0),
        0
      )
      return plan.base_price + addonSum
    },
    [addonPriceMap]
  )

  const subscriptionTotalPrice = useMemo(() => {
    if (!selectedSubscriptionPlan) return 0
    const basePlanPrice = planTotalPrice(selectedSubscriptionPlan)
    const addonTotal = selectedSubscriptionAddonRows.reduce((sum, addon) => sum + addon.price, 0)
    return basePlanPrice + addonTotal
  }, [selectedSubscriptionPlan, planTotalPrice, selectedSubscriptionAddonRows])

  useEffect(() => {
    setOrganization((prev) => {
      const currentFeatures = new Set(prev.features)
      const featuresMatch = currentFeatures.size === subscriptionAccessFeatures.length && subscriptionAccessFeatures.every((feature) => currentFeatures.has(feature))
      const filteredPermissions = prev.permissions.filter((permission) => {
        const requiredFeature = getRequiredFeatureForPermission(permission)
        return !requiredFeature || subscriptionAccessFeatures.includes(requiredFeature)
      })
      const permissionsMatch = filteredPermissions.length === prev.permissions.length && filteredPermissions.every((permission, index) => permission === prev.permissions[index])
      if (featuresMatch && permissionsMatch) return prev
      return {
        ...prev,
        features: subscriptionAccessFeatures,
        permissions: filteredPermissions
      }
    })
  }, [subscriptionAccessFeatures])

  const hrmsFeatureSelected = organization.features.some(f => f.startsWith('hrms_'))
  const visiblePermissions = CORE_PERMISSIONS.filter((perm) =>
    perm !== 'add_managers' &&
    perm !== 'add_agents'
  )
  const allStatusesSelected = AVAILABLE_STATUS_OPTIONS.every((statusMeta) =>
    organization.leadStatuses.includes(statusMeta.status)
  )

  const handleToggleAllStatuses = (checked: boolean) => {
    setOrganization(prev => ({
      ...prev,
      leadStatuses: checked ? AVAILABLE_STATUS_OPTIONS.map(option => option.status) : []
    }))
  }

  useEffect(() => {
    setOrganization(prev => ({
      ...prev,
      permissions: stripPermissionsForFeatures(prev.permissions, prev.features)
    }))
  }, [organization.features])

  // Load current actor role; only Administrator can create bundles
  useEffect(() => {
    ; (async () => {
      // Get user session from active tab storage (your custom auth system)
      const savedSession = readStoredSessionRaw()
      if (!savedSession) return setActorRole(null)

      try {
        const session = JSON.parse(savedSession)
        setActorRole(session.role ?? null)
      } catch (e) {
        console.error('Error parsing session:', e)
        setActorRole(null)
      }
    })()
  }, [])

  // Debounced email check for organization
  useEffect(() => {
    const email = organization.email.trim().toLowerCase()
    if (!email || !emailRegex.test(email)) {
      setOrgEmailAvailable(null)
      setOrganizationEmailValidationError(null)
      return
    }

    const timer = setTimeout(async () => {
      setIsCheckingOrgEmail(true)
      try {
        const result = await UserService.checkEmailAvailability(email)
        setOrgEmailAvailable(result.available)
        if (!result.available) {
          setOrganizationEmailValidationError(result.reason || 'Email is already in use.')
        } else {
          setOrganizationEmailValidationError(null)
        }
      } catch (error) {
        console.error('Error checking email:', error)
      } finally {
        setIsCheckingOrgEmail(false)
      }
    }, 500)

    return () => clearTimeout(timer)
  }, [organization.email])

  // Debounced email check for managers
  // Memoize managers with valid emails to satisfy linter and optimize performance
  const managersWithEmails = useMemo(() => 
    managers.filter(m => m.email && emailRegex.test(m.email)),
    [managers.map(m => m.email).join(',')] // eslint-disable-line react-hooks/exhaustive-deps
  )

  useEffect(() => {
    const timers: Array<ReturnType<typeof setTimeout>> = []
    
    managersWithEmails.forEach(manager => {
      const email = manager.email.trim().toLowerCase()
      
      // If already checking/checked, skip
      if (managerEmailAvailability[manager.id]?.checking) return

      const timer = setTimeout(async () => {
        setManagerEmailAvailability(prev => ({ 
          ...prev, 
          [manager.id]: { available: false, checking: true } 
        }))
        
        try {
          const result = await UserService.checkEmailAvailability(email)
          setManagerEmailAvailability(prev => ({ 
            ...prev, 
            [manager.id]: { available: result.available, checking: false } 
          }))
          
          if (!result.available) {
            setManagerEmailErrors(prev => ({ ...prev, [manager.id]: result.reason || 'Email already exists' }))
          } else {
            setManagerEmailErrors(prev => ({ ...prev, [manager.id]: null }))
          }
        } catch (error) {
          console.error('Error checking manager email:', error)
          setManagerEmailAvailability(prev => ({ 
            ...prev, 
            [manager.id]: { available: false, checking: false } 
          }))
        }
      }, 500)
      
      timers.push(timer)
    })

    return () => timers.forEach(t => clearTimeout(t))
    // Only re-run when the email list actually changes, or when the checking state is reset
  }, [managersWithEmails]) // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced email check for agents
  const plannedUserEmails = plannedUsers.map(a => a.email).join(',')
  const agentsWithEmails = useMemo(() => 
    plannedUsers.filter(a => a.email && emailRegex.test(a.email)),
    [plannedUserEmails] // eslint-disable-line react-hooks/exhaustive-deps
  )

  useEffect(() => {
    const timers: Array<ReturnType<typeof setTimeout>> = []
    
    agentsWithEmails.forEach(agent => {
      const email = agent.email.trim().toLowerCase()
      
      // If already checking, skip
      if (agentEmailAvailability[agent.id]?.checking) return

      const timer = setTimeout(async () => {
        setAgentEmailAvailability(prev => ({ 
          ...prev, 
          [agent.id]: { available: false, checking: true } 
        }))
        
        try {
          const result = await UserService.checkEmailAvailability(email)
          setAgentEmailAvailability(prev => ({ 
            ...prev, 
            [agent.id]: { available: result.available, checking: false } 
          }))
        } catch (error) {
          console.error('Error checking agent email:', error)
          setAgentEmailAvailability(prev => ({ 
            ...prev, 
            [agent.id]: { available: false, checking: false } 
          }))
        }
      }, 500)
      
      timers.push(timer)
    })

    return () => timers.forEach(t => clearTimeout(t))
    // We intentionally omit agentEmailAvailability here to prevent the restart loop.
    // The checking guard handles concurrency, and useMemo handles dependency on data.
  }, [agentsWithEmails]) // eslint-disable-line react-hooks/exhaustive-deps

  const totalUsers = managers.reduce((acc, manager) => {
    const validAgents = plannedUsers.filter((user) => {
      const passwordValid = !!user.password && !validatePasswordLength(user.password)
      return (
        user.managerId === manager.id &&
        user.name.trim().length > 1 &&
        user.email.includes('@') &&
        passwordValid &&
        !!user.phone?.trim()
      )
    })
    return acc + validAgents.length
  }, 0)

  function addManagerRow(): void {
    const managerId = crypto.randomUUID()
    setManagers((prev) => [
      ...prev,
      {
        id: managerId,
        name: '',
        email: '',
        password: '',
        phone: '',
        profileImage: null,
        usersCount: 1,
      },
    ])
  }

  function removeManagerRow(id: string): void {
    setManagers((prev) => prev.filter((s) => s.id !== id))
    setPlannedUsers((prev) => prev.filter((u) => u.managerId !== id))
  }

  function setSubscriptionType(subscriptionType: SubscriptionType): void {
    setSubscriptionSetup((prev) => ({
      ...prev,
      subscriptionType,
      durationDays: subscriptionType === 'trial' ? 14 : 365
    }))
  }

  function toggleSubscriptionAddon(moduleKey: CRMFeature): void {
    setSubscriptionSetup((prev) => ({
      ...prev,
      addonModules: prev.addonModules.includes(moduleKey)
        ? prev.addonModules.filter((key) => key !== moduleKey)
        : [...prev.addonModules, moduleKey]
    }))
  }

  function canContinueFromSubscriptionStep(): boolean {
    return (
      Boolean(selectedSubscriptionPlan) &&
      Number.isInteger(subscriptionSetup.durationDays) &&
      subscriptionSetup.durationDays > 0 &&
      Number.isInteger(subscriptionSetup.gracePeriodDays) &&
      subscriptionSetup.gracePeriodDays >= 0
    )
  }

  function canContinueFromStep1(): boolean {
    return (
      trimmedOrganizationName.length > 1 &&
      !isOrganizationNameEmail &&
      emailRegex.test(trimmedOrganizationEmail) &&
      !validatePasswordLength(organization.password)
    )
  }

  function canContinueFromStep2(): boolean {
    return organization.features.length > 0
  }

  function canContinueFromStep3(): boolean {
    return organization.permissions.length > 0
  }

  const validateManagerPhoneInput = (raw: string): string | null => {
    const managerPhone = raw.trim()
    if (!managerPhone) {
      return 'Mobile number is required.'
    }
    const digitsOnly = managerPhone.replace(/\D/g, '')

    if (managerPhone.startsWith('+91') && digitsOnly.startsWith('91')) {
      const afterPrefix = digitsOnly.slice(2)
      if (afterPrefix.length > MAX_PHONE_LENGTH) {
        return `Maximum ${MAX_PHONE_LENGTH} digits allowed for mobile number.`
      }
      if (afterPrefix.length !== MAX_PHONE_LENGTH) {
        return 'Enter a valid mobile number (10 digits after +91).'
      }
      return null
    }

    if (digitsOnly.length > MAX_PHONE_LENGTH) {
      return `Maximum ${MAX_PHONE_LENGTH} digits allowed for mobile number.`
    }
    if (digitsOnly.length !== MAX_PHONE_LENGTH) {
      return 'Enter a valid 10-digit mobile number.'
    }
    return null
  }

  function validateTeamStructure(): { valid: boolean; message: string | null } {
    if (managers.length === 0) {
      return { valid: false, message: 'Add at least one manager before continuing.' }
    }

    for (const manager of managers) {
      const name = manager.name.trim()
      const email = manager.email.trim()
      const label = name || email || 'this manager'

      if (name.length <= 1) {
        return { valid: false, message: `Enter a name for ${label}.` }
      }
      if (!email.includes('@')) {
        return { valid: false, message: `Enter a valid email for ${label}.` }
      }
      if (validatePasswordLength(manager.password)) {
        return { valid: false, message: validatePasswordLength(manager.password) ?? `Enter a valid password for ${label}.` }
      }
      const managerPhone = manager.phone.trim()
      const managerPhoneDigits = managerPhone.replace(/\D/g, '')
      if (!managerPhone || (managerPhone.startsWith('+91') ? managerPhoneDigits.length !== 12 : managerPhoneDigits.length !== 10)) {
        return { valid: false, message: `Enter a valid mobile number for ${label}.` }
      }
      if (typeof manager.usersCount !== 'number' || manager.usersCount < 1) {
        return { valid: false, message: `Set the number of agents to at least 1 for ${label}.` }
      }

      const managerAgents = plannedUsers.filter((user) => user.managerId === manager.id)
      const filledAgents = managerAgents.filter(
        (agent) =>
          agent.name.trim().length > 0 ||
          agent.email.trim().length > 0 ||
          !!agent.password?.trim()
      )

      if (filledAgents.length === 0) {
        return { valid: false, message: `Add at least one agent for ${label}.` }
      }

      const incompleteAgent = filledAgents.find(
        (agent) =>
          agent.name.trim().length <= 1 ||
          !agent.email.includes('@') ||
          !agent.password ||
          validatePasswordLength(agent.password) !== null ||
          !(agent.phone?.trim().length)
      )

      if (incompleteAgent) {
        return {
          valid: false,
          message: `Provide name, valid email, and password (${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} chars) for every agent planned under ${label}.`
        }
      }
    }

    return { valid: true, message: null }
  }

  const teamValidation = step === 5 ? validateTeamStructure() : { valid: true, message: null }

  async function handleSubmit(): Promise<void> {
    setSubmitting(true)
    setResponseMsg({ type: 'info', text: 'Creating organization...' })
    try {
      setCreatedSummary(null)
      // Get actor ID from custom session
      const savedSession = readStoredSessionRaw()
      let actorId: string | null = null
      let actorName: string | null = null
      if (savedSession) {
        try {
          const session = JSON.parse(savedSession) as { user_id?: string; name?: string }
          actorId = session.user_id ?? null
          actorName = session.name ?? null
        } catch (e) {
          console.error('Error parsing session:', e)
        }
      }
      if (!selectedSubscriptionPlan || !canContinueFromSubscriptionStep()) {
        throw new Error('Select a valid subscription plan, duration, and grace period before creating the organization.')
      }

      // 0) Upload Organization image if needed
      let orgImageUrl = organization.profileImage
      if (organization._pendingFile) {
        orgImageUrl = await UploadService.uploadFile(organization._pendingFile, 'profile_images')
      }

      const sanitizedPermissions = stripPermissionsForFeatures(organization.permissions, organization.features)

      // 1) Create organization using backend API (secure password hashing on backend)
      const orgResult = await UserService.createOrganization({
        name: organization.name.trim(),
        email: organization.email.trim().toLowerCase(),
        password: organization.password,
        permissions: organization.permissions,
        features: subscriptionAccessFeatures,
        profileImage: orgImageUrl ?? undefined
      })

      if (!orgResult.success || !orgResult.organization) {
        throw new Error(orgResult.error || 'Failed to create organization')
      }

      const organizationId = orgResult.organization.id

      const subscriptionPayload: CreateSubscriptionInput = {
        plan_template_id: selectedSubscriptionPlan.id,
        subscription_type: subscriptionSetup.subscriptionType,
        duration_days: subscriptionSetup.durationDays,
        grace_period_days: subscriptionSetup.gracePeriodDays,
        addon_modules: subscriptionSetup.addonModules,
        notes: 'Created during organization onboarding'
      }
      await SubscriptionService.createSubscription(organizationId, subscriptionPayload)

      // Send welcome email and initialize rules asynchronously in background (non-blocking)
      Promise.resolve().then(async () => {
        // Send welcome email to the new organization
        try {
          await sendOrganizationWelcomeNotification({
            organizationId: organizationId,
            organizationName: organization.name,
            organizationEmail: organization.email.trim().toLowerCase(),
            createdByUserId: actorId || '',
            createdByUserName: actorName || 'Administrator'
          })
        } catch (notificationError) {
          console.error('Welcome email failed but organization creation succeeded:', notificationError)
          // Don't throw - organization creation was successful
        }

        // Initialize default assignment rules for the new organization
        try {
          await DefaultRulesService.initializeDefaultRules(organizationId)
        } catch (rulesError) {
          console.error('Default rules initialization failed but organization creation succeeded:', rulesError)
          // Don't throw - organization creation was successful
        }
      }).catch((error) => {
        console.error('Error in background organization setup:', error)
      })

      // Save organization lead statuses
      try {
        if (organization.leadStatuses.length > 0) {
          await OrganizationLeadStatusService.saveOrganizationStatuses(
            organizationId,
            organization.leadStatuses
          )
        }
      } catch (statusError) {
        console.error('Lead statuses save failed but organization creation succeeded:', statusError)
        // Don't throw - organization creation was successful
      }

      // 2) Create managers
      const createdManagers: Array<{ email: string; usersCreated: number }> = []
      for (const s of managers) {
        const managerLabel = s.email.trim() || s.name.trim() || 'this manager'

        const managerAgents = plannedUsers.filter((u) => u.managerId === s.id)
        const filledAgents = managerAgents.filter(
          (u) =>
            u.name.trim().length > 0 ||
            u.email.trim().length > 0 ||
            (u.password?.trim().length ?? 0) > 0 ||
            (u.phone?.trim().length ?? 0) > 0
        )

        if (filledAgents.length === 0) {
          throw new Error(`Add at least one agent for ${managerLabel}.`)
        }

        const sanitizedAgents = await Promise.all(filledAgents.map(async (u) => {
          let agentImageUrl = u.profileImage
          if (u._pendingFile) {
            agentImageUrl = await UploadService.uploadFile(u._pendingFile, 'profile_images')
          }
          return {
            name: u.name.trim(),
            email: u.email.trim().toLowerCase(),
            password: u.password ? u.password.trim() : '',
            phone: u.phone?.trim() || '',
            profileImage: agentImageUrl ?? undefined
          }
        }))

        const allAgentsValid = sanitizedAgents.every(
          (agent) =>
            agent.name.length > 1 &&
            agent.email.includes('@') &&
            !validatePasswordLength(agent.password) &&
            (() => {
              const digits = agent.phone.replace(/\D/g, '')
              if (!agent.phone.trim()) return false
              return agent.phone.startsWith('+91') ? digits.length === 12 : digits.length === 10
            })()
        )

        if (!allAgentsValid) {
          throw new Error(
            `Provide name, valid email, mobile number, and password (${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} chars) for every agent planned under ${managerLabel}.`
          )
        }

        let managerImageUrl = s.profileImage
        if (s._pendingFile) {
          managerImageUrl = await UploadService.uploadFile(s._pendingFile, 'profile_images')
        }

        const managerResult = await UserService.createManager({
          name: s.name.trim(),
          email: s.email.trim().toLowerCase(),
          password: s.password,
          phone: s.phone.trim(),
          organizationId,
          profileImage: managerImageUrl ?? undefined,
          initialAgents: sanitizedAgents
        })

        if (!managerResult.success || !managerResult.manager) {
          throw new Error(managerResult.error || 'Failed to create manager')
        }

        const createdAgentCount = managerResult.agents?.length ?? sanitizedAgents.length

        createdManagers.push({ email: s.email.trim().toLowerCase(), usersCreated: createdAgentCount })
      }
      setCreatedSummary({ organizationId, managers: createdManagers })
      setResponseMsg({ type: 'success', text: 'Organization and subscription created successfully.' })
      
      // Reset submitting state immediately for instant feedback
      setSubmitting(false)
      
      // Reset form state
      setStep(1)
      setOrganization({ name: '', email: '', password: '', profileImage: null, permissions: [], features: [], leadStatuses: [] })
      setIsFormActive(false)
      setHasUserInteracted(false)
      setManagers([])
      setPlannedUsers([])
      setSubscriptionSetup(DEFAULT_SUBSCRIPTION_SETUP)
      
      // Redirect to organizations page after a brief delay to show success message
      setTimeout(() => {
        navigate(getRoleBasedRoute('/organizations', profile?.role))
      }, 1000)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.'
      setResponseMsg({ type: 'error', text: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      
      <div className="mb-8">
        <div className="flex items-center space-x-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-primary shadow-lg">
            <i className="fas fa-building text-2xl text-white"></i>
          </div>
          <div>
            <h1 className="text-3xl font-bold text-neutral-800">Add Organization</h1>
            <p className="mt-2 text-lg text-neutral-500">Create a new organization with Organization and team structure</p>
          </div>
        </div>
      </div>

      
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <StepIndicator step={1} currentStep={step} label="Subscription" icon="fas fa-credit-card" />
            <div className="h-px w-10 bg-neutral-100"></div>
            <StepIndicator step={2} currentStep={step} label="Organization" icon="fas fa-user-shield" IconComponent={FaUserShield} />
            <div className="h-px w-10 bg-neutral-100"></div>
            <StepIndicator step={3} currentStep={step} label="Modules" icon="fas fa-puzzle-piece" />
            <div className="h-px w-10 bg-neutral-100"></div>
            <StepIndicator step={4} currentStep={step} label="Permissions" icon="fas fa-shield-alt" />
            <div className="h-px w-10 bg-neutral-100"></div>
            <StepIndicator step={5} currentStep={step} label="Team" icon="fas fa-users" />
            <div className="h-px w-10 bg-neutral-100"></div>
            <StepIndicator step={6} currentStep={step} label="Review" icon="fas fa-check-circle" />
          </div>
          <div className="text-sm text-neutral-500">
            Step {step} of 6
          </div>
        </div>
      </div>

      
      {responseMsg && (
        <div className={`mb-6 rounded-xl border p-4 shadow-sm ${responseMsg.type === 'success'
            ? 'border-success-light bg-success-light'
            : responseMsg.type === 'error'
              ? 'border-error-light bg-error-light'
              : 'border-primary-100 bg-primary-100'
          }`}>
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <i className={`fas ${responseMsg.type === 'success' ? 'fa-check-circle text-success' :
                  responseMsg.type === 'error' ? 'fa-exclamation-triangle text-error' :
                    'fa-info-circle text-primary'
                }`}></i>
            </div>
            <div className="ml-3">
              <p className={`text-sm font-medium ${responseMsg.type === 'success' ? 'text-success-dark' :
                  responseMsg.type === 'error' ? 'text-error-dark' :
                    'text-primary-dark'
                }`}>
                {responseMsg.text}
              </p>
            </div>
          </div>
        </div>
      )}

      
      {createdSummary && (
        <div className="mb-6 rounded-xl border border-success-light bg-success-light p-6 shadow-sm">
          <div className="flex items-center mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success-light">
              <i className="fas fa-check text-success text-lg"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-semibold text-success-dark">Organization Created Successfully!</h3>
              <p className="text-sm text-success">Your new organization is ready to use</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-lg p-4">
              <div className="text-sm font-medium text-neutral-500">Organization ID</div>
              <div className="font-mono text-sm text-neutral-800">{createdSummary.organizationId}</div>
            </div>
            <div className="bg-white rounded-lg p-4">
              <div className="text-sm font-medium text-neutral-500">Managers Created</div>
              <div className="text-lg font-semibold text-neutral-800">{createdSummary.managers.length}</div>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-sm font-medium text-neutral-500 mb-2">Manager Details:</div>
            <div className="space-y-2">
              {createdSummary.managers.map((s, i) => (
                <div key={i} className="bg-white rounded-lg p-3 flex items-center justify-between">
                  <span className="text-sm text-neutral-800">{s.email}</span>
                  <span className="text-sm font-semibold text-primary">{s.usersCreated} agents</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      
      <div className="rounded-2xl bg-white p-8 shadow-lg ring-1 ring-neutral-200">
        {step === 1 && (
          <div>
            <div className="flex items-center mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                <i className="fas fa-credit-card text-primary text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Subscription Setup</h2>
                <p className="text-neutral-500">Choose trial or direct subscription, plan, duration, grace period, and add-ons</p>
              </div>
            </div>

            {subscriptionCatalogLoading ? (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-6 text-sm text-neutral-500">Loading subscription plans...</div>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(['trial', 'subscription'] as SubscriptionType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSubscriptionType(type)}
                      className={`rounded-xl border p-5 text-left transition-all duration-200 ${subscriptionSetup.subscriptionType === type ? 'border-primary bg-primary-100 ring-2 ring-primary/20' : 'border-neutral-200 hover:border-primary-300'}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-lg font-bold text-neutral-800">{type === 'trial' ? 'Trial Subscription' : 'Direct Subscription'}</div>
                        <i className={`fas ${type === 'trial' ? 'fa-flask' : 'fa-file-invoice-dollar'} text-primary`}></i>
                      </div>
                      <p className="mt-2 text-sm text-neutral-500">{type === 'trial' ? 'Short evaluation access with configurable expiry and grace.' : 'Paid access with plan and add-on value tracking.'}</p>
                    </button>
                  ))}
                </div>

                <div>
                  <h3 className="mb-3 text-lg font-bold text-neutral-800">Plan</h3>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    {subscriptionPlans.length === 0 ? (
                      <div className="rounded-xl border border-warning-light bg-warning-light p-4 text-sm text-warning-dark">No active subscription plans are available.</div>
                    ) : subscriptionPlans.map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSubscriptionSetup((prev) => ({
                          ...prev,
                          planTemplateId: plan.id,
                          addonModules: prev.addonModules.filter((moduleKey) => !plan.included_modules.includes(moduleKey))
                        }))}
                        className={`rounded-xl border p-5 text-left transition-all duration-200 ${subscriptionSetup.planTemplateId === plan.id ? 'border-primary bg-primary-100 ring-2 ring-primary/20' : 'border-neutral-200 hover:border-primary-300'}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-xl font-bold text-neutral-800">{plan.name}</div>
                            <div className="mt-1 text-sm text-neutral-500">{plan.description ?? 'Subscription plan'}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-neutral-800">{formatCurrency(planTotalPrice(plan))}</div>
                            <div className="text-xs text-neutral-500">base</div>
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {plan.included_modules.slice(0, 8).map((moduleKey) => (
                            <span key={moduleKey} className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-neutral-600">{moduleLabel(moduleKey)}</span>
                          ))}
                          {plan.included_modules.length > 8 && <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-neutral-600">+{plan.included_modules.length - 8}</span>}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <label className="space-y-2 text-sm font-semibold text-neutral-600">
                    <span>Duration days</span>
                    <NumberInput
                      min={1}
                      value={subscriptionSetup.durationDays}
                      onChange={(event) => setSubscriptionSetup((prev) => ({ ...prev, durationDays: Number(event.target.value) }))}
                      className="w-full rounded-xl border border-neutral-200 px-4 py-3 focus:ring-2 focus:ring-primary"
                    />
                  </label>
                  <label className="space-y-2 text-sm font-semibold text-neutral-600">
                    <span>Grace period days</span>
                    <NumberInput
                      min={0}
                      value={subscriptionSetup.gracePeriodDays}
                      onChange={(event) => setSubscriptionSetup((prev) => ({ ...prev, gracePeriodDays: Number(event.target.value) }))}
                      className="w-full rounded-xl border border-neutral-200 px-4 py-3 focus:ring-2 focus:ring-primary"
                    />
                  </label>
                  <div className="rounded-xl bg-neutral-50 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Total Value</div>
                    <div className="mt-1 text-2xl font-bold text-neutral-800">{formatCurrency(subscriptionTotalPrice)}</div>
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-lg font-bold text-neutral-800">Optional Add-ons</h3>
                  {availableSubscriptionAddons.length === 0 ? (
                    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">No add-ons are available for the selected plan.</div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {availableSubscriptionAddons.map((addon) => (
                        <label key={addon.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all duration-200 ${subscriptionSetup.addonModules.includes(addon.module_key) ? 'border-primary bg-primary-100' : 'border-neutral-200 hover:border-primary-300'}`}>
                          <input
                            type="checkbox"
                            checked={subscriptionSetup.addonModules.includes(addon.module_key)}
                            onChange={() => toggleSubscriptionAddon(addon.module_key)}
                            className="mt-1 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
                          />
                          <span>
                            <span className="block text-sm font-bold text-neutral-800"><i className={`${addon.icon ?? moduleIcon(addon.module_key)} mr-2 text-primary`}></i>{addon.display_name}</span>
                            <span className="block text-xs text-neutral-500">{addon.description ?? moduleDescription(addon.module_key)}</span>
                            <span className="mt-1 block text-sm font-semibold text-neutral-800">{formatCurrency(addon.price)}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-8 flex justify-end gap-6">
              <button
                type="button"
                onClick={async () => {
                  const targetPath = getRoleBasedRoute('/organizations', profile?.role)
                  await attemptNavigation(targetPath)
                }}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-times mr-2"></i>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={!canContinueFromSubscriptionStep()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Continue to Organization
              </button>
            </div>
          </div>
        )}
        {step === 2 && (
          <div>
            <div className="flex items-center mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                <FaUserShield className="text-primary text-xl" />
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Organization Details</h2>
                <p className="text-neutral-500">This person will be the organization owner and have full control</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-neutral-600">Organization Name</label>
                <input
                  type="text"
                  placeholder="Enter organization name"
                  value={organization.name}
                  autoComplete='off'
                  onChange={(e) => {
                    const originalValue = e.target.value
                    const sanitized = sanitizeAlphabeticInput(originalValue)
                    setOrganization((p) => ({ ...p, name: sanitized }))
                    const nameValidationError = validateNameInput(sanitized, originalValue)
                    setOrganizationNameValidationError(nameValidationError)
                  }}
                  maxLength={MAX_NAME_LENGTH}
                  aria-invalid={organizationNameError ? 'true' : 'false'}
                  className={`w-full rounded-xl border px-4 py-3 focus:ring-2 transition-colors duration-200 ${
                    organizationNameError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                  }`}
                />
                {organizationNameError && (
                  <p className="text-xs text-error">{organizationNameError}</p>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-neutral-600">Email Address</label>
                <div className="relative">
                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={organization.email}
                    onChange={(e) => {
                      const value = e.target.value.toLowerCase()
                      setOrganization((p) => ({ ...p, email: value }))
                      setOrgEmailAvailable(null)
                      const emailValidationError = validateInputLength(value, 'email')
                      setOrganizationEmailValidationError(emailValidationError)
                    }}
                    maxLength={MAX_EMAIL_LENGTH}
                    autoComplete='new-password'
                    aria-invalid={organizationEmailError ? 'true' : 'false'}
                    className={`w-full rounded-xl border px-4 py-3 pr-12 focus:ring-2 transition-colors duration-200 ${
                      organizationEmailError 
                        ? 'border-error focus:ring-error focus:border-error' 
                        : orgEmailAvailable === true
                          ? 'border-success focus:ring-success/20 focus:border-success'
                          : 'border-neutral-300 focus:outline-none focus:ring-primary/20 focus:border-primary'
                    }`}
                  />
                  {/* Status Indicators */}
                  <div className="absolute right-4 top-1/2 transform -translate-y-1/2 flex items-center space-x-2">
                    {isCheckingOrgEmail && (
                      <div className="animate-spin rounded-full h-5 w-5 border-2 border-primary border-t-transparent" />
                    )}
                    {!isCheckingOrgEmail && orgEmailAvailable === true && (
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-success/10" title="Email available">
                        <i className="fas fa-check text-success text-xs"></i>
                      </div>
                    )}
                    {!isCheckingOrgEmail && orgEmailAvailable === false && (
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-error/10" title="Email already in use">
                        <i className="fas fa-times text-error text-xs"></i>
                      </div>
                    )}
                  </div>
                </div>
                {organizationEmailError && (
                  <p className="text-xs text-error">{organizationEmailError}</p>
                )}
                {!organizationEmailError && orgEmailAvailable === true && (
                  <p className="text-xs text-success font-medium flex items-center mt-1">
                    <i className="fas fa-check-circle mr-1"></i>
                    Email available
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-neutral-600">Password</label>
                <PasswordInput
                  placeholder="Set a secure password"
                  value={organization.password}
                  onChange={(e) => {
                    const value = e.target.value
                    setOrganization((p) => ({ ...p, password: value }))
                    const passwordError = validatePasswordLength(value)
                    setOrganizationPasswordError(passwordError)
                  }}
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  className={`w-full rounded-xl border px-4 py-3 pr-12 focus:ring-2 transition-colors duration-200 ${
                    organizationPasswordError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                  }`}
                />
                {organizationPasswordError && (
                  <p className="text-xs text-error mt-1" role="alert">
                    {organizationPasswordError}
                  </p>
                )}
                <p className="text-xs text-neutral-500">
                  Password must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
                </p>
              </div>
            </div>

            <div className="mt-6">
              <label className="block text-sm font-semibold text-neutral-600 mb-2">Profile Image (Optional)</label>
              <div className="flex flex-col md:flex-row gap-6">
                <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-dashed border-primary bg-primary-50/40 overflow-hidden">
                  {organization.profileImage ? (
                    <img
                      src={organization.profileImage}
                      alt="Organization profile preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <i className="fas fa-id-badge text-primary text-3xl"></i>
                  )}
                </div>
                <div className="flex flex-col gap-3">
                  {organization.profileImage ? (
                    <button
                      type="button"
                      onClick={() => handleOrganizationProfileImageChange(undefined)}
                      className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 w-fit"
                    >
                      <i className="fas fa-times"></i>
                      Remove Image
                    </button>
                  ) : (
                    <label className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer w-fit">
                      <i className="fas fa-upload"></i>
                      Upload Image
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        className="hidden"
                        onChange={(event) => handleOrganizationProfileImageChange(event.target.files?.[0])}
                      />
                    </label>
                  )}
                  <p className="text-xs text-neutral-500">JPG or PNG - Up to 250KB - Shown on organization cards</p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex justify-end gap-6">
              <button
                type="button"
                onClick={async () => {
                  const targetPath = getRoleBasedRoute('/organizations', profile?.role)
                  await attemptNavigation(targetPath)
                }}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-times mr-2"></i>
                Cancel
              </button>
              <button
                onClick={() => setStep(3)}
                disabled={!canContinueFromStep1()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Continue to Subscription Modules
              </button>
            </div>
          </div>
        )}
        {step === 3 && (
          <div>
            <div className="flex items-center mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                <i className="fas fa-cubes text-primary text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Subscription Modules</h2>
                <p className="text-neutral-500">Features are controlled by the selected plan and add-ons</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Selected Plan</div>
                <div className="mt-2 text-xl font-bold text-neutral-800">{selectedSubscriptionPlan?.name ?? 'No plan selected'}</div>
                <div className="mt-1 text-sm text-neutral-500">{selectedSubscriptionPlan?.description ?? 'Choose a subscription plan in Step 1.'}</div>
                <div className="mt-4 text-lg font-bold text-neutral-800">{formatCurrency(selectedSubscriptionPlan?.base_price ?? 0)}</div>
              </div>
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Add-ons</div>
                <div className="mt-2 text-xl font-bold text-neutral-800">{selectedSubscriptionAddonRows.length}</div>
                <div className="mt-1 text-sm text-neutral-500">{selectedSubscriptionAddonRows.length === 0 ? 'No optional add-ons selected.' : selectedSubscriptionAddonRows.map((addon) => addon.display_name).join(', ')}</div>
                <div className="mt-4 text-lg font-bold text-neutral-800">{formatCurrency(selectedSubscriptionAddonRows.reduce((sum, addon) => sum + addon.price, 0))}</div>
              </div>
              <div className="rounded-xl border border-primary-100 bg-primary-100 p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-primary-dark">Effective Modules</div>
                <div className="mt-2 text-xl font-bold text-neutral-800">{subscriptionAccessFeatures.length}</div>
                <div className="mt-1 text-sm text-neutral-600">These modules will be synced to organization feature access.</div>
                <div className="mt-4 text-lg font-bold text-neutral-800">{formatCurrency(subscriptionTotalPrice)}</div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {subscriptionAccessFeatures.length === 0 ? (
                <div className="rounded-xl border border-warning-light bg-warning-light p-4 text-sm text-warning-dark">No modules selected. Go back and choose a plan.</div>
              ) : subscriptionAccessFeatures.map((feature) => (
                <div key={feature} className="rounded-xl border border-neutral-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm font-bold text-neutral-800"><i className={`${moduleIcon(feature)} mr-2 text-primary`}></i>{moduleLabel(feature)}</div>
                    <span className="rounded-full bg-success-light px-2 py-1 text-xs font-bold text-success-dark">Enabled</span>
                  </div>
                  <div className="mt-2 text-xs text-neutral-500">{moduleDescription(feature)}</div>
                </div>
              ))}
            </div>

            <div className="mt-8 flex justify-end gap-6">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                disabled={!canContinueFromStep2()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Continue to Permissions
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <div className="flex items-center mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                <i className="fas fa-shield-alt text-primary text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Organization Permissions</h2>
                <p className="text-neutral-500">Select which permissions to grant to this Organization</p>
              </div>
            </div>

            {/* Toggle tabs for CRM vs HRMS permissions */}
            <div className="flex flex-wrap border-b border-gray-200 mb-6 bg-background-secondary p-1.5 rounded-lg shadow-sm border border-gray-200">
              <button
                type="button"
                onClick={() => setActiveFeatureTab('crm')}
                className={`flex-1 py-2.5 px-4 font-semibold text-sm rounded-md transition-all duration-200 flex items-center justify-center gap-2 ${
                  activeFeatureTab === 'crm'
                    ? 'bg-primary text-white shadow-md'
                    : 'text-neutral-600 hover:bg-gray-100'
                }`}
              >
                <i className="fas fa-tasks text-base"></i>
                CRM Permissions
              </button>
              <button
                type="button"
                onClick={() => setActiveFeatureTab('hrms')}
                disabled={!hrmsFeatureSelected}
                className={`flex-1 py-2.5 px-4 font-semibold text-sm rounded-md transition-all duration-200 flex items-center justify-center gap-2 ${
                  !hrmsFeatureSelected
                    ? 'opacity-50 cursor-not-allowed text-neutral-400'
                    : activeFeatureTab === 'hrms'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-neutral-600 hover:bg-gray-100'
                }`}
                title={!hrmsFeatureSelected ? "Enable at least one HRMS feature in Step 2 to configure HRMS permissions" : ""}
              >
                <i className="fas fa-user-tie text-base"></i>
                HRMS Permissions
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {activeFeatureTab === 'crm' ? (
                <>
                  <div className="flex justify-end mb-2">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={CORE_PERMISSIONS.every(p => organization.permissions.includes(p))}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setOrganization(prev => ({
                            ...prev,
                            permissions: checked
                              ? Array.from(new Set([...prev.permissions, ...CORE_PERMISSIONS]))
                              : prev.permissions.filter(p => !CORE_PERMISSIONS.includes(p))
                          }))
                        }}
                        className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                      />
                      <span className="text-sm font-semibold text-neutral-700">Select all CRM permissions</span>
                    </label>
                  </div>

                  {visiblePermissions.map((permission) => (
                    <div key={permission} className="group">
                      <label className="flex items-start space-x-4 p-4 rounded-xl border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer">
                        <div className="flex-shrink-0 mt-1">
                          <input
                            type="checkbox"
                            checked={organization.permissions.includes(permission)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setOrganization(prev => ({
                                  ...prev,
                                  permissions: [...prev.permissions, permission]
                                }))
                              } else {
                                setOrganization(prev => ({
                                  ...prev,
                                  permissions: prev.permissions.filter(p => p !== permission)
                                }))
                              }
                            }}
                            className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <div className="text-sm font-semibold text-neutral-800">
                              {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                            </div>
                            <div className={`px-2 py-1 rounded-full text-xs font-medium ${organization.permissions.includes(permission)
                                ? 'bg-success-light text-success-dark'
                                : 'bg-neutral-100 text-neutral-500'
                              }`}>
                              {organization.permissions.includes(permission) ? 'Selected' : 'Not Selected'}
                            </div>
                          </div>
                          <div className="mt-1 text-sm text-neutral-500">
                            {PERMISSION_DESCRIPTIONS[permission]}
                          </div>
                        </div>
                      </label>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  {/* HRMS Permissions grouped by sub-feature */}
                  <div className="flex justify-end mb-2">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={HRMS_PERMISSIONS.filter(p => {
                          const required = getRequiredFeatureForPermission(p)
                          return !required || organization.features.includes(required)
                        }).every(p => organization.permissions.includes(p))}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setOrganization(prev => {
                            const coreOnly = prev.permissions.filter(p => CORE_PERMISSIONS.includes(p))
                            const activeHrmsPerms = HRMS_PERMISSIONS.filter(p => {
                              const required = getRequiredFeatureForPermission(p)
                              return !required || prev.features.includes(required)
                            })
                            return {
                              ...prev,
                              permissions: checked ? [...coreOnly, ...activeHrmsPerms] : coreOnly
                            }
                          })
                        }}
                        className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                      />
                      <span className="text-sm font-semibold text-neutral-700">Select all active HRMS permissions</span>
                    </label>
                  </div>

                  {(() => {
                    const hrmsFeatureGroups: Array<{ key: string; label: string; icon: string; perms: OrganizationPermission[]; requiredFeature: CRMFeature }> = [
                      {
                        key: 'hrms_employees',
                        label: 'Employees Management',
                        icon: 'fas fa-id-card',
                        requiredFeature: 'hrms_employees',
                        perms: [
                          'create_employees',
                          'view_employees',
                          'edit_employees',
                          'delete_employees',
                          'edit_profile',
                          'status_change',
                          'reporting_manager',
                          'working_shift',
                          'working_days',
                          'change_team_password'
                        ]
                      },
                      {
                        key: 'hrms_attendance',
                        label: 'Attendance & Schedule',
                        icon: 'fas fa-calendar-check',
                        requiredFeature: 'hrms_attendance',
                        perms: [
                          'manage_attendance',
                          'manage_manual_attendance',
                          'configure_biometric',
                          'view_previous_month_attendance'
                        ]
                      },
                      {
                        key: 'hrms_leaves',
                        label: 'Leaves Management',
                        icon: 'fas fa-calendar-times',
                        requiredFeature: 'hrms_leaves',
                        perms: [
                          'approve_leaves',
                          'receive_leave'
                        ]
                      },
                      {
                        key: 'hrms_documents',
                        label: 'Documents',
                        icon: 'fas fa-folder-open',
                        requiredFeature: 'hrms_documents',
                        perms: [
                          'manage_documents',
                          'delete_document_btn'
                        ]
                      },
                      {
                        key: 'hrms_departments',
                        label: 'Departments',
                        icon: 'fas fa-sitemap',
                        requiredFeature: 'hrms_departments',
                        perms: [
                          'manage_departments',
                          'create_department_btn'
                        ]
                      },
                      {
                        key: 'hrms_payroll',
                        label: 'Payroll & Compensation',
                        icon: 'fas fa-calculator',
                        requiredFeature: 'hrms_payroll',
                        perms: [
                          'manage_payroll_management',
                          'configure_payroll',
                          'view_payroll',
                          'generate_payroll',
                          'approve_payroll_org',
                          'approve_payroll_admin'
                        ]
                      },
                      {
                        key: 'hrms_performance',
                        label: 'Performance Management',
                        icon: 'fas fa-chart-line',
                        requiredFeature: 'hrms_performance',
                        perms: [
                          'manage_performance'
                        ]
                      },
                      {
                        key: 'hrms_tasks',
                        label: 'Tasks Management',
                        icon: 'fas fa-list-check',
                        requiredFeature: 'hrms_tasks',
                        perms: [
                          'manage_hr_tasks'
                        ]
                      },
                      {
                        key: 'hrms_recruitment',
                        label: 'Recruitment Management',
                        icon: 'fas fa-user-tie',
                        requiredFeature: 'hrms_recruitment',
                        perms: [
                          'recruitment'
                        ]
                      },
                      {
                        key: 'hrms_onboarding',
                        label: 'Onboarding & Offboarding',
                        icon: 'fas fa-user-plus',
                        requiredFeature: 'hrms_onboarding',
                        perms: [
                          'manage_onboarding',
                          'manage_offboarding'
                        ]
                      }
                    ]

                    return hrmsFeatureGroups.map(({ key, label, icon, perms, requiredFeature }) => {
                      if (!organization.features.includes(requiredFeature)) return null

                      const isOpen = !!crmGroupExpanded[key]
                      const checkedCount = perms.filter((p) => organization.permissions.includes(p)).length

                      return (
                        <div key={key} className="border border-neutral-200 rounded-xl overflow-hidden bg-white shadow-sm">
                          <div
                            onClick={() => toggleCrmGroup(key)}
                            className="flex items-center justify-between cursor-pointer py-3.5 px-4 bg-gray-50 hover:bg-gray-100 transition-colors border-b border-gray-200"
                          >
                            <h3 className="text-sm font-bold text-neutral-800 uppercase tracking-wider flex items-center">
                              <i className={`${icon} text-primary mr-2`}></i>
                              {label}
                              <span className="ml-2 font-normal normal-case text-neutral-500 text-xs">({checkedCount}/{perms.length} selected)</span>
                            </h3>
                            <i className={`fas fa-chevron-${isOpen ? 'up' : 'down'} text-xs text-neutral-400`}></i>
                          </div>
                          {isOpen && (
                            <div className="p-4 bg-white space-y-3">
                              {perms.map((perm) => {
                                const isChecked = organization.permissions.includes(perm)
                                const desc = PERMISSION_DESCRIPTIONS[perm] || perm
                                return (
                                  <label
                                    key={perm}
                                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                      isChecked
                                        ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800'
                                        : 'border-gray-200 hover:border-gray-300'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={(e) => {
                                        const checked = e.target.checked
                                        setOrganization(prev => ({
                                          ...prev,
                                          permissions: checked
                                            ? [...prev.permissions, perm]
                                            : prev.permissions.filter(p => p !== perm)
                                        }))
                                      }}
                                      className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-5 h-5 flex-shrink-0 cursor-pointer"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center justify-between">
                                        <div className="text-sm font-semibold text-neutral-700 capitalize">
                                          {perm.replace(/_/g, ' ')}
                                        </div>
                                      </div>
                                      <div className="text-xs text-neutral-500 mt-1">{desc}</div>
                                    </div>
                                  </label>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })
                  })()}
                </>
              )}
            </div>

            
            <div className="mt-6">
              <div className="group">
                <label className="flex items-start space-x-4 p-4 rounded-xl border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer">
                  <div className="flex-shrink-0 mt-1">
                    <input
                      type="checkbox"
                      checked={showStatusOptions}
                      onChange={(e) => {
                        setShowStatusOptions(e.target.checked)
                        if (!e.target.checked) {
                          setOrganization(prev => ({
                            ...prev,
                            leadStatuses: []
                          }))
                        }
                      }}
                      className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-tags text-primary"></i>
                        <div className="text-sm font-semibold text-neutral-800">
                          Status
                        </div>
                      </div>
                      <div className={`px-2 py-1 rounded-full text-xs font-medium ${organization.leadStatuses.length > 0
                          ? 'bg-success-light text-success-dark'
                          : 'bg-neutral-100 text-neutral-500'
                        }`}>
                        {organization.leadStatuses.length > 0 ? `${organization.leadStatuses.length} Selected` : 'Not Selected'}
                      </div>
                    </div>
                    <div className="text-xs text-neutral-500">
                      Select additional lead statuses for this organization (defaults are always included)
                    </div>
                  </div>
                </label>
              </div>

              {showStatusOptions && (
                <div className="mt-4 ml-9 p-4 bg-neutral-50 rounded-lg border border-neutral-200">
                  <div className="mb-3">
                    <p className="text-xs font-semibold text-neutral-700 mb-2">
                      Default Statuses (Always Included):
                    </p>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {OrganizationLeadStatusService.getDefaultStatuses().map((status) => {
                        const metadata = OrganizationLeadStatusService.getStatusMetadata(status)
                        return (
                          <div
                            key={status}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border ${metadata?.color || 'bg-neutral-50 text-neutral-700 border-neutral-200'} opacity-75 cursor-not-allowed`}
                          >
                            <i className={`fas ${metadata?.icon || 'fa-circle'} text-xs`}></i>
                            <span className="text-xs font-semibold">{status}</span>
                            <i className="fas fa-lock text-xs"></i>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  <div className="mb-3 flex justify-end">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allStatusesSelected}
                        onChange={(e) => handleToggleAllStatuses(e.target.checked)}
                        className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-neutral-700">Select all statuses</span>
                    </label>
                  </div>
                  
                  <div className="max-h-[180px] overflow-y-auto space-y-2 pr-2">
                    {AVAILABLE_STATUS_OPTIONS.map((statusMeta) => {
                      const isSelected = organization.leadStatuses.includes(statusMeta.status)
                      return (
                        <label
                          key={statusMeta.status}
                          className="flex items-center gap-3 p-3 rounded-lg border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setOrganization(prev => ({
                                  ...prev,
                                  leadStatuses: [...prev.leadStatuses, statusMeta.status]
                                }))
                              } else {
                                setOrganization(prev => ({
                                  ...prev,
                                  leadStatuses: prev.leadStatuses.filter(s => s !== statusMeta.status)
                                }))
                              }
                            }}
                            className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                          />
                          <i className={`fas ${statusMeta.icon} text-primary text-sm`}></i>
                          <span className="text-sm font-semibold text-neutral-800 flex-1">{statusMeta.status}</span>
                          <span className="text-xs text-neutral-500 capitalize">{statusMeta.category.replace(/_/g, ' ')}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 flex justify-end gap-6">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Back
              </button>
              <button
                onClick={() => setStep(5)}
                disabled={!canContinueFromStep3()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Continue to Team Structure
              </button>
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                  <i className="fas fa-users text-primary text-xl"></i>
                </div>
                <div className="ml-4">
                  <h2 className="text-2xl font-bold text-neutral-800">Team Structure</h2>
                  <p className="text-neutral-500">Create Managers and plan your team hierarchy</p>
                </div>
              </div>
              <button
                onClick={addManagerRow}
                className="px-4 py-2 bg-primary text-white font-semibold rounded-xl hover:bg-primary-dark transition-colors duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-plus mr-2"></i>
                Add Manager
              </button>
            </div>

            <div className="space-y-6">
              {managers.length === 0 && (
                <div className="text-center py-12 bg-neutral-100 rounded-xl">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100 mx-auto mb-4">
                    <i className="fas fa-users text-neutral-300 text-2xl"></i>
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-800 mb-2">No Managers Added Yet</h3>
                  <p className="text-neutral-500 mb-4">Add Managers to create your team structure</p>
                  <button
                    onClick={addManagerRow}
                    className="px-6 py-3 bg-primary text-white font-semibold rounded-xl hover:bg-primary-dark transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-plus mr-2"></i>
                    Add First Manager
                  </button>
                </div>
              )}

              {managers.map((s, idx) => (
                <div key={s.id} className="rounded-xl border border-neutral-200 p-6 bg-neutral-100">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                        <i className="fas fa-user-tie text-primary"></i>
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-neutral-800">Manager {idx + 1}</h3>
                        <p className="text-sm text-neutral-500">Team manager and user creator</p>
                      </div>
                    </div>
                    <button
                      onClick={() => removeManagerRow(s.id)}
                      className="px-3 py-2 bg-error text-white text-sm font-semibold rounded-lg hover:bg-error-dark transition-colors duration-200 cursor-pointer"
                    >
                      <i className="fas fa-trash"></i>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Name</label>
                      <input
                        type="text"
                        placeholder="Manager name"
                        value={s.name}
                        onChange={(e) => {
                          const originalValue = e.target.value
                          const sanitized = sanitizeAlphabeticInput(originalValue)
                          updateManager(s.id, { name: sanitized })
                          // Validate using sanitized value and original to detect when limit is reached
                          const error = validateNameInput(sanitized, originalValue)
                          setManagerNameErrors(prev => ({ ...prev, [s.id]: error }))
                        }}
                        maxLength={MAX_NAME_LENGTH}
                        autoComplete='off'
                        className={`w-full rounded-lg border px-3 py-2 focus:ring-2 transition-colors duration-200 ${
                          managerNameErrors[s.id]
                            ? 'border-error focus:ring-error focus:border-error'
                            : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                        }`}
                      />
                      {managerNameErrors[s.id] && (
                        <p className="mt-1 text-xs text-error" role="alert">
                          {managerNameErrors[s.id]}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Email</label>
                      <div className="relative">
                        <input
                          type="email"
                          placeholder="Enter your email"
                          value={s.email}
                          onChange={(e) => {
                            const value = e.target.value.toLowerCase()
                            updateManager(s.id, { email: value })
                            setManagerEmailAvailability(prev => ({ 
                              ...prev, 
                              [s.id]: { available: false, checking: false } 
                            }))
                            const error = validateInputLength(value, 'email')
                            setManagerEmailErrors(prev => ({ ...prev, [s.id]: error }))
                          }}
                          maxLength={MAX_EMAIL_LENGTH}
                          autoComplete='off'
                          className={`w-full rounded-lg border px-3 py-2 focus:ring-2 transition-colors duration-200 ${
                            managerEmailErrors[s.id]
                              ? 'border-error focus:ring-error focus:border-error'
                              : managerEmailAvailability[s.id]?.available === true
                                ? 'border-success focus:ring-success/20 focus:border-success'
                                : 'border-neutral-300 focus:outline-none focus:ring-primary/20 focus:border-primary'
                          }`}
                        />
                        <div className="absolute right-2 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
                          {managerEmailAvailability[s.id]?.checking && (
                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-primary border-t-transparent" />
                          )}
                          {!managerEmailAvailability[s.id]?.checking && managerEmailAvailability[s.id]?.available === true && (
                            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-success/10">
                              <i className="fas fa-check text-success text-[10px]"></i>
                            </div>
                          )}
                          {!managerEmailAvailability[s.id]?.checking && managerEmailAvailability[s.id]?.available === false && s.email && emailRegex.test(s.email) && (
                            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-error/10">
                              <i className="fas fa-times text-error text-[10px]"></i>
                            </div>
                          )}
                        </div>
                      </div>
                      {managerEmailErrors[s.id] && (
                        <p className="mt-1 text-xs text-error" role="alert">
                          {managerEmailErrors[s.id]}
                        </p>
                      )}
                      {!managerEmailErrors[s.id] && managerEmailAvailability[s.id]?.available === true && (
                        <p className="mt-1 text-xs text-success font-medium flex items-center">
                          <i className="fas fa-check-circle mr-1 text-[10px]"></i>
                          Available
                        </p>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Mobile Number</label>
                      <input
                        type="tel"
                        inputMode="numeric"
                        placeholder="Enter manager mobile number"
                        value={s.phone}
                        onChange={(e) => {
                          const raw = e.target.value
                          const trimmed = raw.trim()
                          const hasCountryPrefix = trimmed.startsWith('+91')
                          const digitsOnly = raw.replace(/\D/g, '')

                          let limited = ''
                          let exceeded = false

                          if (hasCountryPrefix && digitsOnly.startsWith('91')) {
                            const after = digitsOnly.slice(2)
                            exceeded = after.length > MAX_PHONE_LENGTH
                            limited = '+91' + after.slice(0, MAX_PHONE_LENGTH)
                          } else {
                            exceeded = digitsOnly.length > MAX_PHONE_LENGTH
                            limited = digitsOnly.slice(0, MAX_PHONE_LENGTH)
                          }

                          updateManager(s.id, { phone: limited })

                          const error = exceeded
                            ? `Maximum ${MAX_PHONE_LENGTH} digits allowed for mobile number.`
                            : validateManagerPhoneInput(limited)
                          setManagerPhoneErrors(prev => ({ ...prev, [s.id]: error }))
                        }}
                        autoComplete="tel"
                        aria-invalid={Boolean(managerPhoneErrors[s.id])}
                        className={`w-full rounded-lg border px-3 py-2 focus:ring-2 transition-colors duration-200 ${
                          managerPhoneErrors[s.id]
                            ? 'border-error focus:ring-error focus:border-error'
                            : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                        }`}
                      />
                      {managerPhoneErrors[s.id] && (
                        <p className="mt-1 text-xs text-error" role="alert">
                          {managerPhoneErrors[s.id]}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Password</label>
                      <PasswordInput
                        placeholder="Password"
                        value={s.password}
                        onChange={(e) => {
                          const value = e.target.value
                          updateManager(s.id, { password: value })
                          const error = validatePasswordLength(value)
                          setManagerPasswordErrors(prev => ({ ...prev, [s.id]: error }))
                        }}
                        minLength={MIN_PASSWORD_LENGTH}
                        maxLength={MAX_PASSWORD_LENGTH}
                        autoComplete="new-password"
                        className={`w-full rounded-lg border px-3 py-2 focus:ring-2 transition-colors duration-200 ${
                          managerPasswordErrors[s.id]
                            ? 'border-error focus:ring-error focus:border-error'
                            : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                        }`}
                      />
                      {managerPasswordErrors[s.id] && (
                        <p className="mt-1 text-xs text-error" role="alert">
                          {managerPasswordErrors[s.id]}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Agents to Create</label>
                      <NumberInput
                        min="1"
                        value={s.usersCount ?? ''}
                        onChange={(e) => {
                          const value = e.target.value.trim()
                          if (value === '') {
                            updateManager(s.id, { usersCount: undefined })
                            return
                          }
                          const parsed = Number.parseInt(value, 10)
                          updateManager(s.id, { usersCount: Number.isNaN(parsed) ? undefined : Math.max(1, parsed) })
                        }}
                        className="w-full rounded-lg border border-neutral-300 px-3 py-2 duration-200 border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-neutral-600">Profile Image (Optional)</label>
                      <div className="rounded-xl border border-dashed border-primary bg-primary-50/40 px-3 py-4 flex flex-col items-center gap-3">
                        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-white shadow-inner border border-neutral-200 overflow-hidden">
                          {s.profileImage ? (
                            <img src={s.profileImage} alt="Manager profile preview" className="h-full w-full object-cover" />
                          ) : (
                            <i className="fas fa-id-badge text-primary"></i>
                          )}
                        </div>
                        {s.profileImage ? (
                          <button
                            type="button"
                            onClick={() => handleManagerProfileImageChange(s.id, undefined)}
                            className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200"
                          >
                            <i className="fas fa-times"></i>
                            Remove
                          </button>
                        ) : (
                          <label className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                            <i className="fas fa-upload"></i>
                            Upload
                            <input
                              type="file"
                              accept="image/jpeg,image/jpg,image/png,image/webp"
                              className="hidden"
                              onChange={(event) => handleManagerProfileImageChange(s.id, event.target.files?.[0])}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>

                  <PlannedUsersEditor
                    desiredCount={Math.max(1, s.usersCount ?? 1)}
                    subId={s.id}
                    onChange={(list) => setPlannedUsers((prev) => {
                      const others = prev.filter(u => u.managerId !== s.id)
                      return [...others, ...list]
                    })}
                    existing={plannedUsers.filter(u => u.managerId === s.id)}
                    agentEmailAvailability={agentEmailAvailability}
                    setAgentEmailAvailability={setAgentEmailAvailability}
                    onImageError={reportImageError}
                    onImageSuccess={clearImageError}
                  />
                </div>
              ))}
            </div>

            <div className="mt-8 flex items-center justify-between">
              <div className="text-sm text-neutral-500">
                <span className="font-semibold">{managers.length}</span> Managers, <span className="font-semibold">{totalUsers}</span> Agents planned
              </div>
              <div className="flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-arrow-left mr-2"></i>
                    Back
                  </button>
                <button
                  onClick={() => setStep(6)}
                  disabled={!teamValidation.valid}
                  className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
                >
                  <i className="fas fa-arrow-right mr-2"></i>
                  Review & Create
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 6 && (
          <div>
            <div className="flex items-center mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success-light">
                <i className="fas fa-check-circle text-success text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Review & Create Organization</h2>
                <p className="text-neutral-500">Review all details before creating the organization</p>
              </div>
            </div>

            {actorRole !== 'administrator' && (
              <div className="mb-6 rounded-xl border border-error-light bg-error-light p-4">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <i className="fas fa-exclamation-triangle text-error"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-error-dark">Access Denied</h3>
                    <p className="text-sm text-error">Only an Administrator can create organizations.</p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              <div className="rounded-xl border border-neutral-200 p-6 bg-primary-100">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                    <FaUserShield className="text-primary" />
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Organization</h3>
                    <p className="text-sm text-neutral-500">Organization Owner</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-sm font-semibold text-neutral-800">{organization.name}</div>
                  <div className="text-sm text-neutral-500">{organization.email}</div>
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 p-6 bg-primary-100">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                    <i className="fas fa-puzzle-piece text-primary"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Features</h3>
                    <p className="text-sm text-neutral-500">{organization.features.length} enabled</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {organization.features.map((f, i) => (
                    <span key={i} className="inline-flex items-center px-2 py-1 rounded-md bg-primary-light text-primary-700 text-xs font-medium">
                      <i className={`${FEATURE_ICONS[f]} mr-1`}></i>
                      {f.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 p-6 bg-success-light">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success-light">
                    <i className="fas fa-shield-alt text-success"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Permissions</h3>
                    <p className="text-sm text-neutral-500">{organization.permissions.length} granted</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {organization.permissions
                    .slice(0, showAllPermissions ? undefined : 2)
                    .map((p, i) => (
                      <span key={i} className="inline-flex items-center px-2 py-1 rounded-md bg-success-light text-success-dark text-xs font-medium">
                        {p.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                      </span>
                    ))}
                  {organization.permissions.length > 2 && !showAllPermissions && (
                    <button
                      onClick={() => setShowAllPermissions(true)}
                      className="inline-flex items-center px-2 py-1 rounded-md bg-neutral-100 text-neutral-500 text-xs font-medium hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                      +{organization.permissions.length - 2} more
                    </button>
                  )}
                  {showAllPermissions && organization.permissions.length > 2 && (
                    <button
                      onClick={() => setShowAllPermissions(false)}
                      className="inline-flex items-center px-2 py-1 rounded-md bg-neutral-100 text-neutral-500 text-xs font-medium hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                      Show less
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 p-6 bg-primary-100">
                <div className="flex items-center mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                    <i className="fas fa-users text-primary"></i>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-neutral-800">Team Structure</h3>
                    <p className="text-sm text-neutral-500">Organization Plan</p>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-neutral-800">{managers.length} Managers</div>
                  <div className="text-sm font-semibold text-neutral-800">{totalUsers} Agents</div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-6">
              <button
                type="button"
                onClick={() => setStep(5)}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Back
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting || actorRole !== 'administrator'}
                className="px-8 py-3 bg-gradient-success text-white font-semibold rounded-xl hover:bg-success-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                {submitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Creating Organization...
                  </>
                ) : (
                  <>
                    <i className="fas fa-check mr-2"></i>
                    Create Organization
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
    
  )

  function updateManager(id: string, patch: Partial<ManagerPlan>): void {
    setManagers((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }
}

// Step Indicator Component
function StepIndicator({ step, currentStep, label, icon, IconComponent }: { step: number; currentStep: number; label: string; icon: string; IconComponent?: React.ComponentType<{ className?: string }> }) {
  const isActive = step === currentStep
  const isCompleted = step < currentStep

  return (
    <div className="flex items-center space-x-2">
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 ${isActive
          ? 'bg-primary text-white shadow-lg'
          : isCompleted
            ? 'bg-success text-white'
            : 'bg-neutral-100 text-neutral-500'
        }`}>
        {IconComponent ? (
          <IconComponent className="text-sm" />
        ) : (
          <i className={`fas ${icon} text-sm`}></i>
        )}
      </div>
      <div className={`text-sm font-medium ${isActive ? 'text-primary' : isCompleted ? 'text-success' : 'text-neutral-500'
        }`}>
        {label}
      </div>
    </div>
  )
}

function PlannedUsersEditor({
  subId,
  existing,
  onChange,
  desiredCount = 0,
  agentEmailAvailability,
  setAgentEmailAvailability,
  onImageError,
  onImageSuccess
}: {
  subId: string
  existing: PlannedUser[]
  onChange: (list: PlannedUser[]) => void
  desiredCount?: number
  agentEmailAvailability: Record<string, { available: boolean; checking: boolean }>
  setAgentEmailAvailability: React.Dispatch<React.SetStateAction<Record<string, { available: boolean; checking: boolean }>>>
  onImageError?: (message: string) => void
  onImageSuccess?: () => void
}) {
  const [agentPhoneErrors, setAgentPhoneErrors] = useState<Record<string, string | null>>({})

  // Validation function for agent phone input (same as manager)
  const validateAgentPhoneInput = (raw: string): string | null => {
    const agentPhone = raw.trim()
    if (!agentPhone) {
      return null // Phone is optional during input
    }
    const digitsOnly = agentPhone.replace(/\D/g, '')

    if (agentPhone.startsWith('+91') && digitsOnly.startsWith('91')) {
      const afterPrefix = digitsOnly.slice(2)
      if (afterPrefix.length > MAX_PHONE_LENGTH) {
        return `Maximum ${MAX_PHONE_LENGTH} digits allowed for mobile number.`
      }
      if (afterPrefix.length !== MAX_PHONE_LENGTH) {
        return 'Enter a valid mobile number (10 digits after +91).'
      }
      return null
    }

    if (digitsOnly.length > MAX_PHONE_LENGTH) {
      return `Maximum ${MAX_PHONE_LENGTH} digits allowed for mobile number.`
    }
    if (digitsOnly.length !== MAX_PHONE_LENGTH) {
      return 'Enter a valid 10-digit mobile number.'
    }
    return null
  }

  useEffect(() => {
    const rows = existing ?? []
    const filled = rows.filter((r) => (r.name?.trim() || r.email?.trim()))
    const blanks = rows.filter((r) => !(r.name?.trim() || r.email?.trim()))
    const target = [...filled, ...blanks]
    const limit = Math.max(1, desiredCount)
    if (limit > target.length) {
      const toAdd = limit - target.length
      for (let i = 0; i < toAdd; i++) {
        target.push({ id: crypto.randomUUID(), managerId: subId, name: '', email: '', password: '', phone: '', profileImage: null })
      }
      if (toAdd > 0) onChange(target)
    } else if (limit < target.length) {
      let diff = target.length - limit
      for (let i = target.length - 1; i >= 0 && diff > 0; i--) {
        const r = target[i]
        if (!(r.name?.trim() || r.email?.trim())) {
          target.splice(i, 1)
          diff--
        }
      }
      if (target.length !== rows.length) onChange(target)
    }
  }, [desiredCount, existing, onChange, subId])

  function removeRow(id: string): void {
    onChange((existing ?? []).filter((u) => u.id !== id))
  }

  function updateRow(id: string, patch: Partial<PlannedUser>): void {
    onChange((existing ?? []).map((u) => (u.id === id ? { ...u, ...patch } : u)))
  }

  const handleAgentProfileImageChange = async (id: string, file?: File) => {
    if (!file) {
      updateRow(id, { profileImage: null })
      // Clear image error when removing image
      onImageSuccess?.()
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      updateRow(id, { profileImage: dataUrl, _pendingFile: file })
      // Clear image error when valid image is successfully uploaded
      onImageSuccess?.()
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      onImageError?.('Unable to read profile image. Please try a different file.')
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-neutral-200 p-4 bg-white">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-100">
            <i className="fas fa-user-plus text-primary text-sm"></i>
          </div>
          <div>
            <div className="text-sm font-semibold text-neutral-800">Planned Agents</div>
            <div className="text-xs text-neutral-500">Minimum 1 agent required for every manager</div>
          </div>
        </div>
        
      </div>

      {(existing ?? []).length === 0 ? (
        <div className="text-center py-8 bg-neutral-100 rounded-lg">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 mx-auto mb-3">
            <i className="fas fa-users text-neutral-300"></i>
          </div>
          <div className="text-sm font-medium text-neutral-800 mb-1">Add at least one agent</div>
          <div className="text-xs text-neutral-500">Each manager must have at least one agent planned before continuing</div>
        </div>
      ) : (
        <div className="space-y-3">
          {existing.map((u, i) => {
            // Name validation - use proper validation function
            const trimmedName = (u.name ?? '').trim()
            const nameError = trimmedName.length > 0 ? validateNameInput(u.name) : null

            const trimmedEmail = (u.email ?? '').trim()
            let emailError: string | null = null
            if (trimmedEmail.length > 0) {
              // Check length first
              const lengthError = validateInputLength(u.email, 'email')
              if (lengthError) {
                emailError = lengthError
              } else {
                // Then check format
                const formatError = validateEmailFormat(u.email)
                if (formatError) {
                  emailError = formatError
                }
              }
            }

            // Phone validation - use state-based errors (same as manager)
            const phoneError = agentPhoneErrors[u.id] ?? null

            const rawPassword = (u.password ?? '').trim()
            const passwordError = rawPassword.length > 0 ? validatePasswordLength(rawPassword) : null

            return (
              <div key={u.id} className="rounded-lg border border-neutral-200 p-4 bg-neutral-100">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-100">
                      <span className="text-xs font-semibold text-primary">{i + 1}</span>
                    </div>
                    <div className="text-sm font-semibold text-neutral-800">Agent {i + 1}</div>
                  </div>
                  <button
                    type="button"
                    className="px-2 py-1 bg-error text-white text-xs font-semibold rounded hover:bg-error-dark transition-colors duration-200 cursor-pointer"
                    onClick={() => removeRow(u.id)}
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-neutral-600">Name</label>
                    <input
                      type="text"
                      placeholder="Full name"
                      value={u.name}
                      onChange={(e) => {
                        const originalValue = e.target.value
                        const sanitized = sanitizeAlphabeticInput(originalValue)
                        updateRow(u.id, { name: sanitized })
                      }}
                      maxLength={MAX_NAME_LENGTH}
                      autoComplete='off'
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:ring-2 transition-colors duration-200 ${
                        nameError
                          ? 'border-error focus:ring-error focus:border-error'
                          : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                      }`}
                    />
                    {nameError && (
                      <p className="mt-0.5 text-[11px] text-error" role="alert">
                        {nameError}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-neutral-600">Email</label>
                    <div className="relative">
                      <input
                        type="email"
                        placeholder="Enter your email"
                        value={u.email}
                        autoComplete='off'
                        onChange={(e) => {
                          const value = e.target.value.toLowerCase()
                          updateRow(u.id, { email: value })
                          setAgentEmailAvailability(prev => ({ 
                            ...prev, 
                            [u.id]: { available: false, checking: false } 
                          }))
                        }}
                        maxLength={MAX_EMAIL_LENGTH}
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:ring-2 transition-colors duration-200 ${
                          emailError
                            ? 'border-error focus:ring-error focus:border-error'
                            : agentEmailAvailability[u.id]?.available === true
                              ? 'border-success focus:ring-success/20 focus:border-success'
                              : 'border-neutral-300 focus:outline-none focus:ring-primary/20 focus:border-primary'
                        }`}
                      />
                      <div className="absolute right-2 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
                        {agentEmailAvailability[u.id]?.checking && (
                          <div className="animate-spin rounded-full h-4 w-4 border-2 border-primary border-t-transparent" />
                        )}
                        {!agentEmailAvailability[u.id]?.checking && agentEmailAvailability[u.id]?.available === true && (
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-success/10">
                            <i className="fas fa-check text-success text-[10px]"></i>
                          </div>
                        )}
                        {!agentEmailAvailability[u.id]?.checking && agentEmailAvailability[u.id]?.available === false && u.email && emailRegex.test(u.email) && (
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-error/10">
                            <i className="fas fa-times text-error text-[10px]"></i>
                          </div>
                        )}
                      </div>
                    </div>
                    {emailError && (
                      <p className="mt-0.5 text-[11px] text-error" role="alert">
                        {emailError}
                      </p>
                    )}
                    {!emailError && agentEmailAvailability[u.id]?.available === true && (
                      <p className="mt-1 text-[11px] text-success font-medium flex items-center">
                        <i className="fas fa-check-circle mr-1 text-[10px]"></i>
                        Available
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-neutral-600">Mobile Number</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      placeholder="Mobile number"
                      value={u.phone ?? ''}
                      autoComplete="tel"
                      aria-invalid={Boolean(phoneError)}
                      onChange={(e) => {
                        const raw = e.target.value
                        const trimmed = raw.trim()
                        const hasCountryPrefix = trimmed.startsWith('+91')
                        const digitsOnly = raw.replace(/\D/g, '')

                        let limited = ''
                        let exceeded = false

                        if (hasCountryPrefix && digitsOnly.startsWith('91')) {
                          const after = digitsOnly.slice(2)
                          exceeded = after.length > MAX_PHONE_LENGTH
                          limited = '+91' + after.slice(0, MAX_PHONE_LENGTH)
                        } else {
                          exceeded = digitsOnly.length > MAX_PHONE_LENGTH
                          limited = digitsOnly.slice(0, MAX_PHONE_LENGTH)
                        }

                        updateRow(u.id, { phone: limited })

                        // Validate and set error (same as manager phone input)
                        const error = exceeded
                          ? `Maximum ${MAX_PHONE_LENGTH} digits allowed for mobile number.`
                          : validateAgentPhoneInput(limited)
                        setAgentPhoneErrors(prev => ({ ...prev, [u.id]: error }))
                      }}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:ring-2 transition-colors duration-200 ${
                        phoneError
                          ? 'border-error focus:ring-error focus:border-error'
                          : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                      }`}
                    />
                    {phoneError && (
                      <p className="mt-0.5 text-[11px] text-error" role="alert">
                        {phoneError}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-neutral-600">Password</label>
                    <PasswordInput
                      placeholder={`Between ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`}
                      value={u.password ?? ''}
                      onChange={(e) => updateRow(u.id, { password: e.target.value })}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:ring-2 transition-colors duration-200 ${
                        passwordError
                          ? 'border-error focus:ring-error focus:border-error'
                          : 'border-neutral-300 focus:outline-none  focus:ring-2 transition-colors border-natural-300 focus:ring-primary/20 focus:border-primary'
                      }`}
                    />
                    {passwordError && (
                      <p className="mt-0.5 text-[11px] text-error" role="alert">
                        {passwordError}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-neutral-600">Profile Image (Optional)</label>
                    <div className="rounded-xl border border-dashed border-primary bg-primary-50/40 px-3 py-3 flex flex-col items-center gap-2">
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white shadow-inner border border-neutral-200 overflow-hidden">
                        {u.profileImage ? (
                          <img src={u.profileImage} alt="Agent profile preview" className="h-full w-full object-cover" />
                        ) : (
                          <i className="fas fa-id-badge text-primary text-sm"></i>
                        )}
                      </div>
                      {u.profileImage ? (
                        <button
                          type="button"
                          onClick={() => handleAgentProfileImageChange(u.id, undefined)}
                          className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-3 py-1 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200"
                        >
                          <i className="fas fa-times"></i>
                          Remove
                        </button>
                      ) : (
                        <label className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                          <i className="fas fa-upload"></i>
                          Upload
                          <input
                            type="file"
                            accept="image/jpeg,image/jpg,image/png,image/webp"
                            className="hidden"
                            onChange={(event) => handleAgentProfileImageChange(u.id, event.target.files?.[0])}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}






