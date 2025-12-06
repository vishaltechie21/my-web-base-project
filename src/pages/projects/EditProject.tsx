import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { ProjectService } from '../../services/projectService'
import type { UpdateProjectData, ProjectWithPlots, Block, UpdateBlockData } from '../../types/project'
import { NumberInput } from '../../components/NumberInput'
import Swal from 'sweetalert2'

export default function EditProject() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const { data: profile, loading: profileLoading } = useProfile()
  const { attemptNavigation } = useNavigationGuard('Please save or cancel the project before navigating away.')
  const [project, setProject] = useState<ProjectWithPlots | null>(null)
  const [formData, setFormData] = useState<UpdateProjectData>({
    name: '',
    description: '',
    address: '',
    number_of_plots: 0
  })
  const [blocks, setBlocks] = useState<Block[]>([])
  const [blockEdits, setBlockEdits] = useState<Record<string, {
    name?: string
    number_of_plots?: number
    grid_rows?: number
    grid_cols?: number
  }>>({})
  const [blockErrors, setBlockErrors] = useState<Record<string, string>>({})
  const [blockSectionError, setBlockSectionError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Partial<Record<keyof UpdateProjectData, string>>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [formSubmitted, setFormSubmitted] = useState(false)
  const [hasFormChanges, setHasFormChanges] = useState(false)
  const [guardFormOpen, setGuardFormOpen] = useState(false)
  const pendingNavigationRef = useRef<{ to: string; options?: any } | null>(null)

  // Calculate grid dimensions for projects without blocks (same logic as ProjectDetail)
  const calculateGridDimensions = (numPlots: number): { rows: number; cols: number } => {
    if (numPlots <= 0) return { rows: 0, cols: 0 }
    const rows = Math.ceil(Math.sqrt(numPlots))
    const cols = Math.ceil(numPlots / rows)
    return { rows, cols }
  }

  const hasBlocks = blocks.length > 0

  useEffect(() => {
    if (profile && profile.role !== 'organization') {
      navigate('/projects')
    }
  }, [profile, navigate])

  useEffect(() => {
    if (id && profile && !profileLoading) {
      fetchProject()
    }
  }, [id, profile, profileLoading])

  // Sanitization functions
  const MAX_PROJECT_NAME_LENGTH = 50
  const MAX_DESCRIPTION_LENGTH = 100
  const MAX_BLOCK_NAME_LENGTH = 50
  const MAX_ADDRESS_LENGTH = 200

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
   * Sanitize project address - alphanumeric with address characters
   */
  const sanitizeProjectAddress = (value: string): string => {
    // Allow alphanumeric and common address characters
    return value.replace(/[^A-Za-z0-9\s,./#-]/g, '')
  }

  /**
   * Sanitize block name - must contain at least one alphabet, max 50 characters
   */
  const sanitizeBlockName = (value: string): string => {
    // Allow alphanumeric and common block name characters
    const sanitized = value.replace(/[^A-Za-z0-9\s\-_]/g, '')
    return sanitized.slice(0, MAX_BLOCK_NAME_LENGTH)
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
    if (trimmed.length > MAX_PROJECT_NAME_LENGTH) {
      return `Project name must be at most ${MAX_PROJECT_NAME_LENGTH} characters`
    }
    return null
  }

  /**
   * Validate description - max 100 characters
   */
  const validateDescription = (value: string): string | null => {
    if (value.length > MAX_DESCRIPTION_LENGTH) {
      return `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters`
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
    if (trimmed.length > MAX_BLOCK_NAME_LENGTH) {
      return `Section name must be at most ${MAX_BLOCK_NAME_LENGTH} characters`
    }
    return null
  }

  const fetchProject = async () => {
    if (!id || !profile) return

    try {
      setLoading(true)
      setGuardFormOpen(false)
      const projectData = await ProjectService.getProject(id, profile)
      setProject(projectData)
      setFormData({
        name: projectData.name,
        description: projectData.description || '',
        address: projectData.address,
        number_of_plots: projectData.number_of_plots
      })
      setBlocks(projectData.blocks || [])
      setBlockEdits({})
      setBlockErrors({})
      setBlockSectionError(null)
      setFormSubmitted(false)
      setHasFormChanges(false)
      setGuardFormOpen(true)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to fetch project'
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
      navigate('/projects')
    } finally {
      setLoading(false)
    }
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

  const updateField = (field: keyof UpdateProjectData, value: string | number) => {
    let sanitizedValue: string | number = value

    // Apply sanitization based on field type
    if (typeof value === 'string') {
      if (field === 'name') {
        sanitizedValue = sanitizeProjectName(value)

        // Immediate validation for max length
        if (sanitizedValue.length >= MAX_PROJECT_NAME_LENGTH) {
          setErrors(prev => ({ ...prev, name: `You have reached the maximum character limit for the project name (${MAX_PROJECT_NAME_LENGTH} characters)` }))
        } else if (errors.name) {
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
        } else if (errors.description) {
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
        } else if (errors.address) {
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

    // Note: We handled explicit limit errors above. 
    // For other fields or safety, we can keep the generic clearing if not handled, 
    // but we must not clear the limit error we just set.
    // Since we handled name, description, address above, only number_of_plots falls through implicitly if passed as string/number here but usually handled via NumberInput.

    // Reset formSubmitted flag when user makes changes
    if (formSubmitted) {
      setFormSubmitted(false)
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof UpdateProjectData, string>> = {}

    // Validate project name
    if (formData.name !== undefined) {
      const nameError = validateProjectName(formData.name)
      if (nameError) {
        newErrors.name = nameError
      }
    }

    // Validate description
    if (formData.description !== undefined && formData.description) {
      const descError = validateDescription(formData.description)
      if (descError) {
        newErrors.description = descError
      }
    }

    // Validate project address
    if (formData.address !== undefined) {
      const addressError = validateProjectAddress(formData.address)
      if (addressError) {
        newErrors.address = addressError
      }
    }

    if (formData.number_of_plots !== undefined && (formData.number_of_plots < 1 || formData.number_of_plots === 0)) {
      newErrors.number_of_plots = 'Number of units must be at least 1'
    }

    // Validate blocks if project has blocks
    const hasBlocks = blocks.length > 0
    if (hasBlocks) {
      const newBlockErrors: Record<string, string> = {}
      let totalBlockPlots = 0

      blocks.forEach(block => {
        const edits = blockEdits[block.id] || {}
        const blockName = edits.name !== undefined ? edits.name : block.name
        const blockPlots = edits.number_of_plots !== undefined ? edits.number_of_plots : block.number_of_plots
        const blockRows = edits.grid_rows !== undefined ? edits.grid_rows : block.grid_rows
        const blockCols = edits.grid_cols !== undefined ? edits.grid_cols : block.grid_cols
        const capacity = blockRows * blockCols

        // Validate block name
        if (edits.name !== undefined) {
          const blockNameError = validateBlockName(edits.name)
          if (blockNameError) {
            newBlockErrors[`${block.id}_name`] = blockNameError
          }
        }

        // Validate block plots
        if (edits.number_of_plots !== undefined) {
          if (edits.number_of_plots < 1) {
            newBlockErrors[`${block.id}_plots`] = 'Number of units must be at least 1'
          }
        }

        // Validate grid rows
        if (blockRows < 1) {
          newBlockErrors[`${block.id}_grid_rows`] = 'Grid rows must be at least 1'
        }

        // Validate grid cols
        if (blockCols < 1) {
          newBlockErrors[`${block.id}_grid_cols`] = 'Grid columns must be at least 1'
        }

        if (capacity < blockPlots) {
          const message = `Grid capacity (${capacity}) must be at least equal to the number of units (${blockPlots})`
          newBlockErrors[`${block.id}_grid_rows`] = message
          newBlockErrors[`${block.id}_grid_cols`] = message
        } else if (blockPlots > 0) {
          const extraPercentage = ((capacity - blockPlots) / blockPlots) * 100
          if (extraPercentage > 50) {
            const suggested = calculateGridDimensions(blockPlots)
            newBlockErrors[`${block.id}_grid_rows`] =
              `Grid is ${Math.round(extraPercentage)}% larger than needed. Suggested: ${suggested.rows}×${suggested.cols}`
          }
        }

        totalBlockPlots += blockPlots
      })

      // Validate total plots sum
      const projectTotalPlots = formData.number_of_plots !== undefined ? formData.number_of_plots : (project?.number_of_plots || 0)
      let hasBlockSumError = false
      if (totalBlockPlots !== projectTotalPlots) {
        setBlockSectionError(`Total units across all sections (${totalBlockPlots}) must equal the project total units (${projectTotalPlots})`)
        hasBlockSumError = true
      } else {
        setBlockSectionError(null)
      }

      setBlockErrors(newBlockErrors)
      if (Object.keys(newBlockErrors).length > 0 || hasBlockSumError) {
        return false
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    if (!profile || !id) {
      void Swal.fire({
        title: 'Error',
        text: 'User profile or project ID not found',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    setSubmitting(true)

    try {
      // Update project first
      await ProjectService.updateProject(
        id,
        {
          name: formData.name?.trim(),
          description: formData.description?.trim() || undefined,
          address: formData.address?.trim(),
          number_of_plots: formData.number_of_plots
        },
        profile
      )

      // Update blocks if there are any edits
      const hasBlockEdits = Object.keys(blockEdits).length > 0
      if (hasBlockEdits && blocks.length > 0) {
        const updatePromises = blocks.map(async (block) => {
          const edits = blockEdits[block.id]
          if (
            edits &&
            (
              edits.name !== undefined ||
              edits.number_of_plots !== undefined ||
              edits.grid_rows !== undefined ||
              edits.grid_cols !== undefined
            )
          ) {
            const updateData: UpdateBlockData = {}
            if (edits.name !== undefined) {
              updateData.name = edits.name.trim()
            }
            if (edits.number_of_plots !== undefined) {
              updateData.number_of_plots = edits.number_of_plots
            }
            if (edits.grid_rows !== undefined) {
              updateData.grid_rows = edits.grid_rows
            }
            if (edits.grid_cols !== undefined) {
              updateData.grid_cols = edits.grid_cols
            }
            return ProjectService.updateBlock(block.id, updateData, profile)
          }
          return null
        })

        await Promise.all(updatePromises.filter(p => p !== null))
      }

      setFormSubmitted(true)
      setHasFormChanges(false)

      void Swal.fire({
        title: 'Success',
        text: 'Project updated successfully',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Handle pending navigation if any
      if (pendingNavigationRef.current) {
        const { to } = pendingNavigationRef.current
        pendingNavigationRef.current = null
        navigate(to)
      } else {
        navigate(`/projects/${id}`)
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to update project'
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

  const updateBlockField = (
    block: Block,
    field: 'name' | 'number_of_plots' | 'grid_rows' | 'grid_cols',
    value: string | number
  ) => {
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }

    let nextValue = value

    // Apply sanitization
    if (field === 'name' && typeof value === 'string') {
      nextValue = sanitizeBlockName(value)
    } else if (field !== 'name' && typeof value === 'string') {
      const parsed = parseInt(value, 10)
      nextValue = Number.isNaN(parsed) ? 0 : parsed
    }

    // Validation
    if (field === 'name' && typeof nextValue === 'string') {
      const nameErrorKey = `${block.id}_name`
      if (nextValue.length >= MAX_BLOCK_NAME_LENGTH) {
        setBlockErrors(prev => ({
          ...prev,
          [nameErrorKey]: `You have reached the maximum character limit for the section name (${MAX_BLOCK_NAME_LENGTH} characters)`
        }))
      } else if (blockErrors[nameErrorKey]) {
        setBlockErrors(prev => {
          const newErrors = { ...prev }
          delete newErrors[nameErrorKey]
          return newErrors
        })
      }
    } else {
      const errorKeyMap: Record<string, string> = {
        name: 'name',
        number_of_plots: 'plots',
        grid_rows: 'grid_rows',
        grid_cols: 'grid_cols'
      }
      const errorKey = `${block.id}_${errorKeyMap[field]}`

      if (blockErrors[errorKey]) {
        setBlockErrors(prev => {
          const newErrors = { ...prev }
          delete newErrors[errorKey]
          return newErrors
        })
      }

      if (field === 'number_of_plots') {
        const rowsKey = `${block.id}_grid_rows`
        const colsKey = `${block.id}_grid_cols`
        if (blockErrors[rowsKey] || blockErrors[colsKey]) {
          setBlockErrors(prev => {
            const newErrors = { ...prev }
            delete newErrors[rowsKey]
            delete newErrors[colsKey]
            return newErrors
          })
        }
      }
    }

    // Update State
    setBlockEdits(prev => {
      const prevEdits = prev[block.id] ?? {}

      let updatedEdits = {
        ...prevEdits,
        [field]: nextValue
      }

      if (field === 'number_of_plots') {
        const numPlots = typeof nextValue === 'number' ? nextValue : parseInt(String(nextValue), 10)
        if (!Number.isNaN(numPlots) && numPlots > 0) {
          const currentRows = updatedEdits.grid_rows ?? prevEdits.grid_rows ?? block.grid_rows
          const currentCols = updatedEdits.grid_cols ?? prevEdits.grid_cols ?? block.grid_cols
          const currentCapacity = currentRows * currentCols
          const extraPercentage = currentCapacity > numPlots
            ? ((currentCapacity - numPlots) / numPlots) * 100
            : 0

          if (currentCapacity < numPlots || currentCapacity === 0 || extraPercentage > 50) {
            const suggested = calculateGridDimensions(numPlots)
            updatedEdits = {
              ...updatedEdits,
              grid_rows: suggested.rows,
              grid_cols: suggested.cols
            }
          }
        } else {
          updatedEdits = {
            ...updatedEdits,
            grid_rows: 0,
            grid_cols: 0
          }
        }
      }

      return {
        ...prev,
        [block.id]: updatedEdits
      }
    })

    if (blockSectionError) {
      setBlockSectionError(null)
    }

    if (formSubmitted) {
      setFormSubmitted(false)
    }
  }

  // Check if form has unsaved changes (compare with original project data)
  const hasUnsavedChanges = () => {
    if (!project) return false

    // Check project fields
    const projectChanged = formData.name?.trim() !== project.name.trim() ||
      formData.description?.trim() !== (project.description || '').trim() ||
      formData.address?.trim() !== project.address.trim() ||
      formData.number_of_plots !== project.number_of_plots

    // Check block edits
    const hasBlockChanges = Object.keys(blockEdits).length > 0 && blocks.some(block => {
      const edits = blockEdits[block.id]
      if (!edits) return false
      return (edits.name !== undefined && edits.name.trim() !== block.name.trim()) ||
        (edits.number_of_plots !== undefined && edits.number_of_plots !== block.number_of_plots)
    })

    return projectChanged || hasBlockChanges
  }

  // Track if form is active (has changes and not submitted)
  const isBlockingActive = (guardFormOpen || hasFormChanges || hasUnsavedChanges()) && !formSubmitted && project !== null

  useUnsavedChangesPrompt({
    active: isBlockingActive,
    message: 'You have unsaved changes. Do you want to save or discard them before leaving?',
    confirmText: 'Save Project',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      setGuardFormOpen(false)
      pendingNavigationRef.current = { to: typeof to === 'string' ? to : `/projects/${id}`, options }
      const formElement = document.getElementById('project-form') as HTMLFormElement | null
      if (formElement) {
        formElement.requestSubmit()
      }
      return false
    },
    onDeny: async (to, options) => {
      // Reset form to original project data
      if (project) {
        setFormData({
          name: project.name,
          description: project.description || '',
          address: project.address,
          number_of_plots: project.number_of_plots
        })
        setBlocks(project.blocks || [])
      }
      setBlockEdits({})
      setBlockErrors({})
      setBlockSectionError(null)
      setErrors({})
      setFormSubmitted(false)
      setHasFormChanges(false)
      setGuardFormOpen(false)
      pendingNavigationRef.current = null
      const targetPath = typeof to === 'string' ? to : (id ? `/projects/${id}` : '/projects')
      navigate(targetPath, options)
      return false
    }
  })

  const handleBack = () => {
    if (id) {
      void attemptNavigation(`/projects/${id}`)
    } else {
      void attemptNavigation('/projects')
    }
  }

  if (profileLoading || loading) {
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

  if (!project) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-error-light border border-error-light rounded-lg p-4">
          <div className="flex items-center">
            <i className="fas fa-exclamation-triangle text-error mr-3"></i>
            <div>
              <h3 className="text-error-dark font-semibold">Project Not Found</h3>
              <p className="text-error">The project you're looking for doesn't exist or you don't have access to it.</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-neutral-50">
      <div className="mx-auto w-full max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center">
              <button
                type="button"
                onClick={handleBack}
                className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                title="Back to Project"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-warehouse text-white text-xl"></i>
              </div>
              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Edit Project</h1>
                <p className="text-neutral-600 text-lg">Update project details</p>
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
                {/* Project Name */}
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-neutral-700 mb-1">
                    Project Name<span className="text-error"> *</span>
                  </label>
                  <input
                    id="name"
                    type="text"
                    value={formData.name || ''}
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
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.name ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? 'name-error' : undefined}
                    required
                  />
                  {errors.name && (
                    <p id="name-error" className="text-xs text-error mt-1" role="alert">
                      {errors.name}
                    </p>
                  )}
                  {!errors.name && (
                    <p className="text-xs text-neutral-500 mt-1">
                      Must contain at least one letter. Max {MAX_PROJECT_NAME_LENGTH} characters.
                    </p>
                  )}
                </div>

                {/* Description */}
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
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none ${errors.description ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.description}
                    aria-describedby={errors.description ? 'description-error' : undefined}
                  />
                  {errors.description && (
                    <p id="description-error" className="text-xs text-error mt-1" role="alert">
                      {errors.description}
                    </p>
                  )}
                  {!errors.description && formData.description && (
                    <p className="text-xs text-neutral-500 mt-1">
                      {formData.description.length}/{MAX_DESCRIPTION_LENGTH} characters
                    </p>
                  )}
                </div>

                {/* Address */}
                <div>
                  <label htmlFor="address" className="block text-sm font-medium text-neutral-700 mb-1">
                    Project Address<span className="text-error"> *</span>
                  </label>
                  <textarea
                    id="address"
                    value={formData.address || ''}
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
                    placeholder="e.g., 123 Main Street, City, State, ZIP"
                    rows={3}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none ${errors.address ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.address}
                    aria-describedby={errors.address ? 'address-error' : undefined}
                    required
                    maxLength={MAX_ADDRESS_LENGTH}
                  />
                  {errors.address && (
                    <p id="address-error" className="text-xs text-error mt-1" role="alert">
                      {errors.address}
                    </p>
                  )}
                  {!errors.address && (
                    <p className="text-xs text-neutral-500 mt-1">
                      Enter a proper address with street name, city, state, and ZIP code
                    </p>
                  )}
                </div>

                {/* Number of Units */}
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
                      // Strict limit check: max 4 digits
                      if (inputValue.length > 4) {
                        return
                      }

                      // Allow empty string, 0, or valid positive numbers
                      if (inputValue === '') {
                        updateField('number_of_plots', 0)
                      } else {
                        const numValue = parseInt(inputValue, 10)
                        // Allow 0 and positive numbers
                        if (!isNaN(numValue) && numValue >= 0) {
                          updateField('number_of_plots', numValue)
                        }
                      }
                    }}
                    min={0}
                    placeholder="e.g., 20"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.number_of_plots ? 'border-error focus:ring-error/20' : ''}`}
                    aria-invalid={!!errors.number_of_plots}
                    aria-describedby={errors.number_of_plots ? 'number_of_plots-error' : undefined}
                    required
                  />
                  {errors.number_of_plots && (
                    <p id="number_of_plots-error" className="text-xs text-error mt-1" role="alert">
                      {errors.number_of_plots}
                    </p>
                  )}
                  {!errors.number_of_plots && formData.number_of_plots !== undefined && formData.number_of_plots.toString().length >= 4 && (
                    <p className="text-xs text-error mt-1">Maximum 4 digits allowed</p>
                  )}
                  {formData.number_of_plots && formData.number_of_plots > 0 && !hasBlocks && (() => {
                    const gridDims = calculateGridDimensions(formData.number_of_plots)
                    return (
                      <p className="text-xs text-neutral-500 mt-1">
                        This will create a {gridDims.rows}×{gridDims.cols} grid layout with exactly {formData.number_of_plots} units
                      </p>
                    )
                  })()}
                </div>
              </div>

              {/* Sections/Blocks - Only show if project has sections */}
              {blocks.length > 0 && (
                <div className="mt-8 pt-6 border-t border-neutral-200">
                  <div className="mb-4">
                    <h3 className="text-lg font-semibold text-neutral-900 flex items-center mb-1">
                      <i className="fas fa-th-large text-primary mr-3"></i>
                      Sections & Blocks
                    </h3>
                    <p className="text-sm text-neutral-600 ml-8">Edit section names, unit counts, and grid settings</p>
                  </div>

                  {blockSectionError && (
                    <div className="mb-4 bg-error-light border border-error-light rounded-lg p-3 text-sm text-error">
                      {blockSectionError}
                    </div>
                  )}

                  <div className="space-y-4">
                    {blocks.map((block) => {
                      const edits = blockEdits[block.id] || {}
                      const blockName = edits.name !== undefined ? edits.name : block.name
                      const blockPlots = edits.number_of_plots !== undefined ? edits.number_of_plots : block.number_of_plots
                      const blockRows = edits.grid_rows !== undefined ? edits.grid_rows : block.grid_rows
                      const blockCols = edits.grid_cols !== undefined ? edits.grid_cols : block.grid_cols
                      const capacity = blockRows * blockCols
                      const suggested = blockPlots > 0 ? calculateGridDimensions(blockPlots) : { rows: 0, cols: 0 }
                      const extraSpace = capacity - blockPlots
                      const extraCells = extraSpace > 0 ? extraSpace : 0
                      const extraPercentage = blockPlots > 0 ? (extraSpace / blockPlots) * 100 : 0

                      return (
                        <div key={block.id} className="bg-white border border-neutral-200 rounded-lg p-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Section Name */}
                            <div>
                              <label className="block text-sm font-medium text-neutral-700 mb-1">
                                Section Name (Block/Tower)<span className="text-error"> *</span>
                              </label>
                              <input
                                type="text"
                                value={blockName}
                                onChange={(e) => updateBlockField(block, 'name', e.target.value)}
                                onBlur={(e) => {
                                  const error = validateBlockName(e.target.value)
                                  if (error) {
                                    setBlockErrors(prev => ({ ...prev, [`${block.id}_name`]: error }))
                                  } else {
                                    setBlockErrors(prev => {
                                      const newErrors = { ...prev }
                                      delete newErrors[`${block.id}_name`]
                                      return newErrors
                                    })
                                  }
                                }}
                                maxLength={MAX_BLOCK_NAME_LENGTH}
                                className={`w-full px-3 py-2 rounded-lg border bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockErrors[`${block.id}_name`] ? 'border-error focus:ring-error/20' : 'border-neutral-300'
                                  }`}
                                placeholder="e.g., Tower A"
                                aria-invalid={!!blockErrors[`${block.id}_name`]}
                                aria-describedby={blockErrors[`${block.id}_name`] ? `${block.id}_name-error` : undefined}
                              />
                              {blockErrors[`${block.id}_name`] && (
                                <p id={`${block.id}_name-error`} className="text-xs text-error mt-1" role="alert">
                                  {blockErrors[`${block.id}_name`]}
                                </p>
                              )}
                              {!blockErrors[`${block.id}_name`] && (
                                <p className="text-xs text-neutral-500 mt-1">
                                  Must contain at least one letter. Max {MAX_BLOCK_NAME_LENGTH} characters.
                                </p>
                              )}
                            </div>

                            {/* Number of Units */}
                            <div>
                              <label className="block text-sm font-medium text-neutral-700 mb-1">
                                Number of Units<span className="text-error"> *</span>
                              </label>
                              <NumberInput
                                value={blockPlots}
                                onChange={(e) => {
                                  // Strict limit check: max 4 digits
                                  if (e.target.value.length > 4) {
                                    return
                                  }
                                  const value = e.target.value === '' ? 0 : parseInt(e.target.value, 10)
                                  if (!isNaN(value) && value >= 0) {
                                    updateBlockField(block, 'number_of_plots', value)
                                  }
                                }}
                                min={1}
                                className={`w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockErrors[`${block.id}_plots`] ? 'border-error focus:ring-error/20' : ''
                                  }`}
                                placeholder="e.g., 8"
                              />
                              {blockErrors[`${block.id}_plots`] && (
                                <p className="text-xs text-error mt-1">{blockErrors[`${block.id}_plots`]}</p>
                              )}
                              {!blockErrors[`${block.id}_plots`] && blockPlots !== undefined && blockPlots.toString().length >= 4 && (
                                <p className="text-xs text-error mt-1">Maximum 4 digits allowed</p>
                              )}
                            </div>

                            {/* Grid Rows */}
                            <div>
                              <label className="block text-sm font-medium text-neutral-700 mb-1">
                                Grid Rows<span className="text-error"> *</span>
                              </label>
                              <NumberInput
                                value={blockRows}
                                onChange={(e) => {
                                  // Strict limit check: max 4 digits
                                  if (e.target.value.length > 4) {
                                    return
                                  }
                                  const value = e.target.value === '' ? 0 : parseInt(e.target.value, 10)
                                  if (!isNaN(value) && value >= 0) {
                                    updateBlockField(block, 'grid_rows', value)
                                  }
                                }}
                                min={1}
                                className={`w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockErrors[`${block.id}_grid_rows`] ? 'border-error focus:ring-error/20' : ''
                                  }`}
                                placeholder="e.g., 4"
                              />
                              {blockErrors[`${block.id}_grid_rows`] && (
                                <p className="text-xs text-error mt-1">{blockErrors[`${block.id}_grid_rows`]}</p>
                              )}
                              {!blockErrors[`${block.id}_grid_rows`] && blockRows !== undefined && blockRows.toString().length >= 4 && (
                                <p className="text-xs text-error mt-1">Maximum 4 digits allowed</p>
                              )}
                            </div>

                            {/* Grid Columns */}
                            <div>
                              <label className="block text-sm font-medium text-neutral-700 mb-1">
                                Grid Columns<span className="text-error"> *</span>
                              </label>
                              <NumberInput
                                value={blockCols}
                                onChange={(e) => {
                                  // Strict limit check: max 4 digits
                                  if (e.target.value.length > 4) {
                                    return
                                  }
                                  const value = e.target.value === '' ? 0 : parseInt(e.target.value, 10)
                                  if (!isNaN(value) && value >= 0) {
                                    updateBlockField(block, 'grid_cols', value)
                                  }
                                }}
                                min={1}
                                className={`w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockErrors[`${block.id}_grid_cols`] ? 'border-error focus:ring-error/20' : ''
                                  }`}
                                placeholder="e.g., 3"
                              />
                              {blockErrors[`${block.id}_grid_cols`] && (
                                <p className="text-xs text-error mt-1">{blockErrors[`${block.id}_grid_cols`]}</p>
                              )}
                              {!blockErrors[`${block.id}_grid_cols`] && blockCols !== undefined && blockCols.toString().length >= 4 && (
                                <p className="text-xs text-error mt-1">Maximum 4 digits allowed</p>
                              )}
                            </div>

                            {/* Unit Series Start (Read-only) */}
                            <div>
                              <label className="block text-sm font-medium text-neutral-700 mb-1">
                                Unit Series Start (Read-only)
                              </label>
                              <div className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-neutral-600">
                                {block.plot_number_series_start || 'Not set'}
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 rounded-lg bg-neutral-50 border border-dashed border-neutral-200 p-3 text-sm text-neutral-700">
                            <p className="font-medium">
                              Grid Capacity: {blockRows}×{blockCols} = {capacity} cells
                            </p>
                            <p className="text-xs text-neutral-600 mt-1">
                              Configured units: {blockPlots}
                              {extraCells > 0 ? ` (${extraCells} extra cells)` : ''}
                            </p>
                            {extraPercentage > 50 && blockPlots > 0 && (
                              <p className="text-xs text-warning mt-1">
                                Consider using {suggested.rows}×{suggested.cols} for a closer fit.
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })}

                    {/* Total Units Summary */}
                    <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4">
                      {(() => {
                        const projectTotalPlots = formData.number_of_plots ?? project?.number_of_plots ?? 0
                        const totalBlockPlots = blocks.reduce((sum, b) => {
                          const bEdits = blockEdits[b.id] || {}
                          return sum + (bEdits.number_of_plots ?? b.number_of_plots)
                        }, 0)
                        const remainingPlots = projectTotalPlots - totalBlockPlots

                        return (
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-neutral-700">Total Units Summary</p>
                              <p className="text-xs text-neutral-600 mt-1">
                                Project Total: {projectTotalPlots} units
                              </p>
                            </div>
                            <div className="text-right">
                              <p className={`text-sm font-semibold ${totalBlockPlots === projectTotalPlots ? 'text-success' : 'text-error'
                                }`}>
                                Sections Total: {totalBlockPlots} units
                              </p>
                              {remainingPlots !== 0 && (
                                <p className={`text-xs mt-1 ${remainingPlots > 0 ? 'text-warning' : 'text-error'
                                  }`}>
                                  {remainingPlots > 0 ? `+${remainingPlots} units remaining` : `${Math.abs(remainingPlots)} units over`}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })()}
                    </div>
                  </div>
                </div>
              )}

              {/* Form Actions */}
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
                      Updating...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save mr-2"></i>
                      Update Project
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
