import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '../../hooks/useProfile'
import { usePermissions } from '../../components/layout/permissions-context'
import { UserService } from '../../services/userService'
import { UploadService } from '../../services/uploadService'
import { supabase } from '../../../supabase/lib/supabase'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, MAX_PHONE_LENGTH } from '../../utils/inputSanitizers'
import PasswordInput from '../../components/PasswordInput'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'

const MAX_PROFILE_IMAGE_BYTES = 250 * 1024
const PROFILE_IMAGE_LIMIT_ERROR = 'Profile image must be 250KB or smaller.'
const PROFILE_IMAGE_COMPRESSED_LIMIT_BYTES = 450 * 1024 // ~0.45 MB payload to keep API request small
const PROFILE_IMAGE_MAX_DIMENSION = 600
const PROFILE_IMAGE_COMPRESSION_QUALITY = 0.75

type AgentFormState = {
  id?: string
  name: string
  email: string
  password: string
  phone?: string
  profileImage: string | null
  status: 'active' | 'inactive' | 'suspended'
  _pendingFile?: Blob | File
}

type ManagerFormState = {
  name: string
  email: string
  password: string
  phone?: string
  profileImage: string | null
  status: 'active' | 'inactive' | 'suspended'
  _pendingFile?: Blob | File
}

type ManagerSnapshot = {
  manager: ManagerFormState
  agents: AgentFormState[]
}

const loadImageFromFile = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      resolve(image)
      URL.revokeObjectURL(image.src)
    }
    image.onerror = () => {
      reject(new Error('Unable to preview profile image.'))
      URL.revokeObjectURL(image.src)
    }
    image.src = URL.createObjectURL(file)
  })

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Unable to convert image.'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Unable to convert image.'))
    reader.readAsDataURL(blob)
  })

const compressProfileImage = async (file: File): Promise<{ dataUrl: string; blob: Blob }> => {
  const image = await loadImageFromFile(file)
  const maxSide = Math.max(image.width, image.height)
  const scale = maxSide > PROFILE_IMAGE_MAX_DIMENSION ? PROFILE_IMAGE_MAX_DIMENSION / maxSide : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Unable to process profile image.')
  }
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      blobResult => {
        if (blobResult) {
          resolve(blobResult)
        } else {
          reject(new Error('Unable to compress profile image.'))
        }
      },
      'image/jpeg',
      PROFILE_IMAGE_COMPRESSION_QUALITY
    )
  })

  const dataUrl = await blobToDataUrl(blob)
  return { dataUrl, blob }
}

