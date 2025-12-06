import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { ProjectService } from '../services/projectService'
import { unitReleaseRequestService } from '../services/unitReleaseRequestService'
import { QuotationExpiryService } from '../services/quotationExpiryService'
import { useProfile } from '../hooks/useProfile'
import { NumberInput } from './NumberInput'
import { UnitSelectionList } from './UnitSelectionList'
import { useFeatures } from './layout/FeatureProvider'
import { formatDate } from '../utils/dateFormat'
import { validateNotesInput, sanitizeNotesInput } from '../utils/inputSanitizers'
import type { Project, ProjectWithPlots, Plot } from '../types/project'
import type { Json } from '../../supabase/types/database.types'

interface DealQuotationModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  currentProjectName?: string | null
  currentPlotId?: string | null
}

const normalizeLeadPlotIds = (lead?: {
  plot_ids?: string[] | null
  primary_plot_id?: string | null
  plot_id?: string | null
}): string[] => {
  if (lead?.plot_ids && lead.plot_ids.length > 0) {
    return lead.plot_ids.filter(Boolean) as string[]
  }
  if (lead?.primary_plot_id) {
    return [lead.primary_plot_id]
  }
  if (lead?.plot_id) {
    return [lead.plot_id]
  }
  return []
}

export default function DealQuotationModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  currentProjectName,
  currentPlotId
}: DealQuotationModalProps) {
  const { data: profile } = useProfile()
  const { hasFeature } = useFeatures()
  const hasInventoryFeature = hasFeature('inventory_management')
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [projectDetails, setProjectDetails] = useState<ProjectWithPlots | null>(null)
  const [selectedSectionId, setSelectedSectionId] = useState<string>('')
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(new Set())
  const [searchTerm, setSearchTerm] = useState('')
  const [searchField, setSearchField] = useState<'number' | 'size' | 'location'>('number')
  const [quotationAmount, setQuotationAmount] = useState('')
  const [quotationDate, setQuotationDate] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [notes, setNotes] = useState('')
  const [notesError, setNotesError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [loadingUnits, setLoadingUnits] = useState(false)
  const [existingNegotiationUnit, setExistingNegotiationUnit] = useState<Plot | null>(null)
  const [keepExistingUnit, setKeepExistingUnit] = useState(true)
  const [previousUnitIds, setPreviousUnitIds] = useState<Set<string>>(new Set())
  const [initialValues, setInitialValues] = useState<{
    projectId: string
    amount: string
    date: string
    expiryDate: string
    notes: string
    unitIds: Set<string>
  } | null>(null)

  useEffect(() => {
    if (isOpen && profile) {
      void loadProjects()
      // Check for existing unit from negotiation stage
      void loadExistingNegotiationUnit()
      // Set today's date as default for quotation date
      const today = new Date().toISOString().split('T')[0]
      setQuotationDate(today)

      // Check for expired quotation when modal opens
      void QuotationExpiryService.checkAndProcessExpiredQuotation(leadId).then((wasProcessed) => {
        if (wasProcessed) {
          // Refresh lead data if expiry was processed
          onSuccess()
        }
      }).catch((error) => {
        console.error('Error checking quotation expiry:', error)
      })
    } else {
      setSelectedProjectId('')
      setProjectDetails(null)
      setSelectedSectionId('')
      setSelectedUnitIds(new Set())
      setSearchTerm('')
      setQuotationAmount('')
      setQuotationDate('')
      setExpiryDate('')
      setNotes('')
      setNotesError(null)
      setExistingNegotiationUnit(null)
      setKeepExistingUnit(true)
      setPreviousUnitIds(new Set())
      setInitialValues(null)
    }
  }, [isOpen, profile, currentPlotId])

  // Load project details when project is selected
  useEffect(() => {
    const loadProjectDetails = async () => {
      if (!selectedProjectId || !profile || !hasInventoryFeature) {
        setProjectDetails(null)
        setSelectedSectionId('')
        return
      }

      setLoadingUnits(true)
      try {
        const details = await ProjectService.getProject(selectedProjectId, profile)
        setProjectDetails(details)

        // If existing negotiation unit is in this project, pre-select it
        if (existingNegotiationUnit && existingNegotiationUnit.project_id === selectedProjectId) {
          if (!selectedUnitIds.has(existingNegotiationUnit.id) && keepExistingUnit) {
            setSelectedUnitIds(new Set([existingNegotiationUnit.id]))
          }
          if (existingNegotiationUnit.block_id) {
            setSelectedSectionId(existingNegotiationUnit.block_id)
          }
        } else if (details.blocks?.length > 0) {
          setSelectedSectionId(details.blocks[0].id)
        } else {
          setSelectedSectionId('')
        }
      } catch (error) {
        console.error('Error loading project details:', error)
      } finally {
        setLoadingUnits(false)
      }
    }

    void loadProjectDetails()
  }, [selectedProjectId, profile, hasInventoryFeature, existingNegotiationUnit, keepExistingUnit, selectedUnitIds])

  const sectionOptions = useMemo(() => {
    if (!projectDetails?.blocks?.length) {
      return []
    }
    return projectDetails.blocks
  }, [projectDetails])

  const filteredUnits = useMemo(() => {
    if (!projectDetails) return []

    return projectDetails.plots.filter(plot => {
      const matchesSection = selectedSectionId ? plot.block_id === selectedSectionId : true
      const normalizedTerm = searchTerm.trim().toLowerCase()
      const matchesSearch = normalizedTerm
        ? (() => {
            if (searchField === 'number') {
              return plot.plot_number.toLowerCase().includes(normalizedTerm)
            }
            if (searchField === 'size') {
              return (plot.plot_size || '').toLowerCase().includes(normalizedTerm)
            }
            return (plot.unit_location || '').toLowerCase().includes(normalizedTerm)
          })()
        : true
      // Show available units, units already selected (including previous quotation units),
      // or existing negotiation unit
      // Also show units that are on hold (they might be from previous quotation)
      const isAvailableOrSelected =
        plot.status === 'available' ||
        plot.status === 'hold' ||
        plot.status === 'strong_hold' ||
        selectedUnitIds.has(plot.id) ||
        (existingNegotiationUnit?.id === plot.id && keepExistingUnit)
      return matchesSection && matchesSearch && isAvailableOrSelected
    })
  }, [projectDetails, selectedSectionId, searchTerm, selectedUnitIds, existingNegotiationUnit, keepExistingUnit])

  const selectedUnits = useMemo(
    () => filteredUnits.filter(plot => selectedUnitIds.has(plot.id)),
    [filteredUnits, selectedUnitIds]
  )

  // Check if values have changed from initial values
  const hasValuesChanged = useMemo(() => {
    if (!initialValues) return true // If no initial values, allow save

    const currentProjectId = selectedProjectId
    const currentAmount = quotationAmount
    const currentDate = quotationDate
    const currentExpiryDate = expiryDate
    const currentNotes = notes.trim()
    const currentUnitIds = selectedUnitIds

    // Compare all values
    const projectChanged = currentProjectId !== initialValues.projectId
    const amountChanged = currentAmount !== initialValues.amount
    const dateChanged = currentDate !== initialValues.date
    const expiryChanged = currentExpiryDate !== initialValues.expiryDate
    const notesChanged = currentNotes !== initialValues.notes
    
    // Compare unit IDs (Set comparison)
    const unitIdsChanged = 
      currentUnitIds.size !== initialValues.unitIds.size ||
      Array.from(currentUnitIds).some(id => !initialValues.unitIds.has(id)) ||
      Array.from(initialValues.unitIds).some(id => !currentUnitIds.has(id))

    return projectChanged || amountChanged || dateChanged || expiryChanged || notesChanged || unitIdsChanged
  }, [initialValues, selectedProjectId, quotationAmount, quotationDate, expiryDate, notes, selectedUnitIds])

  const handleUnitToggle = (unitId: string) => {
    const newSelectedIds = new Set(selectedUnitIds)
    if (newSelectedIds.has(unitId)) {
      newSelectedIds.delete(unitId)
    } else {
      newSelectedIds.add(unitId)
    }
    setSelectedUnitIds(newSelectedIds)
  }

  useEffect(() => {
    if (isOpen && currentProjectName && projects.length > 0) {
      // Try to find project by current name
      const project = projects.find(p => p.name === currentProjectName)
      if (project) {
        setSelectedProjectId(project.id)
      }
    }
  }, [isOpen, currentProjectName, projects])

  const loadExistingNegotiationUnit = async () => {
    if (!hasInventoryFeature || !currentPlotId) {
      setExistingNegotiationUnit(null)
      setKeepExistingUnit(true)
      return
    }

    try {
      // Get current deal stage to check if we're coming from negotiation
      const { data: currentLead } = await supabase
        .from('leads')
        .select('deal_stage, plot_id, primary_plot_id, plot_ids')
        .eq('id', leadId)
        .single()

      // Only load existing unit if coming from negotiation stage
      const normalizedPlotIds = normalizeLeadPlotIds(currentLead || undefined)

      if (currentLead?.deal_stage === 'Negotiation' && normalizedPlotIds.length > 0) {
        const { data: unitData } = await supabase
          .from('plots')
          .select('id, plot_number, status, hold_by, project_id, block_id')
          .eq('id', normalizedPlotIds[0])
          .single()

        if (unitData) {
          setExistingNegotiationUnit(unitData as Plot)
          setKeepExistingUnit(true) // Default to keeping existing unit
          
          // Pre-select this unit in the selectedUnitIds
          setSelectedUnitIds(new Set([unitData.id]))
        }
      } else {
        setExistingNegotiationUnit(null)
        setKeepExistingUnit(true)
      }
    } catch (error) {
      console.error('Error loading existing negotiation unit:', error)
      setExistingNegotiationUnit(null)
      setKeepExistingUnit(true)
    }
  }

  const loadInitialValues = async (fetchedProjects?: Project[]) => {
    if (!hasInventoryFeature) {
      // For non-inventory mode, just track project and amount
      try {
        const { data: currentLead } = await supabase
          .from('leads')
          .select('project_interested, deal_value')
          .eq('id', leadId)
          .single()

        let initialProjectId = ''
        if (currentLead?.project_interested && fetchedProjects) {
          const project = fetchedProjects.find(p => p.name === currentLead.project_interested)
          if (project) {
            initialProjectId = project.id
          }
        }

        setInitialValues({
          projectId: initialProjectId,
          amount: currentLead?.deal_value ? String(currentLead.deal_value) : '',
          date: '',
          expiryDate: '',
          notes: '',
          unitIds: new Set()
        })
      } catch (error) {
        console.error('Error loading initial values:', error)
        setInitialValues(null)
      }
      return
    }

    try {
      // Get quotation timeline event for existing data
      const events = await timelineService.getLeadTimelineEvents(leadId)
      const quotationEvent = events.find(
        (event) =>
          event.title === 'Deal Stage Changed to Quotation' &&
          event.metadata &&
          typeof event.metadata === 'object' &&
          'new_stage' in event.metadata &&
          event.metadata.new_stage === 'Quotation'
      )

      let initialProjectId = ''
      let initialAmount = ''
      let initialDate = ''
      let initialExpiryDate = ''
      let initialNotes = ''
      let initialUnitIds = new Set<string>()

      if (quotationEvent?.metadata && typeof quotationEvent.metadata === 'object') {
        const metadata = quotationEvent.metadata as Record<string, unknown>
        
        // Get project
        const projectName = metadata.project_name as string | undefined
        if (projectName && fetchedProjects) {
          const project = fetchedProjects.find(p => p.name === projectName)
          if (project) {
            initialProjectId = project.id
          }
        }

        // Get amount and dates
        initialAmount = metadata.quotation_amount ? String(metadata.quotation_amount) : ''
        initialDate = metadata.quotation_date ? String(metadata.quotation_date) : ''
        initialExpiryDate = metadata.expiry_date ? String(metadata.expiry_date) : ''
        initialNotes = metadata.notes ? String(metadata.notes) : ''

        // Get unit IDs
        const unitIds = metadata.selected_unit_ids as string[] | undefined
        if (unitIds && unitIds.length > 0) {
          initialUnitIds = new Set(unitIds)
        }
      } else {
        // If no quotation event, use current lead values
        const { data: currentLead } = await supabase
          .from('leads')
          .select('project_interested, deal_value')
          .eq('id', leadId)
          .single()

        if (currentLead?.project_interested && fetchedProjects) {
          const project = fetchedProjects.find(p => p.name === currentLead.project_interested)
          if (project) {
            initialProjectId = project.id
          }
        }
        initialAmount = currentLead?.deal_value ? String(currentLead.deal_value) : ''
      }

      setInitialValues({
        projectId: initialProjectId,
        amount: initialAmount,
        date: initialDate,
        expiryDate: initialExpiryDate,
        notes: initialNotes,
        unitIds: initialUnitIds
      })
    } catch (error) {
      console.error('Error loading initial values:', error)
      setInitialValues(null)
    }
  }

  const loadPreviousQuotationUnits = async (fetchedProjects?: Project[]) => {
    if (!hasInventoryFeature) return

    // Use provided projects or state projects
    const projectsToUse = fetchedProjects || projects
    if (projectsToUse.length === 0) return

    try {
      // Get latest quotation timeline event to find previous units
      const events = await timelineService.getLeadTimelineEvents(leadId)
      const latestQuotationEvent = events.find(
        (event) =>
          event.title === 'Deal Stage Changed to Quotation' &&
          event.metadata &&
          typeof event.metadata === 'object' &&
          'new_stage' in event.metadata &&
          event.metadata.new_stage === 'Quotation' &&
          'selected_unit_ids' in event.metadata
      )

      if (latestQuotationEvent && latestQuotationEvent.metadata && typeof latestQuotationEvent.metadata === 'object') {
        const metadata = latestQuotationEvent.metadata as Record<string, unknown>
        const previousUnitIds = metadata.selected_unit_ids as string[] | undefined
        
        if (previousUnitIds && previousUnitIds.length > 0) {
          // Store previous unit IDs to track removals
          const previousIdsSet = new Set(previousUnitIds)
          setPreviousUnitIds(previousIdsSet)
          
          // Pre-select previous quotation units
          setSelectedUnitIds(prev => {
            const newSet = new Set(prev)
            previousUnitIds.forEach(unitId => {
              newSet.add(unitId)
            })
            return newSet
          })

          // Load project details if we have a unit ID
          if (previousUnitIds.length > 0) {
            try {
              const { data: unitData } = await supabase
                .from('plots')
                .select('project_id')
                .eq('id', previousUnitIds[0])
                .single()

              if (unitData?.project_id) {
                // Find and set the project if not already set
                const project = projectsToUse.find(p => p.id === unitData.project_id)
                if (project) {
                  // Only set project if no project is currently selected
                  setSelectedProjectId(prevId => prevId || project.id)
                }
              }
            } catch (unitError) {
              console.error('Error loading project from previous quotation unit:', unitError)
            }
          }
        }
      }
    } catch (error) {
      console.error('Error loading previous quotation units:', error)
      // Don't block the modal if this fails
    }
  }

  const loadProjects = async () => {
    if (!profile) return
    
    setLoadingProjects(true)
    try {
      const fetchedProjects = await ProjectService.getProjects(profile)
      setProjects(fetchedProjects)

      // Try to find project by current name
      if (currentProjectName) {
        const project = fetchedProjects.find(p => p.name === currentProjectName)
        if (project) {
          setSelectedProjectId(project.id)
        }
      } else if (fetchedProjects.length === 1) {
        setSelectedProjectId(fetchedProjects[0].id)
      }

      // After projects are loaded, load previous quotation units
      // This ensures we can find the project for previous units
      await loadPreviousQuotationUnits(fetchedProjects)

      // Load initial values for comparison
      await loadInitialValues(fetchedProjects)
    } catch (error) {
      console.error('Error loading projects:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to load projects',
        icon: 'error',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
    } finally {
      setLoadingProjects(false)
    }
  }

  const handleSave = async () => {
    if (!selectedProjectId) {
      await Swal.fire({
        title: 'Project Required!',
        text: 'Please select a project for the quotation.',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    if (!quotationAmount || isNaN(Number(quotationAmount)) || Number(quotationAmount) <= 0) {
      await Swal.fire({
        title: 'Invalid Amount!',
        text: 'Please enter a valid quotation amount greater than 0.',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    if (!quotationDate) {
      await Swal.fire({
        title: 'Quotation Date Required!',
        text: 'Please select a quotation date.',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    // Validate expiry date if provided
    if (expiryDate) {
      const formattedQuotationDate = quotationDate.includes('-') ? quotationDate :
        new Date(quotationDate).toISOString().split('T')[0]
      const formattedExpiryDate = expiryDate.includes('-') ? expiryDate :
        new Date(expiryDate).toISOString().split('T')[0]
      
      if (formattedExpiryDate < formattedQuotationDate) {
        await Swal.fire({
          title: 'Invalid Expiry Date!',
          text: 'Expiry date must be on or after the quotation date.',
          icon: 'warning',
          didOpen: () => {
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10000'
            }
          }
        })
        return
      }
    }

    setIsSaving(true)
    try {
      // Get current deal data
      const { data: currentLead } = await supabase
        .from('leads')
        .select('deal_stage, project_interested, deal_value, plot_id, primary_plot_id, plot_ids')
        .eq('id', leadId)
        .single()

      const oldStage = currentLead?.deal_stage || 'Not Set'
      const oldProject = currentLead?.project_interested || null
      
      const selectedProject = projects.find(p => p.id === selectedProjectId)
      if (!selectedProject) {
        throw new Error('Selected project not found')
      }

      // Format dates
      const formattedQuotationDate = quotationDate.includes('-') ? quotationDate :
        new Date(quotationDate).toISOString().split('T')[0]
      const formattedExpiryDate = expiryDate ? (expiryDate.includes('-') ? expiryDate :
        new Date(expiryDate).toISOString().split('T')[0]) : null

      // Get current user info
      const savedSession = localStorage.getItem('user_session')
      interface UserSession {
        user_id: string
        name?: string
      }
      let userName = 'Unknown User'
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession) as UserSession
          if (parsed.user_id) {
            const { data: userProfile } = await supabase
              .from('users')
              .select('name')
              .eq('id', parsed.user_id)
              .single()
            if (userProfile?.name) {
              userName = userProfile.name
            }
          }
        } catch (e) {
          console.error('Error getting user name:', e)
        }
      }

      // Handle existing negotiation unit: release if not keeping it
      if (hasInventoryFeature && existingNegotiationUnit && !keepExistingUnit) {
        // Remove from selected units if it was selected
        if (selectedUnitIds.has(existingNegotiationUnit.id)) {
          selectedUnitIds.delete(existingNegotiationUnit.id)
          setSelectedUnitIds(new Set(selectedUnitIds))
        }

        // Release the unit back to available
        try {
          const { error: releaseError } = await supabase
            .from('plots')
            .update({
              status: 'available',
              hold_by: null,
              updated_at: new Date().toISOString()
            })
            .eq('id', existingNegotiationUnit.id)

          if (releaseError) {
            console.error('Error releasing existing negotiation unit:', releaseError)
            // Continue anyway, don't block the quotation
          }
        } catch (releaseError) {
          console.error('Error releasing existing negotiation unit:', releaseError)
          // Continue anyway, don't block the quotation
        }
      }

      // Handle unit selection and hold status if inventory feature is enabled
      // If keeping existing unit, make sure it's included
      const finalSelectedUnitIds = new Set(selectedUnitIds)
      if (hasInventoryFeature && existingNegotiationUnit && keepExistingUnit) {
        finalSelectedUnitIds.add(existingNegotiationUnit.id)
      }
      
      // Release units that were previously selected but are now removed
      if (hasInventoryFeature && previousUnitIds.size > 0) {
        // Find units that were in previous selection but not in current selection
        const unitsToRelease: string[] = []
        previousUnitIds.forEach(unitId => {
          // Don't release if it's the existing negotiation unit (handled separately above)
          if (existingNegotiationUnit && unitId === existingNegotiationUnit.id) {
            return // Skip, handled above
          }
          if (!finalSelectedUnitIds.has(unitId)) {
            unitsToRelease.push(unitId)
          }
        })

        // Release removed units
        if (unitsToRelease.length > 0) {
          const releasedUnits: string[] = []
          const failedUnits: string[] = []

          for (const unitId of unitsToRelease) {
            try {
              // Check unit status before releasing (only release if on hold)
              const { data: unitData } = await supabase
                .from('plots')
                .select('plot_number, status')
                .eq('id', unitId)
                .single()

              if (unitData && (unitData.status === 'hold' || unitData.status === 'strong_hold')) {
                const { error: releaseError } = await supabase
                  .from('plots')
                  .update({
                    status: 'available',
                    hold_by: null,
                    updated_at: new Date().toISOString()
                  })
                  .eq('id', unitId)

                if (releaseError) {
                  console.error(`Error releasing removed unit ${unitId}:`, releaseError)
                  failedUnits.push(unitData.plot_number || unitId)
                } else {
                  releasedUnits.push(unitData.plot_number || unitId)
                }
              } else if (unitData && unitData.status === 'sold') {
                // Unit already sold, don't try to release
                console.log(`Unit ${unitData.plot_number} already sold, skipping release`)
              }
            } catch (releaseError) {
              console.error(`Error processing unit ${unitId} for release:`, releaseError)
              failedUnits.push(unitId)
            }
          }

          if (releasedUnits.length > 0 || failedUnits.length > 0) {
            console.log(
              `Released ${releasedUnits.length} removed unit(s) from quotation. ` +
              `Failed: ${failedUnits.length}`
            )
          }
        }
      }
      
      const selectedUnitIdsArray = Array.from(finalSelectedUnitIds)
      const primaryUnitId = selectedUnitIdsArray.length > 0 ? selectedUnitIdsArray[0] : null

      if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
        // First, validate all units before setting to hold
        // Skip validation for existing negotiation unit if we're keeping it
        const unitValidationErrors: string[] = []
        const validUnits: string[] = []
        
        // Check for pending release requests for all units at once
        const pendingRequests = await unitReleaseRequestService.checkPendingReleaseRequests(selectedUnitIdsArray)
        
        for (const unitId of selectedUnitIdsArray) {
          // Skip validation for existing negotiation unit if keeping it
          if (existingNegotiationUnit?.id === unitId && keepExistingUnit) {
            validUnits.push(unitId)
            continue
          }
          try {
            // Check for pending release request
            if (pendingRequests.has(unitId)) {
              const request = pendingRequests.get(unitId)!
              unitValidationErrors.push(`Unit ${request.plot_number}: Has pending release request (${request.reason})`)
              continue
            }

            // Fetch latest unit data to check status
            const { data: unitData, error: unitFetchError } = await supabase
              .from('plots')
              .select('plot_number, status, hold_by')
              .eq('id', unitId)
              .single()

            if (unitFetchError || !unitData) {
              unitValidationErrors.push(`Unit ${unitId}: Not found`)
              continue
            }

            // Check if unit is already sold
            if (unitData.status === 'sold') {
              unitValidationErrors.push(`Unit ${unitData.plot_number}: Already sold`)
              continue
            }

            // Check if unit is held by someone else
            if (
              (unitData.status === 'hold' || unitData.status === 'strong_hold') &&
              unitData.hold_by &&
              unitData.hold_by.trim() !== userName.trim()
            ) {
              unitValidationErrors.push(`Unit ${unitData.plot_number}: Already held by ${unitData.hold_by}`)
              continue
            }

            // Unit is valid for hold
            validUnits.push(unitId)
          } catch (validationError) {
            console.error(`Error validating unit ${unitId}:`, validationError)
            unitValidationErrors.push(`Unit ${unitId}: Validation failed`)
          }
        }

        // If there are validation errors, show them to the user
        if (unitValidationErrors.length > 0) {
          const errorMessage = unitValidationErrors.length === selectedUnitIdsArray.length
            ? `Cannot proceed: All selected units have issues:\n${unitValidationErrors.join('\n')}`
            : `Some units cannot be put on hold:\n${unitValidationErrors.join('\n')}\n\nContinue with valid units only?`

          if (unitValidationErrors.length === selectedUnitIdsArray.length) {
            // All units failed - don't proceed
            await Swal.fire({
              title: 'Unit Validation Failed!',
              html: errorMessage.replace(/\n/g, '<br>'),
              icon: 'error',
              didOpen: () => {
                const container = document.querySelector('.swal2-container') as HTMLElement
                if (container) {
                  container.style.zIndex = '10000'
                }
              }
            })
            setIsSaving(false)
            return
          } else {
            // Some units failed - ask user if they want to continue with valid ones
            const result = await Swal.fire({
              title: 'Some Units Cannot Be Held',
              html: errorMessage.replace(/\n/g, '<br>'),
              icon: 'warning',
              showCancelButton: true,
              confirmButtonText: 'Continue with Valid Units',
              cancelButtonText: 'Cancel',
              didOpen: () => {
                const container = document.querySelector('.swal2-container') as HTMLElement
                if (container) {
                  container.style.zIndex = '10000'
                }
              }
            })

            if (!result.isConfirmed) {
              setIsSaving(false)
              return
            }

            // Update selectedUnitIds to only include valid units
            selectedUnitIdsArray.length = 0
            selectedUnitIdsArray.push(...validUnits)
            setSelectedUnitIds(new Set(validUnits))
          }
        }

        // Set all valid units to hold status with current user name
        const unitsUpdated: string[] = []
        const unitsFailed: string[] = []

        if (!profile) {
          throw new Error('User profile not found')
        }

        for (const unitId of validUnits) {
          try {
            await ProjectService.updatePlot(
              unitId,
              {
                status: 'hold',
                hold_by: userName,
                hold_valid_till: formattedExpiryDate
                  ? new Date(`${formattedExpiryDate}T00:00:00Z`).toISOString()
                  : null
              },
              profile
            )
            unitsUpdated.push(unitId)
          } catch (unitError) {
            console.error(`Error setting unit ${unitId} to hold:`, unitError)
            unitsFailed.push(unitId)
          }
        }

        // If some units failed to update, show warning but continue
        if (unitsFailed.length > 0 && unitsUpdated.length === 0) {
          // All units failed to update - this is critical
          throw new Error(`Failed to set units to hold. Please try again.`)
        } else if (unitsFailed.length > 0) {
          console.warn(`Some units failed to update: ${unitsFailed.join(', ')}`)
        }
      }

      // Update deal stage, project, deal value, and primary unit
      const updatePayload: {
        deal_stage: string
        project_interested: string
        deal_value: number
        plot_id?: string | null
        primary_plot_id?: string | null
        plot_ids?: string[]
      } = {
        deal_stage: 'Quotation',
        project_interested: selectedProject.name,
        deal_value: Number(quotationAmount)
      }

      if (hasInventoryFeature) {
        updatePayload.plot_id = primaryUnitId || null
        updatePayload.primary_plot_id = primaryUnitId || null
        updatePayload.plot_ids = selectedUnitIdsArray
      } else {
        updatePayload.plot_id = null
        updatePayload.primary_plot_id = null
        updatePayload.plot_ids = []
      }

      const { error } = await supabase
        .from('leads')
        .update(updatePayload)
        .eq('id', leadId)

      if (error) throw error

      // Create timeline event
      try {
        // Format dates to DD/MM/YYYY for description
        const formatDateForDescription = (dateStr: string): string => {
          if (!dateStr) return dateStr
          // If already in YYYY-MM-DD format, convert to DD/MM/YYYY
          if (dateStr.includes('-') && dateStr.match(/^\d{4}-\d{2}-\d{2}/)) {
            const [year, month, day] = dateStr.split('-')
            return `${day}/${month}/${year}`
          }
          // Otherwise, try to format using formatDate utility
          try {
            return formatDate(new Date(dateStr))
          } catch {
            return dateStr
          }
        }

        let description = `Deal stage changed from "${oldStage}" to "Quotation" by ${userName}. Project: ${selectedProject.name}. Quotation Amount: ₹${Number(quotationAmount).toLocaleString('en-IN')}. Quotation Date: ${formatDateForDescription(formattedQuotationDate)}.`
        if (formattedExpiryDate) {
          description += ` Expiry Date: ${formatDateForDescription(formattedExpiryDate)}.`
        }
        if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
          // Get unit numbers for selected units
          const unitNumbers: string[] = []
          for (const unitId of selectedUnitIdsArray) {
            const unit = projectDetails?.plots.find(p => p.id === unitId)
            if (unit) {
              unitNumbers.push(unit.plot_number)
            }
          }
          if (unitNumbers.length > 0) {
            description += ` Units on hold: ${unitNumbers.join(', ')}.`
          }
        }
        if (notes.trim()) {
          description += ` Notes: ${notes.trim()}`
        }

        const metadata: Record<string, unknown> = {
          old_stage: oldStage,
          new_stage: 'Quotation',
          field: 'deal_stage',
          changed_by: userName,
          project_name: selectedProject.name,
          old_project: oldProject,
          quotation_amount: Number(quotationAmount),
          quotation_date: formattedQuotationDate,
          expiry_date: formattedExpiryDate,
          notes: notes.trim() || null
        }

        // Store selected unit IDs in metadata for Negotiation modal
        if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
          metadata.selected_unit_ids = selectedUnitIdsArray
          metadata.primary_unit_id = primaryUnitId
          // Get unit details from projectDetails
          const unitsOnHoldData: Array<{
            id: string
            plot_number: string
            status: string
            hold_by: string
            hold_valid_till?: string | null
          }> = []
          for (const unitId of selectedUnitIdsArray) {
            const unit = projectDetails?.plots.find(p => p.id === unitId)
            if (unit) {
              unitsOnHoldData.push({
                id: unit.id,
                plot_number: unit.plot_number,
                status: 'hold',
                hold_by: userName,
                hold_valid_till: formattedExpiryDate || null
              })

              // Update hold_valid_till using ProjectService to ensure timeline events are created
              if (profile) {
                try {
                  await ProjectService.updatePlot(
                    unit.id,
                    {
                      hold_valid_till: formattedExpiryDate
                        ? new Date(`${formattedExpiryDate}T00:00:00Z`).toISOString()
                        : null
                    },
                    profile
                  )
                } catch (unitUpdateError) {
                  console.error(`Error updating hold expiry for unit ${unit.id}:`, unitUpdateError)
                }
              }
            }
          }
          metadata.units_on_hold = unitsOnHoldData
        }

        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Stage Changed to Quotation',
          description,
          metadata: metadata as Json,
          priority: 'normal',
          is_private: false
        })

        // Dispatch custom event to notify timeline components to refresh
        window.dispatchEvent(new CustomEvent('timelineEventCreated', {
          detail: { leadId: leadId, eventId }
        }))

        // Add note with quotation details
        if (eventId) {
          try {
            // Format dates to DD/MM/YYYY for note content
            const formatDateForNote = (dateStr: string): string => {
              if (!dateStr) return dateStr
              // If already in YYYY-MM-DD format, convert to DD/MM/YYYY
              if (dateStr.includes('-') && dateStr.match(/^\d{4}-\d{2}-\d{2}/)) {
                const [year, month, day] = dateStr.split('-')
                return `${day}/${month}/${year}`
              }
              // Otherwise, try to format using formatDate utility
              try {
                return formatDate(new Date(dateStr))
              } catch {
                return dateStr
              }
            }

            let noteContent = `Quotation Details:\n`
            noteContent += `• Project: ${selectedProject.name}\n`
            noteContent += `• Amount: ₹${Number(quotationAmount).toLocaleString('en-IN')}\n`
            noteContent += `• Date: ${formatDateForNote(formattedQuotationDate)}\n`
            if (formattedExpiryDate) {
              noteContent += `• Expiry Date: ${formatDateForNote(formattedExpiryDate)}\n`
            }
            if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
              // Get unit numbers for selected units
              const unitNumbers: string[] = []
              for (const unitId of selectedUnitIdsArray) {
                const unit = projectDetails?.plots.find(p => p.id === unitId)
                if (unit) {
                  unitNumbers.push(unit.plot_number)
                }
              }
              if (unitNumbers.length > 0) {
                noteContent += `• Units on Hold: ${unitNumbers.join(', ')}\n`
                noteContent += `• Hold By: ${userName}\n`
              }
            }
            if (notes.trim()) {
              noteContent += `• Notes: ${notes.trim()}\n`
            }
            await timelineService.addTimelineNote({
              event_id: eventId,
              content: noteContent,
              is_private: false
            })
          } catch (noteError) {
            console.error('Error adding timeline note:', noteError)
          }
        }
      } catch (timelineError) {
        console.error('Error creating timeline event:', timelineError)
      }

      onClose()
      onSuccess()

      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Quotation details saved successfully.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          didOpen: () => {
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10001'
            }
          }
        })
      }, 300)
    } catch (error) {
      console.error('Error updating deal:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update deal. Please try again.',
        icon: 'error',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setSelectedProjectId('')
    setQuotationAmount('')
    setQuotationDate('')
    setExpiryDate('')
    setNotes('')
    setNotesError(null)
    onClose()
  }

  if (!isOpen) return null

  const today = new Date().toISOString().split('T')[0]

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={handleCancel}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-4xl mx-4 border border-neutral-200 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-neutral-200 sticky top-0 bg-white z-10">
          <h2 className="text-2xl font-semibold text-neutral-800">Create Quotation</h2>
          <button
            onClick={handleCancel}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded cursor-pointer"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Project Selection */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              <i className="fas fa-building mr-2 text-primary"></i>
              Select Project <span className="text-error">*</span>
            </label>
            <div className="relative">
              {loadingProjects ? (
                <div className="w-full px-4 py-2 border-2 border-neutral-200 rounded-lg bg-neutral-50 flex items-center justify-center">
                  <i className="fas fa-spinner fa-spin mr-2 text-primary"></i>
                  <span className="text-neutral-600">Loading projects...</span>
                </div>
              ) : (
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                    backgroundPosition: 'right 0.5rem center',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '1.2em 1.2em'
                  }}
                >
                  <option value="">Select a project</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-500">Select or change the project for quotation</p>
          </div>

          {/* Existing Negotiation Unit Section */}
          {hasInventoryFeature && existingNegotiationUnit && (
            <div className="border-t border-neutral-200 pt-6 space-y-4">
              <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-neutral-800 mb-1">
                      <i className="fas fa-info-circle mr-2 text-warning"></i>
                      Existing Unit from Negotiation Stage
                    </h3>
                    <p className="text-xs text-neutral-600 mb-2">
                      Unit <strong>{existingNegotiationUnit.plot_number}</strong> is currently on hold from the Negotiation stage.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepExistingUnit}
                        onChange={(e) => {
                          setKeepExistingUnit(e.target.checked)
                          const newSelectedIds = new Set(selectedUnitIds)
                          if (e.target.checked) {
                            newSelectedIds.add(existingNegotiationUnit.id)
                          } else {
                            newSelectedIds.delete(existingNegotiationUnit.id)
                          }
                          setSelectedUnitIds(newSelectedIds)
                        }}
                        className="w-4 h-4 text-primary border-primary rounded focus:ring-primary cursor-pointer"
                      />
                      <span className="ml-2 text-sm text-neutral-700">
                        Keep this unit in the quotation
                      </span>
                    </label>
                  </div>
                  {!keepExistingUnit && (
                    <span className="text-xs text-warning font-medium">
                      Unit will be released when quotation is saved
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Unit Selection Section (Only if inventory feature is enabled) */}
          {hasInventoryFeature && selectedProjectId && projectDetails && (
            <div className={`border-t border-neutral-200 pt-6 space-y-4 ${existingNegotiationUnit ? 'mt-0' : ''}`}>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-neutral-700">
                  <i className="fas fa-layer-group mr-2 text-primary"></i>
                  Select Units {existingNegotiationUnit && keepExistingUnit ? '(Existing unit included)' : '(Optional)'} - Will be set to Hold
                </label>
                {selectedUnitIds.size > 0 && (
                  <span className="text-xs text-neutral-500">
                    {selectedUnitIds.size} unit{selectedUnitIds.size !== 1 ? 's' : ''} selected
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Section/Search Column */}
                <div className="space-y-4">
                  {sectionOptions.length > 0 && (
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-2">Section</label>
                      <select
                        value={selectedSectionId}
                        onChange={(e) => setSelectedSectionId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                        style={{
                          backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                          backgroundPosition: 'right 0.5rem center',
                          backgroundRepeat: 'no-repeat',
                          backgroundSize: '1em 1em'
                        }}
                      >
                        <option value="">All Sections</option>
                        {sectionOptions.map(section => (
                          <option key={section.id} value={section.id}>
                            {section.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-2">Search Units</label>
                    <div className="space-y-2">
                      <select
                        value={searchField}
                        onChange={(e) => setSearchField(e.target.value as 'number' | 'size' | 'location')}
                        className="w-full px-3 py-2 text-sm border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary bg-white font-medium"
                      >
                        <option value="number">Unit Number</option>
                        <option value="size">Unit Size</option>
                        <option value="location">Unit Location</option>
                      </select>
                      <div className="relative">
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder={
                            searchField === 'number'
                              ? 'Search by unit number'
                              : searchField === 'size'
                                ? 'Search by unit size'
                                : 'Search by unit location'
                          }
                          className="w-full px-3 py-2 text-sm border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                        />
                        <i className="fas fa-search absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
                      </div>
                    </div>
                  </div>

                  {/* Selected Units List */}
                  {selectedUnits.length > 0 && (
                    <div className="bg-primary/5 border border-primary/20 rounded-lg p-3">
                      <div className="text-xs font-semibold text-neutral-700 mb-2">Selected Units:</div>
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {selectedUnits.map(unit => (
                          <div
                            key={unit.id}
                            className="flex items-center justify-between text-xs bg-white border border-primary/30 rounded px-2 py-1"
                          >
                            <span className="font-medium text-neutral-900">{unit.plot_number}</span>
                            <button
                              type="button"
                              onClick={() => handleUnitToggle(unit.id)}
                              className="text-error hover:text-error-dark cursor-pointer"
                            >
                              <i className="fas fa-times"></i>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Units Grid Column */}
                <div className="lg:col-span-2">
                  {loadingUnits ? (
                    <div className="flex items-center justify-center py-8 text-neutral-500">
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      <span>Loading units...</span>
                    </div>
                  ) : (
                    <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-3">
                      <div className="text-xs text-neutral-500 mb-2">
                        Click on available units to select/deselect
                      </div>
                      {filteredUnits.length > 0 ? (
                        <div className="max-h-64 overflow-y-auto pr-1">
                          <UnitSelectionList
                            units={filteredUnits}
                            selectionMode="multiple"
                            selectedUnitIds={selectedUnitIds}
                            onSelect={handleUnitToggle}
                            holdFallbackDate={quotationDate || undefined}
                          />
                        </div>
                      ) : (
                        <div className="text-center py-8 text-neutral-500 text-sm">
                          No units found
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Quotation Amount */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <span className="text-success font-semibold mr-2">₹</span>
                Quotation Amount <span className="text-error">*</span>
              </label>
              <NumberInput
                value={quotationAmount}
                onChange={(e) => setQuotationAmount(e.target.value)}
                placeholder="Enter amount"
                className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
              <p className="mt-1 text-xs text-neutral-500">Enter the quotation amount</p>
            </div>

            {/* Quotation Date */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <i className="fas fa-calendar mr-2 text-info"></i>
                Quotation Date <span className="text-error">*</span>
              </label>
              <input
                type="date"
                value={quotationDate}
                onChange={(e) => setQuotationDate(e.target.value)}
                max={today}
                className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
              <p className="mt-1 text-xs text-neutral-500">Date when quotation is created</p>
            </div>

            {/* Expiry Date */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <i className="fas fa-calendar-times mr-2 text-warning"></i>
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                min={quotationDate || today}
                className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
              <p className="mt-1 text-xs text-neutral-500">Date when quotation expires (optional)</p>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              <i className="fas fa-sticky-note mr-2 text-neutral-500"></i>
              Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => {
                const sanitized = sanitizeNotesInput(e.target.value)
                setNotes(sanitized)
                const error = validateNotesInput(sanitized)
                setNotesError(error)
              }}
              onBlur={() => {
                const error = validateNotesInput(notes)
                setNotesError(error)
              }}
              placeholder="Add any additional notes about the quotation..."
              rows={4}
              className={`w-full px-4 py-2 border-2 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary resize-none ${
                notesError ? 'border-error' : 'border-primary'
              }`}
            />
            {notesError ? (
              <p className="mt-1 text-xs text-error">{notesError}</p>
            ) : (
              <p className="mt-1 text-xs text-neutral-500">
                Additional notes or remarks (max 100 words, must contain at least one alphabet)
              </p>
            )}
          </div>

          {/* Stage Display (Read-only) */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Stage
            </label>
            <div className="relative">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg"></div>
              <input
                type="text"
                value="Quotation"
                readOnly
                className="w-full pl-4 py-2 border border-neutral-300 rounded-lg bg-neutral-50 text-neutral-700 cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg sticky bottom-0">
          <button
            onClick={handleCancel}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !selectedProjectId || !quotationAmount || !quotationDate || loadingProjects || !hasValuesChanged}
            className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center cursor-pointer"
          >
            {isSaving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Save Quotation
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

