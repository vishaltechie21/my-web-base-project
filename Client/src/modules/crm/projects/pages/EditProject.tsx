import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { ProjectService } from '@crm/projects/api/projectService'
import { ProjectAgentService } from '@crm/projects/api/projectAgentService'
import type { UpdateProjectData, ProjectWithPlots, Block, UpdateBlockData, CreateBlockData } from '@crm/projects/types'
import { NumberInput } from '@shared/components/NumberInput'
import PlotDistributionIndicator from '@crm/projects/components/PlotDistributionIndicator'
import UnitDistributionModal from '@crm/inventory/components/UnitDistributionModal'
import Swal from 'sweetalert2'
import {
  sanitizeProjectName,
  sanitizeDescription,
  sanitizeProjectAddress,
  sanitizeBlockName,
  sanitizeUnitSeries,
  validateProjectName,
  validateDescription,
  validateProjectAddress,
  validateBlockName,
  MAX_PROJECT_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_BLOCK_NAME_LENGTH,
  MAX_ADDRESS_LENGTH,
  MAX_PLOTS,
  MAX_UNIT_SERIES_LENGTH
} from '@crm/projects/utils/projectValidation'
import { calculateGridDimensions } from '@crm/projects/utils/gridCalculations'
import { getBackNavigationUrl } from '@crm/projects/utils/navigation'
import { useProjectAgents } from '@crm/projects/hooks/useProjectAgents'
import { usePermissions } from '@core/auth/permissions-context'