export default function CreateManager() {
  const navigate = useNavigate()
  const { managerId } = useParams<{ managerId: string }>()
  const isEditMode = Boolean(managerId)
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()

  const [formData, setFormData] = useState<ManagerFormState>({
    name: '',
    email: '',
    password: '',
    profileImage: null,
    status: 'active'
  })
  const [agents, setAgents] = useState<AgentFormState[]>([
    { name: '', email: '', password: '', profileImage: null, status: 'active' }
  ])
  const [formError, setFormError] = useState<string | null>(null)
  const [managerImageError, setManagerImageError] = useState<string | null>(null)
  const [agentImageErrors, setAgentImageErrors] = useState<Record<string, string | null>>({})
  const [managerNameError, setManagerNameError] = useState<string | null>(null)
  const [agentNameErrors, setAgentNameErrors] = useState<Record<number, string | null>>({})
  const [managerPasswordError, setManagerPasswordError] = useState<string | null>(null)
  const [managerEmailError, setManagerEmailError] = useState<string | null>(null)
  const [managerPhoneError, setManagerPhoneError] = useState<string | null>(null)
  const [agentPasswordErrors, setAgentPasswordErrors] = useState<Record<number, string | null>>({})
  const [agentEmailErrors, setAgentEmailErrors] = useState<Record<number, string | null>>({})
  const [agentPhoneErrors, setAgentPhoneErrors] = useState<Record<number, string | null>>({})
  const [submitting, setSubmitting] = useState(false)
  const [loadingExisting, setLoadingExisting] = useState<boolean>(isEditMode)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [initialSnapshot, setInitialSnapshot] = useState<ManagerSnapshot | null>(null)

  const getAgentKey = (agent: AgentFormState, index: number): string => agent.id ?? `new-${index}`

  useEffect(() => {
    if (profileLoading || permissionsLoading) {
      return
    }

    if (!profile || profile.role !== 'organization') {
      navigate('/dashboard', { replace: true })
      return
    }

    if (!hasPermission('add_managers')) {
      void Swal.fire({
        title: 'Permission Denied',
        text: 'You do not have permission to manage managers for this organization.',
        icon: 'error',
        confirmButtonText: 'OK'
      }).then(() => {
        navigate('/my-organization', { replace: true })
      })
    }
  }, [profile, profileLoading, permissionsLoading, hasPermission, navigate])

  useEffect(() => {
    if (!isEditMode || !managerId || profileLoading || permissionsLoading) {
      return
    }

    let isMounted = true

    const loadExistingManager = async () => {
      try {
        setLoadingExisting(true)
        setLoadError(null)

        const { data: managerData, error: managerError } = await supabase
          .from('users')
          .select('*')
          .eq('id', managerId)
          .eq('role', 'manager')
          .single()

        if (managerError) {
          throw managerError
        }
        if (!managerData) {
          throw new Error('Manager not found.')
        }
        if (managerData.organization_id !== profile?.id) {
          throw new Error('You can only edit managers within your organization.')
        }

        const { data: agentsData, error: agentsError } = await supabase
          .from('users')
          .select('*')
          .eq('parent_id', managerId)
          .eq('role', 'agent')
          .order('created_at', { ascending: true })

        if (agentsError) {
          throw agentsError
        }

        if (!isMounted) {
          return
        }

        const managerState: ManagerFormState = {
          name: managerData.name ?? '',
          email: managerData.email ?? '',
          password: '',
          phone: managerData.phone ?? '',
          profileImage: managerData.profile_image ?? null,
          status: managerData.status ?? 'active'
        }

        const agentsState: AgentFormState[] =
          agentsData?.map(agent => ({
            id: agent.id,
            name: agent.name ?? '',
            email: agent.email ?? '',
            password: '',
            phone: agent.phone ?? '',
            profileImage: agent.profile_image ?? null,
            status: agent.status ?? 'active'
          })) ?? []

        setFormData(managerState)
        setAgents(agentsState)
        setInitialSnapshot({ manager: managerState, agents: agentsState })
      } catch (error) {
        console.error('Failed to load manager:', error)
        if (!isMounted) {
          return
        }
        setLoadError(
          error instanceof Error ? error.message : 'Unable to load manager details. Please try again.'
        )
      } finally {
        if (isMounted) {
          setLoadingExisting(false)
        }
      }
    }

    void loadExistingManager()
    return () => {
      isMounted = false
    }
  }, [isEditMode, managerId, profile?.id, profileLoading, permissionsLoading])

  const hasUnsavedChanges = useMemo(() => {
    if (isEditMode) {
      if (!initialSnapshot) {
        return false
      }

      const managerChanged =
        formData.name.trim() !== initialSnapshot.manager.name.trim() ||
        formData.email.trim() !== initialSnapshot.manager.email.trim() ||
        (formData.phone?.trim() || '') !== (initialSnapshot.manager.phone?.trim() || '') ||
        formData.status !== initialSnapshot.manager.status ||
        formData.profileImage !== initialSnapshot.manager.profileImage

      if (managerChanged) {
        return true
      }

      if (agents.length !== initialSnapshot.agents.length) {
        return true
      }

      return agents.some(agent => {
        const match = initialSnapshot.agents.find(initial => initial.id === agent.id)
        if (!match) {
          return true
        }

        return (
          agent.name.trim() !== match.name.trim() ||
          agent.email.trim() !== match.email.trim() ||
          (agent.phone?.trim() || '') !== (match.phone?.trim() || '') ||
          agent.status !== match.status ||
          agent.profileImage !== match.profileImage
        )
      })
    } else {
      // For create mode, check if any field has been filled
      const hasManagerData = formData.name.trim().length > 0 ||
        formData.email.trim().length > 0 ||
        formData.password.trim().length > 0 ||
        (formData.phone?.trim() || '').length > 0 ||
        formData.profileImage !== null

      const hasAgentData = agents.some(agent =>
        agent.name.trim().length > 0 ||
        agent.email.trim().length > 0 ||
        agent.password.trim().length > 0 ||
        (agent.phone?.trim() || '').length > 0 ||
        agent.profileImage !== null
      )

      return hasManagerData || hasAgentData
    }
  }, [agents, formData, initialSnapshot, isEditMode])

  const { attemptNavigation } = useNavigationGuard('Please save or cancel the manager before navigating away.')

  useUnsavedChangesPrompt({
    active: hasUnsavedChanges && !submitting,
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
      setFormData({ name: '', email: '', password: '', profileImage: null, status: 'active' })
      setAgents([{ name: '', email: '', password: '', profileImage: null, status: 'active' }])
      setFormError(null)
      setManagerImageError(null)
      setAgentImageErrors({})
      setManagerNameError(null)
      setAgentNameErrors({})
      setManagerPasswordError(null)
      setManagerEmailError(null)
      setManagerPhoneError(null)
      setAgentPasswordErrors({})
      setAgentEmailErrors({})
      setAgentPhoneErrors({})
      const targetPath = typeof to === 'string' ? to : '/my-organization'
      navigate(targetPath, options)
      return false
    },
    beforeUnload: true
  })

  useEffect(() => {
    if (!isEditMode) {
      return
    }

    const detail = hasUnsavedChanges
      ? {
          disabled: true,
          message: 'You have unsaved manager changes. Please save or discard before leaving.'
        }
      : { disabled: false }

    window.dispatchEvent(
      new CustomEvent('lead-profile-edit-state-change', {
        detail
      })
    )

    return () => {
      window.dispatchEvent(
        new CustomEvent('lead-profile-edit-state-change', {
          detail: { disabled: false }
        })
      )
    }
  }, [hasUnsavedChanges, isEditMode])

  /**
   * Sanitize phone input to digits only (max 10 digits)
   */
  const sanitizePhoneInput = (value: string): string => {
    return value.replace(/\D/g, '').slice(0, MAX_PHONE_LENGTH)
  }

  /**
   * Validate phone input
   */
  const validatePhoneInput = (value: string): string | null => {
    if (!value) {
      return null // Phone is optional
    }
    const digitsOnly = value.replace(/\D/g, '')
    if (digitsOnly.length === 0) {
      return 'Phone number must contain at least one digit'
    }
    if (digitsOnly.length < 10) {
      return 'Phone number must be 10 digits'
    }
    if (digitsOnly.length > MAX_PHONE_LENGTH) {
      return `Phone number must be at most ${MAX_PHONE_LENGTH} digits`
    }
    return null
  }

  const handleManagerInputChange = (field: keyof ManagerFormState, value: string | null) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    setFormError(null)
    if (field === 'profileImage') {
      setManagerImageError(null)
    }
    if (field === 'password' && value !== null) {
      const error = validatePasswordLength(value)
      setManagerPasswordError(error)
    }
    if (field === 'email' && value !== null) {
      const error = validateInputLength(value, 'email')
      setManagerEmailError(error)
    }
    if (field === 'phone' && value !== null) {
      const error = validatePhoneInput(value)
      setManagerPhoneError(error)
    }
  }

  const handleAgentChange = (
    index: number,
    field: 'name' | 'email' | 'password' | 'phone' | 'status',
    value: string,
    originalValue?: string
  ) => {
    setAgents(prev =>
      prev.map((agent, agentIndex) => {
        if (agentIndex !== index) {
          return agent
        }

        if (field === 'status') {
          return { ...agent, status: value as AgentFormState['status'] }
        }

        return { ...agent, [field]: value }
      })
    )
    setFormError(null)
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setAgentNameErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setAgentPasswordErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setAgentEmailErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'phone') {
      const error = validatePhoneInput(value)
      setAgentPhoneErrors(prev => ({ ...prev, [index]: error }))
    }
  }

  const handleAddAgent = () => {
    if (isEditMode) {
      return
    }

    setAgents(prev => [
      ...prev,
      { name: '', email: '', password: '', phone: '', profileImage: null, status: 'active' }
    ])
  }

  const handleRemoveAgent = (index: number) => {
    if (isEditMode) {
      return
    }

    setAgents(prev => {
      if (prev.length === 1) {
        return prev
      }
      return prev.filter((_, agentIndex) => agentIndex !== index)
    })
  }

  const handleManagerProfileImageChange = async (file?: File) => {
    if (!file) {
      setFormData(prev => ({ ...prev, profileImage: null, _pendingFile: undefined }))
      setManagerImageError(null)
      return
    }

    try {
      const { dataUrl, blob } = await compressProfileImage(file)
      setFormData(prev => ({ ...prev, profileImage: dataUrl, _pendingFile: blob }))
      setManagerImageError(null)
    } catch (error) {
      console.error('Error reading manager profile image:', error)
      setManagerImageError(
        error instanceof Error ? error.message : 'Unable to process profile image. Please try a different file.'
      )
    }
  }

  const handleAgentProfileImageChange = async (index: number, file?: File) => {
    const agent = agents[index]
    const key = getAgentKey(agent, index)

    if (!file) {
      setAgents(prev =>
        prev.map((item, agentIndex) =>
          agentIndex === index ? { ...item, profileImage: null } : item
        )
      )
      setAgentImageErrors(prev => ({ ...prev, [key]: null }))
      return
    }

    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setAgentImageErrors(prev => ({ ...prev, [key]: PROFILE_IMAGE_LIMIT_ERROR }))
      return
    }

    try {
      const { dataUrl, blob } = await compressProfileImage(file)
      setAgents(prev =>
        prev.map((item, agentIndex) =>
          agentIndex === index ? { ...item, profileImage: dataUrl, _pendingFile: blob } : item
        )
      )
      setAgentImageErrors(prev => ({ ...prev, [key]: null }))
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      setAgentImageErrors(prev => ({
        ...prev,
        [key]:
          error instanceof Error
            ? error.message
            : 'Unable to process profile image. Please try a different file.'
      }))
    }
  }

  const handleCancel = async () => {
    void attemptNavigation('/my-organization')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    if (!profile) {
      await Swal.fire({
        title: 'Error!',
        text: 'We could not verify your profile. Please try again.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    if (isEditMode) {
      if (!initialSnapshot || !managerId) {
        return
      }

      if (!hasUnsavedChanges) {
        await Swal.fire({
          icon: 'info',
          title: 'No Changes Detected',
          text: 'Update manager or agents before saving.',
          confirmButtonText: 'OK'
        })
        return
      }

      setSubmitting(true)
      try {
        const updates: Array<() => Promise<void>> = []

        let managerImageUrl = formData.profileImage
        if (formData._pendingFile) {
          managerImageUrl = await UploadService.uploadFile(formData._pendingFile, 'profile_images')
        }

        const managerChanged =
          formData.name.trim() !== initialSnapshot.manager.name.trim() ||
          formData.email.trim() !== initialSnapshot.manager.email.trim() ||
          formData.status !== initialSnapshot.manager.status ||
          managerImageUrl !== initialSnapshot.manager.profileImage

        if (managerChanged) {
          updates.push(async () => {
            const { error } = await supabase
              .from('users')
              .update({
                name: formData.name.trim(),
                email: formData.email.trim(),
                phone: formData.phone?.trim() || null,
                status: formData.status,
                profile_image: managerImageUrl,
                updated_at: new Date().toISOString()
              })
              .eq('id', managerId)

            if (error) {
              throw new Error(error.message ?? 'Failed to update manager details.')
            }
          })
        }

        agents.forEach(agent => {
          const initialAgent = initialSnapshot.agents.find(item => item.id === agent.id)
          if (!initialAgent) {
            return
          }

          const changed =
            agent.name.trim() !== initialAgent.name.trim() ||
            agent.email.trim() !== initialAgent.email.trim() ||
            (agent.phone?.trim() || '') !== (initialAgent.phone?.trim() || '') ||
            agent.status !== initialAgent.status ||
            agent.profileImage !== initialAgent.profileImage

          if (!changed) {
            return
          }

          updates.push(async () => {
            let agentImageUrl = agent.profileImage
            if (agent._pendingFile) {
              agentImageUrl = await UploadService.uploadFile(agent._pendingFile, 'profile_images')
            }

            const { error } = await supabase
              .from('users')
              .update({
                name: agent.name.trim(),
                email: agent.email.trim(),
                phone: agent.phone?.trim() || null,
                status: agent.status,
                profile_image: agentImageUrl,
                updated_at: new Date().toISOString()
              })
              .eq('id', agent.id)

            if (error) {
              throw new Error(error.message ?? `Failed to update agent "${agent.name}".`)
            }
          })
        })

        for (const performUpdate of updates) {
          await performUpdate()
        }

        setInitialSnapshot({
          manager: { ...formData, password: '' },
          agents: agents.map(agent => ({ ...agent, password: '' }))
        })

        await Swal.fire({
          icon: 'success',
          title: 'Manager Updated',
          text: 'Manager and agent details have been saved successfully.',
          timer: 2000,
          showConfirmButton: false
        })

        navigate('/my-organization')
      } catch (error) {
        console.error('Error updating manager:', error)
        await Swal.fire({
          icon: 'error',
          title: 'Update Failed',
          text: error instanceof Error ? error.message : 'Failed to update manager. Please try again.',
          confirmButtonText: 'OK'
        })
      } finally {
        setSubmitting(false)
      }
      return
    }

    const managerPasswordValidation = validatePasswordLength(formData.password)
    if (managerPasswordValidation) {
      setManagerPasswordError(managerPasswordValidation)
      setFormError(managerPasswordValidation)
      return
    }

    const sanitizedAgents = agents
      .map(agent => ({
        name: agent.name.trim(),
        email: agent.email.trim(),
        password: agent.password.trim(),
        phone: agent.phone?.trim() || '',
        profileImage: agent.profileImage ?? undefined
      }))
      .filter(agent => agent.name && agent.email)

    if (sanitizedAgents.length === 0) {
      setFormError('Please add at least one agent before creating a manager.')
      return
    }

    const invalidAgent = sanitizedAgents.find(agent => {
      return validatePasswordLength(agent.password) !== null
    })
    if (invalidAgent) {
      setFormError(validatePasswordLength(invalidAgent.password) ?? 'Invalid agent password.')
      return
    }

    setSubmitting(true)
    try {
      let managerImageUrl = formData.profileImage
      if (formData._pendingFile) {
        managerImageUrl = await UploadService.uploadFile(formData._pendingFile, 'profile_images')
      }

      const processedAgents = await Promise.all(sanitizedAgents.map(async (agent, index) => {
        let agentImageUrl = agent.profileImage
        const originalAgent = agents[index]
        if (originalAgent && originalAgent._pendingFile) {
          agentImageUrl = await UploadService.uploadFile(originalAgent._pendingFile, 'profile_images')
        }
        return {
          ...agent,
          profileImage: agentImageUrl ?? undefined
        }
      }))

      const result = await UserService.createManager({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password.trim(),
        phone: formData.phone?.trim() || '',
        organizationId: profile.id,
        profileImage: managerImageUrl ?? undefined,
        initialAgents: processedAgents
      })

      if (!result.success || !result.manager) {
        throw new Error(result.error || 'Failed to create manager')
      }

      const managerMessage = result.tempPassword
        ? `Manager created successfully! Temporary password: ${result.tempPassword}`
        : 'Manager has been created successfully.'

      const agentMessages =
        result.agents?.map(createdAgent => {
          if (createdAgent.tempPassword) {
            return `Agent "${createdAgent.name}" created with temporary password: ${createdAgent.tempPassword}`
          }
          return `Agent "${createdAgent.name}" has been created successfully.`
        }) ?? []

      const successMessage =
        agentMessages.length > 0 ? [managerMessage, ...agentMessages].join('\n') : managerMessage

      await Swal.fire({
        title: 'Success!',
        text: successMessage,
        icon: 'success',
        confirmButtonText: 'OK'
      })

      navigate('/my-organization')
    } catch (error) {
      console.error('Error creating manager:', error)
      await Swal.fire({
        title: 'Error!',
        text: error instanceof Error ? error.message : 'Failed to create manager',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setSubmitting(false)
    }
  }

  const isBusy = profileLoading || permissionsLoading || loadingExisting

  if (isBusy) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border animate-pulse">
          <div className="h-6 bg-neutral-200 rounded mb-4" />
          <div className="h-40 bg-neutral-200 rounded" />
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="rounded-lg bg-error-light border border-error p-6">
          <h2 className="text-lg font-semibold text-error-dark mb-2">Unable to edit manager</h2>
          <p className="text-error">{loadError}</p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => navigate('/my-organization')}
              className="px-4 py-2 rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors duration-200"
            >
              Back to My Organization
            </button>
          </div>
        </div>
      </div>
    )
  }

  const pageTitle = isEditMode ? 'Edit Manager' : 'Add Manager'
  const pageDescription = isEditMode
    ? 'Update manager information and manage assigned agents.'
    : 'Invite a new manager and their agents to your organization.'
  const submitLabel = isEditMode ? 'Save Changes' : 'Create Manager'

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <button
            type="button"
            onClick={() => {
              if (isEditMode) {
                void handleCancel()
              } else {
                navigate('/my-organization')
              }
            }}
            className="mr-4 flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 hover:text-primary hover:border-primary transition-colors"
            aria-label="Back to My Organization"
          >
            <i className="fas fa-arrow-left"></i>
          </button>

          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-tie text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">{pageTitle}</h1>
            <p className="text-neutral-600 text-lg">{pageDescription}</p>
          </div>
        </div>
      </div>

      {formError && (
        <div className="mb-6 rounded-lg border border-error bg-error-light px-4 py-3 text-error">
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        <section className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center mb-6">
            <div className="w-5 h-5 mr-2 text-neutral-600 flex items-center justify-center">
              <i className="fas fa-id-card"></i>
            </div>
            <h2 className="text-lg font-semibold text-neutral-900">Manager Details</h2>
          </div>

          <div className="flex flex-col gap-6 md:flex-row">
            <div className="bg-white border rounded-lg shadow p-6 md:w-64 lg:w-72">
              <p className="text-sm font-medium text-neutral-700 mb-4">Profile Image</p>
              <div className="flex flex-col items-center gap-4">
                <div className="flex h-20 w-20 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                  {formData.profileImage ? (
                    <img
                      src={formData.profileImage}
                      alt="Manager profile preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <i className="fas fa-user-circle text-neutral-300 text-3xl"></i>
                  )}
                </div>

                <div className="flex flex-col items-center gap-2 w-full">
                  {!formData.profileImage ? (
                    <>
                      <label className="w-full inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                        <i className="fas fa-upload mr-2"></i>
                        Upload
                        <input
                          type="file"
                          accept="image/jpeg,image/jpg,image/png,image/webp"
                          className="hidden"
                          onChange={event =>
                            handleManagerProfileImageChange(event.target.files?.[0] ?? undefined)
                          }
                        />
                      </label>
                      <p className="text-xs text-neutral-500 text-center">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleManagerProfileImageChange(undefined)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200"
                      >
                        <i className="fas fa-times mr-2"></i>
                        Remove
                      </button>
                      <p className="text-xs text-neutral-500 text-center">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                    </>
                  )}

                  {managerImageError && (
                    <p className="text-xs text-error text-center">{managerImageError}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={event => {
                    const originalValue = event.target.value
                    const sanitized = sanitizeAlphabeticInput(originalValue)
                    handleManagerInputChange('name', sanitized)
                    const error = validateNameInput(sanitized, originalValue)
                    setManagerNameError(error)
                  }}
                  maxLength={MAX_NAME_LENGTH}
                  className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 ${
                    managerNameError
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-primary'
                  }`}
                  placeholder="Enter manager name"
                  required
                />
                {managerNameError && (
                  <p className="mt-1 text-xs text-error" role="alert">
                    {managerNameError}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={event => handleManagerInputChange('email', event.target.value)}
                  maxLength={MAX_EMAIL_LENGTH}
                  className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 ${
                    managerEmailError
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-primary'
                  }`}
                  placeholder="Enter manager email"
                  required
                />
                {managerEmailError && (
                  <p className="mt-1 text-xs text-error" role="alert">
                    {managerEmailError}
                  </p>
                )}
              </div>

              {!isEditMode && (
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-neutral-600 mb-1">Password</label>
                  <PasswordInput
                    value={formData.password}
                    onChange={event => handleManagerInputChange('password', event.target.value)}
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 ${
                      managerPasswordError
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-primary'
                    }`}
                    placeholder="Enter manager password"
                    required
                  />
                  {managerPasswordError && (
                    <p className="mt-1 text-xs text-error" role="alert">
                      {managerPasswordError}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-neutral-500">
                    Password must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">Phone</label>
                <input
                  type="tel"
                  value={formData.phone || ''}
                  onChange={event => {
                    const sanitized = sanitizePhoneInput(event.target.value)
                    handleManagerInputChange('phone', sanitized)
                  }}
                  onBlur={event => {
                    const error = validatePhoneInput(event.target.value)
                    setManagerPhoneError(error)
                  }}
                  maxLength={MAX_PHONE_LENGTH}
                  className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 ${
                    managerPhoneError
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-primary'
                  }`}
                  placeholder="Enter phone number (10 digits)"
                />
                {managerPhoneError && (
                  <p className="mt-1 text-xs text-error" role="alert">
                    {managerPhoneError}
                  </p>
                )}
                {!managerPhoneError && (
                  <p className="mt-1 text-xs text-neutral-500">Enter 10 digits (optional).</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">Status</label>
                <select
                  value={formData.status}
                  onChange={event =>
                    handleManagerInputChange('status', event.target.value as ManagerFormState['status'])
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center mb-6 justify-between">
            <div className="flex items-center">
              <div className="w-5 h-5 mr-2 text-neutral-600 flex items-center justify-center">
                <i className="fas fa-users"></i>
              </div>
              <h2 className="text-lg font-semibold text-neutral-900">
                {isEditMode ? 'Agents under this manager' : 'Invite Agents'}
              </h2>
            </div>
            <span className="text-sm text-neutral-500">{agents.length} agent(s)</span>
          </div>

          {!isEditMode && (
            <p className="text-sm text-neutral-600 mb-4">
              Add the agents who will report to this manager. Each agent needs an email and password.
            </p>
          )}

          {agents.length === 0 ? (
            <div className="bg-white border rounded-lg p-6 text-center text-neutral-500">
              This manager does not have any agents yet.
            </div>
          ) : (
            <div className="space-y-6">
              {agents.map((agent, index) => {
                const key = getAgentKey(agent, index)
                return (
                  <div key={key} className="bg-white border rounded-lg shadow p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-neutral-900">
                          {agent.name || `Agent ${index + 1}`}
                        </h3>
                        <p className="text-xs text-neutral-500 break-all">
                          {agent.email || 'No email provided'}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          agent.status === 'active'
                            ? 'bg-success-light text-success'
                            : agent.status === 'inactive'
                              ? 'bg-warning-light text-warning'
                              : 'bg-error-light text-error'
                        }`}
                      >
                        {agent.status.charAt(0).toUpperCase() + agent.status.slice(1)}
                      </span>
                    </div>

                    <div className="grid gap-4 md:grid-cols-[180px,1fr] w-full">
                      <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 flex flex-col items-center gap-3">
                        <div className="flex h-20 w-20 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                          {agent.profileImage ? (
                            <img
                              src={agent.profileImage}
                              alt={`${agent.name || 'Agent'} profile preview`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <i className="fas fa-user-circle text-neutral-300 text-3xl"></i>
                          )}
                        </div>

                        <div className="flex flex-col items-center gap-2 w-full">
                          {!agent.profileImage ? (
                            <>
                              <label className="w-full inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                                <i className="fas fa-upload mr-2"></i>
                                Upload
                                <input
                                  type="file"
                                  accept="image/jpeg,image/jpg,image/png,image/webp"
                                  className="hidden"
                                  onChange={event =>
                                    handleAgentProfileImageChange(index, event.target.files?.[0])
                                  }
                                />
                              </label>
                              <p className="text-xs text-neutral-500 text-center">
                                Supports JPG, PNG, JPEG or WEBP up to 250KB.
                              </p>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleAgentProfileImageChange(index, undefined)}
                                className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200"
                              >
                                <i className="fas fa-times mr-2"></i>
                                Remove
                              </button>
                              <p className="text-xs text-neutral-500 text-center">
                                Supports JPG, PNG, JPEG or WEBP up to 250KB.
                              </p>
                            </>
                          )}

                          {agentImageErrors[key] && (
                            <p className="text-xs text-error text-center">{agentImageErrors[key]}</p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-neutral-600 mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            value={agent.name}
                            onChange={event => {
                              const originalValue = event.target.value
                              const sanitized = sanitizeAlphabeticInput(originalValue)
                              handleAgentChange(index, 'name', sanitized, originalValue)
                            }}
                            maxLength={MAX_NAME_LENGTH}
                            className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 text-sm ${
                              agentNameErrors[index]
                                ? 'border-error focus:ring-error'
                                : 'border-neutral-300 focus:ring-primary'
                            }`}
                            required
                          />
                          {agentNameErrors[index] && (
                            <p className="mt-1 text-xs text-error" role="alert">
                              {agentNameErrors[index]}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-neutral-600 mb-1">
                            Email
                          </label>
                          <input
                            type="email"
                            value={agent.email}
                            onChange={event => handleAgentChange(index, 'email', event.target.value)}
                            maxLength={MAX_EMAIL_LENGTH}
                            className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 text-sm ${
                              agentEmailErrors[index]
                                ? 'border-error focus:ring-error'
                                : 'border-neutral-300 focus:ring-primary'
                            }`}
                            required
                          />
                          {agentEmailErrors[index] && (
                            <p className="mt-1 text-xs text-error" role="alert">
                              {agentEmailErrors[index]}
                            </p>
                          )}
                        </div>

                        {!isEditMode && (
                          <div>
                            <label className="block text-xs font-medium text-neutral-600 mb-1">
                              Password
                            </label>
                            <PasswordInput
                              value={agent.password}
                              onChange={event =>
                                handleAgentChange(index, 'password', event.target.value)
                              }
                              minLength={MIN_PASSWORD_LENGTH}
                              maxLength={MAX_PASSWORD_LENGTH}
                              className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 text-sm ${
                                agentPasswordErrors[index]
                                  ? 'border-error focus:ring-error'
                                  : 'border-neutral-300 focus:ring-primary'
                              }`}
                              placeholder="Temporary password"
                              required
                            />
                            {agentPasswordErrors[index] && (
                              <p className="mt-1 text-xs text-error" role="alert">
                                {agentPasswordErrors[index]}
                              </p>
                            )}
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-neutral-600 mb-1">
                            Phone
                          </label>
                          <input
                            type="tel"
                            value={agent.phone || ''}
                            onChange={event => {
                              const sanitized = sanitizePhoneInput(event.target.value)
                              handleAgentChange(index, 'phone', sanitized)
                            }}
                            onBlur={event => {
                              const error = validatePhoneInput(event.target.value)
                              setAgentPhoneErrors(prev => ({ ...prev, [index]: error }))
                            }}
                            maxLength={MAX_PHONE_LENGTH}
                            className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 text-sm ${
                              agentPhoneErrors[index]
                                ? 'border-error focus:ring-error'
                                : 'border-neutral-300 focus:ring-primary'
                            }`}
                            placeholder="Enter phone number (10 digits)"
                          />
                          {agentPhoneErrors[index] && (
                            <p className="mt-1 text-xs text-error" role="alert">
                              {agentPhoneErrors[index]}
                            </p>
                          )}
                          {!agentPhoneErrors[index] && (
                            <p className="mt-1 text-xs text-neutral-500">Enter 10 digits (optional).</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-neutral-600 mb-1">
                            Status
                          </label>
                          <select
                            value={agent.status}
                            onChange={event => handleAgentChange(index, 'status', event.target.value)}
                            className="w-full rounded-md border border-neutral-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                          >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {!isEditMode && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveAgent(index)}
                          className="text-xs font-semibold text-error hover:text-error-dark"
                          disabled={agents.length === 1}
                        >
                          Remove Agent
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {!isEditMode && (
            <div className="mt-6">
              <button
                type="button"
                onClick={handleAddAgent}
                className="inline-flex items-center gap-2 rounded-lg bg-primary text-white px-4 py-2 text-sm font-semibold shadow hover:bg-primary-dark transition-colors duration-200"
              >
                <i className="fas fa-plus"></i>
                Add Another Agent
              </button>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={handleCancel}
            className="px-5 py-2 rounded-lg border border-neutral-300 text-neutral-600 hover:bg-neutral-100 transition-colors duration-200"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting}
            className={`px-6 py-2 rounded-lg font-semibold transition-colors duration-200 ${
              submitting ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed' : 'bg-primary text-white hover:bg-primary-dark'
            }`}
          >
            {submitting ? (
              <span className="flex items-center gap-2">
                <i className="fas fa-spinner fa-spin"></i>
                {isEditMode ? 'Saving…' : 'Creating…'}
              </span>
            ) : (
              submitLabel
            )}
          </button>
        </div>
      </form>
    </div>
  )
}