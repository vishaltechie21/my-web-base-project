import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CrmRole, OrganizationPermission, CRMFeature } from '../../types/user'
import { CORE_PERMISSIONS, HRMS_PERMISSIONS, PERMISSION_DESCRIPTIONS } from '../../utils/permissions'
import { getAvailableFeatures, FEATURE_DESCRIPTIONS, FEATURE_ICONS } from '../../utils/features'
import { sendOrganizationWelcomeNotification } from '../../utils/notifications'
import { DefaultRulesService } from '../../services/defaultRulesService'
import { UserService } from '../../services/userService'
import { UploadService } from '../../services/uploadService'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import { NumberInput } from '../../components/NumberInput'
import { FaUserShield } from 'react-icons/fa'
import PasswordInput from '../../components/PasswordInput'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, validateEmailFormat, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, MAX_PHONE_LENGTH } from '../../utils/inputSanitizers'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { useProfile } from '../../hooks/useProfile'
import { useFormContext } from '../../hooks/useFormContext'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'

const AVAILABLE_FEATURES = getAvailableFeatures()
const AVAILABLE_STATUS_OPTIONS = OrganizationLeadStatusService.getAvailableStatusOptions()

// Employee permissions that should be combined
const EMPLOYEE_PERMISSIONS: OrganizationPermission[] = ['create_employees', 'view_employees', 'edit_employees', 'delete_employees']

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

export default function AddOrganization() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { setIsFormActive, setFormType, setHasUserInteracted } = useFormContext()
  const { attemptNavigation } = useNavigationGuard()
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1)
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
  const [showHrmsPermissions, setShowHrmsPermissions] = useState(false)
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

  // Check if user has interacted with any input field
  const hasAnyInput = 
    organization.name.trim().length > 0 ||
    organization.email.trim().length > 0 ||
    organization.password.length > 0 ||
    organization.profileImage !== null ||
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

  const hrmsFeatureSelected = organization.features.includes('hrms')
  const visiblePermissions = CORE_PERMISSIONS
  const allFeaturesSelected = AVAILABLE_FEATURES.every((feature) =>
    organization.features.includes(feature)
  )
  
  // Filter out onboarding/offboarding and employee permissions from individual permissions (they're combined)
  const hrmsPermissionsWithoutCombined = HRMS_PERMISSIONS.filter(
    p => p !== 'manage_onboarding' && 
         p !== 'manage_offboarding' && 
         !EMPLOYEE_PERMISSIONS.includes(p)
  )
  const hrmsPermissionsSelected = hrmsPermissionsWithoutCombined.every((permission) =>
    organization.permissions.includes(permission)
  ) && organization.permissions.includes('manage_onboarding') && 
      organization.permissions.includes('manage_offboarding') &&
      EMPLOYEE_PERMISSIONS.every(p => organization.permissions.includes(p))
  
  // Combined boarding permission check
  const boardingPermissionsSelected = organization.permissions.includes('manage_onboarding') && 
                                      organization.permissions.includes('manage_offboarding')
  
  // Combined employee permission check
  const employeePermissionsSelected = EMPLOYEE_PERMISSIONS.every(p => 
    organization.permissions.includes(p)
  )
  const allPermissionsSelected = (hrmsFeatureSelected ? [...CORE_PERMISSIONS, ...HRMS_PERMISSIONS] : CORE_PERMISSIONS).every((permission) =>
    organization.permissions.includes(permission)
  )
  const allStatusesSelected = AVAILABLE_STATUS_OPTIONS.every((statusMeta) =>
    organization.leadStatuses.includes(statusMeta.status)
  )

  const handleToggleAllFeatures = (checked: boolean) => {
    setOrganization(prev => ({
      ...prev,
      features: checked ? [...AVAILABLE_FEATURES] : []
    }))
  }

  const handleToggleAllPermissions = (checked: boolean) => {
    setOrganization(prev => ({
      ...prev,
      permissions: checked
        ? (hrmsFeatureSelected ? [...CORE_PERMISSIONS, ...HRMS_PERMISSIONS] : [...CORE_PERMISSIONS])
        : []
    }))
  }

  const handleToggleAllHrmsPermissions = (checked: boolean) => {
    setOrganization(prev => {
      const coreOnly = prev.permissions.filter(permission => CORE_PERMISSIONS.includes(permission))
      if (!checked) {
        return { ...prev, permissions: coreOnly }
      }

      return {
        ...prev,
        permissions: [...coreOnly, ...HRMS_PERMISSIONS]
      }
    })
  }

  const handleToggleBoardingPermissions = (checked: boolean) => {
    setOrganization(prev => {
      if (checked) {
        // Add both onboarding and offboarding permissions
        const newPermissions = [...prev.permissions]
        if (!newPermissions.includes('manage_onboarding')) {
          newPermissions.push('manage_onboarding')
        }
        if (!newPermissions.includes('manage_offboarding')) {
          newPermissions.push('manage_offboarding')
        }
        return { ...prev, permissions: newPermissions }
      } else {
        // Remove both onboarding and offboarding permissions
        return {
          ...prev,
          permissions: prev.permissions.filter(
            p => p !== 'manage_onboarding' && p !== 'manage_offboarding'
          )
        }
      }
    })
  }

  const handleToggleEmployeePermissions = (checked: boolean) => {
    setOrganization(prev => {
      if (checked) {
        // Add all employee permissions
        const newPermissions = [...prev.permissions]
        EMPLOYEE_PERMISSIONS.forEach(permission => {
          if (!newPermissions.includes(permission)) {
            newPermissions.push(permission)
          }
        })
        return { ...prev, permissions: newPermissions }
      } else {
        // Remove all employee permissions
        return {
          ...prev,
          permissions: prev.permissions.filter(
            p => !EMPLOYEE_PERMISSIONS.includes(p)
          )
        }
      }
    })
  }

  const handleToggleAllStatuses = (checked: boolean) => {
    setOrganization(prev => ({
      ...prev,
      leadStatuses: checked ? AVAILABLE_STATUS_OPTIONS.map(option => option.status) : []
    }))
  }

