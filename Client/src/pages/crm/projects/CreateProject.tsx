import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { useUnsavedChangesPrompt } from '../../../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../../../hooks/useNavigationGuard'
import { ProjectService } from '../../../services/projectService'
import { ProjectAgentService } from '../../../services/projectAgentService'
import { RuleManagementService } from '../../../services/ruleManagementService'
import type { CreateProjectData, CreateBlockData } from '../../../types/project'
import type { Agent } from '../../../types/assignment'
import { NumberInput } from '../../../components/NumberInput'
import Swal from 'sweetalert2'
import { usePermissions } from '../../../components/layout/permissions-context'

export default function CreateProject() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasPermission } = usePermissions()
  const { attemptNavigation } = useNavigationGuard('Please save or cancel the project before navigating away.')
  const [formData, setFormData] = useState<CreateProjectData>({
    name: '',
    description: '',
    address: '',
    number_of_plots: 0,
    logo_url: null
  })
  const [errors, setErrors] = useState<Partial<Record<keyof CreateProjectData, string>>>({})
  const [blocks, setBlocks] = useState<CreateBlockData[]>([])
  const [blockForm, setBlockForm] = useState<CreateBlockData>({
    name: '',
    number_of_plots: 0,
    grid_rows: 0,
    grid_cols: 0,
    plot_number_series_start: ''
  })
  const [blockFormErrors, setBlockFormErrors] = useState<Partial<Record<keyof CreateBlockData, string>>>({})
  const [blockSectionError, setBlockSectionError] = useState<string | null>(null)
  const [showBlockForm, setShowBlockForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formSubmitted, setFormSubmitted] = useState(false)
  const [hasFormChanges, setHasFormChanges] = useState(false)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const pendingNavigationRef = useRef<{ to: string; options?: unknown } | null>(null)

  // State for agent assignments
  const [availableAgents, setAvailableAgents] = useState<Agent[]>([])
  const [assignedAgentIds, setAssignedAgentIds] = useState<string[]>([])
  const [loadingAgents, setLoadingAgents] = useState(false)
  const [lockedAgentIds, setLockedAgentIds] = useState<Set<string>>(new Set()) // Agents that were saved with THIS project and are permanently locked
  const [agentSearch, setAgentSearch] = useState('')

  const totalBlockPlots = blocks.reduce((sum, block) => sum + block.number_of_plots, 0)
  const remainingPlots = Math.max(formData.number_of_plots - totalBlockPlots, 0)
  const hasBlocks = blocks.length > 0
  const isBlockAllocationValid = !hasBlocks || totalBlockPlots === formData.number_of_plots

  // Helper function to get back navigation URL with organization parameter preserved
  const getBackNavigationUrl = useCallback(() => {
    // Check if organization param exists in current URL
    const organizationParam = searchParams.get('organization')

    // If we're an administrator and have organization param, preserve it
    if (profile?.role === 'administrator') {
      if (organizationParam) {
        return `/projects?organization=${organizationParam}`
      }
    }

    // For non-administrators, just go back to projects
    return '/projects'
  }, [searchParams, profile])

  // Calculate grid dimensions for projects without blocks (same logic as ProjectDetail)
  const calculateGridDimensions = (numPlots: number): { rows: number; cols: number } => {
    if (numPlots <= 0) return { rows: 0, cols: 0 }
    const rows = Math.ceil(Math.sqrt(numPlots))
    const cols = Math.ceil(numPlots / rows)
    return { rows, cols }
  }

  const targetOrganizationId = useMemo(() => {
    if (profile?.role === 'administrator') {
      return searchParams.get('organization') || null
    }
    return profile?.organization_id || null
  }, [profile, searchParams])

  const showAllAssignableUsers = useMemo(
    () => profile?.role === 'administrator' || profile?.role === 'organization' || hasPermission('access_all_org_agents_booked_by'),
    [profile, hasPermission]
  )

  const loadAgents = useCallback(async () => {
    const orgId = targetOrganizationId
    if (!orgId) return

    try {
      setLoadingAgents(true)
      const agents = showAllAssignableUsers
        ? await RuleManagementService.getAvailableMembers(orgId, true)
        : await RuleManagementService.getAvailableAgents(orgId)
      const assignableList = showAllAssignableUsers
        ? agents.map(a => ({
            ...a,
            parent_id: a.parent_id ?? undefined
          }))
        : agents.filter(a => a.role === 'agent').map(a => ({
            ...a,
            role: 'agent' as const,
            parent_id: a.parent_id ?? undefined
          }))
      setAvailableAgents(assignableList)
    } catch (error) {
      console.error('Error loading agents:', error)
    } finally {
      setLoadingAgents(false)
    }
  }, [targetOrganizationId, showAllAssignableUsers])

  useEffect(() => {
    if (!profileLoading && profile) {
      loadAgents()
    }
  }, [profile, profileLoading, loadAgents])

  // Auto-calculate grid dimensions for blocks when number_of_plots changes
  const handleBlockNumberPlotsChange = (value: number) => {
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }
    // Always auto-calculate optimal grid dimensions when number_of_plots changes
    if (value > 0) {
      const suggested = calculateGridDimensions(value)
      setBlockForm(prev => {
        // Check if current grid is insufficient or much larger than needed
        const currentCapacity = (prev.grid_rows || 0) * (prev.grid_cols || 0)
        const isInsufficient = currentCapacity < value
        const extraPercentage = currentCapacity > 0 && value > 0 ? ((currentCapacity - value) / value) * 100 : 0
        const isMuchLarger = extraPercentage > 50

        // Always update if grid is insufficient, much larger, or not properly set
        if (isInsufficient || isMuchLarger || !prev.grid_rows || !prev.grid_cols || prev.grid_rows === 0 || prev.grid_cols === 0) {
          return {
            ...prev,
            number_of_plots: value,
            grid_rows: suggested.rows,
            grid_cols: suggested.cols
          }
        }
        // If grid is sufficient and reasonable, just update number_of_plots
        return {
          ...prev,
          number_of_plots: value
        }
      })
    } else {
      // Clear grid dimensions if plots is 0
      setBlockForm(prev => ({
        ...prev,
        number_of_plots: value,
        grid_rows: 0,
        grid_cols: 0
      }))
    }
  }

  useEffect(() => {
    if (!profileLoading && profile) {
      const isAllowed = profile.role === 'organization' || 
                        profile.role === 'administrator' || 
                        profile.permissions?.includes('can_add_projects');
      if (!isAllowed) {
        navigate(getBackNavigationUrl())
      }
    }
  }, [profile, profileLoading, navigate, getBackNavigationUrl])

  // Sanitization functions
  const MAX_PROJECT_NAME_LENGTH = 50
  const MAX_DESCRIPTION_LENGTH = 100
  const MAX_BLOCK_NAME_LENGTH = 30
  const MAX_ADDRESS_LENGTH = 200
  const MAX_PLOTS = 3000
  const MAX_UNIT_SERIES_LENGTH = 10

  /**
   * Sanitize project name - must contain at least one alphabet, max 50 characters
   */
  const sanitizeProjectName = (value: string): string => {
    // Allow alphanumeric and common project name characters (spaces, hyphens, etc.)
    const sanitized = value.replace(/[^A-Za-z0-9\s\-_]/g, '')
    return sanitized.slice(0, MAX_PROJECT_NAME_LENGTH)
  }

  /**
   * Sanitize description - max 100 characters
   */
  const sanitizeDescription = (value: string): string => {
    return value.slice(0, MAX_DESCRIPTION_LENGTH)
  }

  /**
   * Sanitize project address - alphanumeric with address characters, max 200 chars
   */
  const sanitizeProjectAddress = (value: string): string => {
    // Allow alphanumeric and common address characters and enforce max length
    return value.replace(/[^A-Za-z0-9\s,./#-]/g, '').slice(0, MAX_ADDRESS_LENGTH)
  }

  /**
   * Sanitize block name - must contain at least one alphabet, max 30 characters
   */
  const sanitizeBlockName = (value: string): string => {
    // Allow alphanumeric and common block name characters
    const sanitized = value.replace(/[^A-Za-z0-9\s\-_]/g, '')
    return sanitized.slice(0, MAX_BLOCK_NAME_LENGTH)
  }

  /**
   * Sanitize unit series - alphanumeric with separators, max length enforced
   */
  const sanitizeUnitSeries = (value: string): string => {
    // Allow alphanumeric characters and common separators (hyphen, underscore, space)
    // Remove only special characters that might cause issues
    return value.replace(/[^a-zA-Z0-9\s\-_]/g, '').slice(0, MAX_UNIT_SERIES_LENGTH)
  }

  /**
   * Validate project name - must contain at least one alphabet
   */
  const validateProjectName = (value: string): string | null => {
    const trimmed = value.trim()
    if (!trimmed) {
      return 'Project name is required'
    }
    if (!/[A-Za-z]/.test(trimmed)) {
      return 'Project name must contain at least one letter'
    }
    if (value.length >= MAX_PROJECT_NAME_LENGTH) {
      return `You have reached the maximum character limit for the project name (${MAX_PROJECT_NAME_LENGTH} characters)`
    }
    return null
  }

  /**
   * Validate description - max 100 characters
   */
  const validateDescription = (value: string): string | null => {
    if (value.length >= MAX_DESCRIPTION_LENGTH) {
      return `You have reached the maximum character limit for the description (${MAX_DESCRIPTION_LENGTH} characters)`
    }
    return null
  }

  /**
   * Validate project address - must contain at least one alphabet
   */
  const validateProjectAddress = (value: string): string | null => {
    const trimmed = value.trim()
    if (!trimmed) {
      return 'Project address is required'
    }
    if (!/[A-Za-z]/.test(trimmed)) {
      return 'Project address must contain at least one letter (alphabetic character). Numbers only are not allowed.'
    }
    if (value.length >= MAX_ADDRESS_LENGTH) {
      return `You have reached the maximum character limit for the address (${MAX_ADDRESS_LENGTH} characters)`
    }
    return null
  }

  /**
   * Validate block name - must contain at least one alphabet
   */
  const validateBlockName = (value: string): string | null => {
    const trimmed = value.trim()
    if (!trimmed) {
      return 'Section name is required'
    }
    if (!/[A-Za-z]/.test(trimmed)) {
      return 'Section name must contain at least one letter'
    }
    if (value.length >= MAX_BLOCK_NAME_LENGTH) {
      return `You have reached the maximum character limit for the section name (${MAX_BLOCK_NAME_LENGTH} characters)`
    }
    return null
  }

  const updateField = (field: keyof CreateProjectData, value: string | number) => {
    let sanitizedValue: string | number = value

    // Apply sanitization based on field type
    if (typeof value === 'string') {
      if (field === 'name') {
        sanitizedValue = sanitizeProjectName(value)

        // Immediate validation for max length
        if (sanitizedValue.length >= MAX_PROJECT_NAME_LENGTH) {
          setErrors(prev => ({ ...prev, name: `You have reached the maximum character limit for the project name (${MAX_PROJECT_NAME_LENGTH} characters)` }))
        } else if (errors?.name) {
          // Clear error if below limit (other validations handle on blur)
          setErrors(prev => {
            const newErrors = { ...prev }
            delete newErrors.name
            return newErrors
          })
        }
      } else if (field === 'description') {
        sanitizedValue = sanitizeDescription(value)

        // Immediate validation for max length
        if (sanitizedValue.length >= MAX_DESCRIPTION_LENGTH) {
          setErrors(prev => ({ ...prev, description: `You have reached the maximum character limit for the description (${MAX_DESCRIPTION_LENGTH} characters)` }))
        } else if (errors?.description) {
          setErrors(prev => {
            const newErrors = { ...prev }
            delete newErrors.description
            return newErrors
          })
        }
      } else if (field === 'address') {
        sanitizedValue = sanitizeProjectAddress(value)

        // Immediate validation for max length
        if (sanitizedValue.length >= MAX_ADDRESS_LENGTH) {
          setErrors(prev => ({ ...prev, address: `You have reached the maximum character limit for the address (${MAX_ADDRESS_LENGTH} characters)` }))
        } else if (errors?.address) {
          setErrors(prev => {
            const newErrors = { ...prev }
            delete newErrors.address
            return newErrors
          })
        }
      }
    }

    setFormData(prev => ({ ...prev, [field]: sanitizedValue }))
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }
    // Note: We no longer universally active-clear errors here to support the specific limit logic above
    // But for fields NOT handled above or for general safety, we might want to be careful.
    // The previous logic was:
    // if (errors[field]) { setErrors(prev => ({ ...prev, [field]: undefined })) }
    // We replaced this with specific handling per field above for the string fields which have limits.
    // Number input handles its own errros in its onChange handler in the JSX.

    // For safety, if it's NOT one of the fields we just handled with specific logic, currently only 'number_of_plots' remains which is handled in JSX.
    // So we are safe. 

    if (formSubmitted) {
      setFormSubmitted(false)
    }
  }

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 2 * 1024 * 1024) { // 2MB limit
        void Swal.fire('Error', 'Logo size must be less than 2MB', 'error')
        return
      }
      setLogoFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setLogoPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
      if (!hasFormChanges) setHasFormChanges(true)
    }
  }

  const handleRemoveLogo = () => {
    setLogoFile(null)
    setLogoPreview(null)
    if (!hasFormChanges) setHasFormChanges(true)
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof CreateProjectData, string>> = {}

    // Validate project name
    const nameError = validateProjectName(formData.name)
    if (nameError) {
      newErrors.name = nameError
    }

    // Validate description
    if (formData.description) {
      const descError = validateDescription(formData.description)
      if (descError) {
        newErrors.description = descError
      }
    }

    // Validate project address
    const addressError = validateProjectAddress(formData.address)
    if (addressError) {
      newErrors.address = addressError
    }

    if (!formData.number_of_plots || formData.number_of_plots < 1) {
      newErrors.number_of_plots = 'Number of units must be at least 1'
    } else if (formData.number_of_plots > MAX_PLOTS) {
      newErrors.number_of_plots = `Number of units cannot exceed ${MAX_PLOTS}`
    }

    if (hasBlocks) {
      if (totalBlockPlots === 0) {
        setBlockSectionError('Total units in sections cannot be zero')
      } else if (totalBlockPlots !== formData.number_of_plots) {
        setBlockSectionError('Sum of units across sections must equal the total number of units for the project')
      } else {
        setBlockSectionError(null)
      }
    } else {
      setBlockSectionError(null)
    }

    setErrors(newErrors)
    const hasFormErrors = Object.keys(newErrors).length > 0
    const hasBlockAllocationError = hasBlocks && totalBlockPlots !== formData.number_of_plots
    return !hasFormErrors && !hasBlockAllocationError
  }

  useEffect(() => {
    const detail = hasFormChanges
      ? { disabled: true, message: 'Please save or cancel the project before navigating away.' }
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
  }, [hasFormChanges])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    if (!profile) {
      void Swal.fire({
        title: 'Error',
        text: 'User profile not found',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    setSubmitting(true)

    try {
      const project = await ProjectService.createProject(
        {
          name: formData.name.trim(),
          description: formData.description?.trim() || undefined,
          address: formData.address.trim(),
          number_of_plots: formData.number_of_plots,
          blocks: hasBlocks ? blocks : undefined
        },
        profile,
        logoFile || undefined
      )

      // Save agent assignments
      if (assignedAgentIds.length > 0) {
        try {
          const agentNames = availableAgents
            .filter(a => assignedAgentIds.includes(a.id))
            .map(a => a.name);

          await ProjectAgentService.assignAgentsToProject(
            project.id, 
            assignedAgentIds, 
            profile,
            project.name,
            agentNames
          )

          // Lock all saved agents after successful save
          setLockedAgentIds(new Set(assignedAgentIds))
        } catch (error) {
          console.error('Error saving agent assignments:', error)
          // Don't throw - project was created successfully, agent assignment can be retried
          void Swal.fire({
            title: 'Warning',
            html: 'Project created successfully, but there was an issue saving agent assignments. You can assign agents later from the project edit page.',
            icon: 'warning',
            confirmButtonText: 'OK'
          })
        }
      }

      setFormSubmitted(true)
      setHasFormChanges(false)

      void Swal.fire({
        title: 'Success',
        text: 'Project created successfully',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Handle pending navigation if any
      if (pendingNavigationRef.current) {
        const { to } = pendingNavigationRef.current
        pendingNavigationRef.current = null
        navigate(to)
      } else {
        const organizationId = searchParams.get('organization')
        if (profile?.role === 'administrator' && organizationId) {
          navigate(`/projects/${project.id}?organization=${organizationId}`)
        } else {
          navigate(`/projects/${project.id}`)
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to create project'
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setSubmitting(false)
    }
  }

  const resetBlockForm = () => {
    setBlockForm({
      name: '',
      number_of_plots: 0,
      grid_rows: 0,
      grid_cols: 0,
      plot_number_series_start: ''
    })
    setBlockFormErrors({})
  }

  const blockFormHasChanges =
    blockForm.name.trim() !== '' ||
    blockForm.number_of_plots > 0 ||
    blockForm.grid_rows > 0 ||
    blockForm.grid_cols > 0 ||
    !!blockForm.plot_number_series_start?.trim()

  // Check if form has unsaved changes
  const hasUnsavedChanges = () => {
    return (
      formData.name.trim() !== '' ||
      formData.description?.trim() !== '' ||
      formData.address.trim() !== '' ||
      formData.number_of_plots > 0 ||
      hasBlocks ||
      blockFormHasChanges ||
      assignedAgentIds.length > 0
    )
  }

  // Track if form is active (has changes and not submitted)
  const isBlockingActive = (hasFormChanges || hasUnsavedChanges()) && !formSubmitted

  useUnsavedChangesPrompt({
    active: isBlockingActive,
    message: 'You have unsaved changes. Do you want to save or discard them before leaving?',
    confirmText: 'Save Project',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      pendingNavigationRef.current = { to: typeof to === 'string' ? to : '/projects', options }
      const formElement = document.getElementById('project-form') as HTMLFormElement | null
      if (formElement) {
        formElement.requestSubmit()
      }
      return false
    },
    onDeny: async (to, options) => {
      setFormData({
        name: '',
        description: '',
        address: '',
        number_of_plots: 0
      })
      setBlocks([])
      resetBlockForm()
      setErrors({})
      setBlockSectionError(null)
      setFormSubmitted(false)
      setHasFormChanges(false)
      pendingNavigationRef.current = null
      const targetUrl = typeof to === 'string' ? to : getBackNavigationUrl()
      navigate(targetUrl, options)
      return false
    }
  })

  const handleBlockFieldChange = (field: keyof CreateBlockData, value: string | number) => {
    let sanitizedValue: string | number = value

    // Apply sanitization for block name
    if (field === 'name' && typeof value === 'string') {
      sanitizedValue = sanitizeBlockName(value)

      // Immediate validation for max length
      if (sanitizedValue.length >= MAX_BLOCK_NAME_LENGTH) {
        setBlockFormErrors(prev => ({ ...prev, name: `You have reached the maximum character limit for the section name (${MAX_BLOCK_NAME_LENGTH} characters)` }))
      } else if (blockFormErrors?.name) {
        setBlockFormErrors(prev => {
          const newErrors = { ...prev }
          delete newErrors.name
          return newErrors
        })
      }

    } else if (field === 'plot_number_series_start' && typeof value === 'string') {
      sanitizedValue = sanitizeUnitSeries(value)
      // Immediate validation for max length
      if (sanitizedValue.length >= MAX_UNIT_SERIES_LENGTH) {
        setBlockFormErrors(prev => ({ ...prev, plot_number_series_start: `You have reached the maximum character limit for the unit series (${MAX_UNIT_SERIES_LENGTH} characters)` }))
      } else if (blockFormErrors?.plot_number_series_start) {
        setBlockFormErrors(prev => {
          const newErrors = { ...prev }
          delete newErrors.plot_number_series_start
          return newErrors
        })
      }
    } else {
      // For other fields (numbers), clear errors on change if they exist
      if (blockFormErrors?.[field]) {
        setBlockFormErrors(prev => ({ ...prev, [field]: undefined }))
      }
    }

    setBlockForm(prev => ({ ...prev, [field]: sanitizedValue }))
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }

    if (blockSectionError) {
      setBlockSectionError(null)
    }
  }

  const validateBlockForm = () => {
    const newErrors: Partial<Record<keyof CreateBlockData, string>> = {}

    // Validate block name
    const blockNameError = validateBlockName(blockForm.name)
    if (blockNameError) {
      newErrors.name = blockNameError
    }

    if (!blockForm.number_of_plots || blockForm.number_of_plots < 1) {
      newErrors.number_of_plots = 'Number of units must be at least 1'
    } else if (blockForm.number_of_plots > MAX_PLOTS) {
      newErrors.number_of_plots = `Number of units cannot exceed ${MAX_PLOTS}`
    }

    if (!blockForm.grid_rows || blockForm.grid_rows < 1) {
      newErrors.grid_rows = 'Grid rows must be at least 1'
    }

    if (!blockForm.grid_cols || blockForm.grid_cols < 1) {
      newErrors.grid_cols = 'Grid columns must be at least 1'
    }

    if (blockForm.grid_rows && blockForm.grid_cols && blockForm.number_of_plots) {
      const capacity = blockForm.grid_rows * blockForm.grid_cols
      if (capacity < blockForm.number_of_plots) {
        newErrors.number_of_plots = `Grid capacity (${capacity}) must be at least equal to the number of units`
      } else {
        // Warn if grid is much larger than needed (more than 50% extra space)
        const extraSpace = capacity - blockForm.number_of_plots
        const extraPercentage = (extraSpace / blockForm.number_of_plots) * 100
        if (extraPercentage > 50) {
          const suggested = calculateGridDimensions(blockForm.number_of_plots)
          newErrors.grid_rows = `Grid is ${Math.round(extraPercentage)}% larger than needed. Suggested: ${suggested.rows}×${suggested.cols}`
        }
      }
    }

    if (blockForm.plot_number_series_start && blockForm.plot_number_series_start.length >= MAX_UNIT_SERIES_LENGTH) {
      newErrors.plot_number_series_start = `You have reached the maximum character limit for the unit series (${MAX_UNIT_SERIES_LENGTH} characters)`
    }

    if (blocks.some(block => block.name.toLowerCase() === blockForm.name.trim().toLowerCase())) {
      newErrors.name = 'Section name must be unique within the project'
    }

    if (formData.number_of_plots <= 0) {
      setBlockSectionError('Enter the total number of units before adding sections')
    } else {
      const prospectiveTotal = totalBlockPlots + (blockForm.number_of_plots || 0)
      if (prospectiveTotal > formData.number_of_plots) {
        setBlockSectionError(
          `Adding this section would exceed the total units (${prospectiveTotal}/${formData.number_of_plots}). Adjust the section size or total units.`
        )
        newErrors.number_of_plots = 'Exceeds project total units'
      }
    }

    setBlockFormErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleAddBlock = () => {
    if (!validateBlockForm()) {
      return
    }
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }

    const newBlock: CreateBlockData = {
      name: blockForm.name.trim(),
      number_of_plots: blockForm.number_of_plots,
      grid_rows: blockForm.grid_rows,
      grid_cols: blockForm.grid_cols,
      plot_number_series_start: blockForm.plot_number_series_start?.trim() || undefined
    }

    const updatedBlocks = [...blocks, newBlock]
    setBlocks(updatedBlocks)
    resetBlockForm()
    setBlockSectionError(null)
    setShowBlockForm(true)
  }

  const handleAddBlockAndClose = () => {
    if (!validateBlockForm()) {
      return
    }
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }

    const newBlock: CreateBlockData = {
      name: blockForm.name.trim(),
      number_of_plots: blockForm.number_of_plots,
      grid_rows: blockForm.grid_rows,
      grid_cols: blockForm.grid_cols,
      plot_number_series_start: blockForm.plot_number_series_start?.trim() || undefined
    }

    const updatedBlocks = [...blocks, newBlock]
    setBlocks(updatedBlocks)
    resetBlockForm()
    setBlockSectionError(null)
    setShowBlockForm(false)
  }

  const handleRemoveBlock = (index: number) => {
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }
    const updatedBlocks = blocks.filter((_, idx) => idx !== index)
    setBlocks(updatedBlocks)

    if (updatedBlocks.length === 0) {
      setBlockSectionError(null)
      return
    }

    const updatedTotal = updatedBlocks.reduce((sum, block) => sum + block.number_of_plots, 0)
    if (updatedTotal !== formData.number_of_plots) {
      setBlockSectionError('Sum of units across sections no longer matches the project total. Please adjust the sections.')
    } else {
      setBlockSectionError(null)
    }
  }

  const handleToggleBlockForm = () => {
    setShowBlockForm(prev => !prev)
  }

  const handleBack = () => {
    void attemptNavigation('/projects')
  }

  if (profileLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="mb-8">
            <div className="h-24 bg-neutral-200 rounded-lg"></div>
          </div>
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-96"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-neutral-50">
      <div className="mx-auto w-full max-w-7xl">
        
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center">
              <button
                type="button"
                onClick={handleBack}
                className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                title="Back to Projects"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-warehouse text-white text-xl"></i>
              </div>
              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Create Project</h1>
                <p className="text-neutral-600 text-lg">Add a new real estate project to your inventory</p>
              </div>
            </div>
          </div>
        </div>

        <div>
          <form
            id="project-form"
            onSubmit={handleSubmit}
            className="bg-background-secondary rounded-2xl shadow-lg border border-neutral-200"
            aria-labelledby="form-title"
            noValidate
          >
            <div className="px-8 py-5 border-b border-neutral-200 bg-neutral-50">
              <h2 id="form-title" className="text-lg font-bold text-neutral-900 flex items-center">
                <i className="fas fa-warehouse text-primary mr-3"></i>
                Project Information
              </h2>
              <p className="text-sm text-neutral-600 mt-1 ml-8">Basic details about the project</p>
            </div>

            <div className="px-8 py-6">
              <div className="space-y-6">
                
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-3">
                    Project Logo
                  </label>
                  <div className="flex items-center gap-6">
                    <div className="relative group">
                      <div className={`w-24 h-24 rounded-2xl border-2 border-dashed flex items-center justify-center overflow-hidden transition-all duration-200 ${logoPreview ? 'border-primary/50 bg-primary/5' : 'border-neutral-300 bg-neutral-50 hover:border-primary/50'}`}>
                        {logoPreview ? (
                          <img src={logoPreview} alt="Project Logo" className="w-full h-full object-contain" />
                        ) : (
                          <i className="fas fa-image text-3xl text-neutral-400 group-hover:text-primary/50"></i>
                        )}
                      </div>
                      {logoPreview && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="absolute -top-2 -right-2 w-7 h-7 bg-error text-white rounded-full flex items-center justify-center shadow-lg hover:bg-error-dark transition-colors cursor-pointer"
                          title="Remove Logo"
                        >
                          <i className="fas fa-times text-xs"></i>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      <label 
                        className="inline-flex items-center px-4 py-2 bg-white border border-neutral-300 rounded-lg text-sm font-semibold text-neutral-700 hover:bg-neutral-50 hover:border-primary transition-all cursor-pointer shadow-sm"
                      >
                        <i className="fas fa-upload mr-2 text-primary"></i>
                        {logoPreview ? 'Change Logo' : 'Upload Logo'}
                        <input
                          type="file"
                          className="hidden"
                          accept="image/*"
                          onChange={handleLogoChange}
                        />
                      </label>
                    </div>
                  </div>
                </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-neutral-700 mb-1">
                    Project Name<span className="text-error"> *</span>
                  </label>
                  <input
                    id="name"
                    type="text"
                    value={formData.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    onBlur={(e) => {
                      const error = validateProjectName(e.target.value)
                      if (error) {
                        setErrors(prev => ({ ...prev, name: error }))
                      } else {
                        setErrors(prev => {
                          const newErrors = { ...prev }
                          delete newErrors.name
                          return newErrors
                        })
                      }
                    }}
                    maxLength={MAX_PROJECT_NAME_LENGTH}
                    placeholder="e.g., Green Valley Residency"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors?.name ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors?.name}
                    aria-describedby={errors?.name ? 'name-error' : undefined}
                    required
                  />
                  {errors?.name && (
                    <p id="name-error" className="text-xs text-error mt-1" role="alert">
                      {errors.name}
                    </p>
                  )}
                  {!errors?.name && (
                    <p className="text-xs text-neutral-500 mt-1">
                      Must contain at least one letter. Max {MAX_PROJECT_NAME_LENGTH} characters.
                    </p>
                  )}
                </div>

                
                <div>
                  <label htmlFor="description" className="block text-sm font-medium text-neutral-700 mb-1">
                    Description
                  </label>
                  <textarea
                    id="description"
                    value={formData.description || ''}
                    onChange={(e) => updateField('description', e.target.value)}
                    onBlur={(e) => {
                      const error = validateDescription(e.target.value)
                      if (error) {
                        setErrors(prev => ({ ...prev, description: error }))
                      } else {
                        setErrors(prev => {
                          const newErrors = { ...prev }
                          delete newErrors.description
                          return newErrors
                        })
                      }
                    }}
                    maxLength={MAX_DESCRIPTION_LENGTH}
                    placeholder="Enter project description (optional)"
                    rows={4}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none ${errors?.description ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors?.description}
                    aria-describedby={errors?.description ? 'description-error' : undefined}
                  />
                  {errors?.description && (
                    <p id="description-error" className="text-xs text-error mt-1" role="alert">
                      {errors?.description}
                    </p>
                  )}
                  {!errors?.description && formData.description && (
                    <p className="text-xs text-neutral-500 mt-1">
                      {formData.description.length}/{MAX_DESCRIPTION_LENGTH} characters
                    </p>
                  )}
                </div>

                
                <div>
                  <label htmlFor="address" className="block text-sm font-medium text-neutral-700 mb-1">
                    Project Address<span className="text-error"> *</span>
                  </label>
                  <textarea
                    id="address"
                    value={formData.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    onBlur={(e) => {
                      const error = validateProjectAddress(e.target.value)
                      if (error) {
                        setErrors(prev => ({ ...prev, address: error }))
                      } else {
                        setErrors(prev => {
                          const newErrors = { ...prev }
                          delete newErrors.address
                          return newErrors
                        })
                      }
                    }}
                    maxLength={MAX_ADDRESS_LENGTH}
                    placeholder="e.g., 123 Main Street, City, State, ZIP"
                    rows={3}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none ${errors?.address ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors?.address}
                    aria-describedby={errors?.address ? 'address-error' : undefined}
                    required
                  />
                  {errors?.address && (
                    <p id="address-error" className="text-xs text-error mt-1" role="alert">
                      {errors?.address}
                    </p>
                  )}
                  {!errors?.address && formData.address.length < MAX_ADDRESS_LENGTH && (
                    <p className="text-xs text-neutral-500 mt-1">
                      Enter a proper address with street name, city, state, and ZIP code
                    </p>
                  )}
                </div>

                
                <div>
                  <label htmlFor="number_of_plots" className="block text-sm font-medium text-neutral-700 mb-1">
                    Number of Units<span className="text-error"> *</span>
                  </label>
                  <NumberInput
                    id="number_of_plots"
                    value={formData.number_of_plots || ''}
                    onFocus={(e) => {
                      // Auto-select all text when input is focused for better UX
                      e.target.select()
                    }}
                    onChange={(e) => {
                      const inputValue = e.target.value
                      // Allow empty string, 0, or valid positive numbers
                      if (inputValue === '') {
                        updateField('number_of_plots', 0)
                      } else {
                        // Limit to 4 characters first (since 9999 is max)
                        if (inputValue.length > 4) {
                          return
                        }
                        const numValue = parseInt(inputValue, 10)
                        // Allow 0 and positive numbers, but strictly enforce MAX_PLOTS
                        if (!isNaN(numValue) && numValue >= 0) {
                          if (numValue <= MAX_PLOTS) {
                            updateField('number_of_plots', numValue)
                            // Show error if limit reached
                            if (numValue === MAX_PLOTS) {
                              setErrors(prev => ({ ...prev, number_of_plots: `You have reached the maximum limit (${MAX_PLOTS})` }))
                            } else {
                              // Clear error if below limit
                              setErrors(prev => {
                                const newErrors = { ...prev }
                                delete newErrors.number_of_plots
                                return newErrors
                              })
                            }
                          }
                        }
                      }
                    }}
                    onBlur={(e) => {
                      const val = parseInt(e.target.value, 10)
                      if (!isNaN(val) && val < 1) {
                        setErrors(prev => ({ ...prev, number_of_plots: 'Number of units must be at least 1' }))
                      } else if (!isNaN(val) && val === MAX_PLOTS) {
                        setErrors(prev => ({ ...prev, number_of_plots: `You have reached the maximum limit (${MAX_PLOTS})` }))
                      } else {
                        setErrors(prev => {
                          const newErrors = { ...prev }
                          delete newErrors.number_of_plots
                          return newErrors
                        })
                      }
                    }}
                    min={0}
                    placeholder="e.g., 20"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors?.number_of_plots ? 'border-error focus:ring-error/20' : ''}`}
                    aria-invalid={!!errors?.number_of_plots}
                    aria-describedby={errors?.number_of_plots ? 'number_of_plots-error' : undefined}
                    required
                  />
                  {errors?.number_of_plots && (
                    <p id="number_of_plots-error" className="text-xs text-error mt-1" role="alert">
                      {errors.number_of_plots}
                    </p>
                  )}
                  {formData.number_of_plots > 0 && !hasBlocks && (() => {
                    const gridDims = calculateGridDimensions(formData.number_of_plots)
                    return (
                      <p className="text-xs text-neutral-500 mt-1">
                        This will create a {gridDims.rows}×{gridDims.cols} grid layout with exactly {formData.number_of_plots} units
                      </p>
                    )
                  })()}
                </div>

                
                <div className="border border-dashed border-neutral-200 rounded-xl p-6 bg-white">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-neutral-900 flex items-center">
                        <i className="fas fa-th-large text-primary mr-3"></i>
                        Sections & Blocks
                      </h3>
                      <p className="text-sm text-neutral-600 mt-1">
                        Divide units into manageable sections (blocks/towers/wings). Ensure the total units across all sections equals the project total.
                      </p>
                      <p className={`text-sm mt-2 ${isBlockAllocationValid ? 'text-success' : 'text-error'}`}>
                        Total Allocated: {totalBlockPlots} / {formData.number_of_plots || 0} units
                      </p>
                      {formData.number_of_plots > 0 && remainingPlots > 0 && hasBlocks && (
                        <p className="text-xs text-warning mt-1">
                          {remainingPlots} units still need to be allocated.
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleBlockForm}
                      className="self-start px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer disabled:opacity-50"
                      disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                    >
                      <i className="fas fa-plus mr-2"></i>
                      {showBlockForm ? 'Hide Section Form' : 'Add Section'}
                    </button>
                  </div>

                  {blockSectionError && (
                    <div className="mt-4 bg-error-light border border-error-light rounded-lg p-3 text-sm text-error">
                      {blockSectionError}
                    </div>
                  )}

                  {showBlockForm && (
                    <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">
                          Section Name (Block/Tower)<span className="text-error"> *</span>
                        </label>
                        <input
                          type="text"
                          value={blockForm.name}
                          onChange={(e) => handleBlockFieldChange('name', e.target.value)}
                          onBlur={(e) => {
                            const error = validateBlockName(e.target.value)
                            if (error) {
                              setBlockFormErrors(prev => ({ ...prev, name: error }))
                            } else {
                              setBlockFormErrors(prev => {
                                const newErrors = { ...prev }
                                delete newErrors.name
                                return newErrors
                              })
                            }
                          }}
                          maxLength={MAX_BLOCK_NAME_LENGTH}
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors?.name ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., Tower A"
                          disabled={!formData.number_of_plots}
                          aria-invalid={!!blockFormErrors?.name}
                          aria-describedby={blockFormErrors?.name ? 'block-name-error' : undefined}
                        />
                        {blockFormErrors?.name && (
                          <p id="block-name-error" className="text-xs text-error mt-1" role="alert">
                            {blockFormErrors?.name}
                          </p>
                        )}
                        {!blockFormErrors?.name && (
                          <p className="text-xs text-neutral-500 mt-1">
                            Must contain at least one letter. Max {MAX_BLOCK_NAME_LENGTH} characters.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">
                          Number of Units<span className="text-error"> *</span>
                        </label>
                        <NumberInput
                          value={blockForm.number_of_plots || ''}
                          min={0}
                          onChange={(e) => {
                            let inputValue = e.target.value
                            // Limit to 4 characters first
                            if (inputValue.length > 4) {
                              inputValue = inputValue.slice(0, 4)
                            }
                            const val = Number(inputValue)
                            if (!isNaN(val) && val >= 0) {
                              if (val <= MAX_PLOTS) {
                                handleBlockNumberPlotsChange(val)
                                // Show error if limit reached
                                if (val === MAX_PLOTS) {
                                  setBlockFormErrors(prev => ({ ...prev, number_of_plots: `You have reached the maximum limit (${MAX_PLOTS})` }))
                                } else {
                                  // Clear error if below limit
                                  setBlockFormErrors(prev => {
                                    const newErrors = { ...prev }
                                    delete newErrors.number_of_plots
                                    return newErrors
                                  })
                                }
                              }
                            }
                          }}
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors?.number_of_plots ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., 10"
                          disabled={!formData.number_of_plots}
                          onBlur={(e) => {
                            const val = parseInt(e.target.value, 10)
                            if (!isNaN(val) && val < 1) {
                              setBlockFormErrors(prev => ({ ...prev, number_of_plots: 'Number of units must be at least 1' }))
                            } else if (!isNaN(val) && val === MAX_PLOTS) {
                              setBlockFormErrors(prev => ({ ...prev, number_of_plots: `You have reached the maximum limit (${MAX_PLOTS})` }))
                            } else {
                              setBlockFormErrors(prev => {
                                const newErrors = { ...prev }
                                delete newErrors.number_of_plots
                                return newErrors
                              })
                            }
                          }}
                        />
                        {blockFormErrors?.number_of_plots && <p className="text-xs text-error mt-1">{blockFormErrors?.number_of_plots}</p>}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-sm font-medium text-neutral-700">
                            Grid Rows<span className="text-error"> *</span>
                          </label>
                          {blockForm.number_of_plots > 0 && (() => {
                            const suggested = calculateGridDimensions(blockForm.number_of_plots)
                            const currentCapacity = (blockForm.grid_rows || 0) * (blockForm.grid_cols || 0)
                            const isOptimal = blockForm.grid_rows === suggested.rows && blockForm.grid_cols === suggested.cols
                            if (!isOptimal && currentCapacity >= blockForm.number_of_plots) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBlockForm(prev => ({
                                      ...prev,
                                      grid_rows: suggested.rows,
                                      grid_cols: suggested.cols
                                    }))
                                    if (blockFormErrors?.grid_rows) {
                                      setBlockFormErrors(prev => ({ ...prev, grid_rows: undefined }))
                                    }
                                  }}
                                  className="text-xs text-primary hover:text-primary-dark font-medium"
                                  title={`Use optimal grid: ${suggested.rows}×${suggested.cols}`}
                                >
                                  Use {suggested.rows}×{suggested.cols}
                                </button>
                              )
                            }
                            return null
                          })()}
                        </div>
                        <NumberInput
                          value={blockForm.grid_rows || ''}
                          min={0}
                          onChange={(e) => handleBlockFieldChange('grid_rows', Number(e.target.value))}
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors?.grid_rows ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., 4"
                          disabled={!formData.number_of_plots}
                        />
                        {blockFormErrors?.grid_rows && <p className="text-xs text-error mt-1">{blockFormErrors?.grid_rows}</p>}
                        {blockForm.number_of_plots > 0 && blockForm.grid_rows && blockForm.grid_cols && (() => {
                          const capacity = blockForm.grid_rows * blockForm.grid_cols
                          const suggested = calculateGridDimensions(blockForm.number_of_plots)
                          if (capacity >= blockForm.number_of_plots && (blockForm.grid_rows !== suggested.rows || blockForm.grid_cols !== suggested.cols)) {
                            return (
                              <p className="text-xs text-neutral-500 mt-1">
                                Grid: {capacity} cells ({blockForm.number_of_plots} units) • Suggested: {suggested.rows}×{suggested.cols}
                              </p>
                            )
                          }
                          return null
                        })()}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-1">
                          Grid Columns<span className="text-error"> *</span>
                        </label>
                        <NumberInput
                          value={blockForm.grid_cols || ''}
                          min={0}
                          onChange={(e) => handleBlockFieldChange('grid_cols', Number(e.target.value))}
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors?.grid_cols ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., 5"
                          disabled={!formData.number_of_plots}
                        />
                        {blockFormErrors?.grid_cols && <p className="text-xs text-error mt-1">{blockFormErrors?.grid_cols}</p>}
                      </div>

                      <div className="md:col-span-2 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={handleAddBlockAndClose}
                          className="px-5 py-2 bg-success text-white rounded-lg hover:bg-success-dark focus:outline-none focus:ring-2 focus:ring-success focus:ring-offset-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                        >
                          <i className="fas fa-save mr-2"></i>
                          Save & Close
                        </button>
                        <button
                          type="button"
                          onClick={handleAddBlock}
                          className="px-5 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                        >
                          <i className="fas fa-plus mr-2"></i>
                          Save & Add Another
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetBlockForm()
                            setShowBlockForm(false)
                          }}
                          className="px-5 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 transition-colors duration-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {blocks.length > 0 && (
                    <div className="mt-6 space-y-4">
                      {blocks.map((block, index) => (
                        <div key={`${block.name}-${index}`} className="border border-neutral-200 rounded-lg p-4 bg-neutral-50">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <h4 className="text-base font-semibold text-neutral-900">{block.name}</h4>
                              <p className="text-sm text-neutral-600">
                                {block.number_of_plots} units • Grid {block.grid_rows}×{block.grid_cols}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveBlock(index)}
                              className="text-error hover:text-error-dark text-sm font-medium cursor-pointer"
                            >
                              <i className="fas fa-trash mr-2"></i>
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            
            <div className="mt-8 pt-6 border-t border-neutral-200">
                <div className="mb-4">
                  <h3 className="text-lg font-semibold text-neutral-900 flex items-center mb-1">
                    <i className="fas fa-users text-primary mr-3"></i>
                    Assigned Members
                  </h3>
                  <p className="text-sm text-neutral-600 ml-8">
                    Select team members who can view and select this project in deal stages. Members can also be assigned via assignment rules.
                  </p>
                </div>

                {loadingAgents ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-200 border-t-primary"></div>
                    <span className="ml-3 text-sm text-neutral-600">Loading members...</span>
                  </div>
                ) : (
                  <>
                    
                    {assignedAgentIds.length > 0 && (
                      <div className="mb-4 flex flex-wrap gap-2">
                        {availableAgents
                          .filter(agent => assignedAgentIds.includes(agent.id))
                          .map(agent => (
                            <div 
                              key={`chip-${agent.id}`}
                              className="inline-flex items-center bg-primary/10 text-primary border border-primary/20 rounded-full px-3 py-1 text-sm font-medium"
                            >
                              <i className="fas fa-user-check mr-2 text-xs"></i>
                              {agent.name}
                              {!lockedAgentIds.has(agent.id) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignedAgentIds(prev => prev.filter(id => id !== agent.id))
                                    setHasFormChanges(true)
                                  }}
                                  className="ml-2 hover:text-primary-dark cursor-pointer transition-colors"
                                  title="Remove selection"
                                >
                                  <i className="fas fa-times text-xs"></i>
                                </button>
                              ) : (
                                <i className="fas fa-lock ml-2 text-[10px] opacity-60" title="Permanently locked"></i>
                              )}
                            </div>
                          ))}
                      </div>
                    )}

                    
                    <div className="relative mb-3">
                      <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs"></i>
                      <input
                        type="text"
                        value={agentSearch}
                        onChange={(e) => setAgentSearch(e.target.value)}
                        placeholder="Search members by name or email..."
                        className="w-full pl-8 pr-4 py-2 text-sm rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                      />
                      {agentSearch && (
                        <button
                          type="button"
                          onClick={() => setAgentSearch('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                        >
                          <i className="fas fa-times text-xs"></i>
                        </button>
                      )}
                    </div>
                    <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-4 max-h-64 overflow-y-auto">
                      {availableAgents.filter(agent =>
                        agent.name.toLowerCase().includes(agentSearch.toLowerCase()) ||
                        agent.email.toLowerCase().includes(agentSearch.toLowerCase())
                      ).length === 0 ? (
                        <p className="text-center text-neutral-500 py-4 text-sm">
                          {agentSearch ? `No members found for "${agentSearch}"` : 'No members available in your organization'}
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {availableAgents
                            .filter(agent =>
                              agent.name.toLowerCase().includes(agentSearch.toLowerCase()) ||
                              agent.email.toLowerCase().includes(agentSearch.toLowerCase())
                            )
                            .map((agent) => (

                          <label
                            key={agent.id}
                            className="flex items-center space-x-3 p-3 hover:bg-white rounded-lg cursor-pointer transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={assignedAgentIds.includes(agent.id)}
                              disabled={lockedAgentIds.has(agent.id) && assignedAgentIds.includes(agent.id)}
                              onChange={async (e) => {
                                if (e.target.checked) {
                                  setAssignedAgentIds(prev => [...prev, agent.id])
                                  setHasFormChanges(true)
                                } else {
                                  // Prevent deselection if agent is locked (was saved with this project)
                                  if (lockedAgentIds.has(agent.id)) {
                                    await Swal.fire({
                                      title: 'Cannot Remove Agent',
                                      text: 'This agent was saved with this project and cannot be removed. Agents are permanently locked after saving.',
                                      icon: 'warning',
                                      confirmButtonText: 'OK'
                                    })
                                    return
                                  }

                                  // Allow free deselection before saving (no protection check here)
                                  setAssignedAgentIds(prev => prev.filter(id => id !== agent.id))
                                  setHasFormChanges(true)
                                }
                              }}
                              className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-neutral-900 truncate">
                                <i className="fas fa-user mr-2 text-info"></i>
                                {agent.name}
                                {lockedAgentIds.has(agent.id) && (
                                  <span className="ml-2 text-xs text-primary" title="This agent was saved with this project and is permanently locked">
                                    <i className="fas fa-lock"></i>
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-neutral-500 truncate">{agent.email}</div>
                            </div>
                          </label>
                          ))
                          }
                        </div>
                      )}
                    </div>
                  </>
                )}

                {assignedAgentIds.length > 0 && (
                  <div className="mt-4 bg-primary-50 p-4 rounded-lg border border-primary-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-medium text-primary-900">Assignment Summary</h4>
                        <div className="mt-1 text-xs text-primary-700">
                           <p className="font-medium">{assignedAgentIds.length} member{assignedAgentIds.length !== 1 ? 's' : ''} will be assigned to this project</p>
                           <p className="mt-1">These members will be able to see and select this project in deal stages.</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-primary-900">
                          {assignedAgentIds.length}
                        </div>
                        <div className="text-xs text-primary-600">Members</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              
              <div className="mt-8 flex items-center justify-end gap-4 pt-6 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={handleBack}
                  className="px-6 py-2.5 text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 transition-colors duration-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Creating...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save mr-2"></i>
                      Create Project
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