export default function EditProject() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasPermission } = usePermissions()
  const { attemptNavigation } = useNavigationGuard('Please save or cancel the project before navigating away.')
  const [project, setProject] = useState<ProjectWithPlots | null>(null)
  const [formData, setFormData] = useState<UpdateProjectData>({
    name: '',
    description: '',
    address: '',
    number_of_plots: 0,
    is_hidden: false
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
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [formSubmitted, setFormSubmitted] = useState(false)
  const [hasFormChanges, setHasFormChanges] = useState(false)
  const [guardFormOpen, setGuardFormOpen] = useState(false)
  const pendingNavigationRef = useRef<{ to: string; options?: unknown } | null>(null)

  // State for new blocks being created (not yet saved to database)
  const [newBlocks, setNewBlocks] = useState<CreateBlockData[]>([])

  // State for block creation form
  const [blockForm, setBlockForm] = useState<CreateBlockData>({
    name: '',
    number_of_plots: 0,
    grid_rows: 0,
    grid_cols: 0,
    plot_number_series_start: ''
  })

  // State for block form visibility
  const [showBlockForm, setShowBlockForm] = useState(false)

  // State for block form validation errors
  const [blockFormErrors, setBlockFormErrors] = useState<Partial<Record<keyof CreateBlockData, string>>>({})

  // State for unit distribution modal
  const [showDistributionModal, setShowDistributionModal] = useState(false)

  const hasBlocks = blocks.length > 0
  const showAllAssignableUsers = useMemo(
    () => profile?.role === 'administrator' || profile?.role === 'organization' || hasPermission('access_all_org_agents_booked_by'),
    [profile, hasPermission]
  )

  // Use extracted hook for agent management
  const {
    availableAgents,
    assignedAgentIds,
    setAssignedAgentIds,
    initialAssignedAgentIds,
    loadingAgents,
    lockedAgentIds,
    lockAgents
  } = useProjectAgents(id, profile, project?.organization_id, showAllAssignableUsers)
  const [agentSearch, setAgentSearch] = useState('')

  // Helper function to get back navigation URL with organization parameter preserved
  const backNavigationUrl = useMemo(() => {
    return getBackNavigationUrl(searchParams, profile, project)
  }, [searchParams, profile, project])

  const fetchProject = useCallback(async () => {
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
        number_of_plots: projectData.number_of_plots,
        is_hidden: projectData.is_hidden || false,
        logo_url: projectData.logo_url || null
      })
      setLogoPreview(projectData.logo_url || null)
      setBlocks(projectData.blocks || [])
      setBlockEdits({})
      setBlockErrors({})
      setBlockSectionError(null)
      setFormSubmitted(false)
      setHasFormChanges(false)
      setGuardFormOpen(true)

      // Reset new blocks and block form when fetching project
      setNewBlocks([])
      setBlockForm({
        name: '',
        number_of_plots: 0,
        grid_rows: 0,
        grid_cols: 0,
        plot_number_series_start: ''
      })
      setShowBlockForm(false)
      setBlockFormErrors({})

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to fetch project'
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
      navigate(backNavigationUrl)
    } finally {
      setLoading(false)
    }
  }, [id, profile, navigate, backNavigationUrl])

  useEffect(() => {
    if (!profileLoading && profile) {
      const isAllowed = profile.role === 'organization' || 
                        profile.role === 'administrator' || 
                        profile.permissions?.includes('can_edit_projects');
      if (!isAllowed) {
        navigate(backNavigationUrl)
      }
    }
  }, [profile, profileLoading, navigate, backNavigationUrl])

  useEffect(() => {
    if (id && profile && !profileLoading) {
      void fetchProject()
    }
  }, [id, profile, profileLoading, fetchProject])

  /**
   * Auto-calculate grid dimensions for blocks when number_of_plots changes
   */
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

  /**
   * Reset block form to initial state
   */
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

  /**
   * Handle block form field changes with sanitization and validation
   */
  const handleBlockFieldChange = (field: keyof CreateBlockData, value: string | number) => {
    let sanitizedValue: string | number = value

    // Apply sanitization for block name
    if (field === 'name' && typeof value === 'string') {
      sanitizedValue = sanitizeBlockName(value)

      // Immediate validation for max length
      if (sanitizedValue.length >= MAX_BLOCK_NAME_LENGTH) {
        setBlockFormErrors(prev => ({ ...prev, name: `You have reached the maximum character limit for the section name (${MAX_BLOCK_NAME_LENGTH} characters)` }))
      } else if (blockFormErrors.name) {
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
      } else if (blockFormErrors.plot_number_series_start) {
        setBlockFormErrors(prev => {
          const newErrors = { ...prev }
          delete newErrors.plot_number_series_start
          return newErrors
        })
      }
    } else {
      // For other fields (numbers), clear errors on change if they exist
      if (blockFormErrors[field]) {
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

  /**
   * Validate block form data
   */
  const validateBlockForm = (): boolean => {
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

    // Check uniqueness against both existing blocks (including edits) and new blocks
    const allBlockNames = [
      ...blocks.map(b => {
        const edits = blockEdits?.[b.id] || {}
        return (edits.name ?? b.name).toLowerCase()
      }),
      ...newBlocks.map(b => b.name.toLowerCase())
    ]
    if (allBlockNames.includes(blockForm.name.trim().toLowerCase())) {
      newErrors.name = 'Section name must be unique within the project'
    }

    // Validate total plots sum
    const projectTotalPlots = formData.number_of_plots ?? project?.number_of_plots ?? 0
    if (projectTotalPlots <= 0) {
      setBlockSectionError('Enter the total number of units before adding sections')
    } else {
      const existingBlockPlots = blocks.reduce((sum, block) => {
        const edits = blockEdits?.[block.id] || {}
        return sum + (edits.number_of_plots ?? block.number_of_plots)
      }, 0)
      const newBlockPlots = newBlocks.reduce((sum, block) => sum + block.number_of_plots, 0)
      const prospectiveTotal = existingBlockPlots + newBlockPlots + (blockForm.number_of_plots || 0)

      if (prospectiveTotal > projectTotalPlots) {
        setBlockSectionError(
          `Adding this section would exceed the total units (${prospectiveTotal}/${projectTotalPlots}). Adjust the section size or total units.`
        )
        newErrors.number_of_plots = 'Exceeds project total units'
      } else {
        setBlockSectionError(null)
      }
    }

    setBlockFormErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  /**
   * Handle adding a new block to the newBlocks array
   */
  const handleAddBlock = () => {
    // Remove plot handling modal - blocks are created directly and units auto-assigned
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

    setNewBlocks(prev => [...prev, newBlock])
    resetBlockForm()
    setBlockSectionError(null)
    setShowBlockForm(true)
  }

  const handleAddBlockAndClose = () => {
    // Remove plot handling modal - blocks are created directly and units auto-assigned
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

    setNewBlocks(prev => [...prev, newBlock])
    resetBlockForm()
    setBlockSectionError(null)
    setShowBlockForm(false)
  }

  const handleDistributionConfirm = (
    blockUpdates: Record<string, number>,
    newBlocksList: CreateBlockData[]
  ) => {
    // 1. Update existing blocks
    setBlockEdits(prev => {
      const next = { ...prev }
      Object.entries(blockUpdates).forEach(([blockId, count]) => {
        // Auto calc grid if count changed
        const { rows, cols } = calculateGridDimensions(count)
        next[blockId] = {
          ...next[blockId],
          number_of_plots: count,
          grid_rows: rows,
          grid_cols: cols
        }
      })
      return next
    })

    // 2. Add new blocks (merged with existing newBlocks potentially?)
    // This replaces the newBlocks state with the result from the modal
    // The modal passes back ALL "new blocks" including ones that were already there
    setNewBlocks(newBlocksList)

    setShowDistributionModal(false)
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }

    // Clear error if resolved
    // Effect hook will re-validate and likely clear it
  }

  /**
   * Validate block totals in real-time
   */
  useEffect(() => {
    const hasBlocks = blocks.length > 0
    const hasNewBlocks = newBlocks.length > 0

    if (hasBlocks || hasNewBlocks) {
      let totalBlockPlots = 0

      // Calculate total from existing blocks (with edits)
      blocks.forEach(block => {
        const edits = blockEdits?.[block.id] || {}
        const blockPlots = edits.number_of_plots !== undefined ? edits.number_of_plots : block.number_of_plots
        totalBlockPlots += blockPlots
      })

      // Add new blocks
      newBlocks.forEach(block => {
        totalBlockPlots += block.number_of_plots
      })

      // Validate total plots sum
      const projectTotalPlots = formData.number_of_plots !== undefined ? formData.number_of_plots : (project?.number_of_plots || 0)
      if (totalBlockPlots !== projectTotalPlots && projectTotalPlots > 0) {
        setBlockSectionError(`Total units across all sections (${totalBlockPlots}) must equal the project total units (${projectTotalPlots})`)
      } else {
        setBlockSectionError(null)
      }
    } else {
      setBlockSectionError(null)
    }
  }, [blocks, blockEdits, newBlocks, formData.number_of_plots, project?.number_of_plots])

  /**
   * Check if there are any validation errors or warnings
   */
  const hasValidationErrors = useMemo(() => {
    // Check project field errors
    const hasProjectErrors = Object.keys(errors).length > 0

    // Check block field errors
    const hasBlockErrors = Object.keys(blockErrors).length > 0

    // Check block section errors/warnings
    const hasBlockSectionError = blockSectionError !== null

    // Check block form errors (for new blocks being added)
    const hasBlockFormErrors = Object.keys(blockFormErrors).length > 0

    return hasProjectErrors || hasBlockErrors || hasBlockSectionError || hasBlockFormErrors
  }, [errors, blockErrors, blockSectionError, blockFormErrors])

  /**
   * Check if there are any actual changes to save
   */
  const hasActualChanges = useMemo(() => {
    if (!project) return false

    // Check project field changes
    const projectChanged =
      (formData.name !== undefined && formData.name.trim() !== project.name) ||
      (formData.description !== undefined && formData.description.trim() !== (project.description || '')) ||
      (formData.address !== undefined && formData.address.trim() !== project.address) ||
      (formData.number_of_plots !== undefined && formData.number_of_plots !== project.number_of_plots) ||
      (formData.logo_url !== (project.logo_url || null)) ||
      (logoFile !== null)

    // Check block edits
    const hasBlockEdits = Object.keys(blockEdits).length > 0 && blocks.some(block => {
      const edits = blockEdits[block.id]
      if (!edits) return false
      return (
        (edits.name !== undefined && edits.name.trim() !== block.name) ||
        (edits.number_of_plots !== undefined && edits.number_of_plots !== block.number_of_plots) ||
        (edits.grid_rows !== undefined && edits.grid_rows !== block.grid_rows) ||
        (edits.grid_cols !== undefined && edits.grid_cols !== block.grid_cols)
      )
    })

    // Check new blocks
    const hasNewBlocks = newBlocks.length > 0

    // Check agent assignment changes
    const agentsChanged = assignedAgentIds.length !== initialAssignedAgentIds.length ||
      !assignedAgentIds.every(id => initialAssignedAgentIds.includes(id)) ||
      !initialAssignedAgentIds.every(id => assignedAgentIds.includes(id))

    return projectChanged || hasBlockEdits || hasNewBlocks || agentsChanged
  }, [project, formData, blockEdits, blocks, newBlocks, assignedAgentIds, initialAssignedAgentIds, logoFile])

  /**
   * Handle removing a new block from the newBlocks array
   */
  const handleRemoveNewBlock = (index: number) => {
    if (!hasFormChanges) {
      setHasFormChanges(true)
    }
    const updatedNewBlocks = newBlocks.filter((_, idx) => idx !== index)
    setNewBlocks(updatedNewBlocks)

    // Recalculate block section error if needed
    if (updatedNewBlocks.length === 0 && blocks.length === 0) {
      setBlockSectionError(null)
      return
    }

    const projectTotalPlots = formData.number_of_plots ?? project?.number_of_plots ?? 0
    const existingBlockPlots = blocks.reduce((sum, block) => {
      const edits = blockEdits?.[block.id] || {}
      return sum + (edits.number_of_plots ?? block.number_of_plots)
    }, 0)
    const newBlockPlots = updatedNewBlocks.reduce((sum, block) => sum + block.number_of_plots, 0)
    const updatedTotal = existingBlockPlots + newBlockPlots

    if (updatedTotal !== projectTotalPlots) {
      setBlockSectionError('Sum of units across sections no longer matches the project total. Please adjust the sections.')
    } else {
      setBlockSectionError(null)
    }
  }

  const updateField = (field: keyof UpdateProjectData, value: string | number | null) => {
    let sanitizedValue: string | number | null = value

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
    updateField('logo_url', null)
    if (!hasFormChanges) setHasFormChanges(true)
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

    // Validate blocks if project has blocks or new blocks
    const hasBlocks = blocks.length > 0
    const hasNewBlocks = newBlocks.length > 0
    if (hasBlocks || hasNewBlocks) {
      const newBlockErrors: Record<string, string> = {}
      let totalBlockPlots = 0

      // Validate existing blocks
      blocks.forEach(block => {
        const edits = blockEdits?.[block.id] || {}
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
          } else if (edits.number_of_plots < block.number_of_plots) {
            // Prevent decreasing number of units for existing blocks
            newBlockErrors[`${block.id}_plots`] = `Cannot decrease number of units below ${block.number_of_plots}. Once a block is created, the unit count cannot be reduced.`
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

      // Validate new blocks
      newBlocks.forEach((block, index) => {
        const blockNameError = validateBlockName(block.name)
        if (blockNameError) {
          newBlockErrors[`new_${index}_name`] = blockNameError
        }

        if (!block.number_of_plots || block.number_of_plots < 1) {
          newBlockErrors[`new_${index}_plots`] = 'Number of units must be at least 1'
        }

        if (!block.grid_rows || block.grid_rows < 1) {
          newBlockErrors[`new_${index}_grid_rows`] = 'Grid rows must be at least 1'
        }

        if (!block.grid_cols || block.grid_cols < 1) {
          newBlockErrors[`new_${index}_grid_cols`] = 'Grid columns must be at least 1'
        }

        const capacity = block.grid_rows * block.grid_cols
        if (capacity < block.number_of_plots) {
          const message = `Grid capacity (${capacity}) must be at least equal to the number of units (${block.number_of_plots})`
          newBlockErrors[`new_${index}_grid_rows`] = message
          newBlockErrors[`new_${index}_grid_cols`] = message
        }

        totalBlockPlots += block.number_of_plots
      })

      // Validate total plots sum (including new blocks)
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
          number_of_plots: formData.number_of_plots,
          logo_url: formData.logo_url
        },
        profile
      )

      // Upload logo if there's a new file
      if (logoFile && profile) {
        await ProjectService.uploadProjectLogo(id, logoFile, profile)
      }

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

      // Create new blocks if any
      if (newBlocks.length > 0) {
        const createdBlocks: Block[] = []

        for (const blockData of newBlocks) {
          try {
            const createdBlock = await ProjectService.createBlock(id, blockData, profile)
            createdBlocks.push(createdBlock)

            // Auto-assign units from "Other" to this block
            if (project && project.plots && project.plots.some(p => p.block_id === null)) {
              try {
                const assignedCount = await ProjectService.autoAssignUnitsToBlock(
                  createdBlock.id,
                  {
                    number_of_plots: blockData.number_of_plots,
                    grid_cols: blockData.grid_cols
                  },
                  id!,
                  profile
                )

                if (assignedCount > 0) {
                  // Units auto-assigned successfully
                }
              } catch (assignError) {
                // Log but don't fail block creation if auto-assignment fails
                console.error(`Failed to auto-assign units to block "${createdBlock.name}":`, assignError)
              }
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Failed to create block'
            console.error('Error creating block:', error)
            throw new Error(`Failed to create block "${blockData.name}": ${errorMessage}`)
          }
        }

        // Refresh project data to get updated blocks and plot assignments
        await fetchProject()
      }

      // Save agent assignments
      if (id) {
        try {
          const agentNames = availableAgents
            .filter(a => assignedAgentIds.includes(a.id))
            .map(a => a.name);

          await ProjectAgentService.assignAgentsToProject(
            id, 
            assignedAgentIds, 
            profile, 
            formData.name || project?.name, 
            agentNames
          )

          // Lock all saved agents after successful save
          lockAgents(assignedAgentIds)
        } catch (error) {
          console.error('Error saving agent assignments:', error)
          // Don't throw - project was updated successfully, agent assignment can be retried
          void Swal.fire({
            title: 'Warning',
            html: 'Project updated successfully, but there was an issue saving agent assignments. Please try updating agents again.',
            icon: 'warning',
            confirmButtonText: 'OK'
          })
        }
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

        // Check if decreasing number of units for existing blocks (show error but allow editing)
        const numPlots = typeof nextValue === 'number' ? nextValue : parseInt(String(nextValue), 10)
        if (!Number.isNaN(numPlots) && numPlots > 0 && numPlots < block.number_of_plots) {
          // Show error but allow the field to be edited
          setBlockErrors(prev => ({
            ...prev,
            [errorKey]: `Cannot decrease number of units below ${block.number_of_plots}. Once a block is created, the unit count cannot be reduced.`
          }))
        } else if (!Number.isNaN(numPlots) && numPlots >= block.number_of_plots) {
          // Clear error if value is valid
          if (blockErrors[errorKey]) {
            setBlockErrors(prev => {
              const newErrors = { ...prev }
              delete newErrors[errorKey]
              return newErrors
            })
          }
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

    // Check for new blocks being added
    const hasNewBlocks = newBlocks.length > 0

    // Check agent assignment changes
    const agentsChanged = assignedAgentIds.length !== initialAssignedAgentIds.length ||
      !assignedAgentIds.every(id => initialAssignedAgentIds.includes(id)) ||
      !initialAssignedAgentIds.every(id => assignedAgentIds.includes(id))

    return projectChanged || hasBlockChanges || hasNewBlocks || agentsChanged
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

      // Reset new blocks and block form when discarding changes
      setNewBlocks([])
      setBlockForm({
        name: '',
        number_of_plots: 0,
        grid_rows: 0,
        grid_cols: 0,
        plot_number_series_start: ''
      })
      setShowBlockForm(false)
      setBlockFormErrors({})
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
              <div className={`w-12 h-12 ${formData.logo_url ? 'bg-white shadow-sm' : 'bg-primary'} rounded-xl flex items-center justify-center mr-4 shadow-lg overflow-hidden border border-neutral-100`}>
                {formData.logo_url ? (
                  <img src={formData.logo_url} alt={formData.name || 'Project Logo'} className="w-full h-full object-contain" />
                ) : (
                  <i className="fas fa-warehouse text-white text-xl"></i>
                )}
              </div>
              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Edit Project</h1>
                <p className="text-neutral-600 text-lg">Update project details</p>
              </div>
            </div>
          </div>

          
          {project && project.plots && project.plots.length > 0 && (
            <div className="mt-4">
              <PlotDistributionIndicator
                plots={project.plots}
                blocks={blocks}
                totalUnits={project.number_of_plots}
                showWarning={true}
              />
            </div>
          )}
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
                <div className={`w-8 h-8 ${formData.logo_url ? 'bg-white shadow-sm' : 'bg-primary/10'} rounded-lg flex items-center justify-center overflow-hidden border border-neutral-100 mr-2.5`}>
                  {formData.logo_url ? (
                    <img src={formData.logo_url} alt="" className="w-full h-full object-contain" />
                  ) : (
                    <i className="fas fa-warehouse text-primary text-sm"></i>
                  )}
                </div>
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
                        htmlFor="logo-upload"
                        className="inline-flex items-center px-4 py-2 bg-white border border-neutral-300 rounded-lg text-sm font-semibold text-neutral-700 hover:bg-neutral-50 hover:border-primary transition-all cursor-pointer shadow-sm"
                      >
                        <i className="fas fa-upload mr-2 text-primary"></i>
                        {logoPreview ? 'Change Logo' : 'Upload Logo'}
                        <input
                          id="logo-upload"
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
                      // Strict limit check: max 4 digits (to support 3000)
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
                  {!errors.number_of_plots && formData.number_of_plots !== undefined && formData.number_of_plots >= MAX_PLOTS && (
                    <p className="text-xs text-error mt-1">You have reached the maximum limit (${MAX_PLOTS})</p>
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

              
              <div className="mt-8 pt-6 border-t border-neutral-200">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-neutral-900 flex items-center mb-1">
                      <i className="fas fa-th-large text-primary mr-3"></i>
                      Sections & Blocks
                    </h3>
                    <p className="text-sm text-neutral-600 ml-8">
                      {blocks.length === 0 && newBlocks.length === 0
                        ? 'Add sections to organize units into blocks/towers'
                        : 'Edit section names, unit counts, and grid settings'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      // Toggle block form normally
                      if (showBlockForm) {
                        resetBlockForm()
                      }
                      setShowBlockForm(prev => !prev)
                    }}
                    className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                  >
                    <i className={`fas ${showBlockForm ? 'fa-times' : 'fa-plus'} mr-2`}></i>
                    {showBlockForm ? 'Hide Form' : 'Add Block'}
                  </button>
                </div>

                {blockSectionError && (
                  <div className="mb-4 bg-error-light border border-error-light rounded-lg p-3 text-sm text-error flex justify-between items-center">
                    <span>{blockSectionError}</span>
                    <button
                      type="button"
                      onClick={() => setShowDistributionModal(true)}
                      className="ml-4 whitespace-nowrap rounded bg-white px-3 py-1 text-xs font-medium text-error border border-error hover:bg-error-50"
                    >
                      Distribute Units
                    </button>
                  </div>
                )}

                
                {showBlockForm && (
                  <div className="mb-6 border border-dashed border-neutral-300 rounded-lg p-6 bg-white">
                    <div className="mb-4">
                      <h4 className="text-base font-semibold text-neutral-900 flex items-center">
                        <i className="fas fa-plus-circle text-primary mr-2"></i>
                        Add New Section
                      </h4>
                      <p className="text-xs text-neutral-600 mt-1">
                        Fill in the details below to create a new section/block
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors.name ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., Tower A"
                          disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                          aria-invalid={!!blockFormErrors.name}
                          aria-describedby={blockFormErrors.name ? 'block-name-error' : undefined}
                        />
                        {blockFormErrors.name && (
                          <p id="block-name-error" className="text-xs text-error mt-1" role="alert">
                            {blockFormErrors.name}
                          </p>
                        )}
                        {!blockFormErrors.name && (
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
                          value={blockForm.number_of_plots > 0 ? blockForm.number_of_plots : ''}
                          min={0}
                          onChange={(e) => {
                            const inputValue = e.target.value
                            // Limit to 4 characters first
                            if (inputValue.length > 4) {
                              return
                            }

                            // Allow empty string
                            if (inputValue === '') {
                              setBlockForm(prev => ({ ...prev, number_of_plots: 0 }))
                              // Clear errors when field is cleared
                              setBlockFormErrors(prev => {
                                const newErrors = { ...prev }
                                delete newErrors.number_of_plots
                                return newErrors
                              })
                              return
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
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors.number_of_plots ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., 10"
                          disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                          onBlur={(e) => {
                            const inputValue = e.target.value.trim()
                            if (inputValue === '') {
                              // If empty on blur, set to 0 and show error
                              setBlockForm(prev => ({ ...prev, number_of_plots: 0 }))
                              setBlockFormErrors(prev => ({ ...prev, number_of_plots: 'Number of units must be at least 1' }))
                            } else {
                              const val = parseInt(inputValue, 10)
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
                            }
                          }}
                        />
                        {blockFormErrors.number_of_plots && (
                          <p className="text-xs text-error mt-1">{blockFormErrors.number_of_plots}</p>
                        )}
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
                                    if (blockFormErrors.grid_rows) {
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
                          value={blockForm.grid_rows > 0 ? blockForm.grid_rows : ''}
                          min={0}
                          onChange={(e) => {
                            // Allow empty string
                            if (e.target.value === '') {
                              handleBlockFieldChange('grid_rows', 0)
                              return
                            }
                            const val = parseInt(e.target.value, 10)
                            if (!isNaN(val) && val >= 0) {
                              handleBlockFieldChange('grid_rows', val)
                            }
                          }}
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors.grid_rows ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., 4"
                          disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                        />
                        {blockFormErrors.grid_rows && (
                          <p className="text-xs text-error mt-1">{blockFormErrors.grid_rows}</p>
                        )}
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
                          value={blockForm.grid_cols > 0 ? blockForm.grid_cols : ''}
                          min={0}
                          onChange={(e) => {
                            // Allow empty string
                            if (e.target.value === '') {
                              handleBlockFieldChange('grid_cols', 0)
                              return
                            }
                            const val = parseInt(e.target.value, 10)
                            if (!isNaN(val) && val >= 0) {
                              handleBlockFieldChange('grid_cols', val)
                            }
                          }}
                          className={`w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${blockFormErrors.grid_cols ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                          placeholder="e.g., 5"
                          disabled={!formData.number_of_plots || formData.number_of_plots < 1}
                        />
                        {blockFormErrors.grid_cols && (
                          <p className="text-xs text-error mt-1">{blockFormErrors.grid_cols}</p>
                        )}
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
                  </div>
                )}

                <div className="space-y-4">
                  
                  {blocks.map((block) => {
                    const edits = blockEdits?.[block.id] || {}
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

                          
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                              Number of Units<span className="text-error"> *</span>
                            </label>
                            <NumberInput
                              value={blockPlots > 0 ? blockPlots : ''}
                              onChange={(e) => {
                                // Strict limit check: max 4 digits
                                if (e.target.value.length > 4) {
                                  return
                                }

                                // Allow empty string
                                if (e.target.value === '') {
                                  updateBlockField(block, 'number_of_plots', 0)
                                  return
                                }

                                const value = parseInt(e.target.value, 10)
                                if (!isNaN(value) && value >= 0) {
                                  updateBlockField(block, 'number_of_plots', value)
                                }
                              }}
                              onBlur={(e) => {
                                const inputValue = e.target.value.trim()
                                if (inputValue === '') {
                                  // If empty on blur, validate and show error if needed
                                  const edits = blockEdits?.[block.id] || {}
                                  const currentValue = edits.number_of_plots !== undefined ? edits.number_of_plots : block.number_of_plots
                                  if (currentValue < 1) {
                                    // Error will be shown by validation
                                  }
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
                            {!blockErrors[`${block.id}_plots`] && blockPlots !== undefined && blockPlots >= MAX_PLOTS && (
                              <p className="text-xs text-error mt-1">You have reached the maximum limit (${MAX_PLOTS})</p>
                            )}
                          </div>

                          
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                              Grid Rows<span className="text-error"> *</span>
                            </label>
                            <NumberInput
                              value={blockRows > 0 ? blockRows : ''}
                              onChange={(e) => {
                                // Strict limit check: max 4 digits
                                if (e.target.value.length > 4) {
                                  return
                                }

                                // Allow empty string
                                if (e.target.value === '') {
                                  updateBlockField(block, 'grid_rows', 0)
                                  return
                                }

                                const value = parseInt(e.target.value, 10)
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
                            {!blockErrors[`${block.id}_grid_rows`] && blockRows !== undefined && blockRows >= MAX_PLOTS && (
                              <p className="text-xs text-error mt-1">You have reached the maximum limit (${MAX_PLOTS})</p>
                            )}
                          </div>

                          
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                              Grid Columns<span className="text-error"> *</span>
                            </label>
                            <NumberInput
                              value={blockCols > 0 ? blockCols : ''}
                              onChange={(e) => {
                                // Strict limit check: max 4 digits
                                if (e.target.value.length > 4) {
                                  return
                                }

                                // Allow empty string
                                if (e.target.value === '') {
                                  updateBlockField(block, 'grid_cols', 0)
                                  return
                                }

                                const value = parseInt(e.target.value, 10)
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
                            {!blockErrors[`${block.id}_grid_cols`] && blockCols !== undefined && blockCols >= MAX_PLOTS && (
                              <p className="text-xs text-error mt-1">You have reached the maximum limit (${MAX_PLOTS})</p>
                            )}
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

                  
                  {newBlocks.map((block, index) => {
                    const capacity = block.grid_rows * block.grid_cols
                    const suggested = block.number_of_plots > 0 ? calculateGridDimensions(block.number_of_plots) : { rows: 0, cols: 0 }
                    const extraSpace = capacity - block.number_of_plots
                    const extraCells = extraSpace > 0 ? extraSpace : 0
                    const extraPercentage = block.number_of_plots > 0 ? (extraSpace / block.number_of_plots) * 100 : 0

                    return (
                      <div key={`new-block-${index}`} className="bg-white border border-primary border-dashed rounded-lg p-4">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded">
                            New Section (Not Saved)
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveNewBlock(index)}
                            className="text-error hover:text-error-dark text-sm font-medium cursor-pointer"
                          >
                            <i className="fas fa-trash mr-2"></i>
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                              Section Name (Block/Tower)<span className="text-error"> *</span>
                            </label>
                            <div className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-neutral-900">
                              {block.name}
                            </div>
                          </div>

                          
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                              Number of Units<span className="text-error"> *</span>
                            </label>
                            <div className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-neutral-900">
                              {block.number_of_plots}
                            </div>
                          </div>

                          
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                              Grid Rows<span className="text-error"> *</span>
                            </label>
                            <div className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-neutral-900">
                              {block.grid_rows}
                            </div>
                          </div>

                          
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                              Grid Columns<span className="text-error"> *</span>
                            </label>
                            <div className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-neutral-900">
                              {block.grid_cols}
                            </div>
                          </div>

                        </div>

                        <div className="mt-4 rounded-lg bg-neutral-50 border border-dashed border-neutral-200 p-3 text-sm text-neutral-700">
                          <p className="font-medium">
                            Grid Capacity: {block.grid_rows}×{block.grid_cols} = {capacity} cells
                          </p>
                          <p className="text-xs text-neutral-600 mt-1">
                            Configured units: {block.number_of_plots}
                            {extraCells > 0 ? ` (${extraCells} extra cells)` : ''}
                          </p>
                          {extraPercentage > 50 && block.number_of_plots > 0 && (
                            <p className="text-xs text-warning mt-1">
                              Consider using {suggested.rows}×{suggested.cols} for a closer fit.
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}

                  
                  {(blocks.length > 0 || newBlocks.length > 0) && (
                    <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4">
                      {(() => {
                        const projectTotalPlots = formData.number_of_plots ?? project?.number_of_plots ?? 0
                        const existingBlockPlots = blocks.reduce((sum, b) => {
                          const bEdits = blockEdits?.[b.id] || {}
                          return sum + (bEdits.number_of_plots ?? b.number_of_plots)
                        }, 0)
                        const newBlockPlots = newBlocks.reduce((sum, b) => sum + b.number_of_plots, 0)
                        const totalBlockPlots = existingBlockPlots + newBlockPlots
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
                          <p className="font-medium">{assignedAgentIds.length} member{assignedAgentIds.length !== 1 ? 's' : ''} assigned to this project</p>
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
                disabled={submitting || !hasActualChanges || hasValidationErrors}
                className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title={
                  !hasActualChanges
                    ? 'No changes to save'
                    : hasValidationErrors
                      ? 'Please fix validation errors before saving'
                      : undefined
                }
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
          </form>
        </div>

        
        {
          project && (
            <UnitDistributionModal
              isOpen={showDistributionModal}
              onClose={() => setShowDistributionModal(false)}
              onConfirm={handleDistributionConfirm}
              projectTotal={formData.number_of_plots ?? project.number_of_plots ?? 0}
              existingBlocks={blocks}
              initialBlockCounts={(() => {
                const counts: Record<string, number> = {}
                blocks.forEach(b => {
                  const edits = blockEdits[b.id]
                  counts[b.id] = edits?.number_of_plots ?? b.number_of_plots
                })
                return counts
              })()}
              initialNewBlocks={newBlocks}
            />
          )
        }
      </div >
    </div >
  )
}