// Drop HRMS-specific permissions if HRMS feature is turned off
useEffect(() => {
  if (!hrmsFeatureSelected) {
    setOrganization(prev => ({
      ...prev,
      permissions: prev.permissions.filter(permission => CORE_PERMISSIONS.includes(permission))
    }))
    setShowHrmsPermissions(false)
  } else {
    setShowHrmsPermissions(true)
  }
}, [hrmsFeatureSelected])

  // Load current actor role; only Administrator can create bundles
  useEffect(() => {
    ; (async () => {
      // Get user session from localStorage (your custom auth system)
      const savedSession = localStorage.getItem('user_session')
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
    const timers: NodeJS.Timeout[] = []
    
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
    const timers: NodeJS.Timeout[] = []
    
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

  const teamValidation = step === 4 ? validateTeamStructure() : { valid: true, message: null }

  async function handleSubmit(): Promise<void> {
    setSubmitting(true)
    setResponseMsg({ type: 'info', text: 'Creating organization…' })
    try {
      setCreatedSummary(null)
      // Get actor ID from custom session
      const savedSession = localStorage.getItem('user_session')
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
      // 0) Upload Organization image if needed
      let orgImageUrl = organization.profileImage
      if (organization._pendingFile) {
        orgImageUrl = await UploadService.uploadFile(organization._pendingFile, 'profile_images')
      }

      // 1) Create organization using backend API (secure password hashing on backend)
      const orgResult = await UserService.createOrganization({
        name: organization.name.trim(),
        email: organization.email.trim().toLowerCase(),
        password: organization.password,
        permissions: organization.permissions,
        features: organization.features,
        profileImage: orgImageUrl ?? undefined
      })

      if (!orgResult.success || !orgResult.organization) {
        throw new Error(orgResult.error || 'Failed to create organization')
      }

      const organizationId = orgResult.organization.id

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
          console.error('❌ Welcome email failed but organization creation succeeded:', notificationError)
          // Don't throw - organization creation was successful
        }

        // Initialize default assignment rules for the new organization
        try {
          await DefaultRulesService.initializeDefaultRules(organizationId)
          console.log(`✅ Default rules initialized for organization: ${organization.name}`)
        } catch (rulesError) {
          console.error('❌ Default rules initialization failed but organization creation succeeded:', rulesError)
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
          console.log(`✅ Lead statuses saved for organization: ${organization.name}`)
        }
      } catch (statusError) {
        console.error('❌ Lead statuses save failed but organization creation succeeded:', statusError)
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
      setResponseMsg({ type: 'success', text: 'Organization created successfully.' })
      
      // Reset submitting state immediately for instant feedback
      setSubmitting(false)
      
      // Reset form state
      setStep(1)
      setOrganization({ name: '', email: '', password: '', profileImage: null, permissions: [], features: [], leadStatuses: [] })
      setIsFormActive(false)
      setHasUserInteracted(false)
      setManagers([])
      setPlannedUsers([])
      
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
      {/* Header Section */}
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

      {/* Progress Steps */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <StepIndicator step={1} currentStep={step} label="Organization" icon="fas fa-user-shield" IconComponent={FaUserShield} />
            <div className="h-px w-12 bg-neutral-100"></div>
            <StepIndicator step={2} currentStep={step} label="Features" icon="fas fa-puzzle-piece" />
            <div className="h-px w-12 bg-neutral-100"></div>
            <StepIndicator step={3} currentStep={step} label="Permissions" icon="fas fa-shield-alt" />
            <div className="h-px w-12 bg-neutral-100"></div>
            <StepIndicator step={4} currentStep={step} label="Team Structure" icon="fas fa-users" />
            <div className="h-px w-12 bg-neutral-100"></div>
            <StepIndicator step={5} currentStep={step} label="Review" icon="fas fa-check-circle" />
          </div>
          <div className="text-sm text-neutral-500">
            Step {step} of 5
          </div>
        </div>
      </div>

      {/* Error/Success Messages */}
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

      {/* Success Summary */}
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

      {/* Step Content */}
      <div className="rounded-2xl bg-white p-8 shadow-lg ring-1 ring-neutral-200">
        {step === 1 && (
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
                  <p className="text-xs text-neutral-500">JPG or PNG • Up to 250KB • Shown on organization cards</p>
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
                onClick={() => setStep(2)}
                disabled={!canContinueFromStep1()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Continue to Features
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="flex items-center mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100">
                <i className="fas fa-puzzle-piece text-primary text-xl"></i>
              </div>
              <div className="ml-4">
                <h2 className="text-2xl font-bold text-neutral-800">Organization Features</h2>
                <p className="text-neutral-500">Select which features to enable for this Organization</p>
              </div>
            </div>

            <div className="mb-4 flex justify-end">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allFeaturesSelected}
                  onChange={(e) => handleToggleAllFeatures(e.target.checked)}
                  className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                />
                <span className="text-sm font-semibold text-neutral-700">Select all features</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {AVAILABLE_FEATURES.map((feature) => (
                <div key={feature} className="group">
                  <label className="flex items-start space-x-4 p-4 rounded-xl border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer">
                    <div className="flex-shrink-0 mt-1">
                      <input
                        type="checkbox"
                        checked={organization.features.includes(feature)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setOrganization(prev => ({
                              ...prev,
                              features: [...prev.features, feature]
                            }))
                          } else {
                            setOrganization(prev => ({
                              ...prev,
                          features: prev.features.filter(f => f !== feature),
                          permissions: feature === 'hrms'
                            ? prev.permissions.filter(permission => CORE_PERMISSIONS.includes(permission))
                            : prev.permissions
                            }))
                          }
                        }}
                        className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-2">
                          <i className={`${FEATURE_ICONS[feature]} text-primary`}></i>
                          <div className="text-sm font-semibold text-neutral-800">
                            {feature.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                          </div>
                        </div>
                        <div className={`px-2 py-1 rounded-full text-xs font-medium ${organization.features.includes(feature)
                            ? 'bg-success-light text-success-dark'
                            : 'bg-neutral-100 text-neutral-500'
                          }`}>
                          {organization.features.includes(feature) ? 'Enabled' : 'Disabled'}
                        </div>
                      </div>
                      <div className="text-xs text-neutral-500">
                        {FEATURE_DESCRIPTIONS[feature]}
                      </div>
                    </div>
                  </label>
                </div>
              ))}
            </div>

            <div className="mt-8 flex justify-end gap-6">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Back
              </button>
              <button
                onClick={() => setStep(3)}
                disabled={!canContinueFromStep2()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Continue to Permissions
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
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

            <div className="grid grid-cols-1 gap-4">
              <div className="flex justify-end">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allPermissionsSelected}
                    onChange={(e) => handleToggleAllPermissions(e.target.checked)}
                    className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                  />
                  <span className="text-sm font-semibold text-neutral-700">Select all permissions</span>
                </label>
              </div>

              {!hrmsFeatureSelected && (
                <div className="p-4 bg-primary-50 border border-primary-200 rounded-lg text-sm text-primary-700">
                  Enable the HRMS feature to configure HR permissions (attendance, employees, tasks, leaves, payroll, and more).
                </div>
              )}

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

              {/* HRMS permissions grouped like Status when HRMS feature is enabled */}
              <div className="mt-2 group">
                <label className={`flex items-start space-x-4 p-4 rounded-xl border transition-all duration-200 ${hrmsFeatureSelected ? 'border-neutral-200 hover:border-primary-300 hover:bg-primary-100 cursor-pointer' : 'border-neutral-200 bg-neutral-50'}`}>
                  <div className="flex-shrink-0 mt-1">
                    <input
                      type="checkbox"
                      checked={hrmsFeatureSelected && showHrmsPermissions}
                      onChange={(e) => {
                        const { checked } = e.target
                        if (!hrmsFeatureSelected) return
                        setShowHrmsPermissions(checked)
                        if (!checked) {
                          handleToggleAllHrmsPermissions(false)
                        }
                      }}
                      disabled={!hrmsFeatureSelected}
                      className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer disabled:cursor-not-allowed"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-user-tie text-primary"></i>
                        <div className="text-sm font-semibold text-neutral-800">
                          HRMS Permissions
                        </div>
                      </div>
                      <div className={`px-2 py-1 rounded-full text-xs font-medium ${hrmsPermissionsSelected
                          ? 'bg-success-light text-success-dark'
                          : 'bg-neutral-100 text-neutral-500'
                        }`}>
                        {hrmsFeatureSelected
                          ? hrmsPermissionsSelected
                            ? 'All Selected'
                            : `${organization.permissions.filter(p => HRMS_PERMISSIONS.includes(p)).length} Selected`
                          : 'Enable HRMS'}
                      </div>
                    </div>
                    <div className="text-xs text-neutral-500">
                      {hrmsFeatureSelected
                        ? 'Grant HRMS-specific permissions for attendance, employees, tasks, leaves, and more.'
                        : 'Turn on the HRMS feature (Step 2) to manage HR permissions.'}
                    </div>
                  </div>
                </label>

                {showHrmsPermissions && hrmsFeatureSelected && (
                  <div className="mt-4 ml-9 p-4 bg-neutral-50 rounded-lg border border-neutral-200">
                    <div className="mb-3 flex justify-end">
                      <label className="flex items-center space-x-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hrmsPermissionsSelected}
                          onChange={(e) => handleToggleAllHrmsPermissions(e.target.checked)}
                          className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-neutral-700">Select all HRMS permissions</span>
                      </label>
                    </div>

                    {/* Combined Employee Permission */}
                    <div className="mb-4">
                      <label className="flex items-start space-x-3 p-3 rounded-lg border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={employeePermissionsSelected}
                          onChange={(e) => handleToggleEmployeePermissions(e.target.checked)}
                          className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-neutral-800">
                              Manage Employees
                            </span>
                            <span className={`px-2 py-1 rounded-full text-[11px] font-medium ${employeePermissionsSelected
                                ? 'bg-success-light text-success-dark'
                                : 'bg-neutral-100 text-neutral-500'
                              }`}>
                              {employeePermissionsSelected ? 'Selected' : 'Not Selected'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-neutral-500">
                            Create, view, edit, and delete employees in HRMS
                          </p>
                        </div>
                      </label>
                    </div>

                    {/* Combined Boarding Permission */}
                    <div className="mb-4">
                      <label className="flex items-start space-x-3 p-3 rounded-lg border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={boardingPermissionsSelected}
                          onChange={(e) => handleToggleBoardingPermissions(e.target.checked)}
                          className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-neutral-800">
                              Manage Boarding
                            </span>
                            <span className={`px-2 py-1 rounded-full text-[11px] font-medium ${boardingPermissionsSelected
                                ? 'bg-success-light text-success-dark'
                                : 'bg-neutral-100 text-neutral-500'
                              }`}>
                              {boardingPermissionsSelected ? 'Selected' : 'Not Selected'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-neutral-500">
                            Manage employee onboarding and offboarding processes
                          </p>
                        </div>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {hrmsPermissionsWithoutCombined.map((permission) => {
                        const selected = organization.permissions.includes(permission)
                        return (
                          <label
                            key={permission}
                            className="flex items-start space-x-3 p-3 rounded-lg border border-neutral-200 hover:border-primary-300 hover:bg-primary-100 transition-all duration-200 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={(e) => {
                                const { checked } = e.target
                                if (checked) {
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
                              className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-semibold text-neutral-800">
                                  {permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                </span>
                                <span className={`px-2 py-1 rounded-full text-[11px] font-medium ${selected
                                    ? 'bg-success-light text-success-dark'
                                    : 'bg-neutral-100 text-neutral-500'
                                  }`}>
                                  {selected ? 'Selected' : 'Not Selected'}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-neutral-500">
                                {PERMISSION_DESCRIPTIONS[permission]}
                              </p>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Lead Status Configuration - Collapsible Checkbox */}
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
                          // If unchecking, clear all selected statuses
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

              {/* Expanded Status Options - Single Column with Scroll */}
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
                onClick={() => setStep(2)}
                className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left mr-2"></i>
                Back
              </button>
              <button
                onClick={() => setStep(4)}
                disabled={!canContinueFromStep3()}
                className="px-8 py-3 bg-gradient-primary text-white font-semibold rounded-xl hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg cursor-pointer"
              >
                <i className="fas fa-arrow-right mr-2"></i>
                Continue to Team Structure
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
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
                    onClick={() => setStep(3)}
                    className="px-6 py-3 text-neutral-600 bg-white border border-neutral-300 font-semibold rounded-xl hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-arrow-left mr-2"></i>
                    Back
                  </button>
                <button
                  onClick={() => setStep(5)}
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

        {step === 5 && (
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
                    <span key={i} className="inline-flex items-center px-2 py-1 rounded-md bg-primary-light text-primary-dark text-xs font-medium">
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
                onClick={() => setStep(4)}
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
        {/* <button
          type="button"
          className="px-3 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-dark transition-colors duration-200"
          onClick={addUserRow}
        >
          <i className="fas fa-plus mr-1"></i>
          Add User
        </button> */}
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


