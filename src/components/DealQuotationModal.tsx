import { useState, useEffect, useMemo, useCallback } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { ProjectService } from '../services/projectService'
import { unitReleaseRequestService } from '../services/unitReleaseRequestService'
import { QuotationExpiryService } from '../services/quotationExpiryService'
import { QuotationService } from '../services/quotationService'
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
  const [unitPrices, setUnitPrices] = useState<Map<string, string>>(new Map()) // Map<unitId, price>
  const [unitPriceErrors, setUnitPriceErrors] = useState<Map<string, string>>(new Map()) // Map<unitId, error message>
  const [quotationDate, setQuotationDate] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [notes, setNotes] = useState('')
  const [notesError, setNotesError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [loadingUnits, setLoadingUnits] = useState(false)
  const [existingNegotiationUnits, setExistingNegotiationUnits] = useState<Set<string>>(new Set()) // All units from negotiation stage
  const [existingNegotiationUnitDetails, setExistingNegotiationUnitDetails] = useState<Plot[]>([]) // Unit details for display
  const [keepExistingUnits, setKeepExistingUnits] = useState(true) // Whether to keep all existing negotiation units
  const [previousUnitIds, setPreviousUnitIds] = useState<Set<string>>(new Set())
  const [leadPlotIds, setLeadPlotIds] = useState<Set<string>>(new Set()) // Units linked to this lead
  const [quotationPrices, setQuotationPrices] = useState<Map<string, number>>(new Map()) // Map<unitId, quotation price>
  const [leadAssignedTo, setLeadAssignedTo] = useState<string | null>(null) // Current lead's assigned_to
  const [unitsLinkedToUserLeads, setUnitsLinkedToUserLeads] = useState<Set<string>>(new Set()) // Units linked to leads assigned to current user
  const [initialValues, setInitialValues] = useState<{
    projectId: string
    amount: string
    date: string
    expiryDate: string
    notes: string
    unitIds: Set<string>
    unitPrices: Map<string, string> // Map<unitId, price>
  } | null>(null)

  // Load lead plot_ids and assigned_to to track units linked to this lead
  useEffect(() => {
    const loadLeadData = async () => {
      if (!isOpen || !leadId) {
        setLeadPlotIds(new Set())
        setLeadAssignedTo(null)
        return
      }

      try {
        const { data: currentLead } = await supabase
          .from('leads')
          .select('plot_id, primary_plot_id, plot_ids, assigned_to')
          .eq('id', leadId)
          .single()

        if (currentLead) {
          const normalizedIds = normalizeLeadPlotIds(currentLead)
          setLeadPlotIds(new Set(normalizedIds))
          setLeadAssignedTo(currentLead.assigned_to)
        }
      } catch (error) {
        console.error('Error loading lead data:', error)
        setLeadPlotIds(new Set())
        setLeadAssignedTo(null)
      }
    }

    void loadLeadData()
  }, [isOpen, leadId])

  // Load units linked to leads assigned to current user
  useEffect(() => {
    const loadUnitsLinkedToUserLeads = async () => {
      if (!isOpen || !profile?.id || !hasInventoryFeature) {
        setUnitsLinkedToUserLeads(new Set())
        return
      }

      try {
        // Find all leads assigned to current user
        const { data: userLeads, error } = await supabase
          .from('leads')
          .select('plot_id, primary_plot_id, plot_ids')
          .eq('assigned_to', profile.id)

        if (error) {
          console.error('Error loading user leads:', error)
          setUnitsLinkedToUserLeads(new Set())
          return
        }

        // Collect all unit IDs from leads assigned to current user
        const unitIds = new Set<string>()
        userLeads?.forEach(lead => {
          const normalizedIds = normalizeLeadPlotIds(lead)
          normalizedIds.forEach(id => unitIds.add(id))
        })

        setUnitsLinkedToUserLeads(unitIds)
      } catch (error) {
        console.error('Error loading units linked to user leads:', error)
        setUnitsLinkedToUserLeads(new Set())
      }
    }

    void loadUnitsLinkedToUserLeads()
  }, [isOpen, profile?.id, hasInventoryFeature])

  useEffect(() => {
    if (isOpen && profile) {
      void loadProjects()
      // Check for existing units from negotiation stage
      void loadExistingNegotiationUnits()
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
      setUnitPrices(new Map())
      setUnitPriceErrors(new Map())
      setQuotationDate('')
      setExpiryDate('')
      setNotes('')
      setNotesError(null)
      setExistingNegotiationUnits(new Set())
      setExistingNegotiationUnitDetails([])
      setKeepExistingUnits(true)
      setPreviousUnitIds(new Set())
      setLeadPlotIds(new Set())
      setInitialValues(null)
      setAllSelectedUnitDetails([])
      setLeadAssignedTo(null)
      setUnitsLinkedToUserLeads(new Set())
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

        // Only set default section if no section is currently selected
        // This prevents resetting the section when units are selected
        if (details.blocks?.length > 0 && !selectedSectionId) {
          setSelectedSectionId(details.blocks[0].id)
        } else if (!selectedSectionId && (!details.blocks || details.blocks.length === 0)) {
          setSelectedSectionId('')
        }
      } catch (error) {
        console.error('Error loading project details:', error)
      } finally {
        setLoadingUnits(false)
      }
    }

    void loadProjectDetails()
  }, [selectedProjectId, profile, hasInventoryFeature])

  // Handle existing negotiation units separately to avoid resetting section on unit selection
  useEffect(() => {
    if (!projectDetails || existingNegotiationUnits.size === 0 || !keepExistingUnits) {
      return
    }

    const unitsInCurrentProject = projectDetails.plots.filter(p => existingNegotiationUnits.has(p.id))
    const validUnits = unitsInCurrentProject.filter(u => u.status === 'hold' || u.status === 'strong_hold')
    
    if (validUnits.length > 0) {
      // Use functional updates to avoid dependency on selectedUnitIds
      setSelectedUnitIds(prev => {
        const newSelectedIds = new Set(prev)
        validUnits.forEach(unit => {
          newSelectedIds.add(unit.id)
        })
        return newSelectedIds
      })
      
      setUnitPrices(prev => {
        const newPrices = new Map(prev)
        validUnits.forEach(unit => {
          if (!newPrices.has(unit.id)) {
            newPrices.set(unit.id, '')
          }
        })
        return newPrices
      })
      
      // Set section from first unit if available and no section is currently selected
      if (validUnits[0].block_id && !selectedSectionId) {
        setSelectedSectionId(validUnits[0].block_id)
      }
    } else if (validUnits.length === 0) {
      // All units were released, clear them from existingNegotiationUnits
      setExistingNegotiationUnits(new Set())
    }
  }, [projectDetails, existingNegotiationUnits, keepExistingUnits, selectedSectionId])

  // Load unit details for all selected units (from all projects) for display in "Selected Units & Prices"
  const [allSelectedUnitDetails, setAllSelectedUnitDetails] = useState<Plot[]>([])

  useEffect(() => {
    const loadSelectedUnitDetails = async () => {
      if (!hasInventoryFeature || selectedUnitIds.size === 0 || !profile) {
        setAllSelectedUnitDetails([])
        return
      }

      try {
        // Fetch all selected units from Supabase regardless of project
        const unitIdsArray = Array.from(selectedUnitIds)
        const { data: plotsData, error } = await supabase
          .from('plots')
          .select('*')
          .in('id', unitIdsArray)

        if (error) {
          console.error('Error loading selected unit details:', error)
          setAllSelectedUnitDetails([])
          return
        }

        // Filter plots based on organization permissions (if not admin)
        const organizationId = profile.organization_id
        let filteredPlots = (plotsData as Plot[]) || []

        if (profile.role !== 'administrator' && organizationId) {
          // Get project IDs for the organization
          const { data: orgProjects } = await supabase
            .from('projects')
            .select('id')
            .eq('organization_id', organizationId)

          if (orgProjects) {
            const orgProjectIds = new Set(orgProjects.map(p => p.id))
            filteredPlots = filteredPlots.filter(plot => orgProjectIds.has(plot.project_id))
          }
        }

        // Sort by plot_number to maintain consistent order
        filteredPlots.sort((a, b) => {
          const numA = parseInt(a.plot_number.match(/\d+/)?.[0] || '0') || 0
          const numB = parseInt(b.plot_number.match(/\d+/)?.[0] || '0') || 0
          return numA - numB
        })

        setAllSelectedUnitDetails(filteredPlots)
      } catch (error) {
        console.error('Error loading selected unit details:', error)
        setAllSelectedUnitDetails([])
      }
    }

    void loadSelectedUnitDetails()
  }, [selectedUnitIds, hasInventoryFeature, profile])

  const sectionOptions = useMemo(() => {
    if (!projectDetails?.blocks?.length) {
      return []
    }
    return projectDetails.blocks
  }, [projectDetails])

  const filteredUnits = useMemo(() => {
    if (!projectDetails || !profile) return []

    // Administrators and organization users can see all units
    const isAdminOrOrg = profile.role === 'administrator' || profile.role === 'organization'

    const currentUserName = profile.name || ''
    const isCurrentLeadAssignedToUser = leadAssignedTo === profile.id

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

      // Administrators and organization users can see all units (except sold)
      if (isAdminOrOrg) {
        const isSold = plot.status === 'sold'
        const isSelected = selectedUnitIds.has(plot.id)
        const isExistingNegotiationUnit = existingNegotiationUnits.has(plot.id) && keepExistingUnits
        // Show all units except sold (unless selected or existing negotiation unit)
        const shouldShow = !isSold || isSelected || isExistingNegotiationUnit
        return matchesSection && matchesSearch && shouldShow
      }

      // For agents: Filter units based on visibility rules:
      // 1. Available units - always visible
      // 2. Units already selected - always visible (so they don't disappear)
      // 3. Existing negotiation units - always visible if keepExistingUnits is true
      // 4. Units held by current user (hold_by matches user name)
      // 5. Units linked to current lead (if lead is assigned to current user)
      // 6. Units linked to other leads assigned to current user
      // Hide: Units held/sold by other agents (unless linked to user's leads)

      const isAvailable = plot.status === 'available'
      const isSelected = selectedUnitIds.has(plot.id)
      const isExistingNegotiationUnit = existingNegotiationUnits.has(plot.id) && keepExistingUnits
      const isHeldByCurrentUser = (plot.status === 'hold' || plot.status === 'strong_hold') &&
        plot.hold_by &&
        plot.hold_by.trim() === currentUserName.trim()
      const isLinkedToCurrentLead = isCurrentLeadAssignedToUser && leadPlotIds.has(plot.id)
      const isLinkedToUserLead = unitsLinkedToUserLeads.has(plot.id)
      const isSold = plot.status === 'sold'

      // Show unit if:
      // - Available, OR
      // - Already selected, OR
      // - Existing negotiation unit (if keeping), OR
      // - Held by current user, OR
      // - Linked to current lead (if assigned to user), OR
      // - Linked to any lead assigned to current user
      // Hide if sold (unless it meets one of the above conditions)
      const shouldShow = isAvailable ||
        isSelected ||
        isExistingNegotiationUnit ||
        isHeldByCurrentUser ||
        isLinkedToCurrentLead ||
        isLinkedToUserLead

      // Don't show sold units unless they meet visibility criteria
      if (isSold && !shouldShow) {
        return false
      }

      return matchesSection && matchesSearch && shouldShow
    })
  }, [projectDetails, selectedSectionId, searchTerm, searchField, selectedUnitIds, existingNegotiationUnits, keepExistingUnits, profile, leadAssignedTo, leadPlotIds, unitsLinkedToUserLeads])

  // Selected units for display - includes ALL selected units from ALL projects
  const selectedUnits = useMemo(
    () => allSelectedUnitDetails.filter(plot => selectedUnitIds.has(plot.id)),
    [allSelectedUnitDetails, selectedUnitIds]
  )

  // Check if values have changed from initial values
  const hasValuesChanged = useMemo(() => {
    if (!initialValues) return true // If no initial values, allow save

    const currentProjectId = selectedProjectId
    const currentAmount = quotationAmount
    const currentExpiryDate = expiryDate
    const currentNotes = notes.trim()
    const currentUnitIds = selectedUnitIds
    const currentUnitPrices = unitPrices

    // Compare all values
    // Note: quotation date is always today (non-editable), so we don't compare it
    const projectChanged = currentProjectId !== initialValues.projectId
    const amountChanged = currentAmount !== initialValues.amount
    const expiryChanged = currentExpiryDate !== initialValues.expiryDate
    const notesChanged = currentNotes !== initialValues.notes
    
    // Compare unit IDs (Set comparison)
    const unitIdsChanged = 
      currentUnitIds.size !== initialValues.unitIds.size ||
      Array.from(currentUnitIds).some(id => !initialValues.unitIds.has(id)) ||
      Array.from(initialValues.unitIds).some(id => !currentUnitIds.has(id))

    // Compare unit prices - normalize prices for comparison (convert to numbers)
    // If a unit was deselected, it's considered a change
    // If a unit was added, it's considered a change
    // Only units that exist in both sets should be compared for price changes
    let unitPricesChanged = false
    
    // Helper to normalize price strings for comparison
    const normalizePrice = (priceStr: string): number => {
      if (!priceStr || !priceStr.trim()) return 0
      const num = Number(priceStr.replace(/,/g, ''))
      return isNaN(num) ? 0 : num
    }
    
    // Check if any currently selected unit has different price than initial
    for (const unitId of currentUnitIds) {
      const currentPriceStr = currentUnitPrices.get(unitId) || ''
      const initialPriceStr = initialValues.unitPrices.get(unitId) || ''
      
      // If unit was in initial values, compare normalized prices
      if (initialValues.unitIds.has(unitId)) {
        const currentPriceNum = normalizePrice(currentPriceStr)
        const initialPriceNum = normalizePrice(initialPriceStr)
        if (currentPriceNum !== initialPriceNum) {
          unitPricesChanged = true
          break
        }
      } else {
        // Unit was newly added - check if it has a non-zero price
        // Empty or zero price means no change yet, but having a non-zero price means it's new
        const currentPriceNum = normalizePrice(currentPriceStr)
        if (currentPriceNum > 0) {
          unitPricesChanged = true
          break
        }
      }
    }
    
    // Check if any initially selected unit was removed or has different price
    if (!unitPricesChanged) {
      for (const unitId of initialValues.unitIds) {
        const initialPriceStr = initialValues.unitPrices.get(unitId) || ''
        const currentPriceStr = currentUnitPrices.get(unitId) || ''
        
        // If unit is no longer selected, it's a change
        if (!currentUnitIds.has(unitId)) {
          unitPricesChanged = true
          break
        }
        
        // If unit is still selected, compare normalized prices
        const currentPriceNum = normalizePrice(currentPriceStr)
        const initialPriceNum = normalizePrice(initialPriceStr)
        if (currentPriceNum !== initialPriceNum) {
          unitPricesChanged = true
          break
        }
      }
    }

    return projectChanged || amountChanged || expiryChanged || notesChanged || unitIdsChanged || unitPricesChanged
  }, [initialValues, selectedProjectId, quotationAmount, quotationDate, expiryDate, notes, selectedUnitIds, unitPrices])

  const handleUnitToggle = (unitId: string) => {
    const newSelectedIds = new Set(selectedUnitIds)
    const newUnitPrices = new Map(unitPrices)
    const newErrors = new Map(unitPriceErrors)
    if (newSelectedIds.has(unitId)) {
      // Deselecting unit - remove from selection but preserve price in map
      // This allows the price to be restored if user reselects the unit
      newSelectedIds.delete(unitId)
      // DON'T delete the price - keep it so it can be restored when reselected
      // Just clear the error
      newErrors.delete(unitId)
    } else {
      // Selecting unit - restore price with priority:
      // 1. Preserved price (if unit was deselected before but price was preserved, use it)
      // 2. Initial values price (from original quotation - this ensures we restore original value)
      // 3. Quotation price (from latest quotation - only if no initial value exists)
      // 4. Empty string
      const preservedPrice = newUnitPrices.get(unitId)
      if (!preservedPrice || !preservedPrice.trim()) {
        // Check initial values first (original quotation price - highest priority for restoration)
        const initialPrice = initialValues?.unitPrices.get(unitId)
        if (initialPrice && initialPrice.trim()) {
          // Restore from initial values (original quotation price)
          newUnitPrices.set(unitId, initialPrice)
        } else {
          // Check quotation prices (from latest quotation - only use if no initial value)
          const quotationPrice = quotationPrices.get(unitId)
          if (quotationPrice && quotationPrice > 0) {
            // Auto-populate with quotation price (format it properly)
            newUnitPrices.set(unitId, String(quotationPrice))
          } else {
            // Initialize as empty
            newUnitPrices.set(unitId, '')
          }
        }
      }
      // If preserved price exists, it's already in newUnitPrices, so use it
      newSelectedIds.add(unitId)
    }
    setSelectedUnitIds(newSelectedIds)
    setUnitPrices(newUnitPrices)
    setUnitPriceErrors(newErrors)
    // Recalculate total amount
    updateTotalAmount(newSelectedIds, newUnitPrices)
  }

  // Update total amount based on unit prices
  const updateTotalAmount = useCallback((unitIds: Set<string>, prices: Map<string, string>) => {
    if (!hasInventoryFeature) {
      return // Don't auto-calculate if no inventory feature
    }

    // If no units selected, reset quotation amount to empty
    if (unitIds.size === 0) {
      setQuotationAmount('')
      return
    }

    // Calculate total from units that have valid prices
    let total = 0
    let hasAnyValidPrice = false
    unitIds.forEach(unitId => {
      const priceStr = prices.get(unitId) || ''
      const price = Number(priceStr)
      if (!isNaN(price) && price > 0) {
        total += price
        hasAnyValidPrice = true
      }
    })

    // Update total if we have at least one valid price
    // Show partial total even if not all units have prices
    if (hasAnyValidPrice) {
      setQuotationAmount(String(total))
    } else {
      // No valid prices, set to empty (not 0) so user can enter amount manually
      setQuotationAmount('')
    }
  }, [hasInventoryFeature])

  // Validate unit price input
  const validateUnitPrice = (price: string): string | null => {
    // Remove any whitespace
    const trimmedPrice = price.trim()

    // Check if empty
    if (!trimmedPrice || trimmedPrice === '') {
      return 'Price is required'
    }

    // For number input, check if it's a valid number
    // Remove decimal point and any minus signs for digit count validation
    const numericOnly = trimmedPrice.replace(/\./g, '').replace(/-/g, '').replace(/\s/g, '')
    
    // Check if contains only digits (after removing decimal point)
    if (!/^\d+$/.test(numericOnly)) {
      return 'Only numbers are allowed'
    }

    // Check max length (10 digits, excluding decimal point)
    if (numericOnly.length > 10) {
      return 'Please enter a realistic amount (max 10 digits)'
    }

    // Check if value is greater than 0
    const numValue = Number(trimmedPrice)
    if (isNaN(numValue) || numValue <= 0) {
      return 'Price must be greater than 0'
    }

    return null // No error
  }

  const handleUnitPriceChange = (unitId: string, price: string) => {
    const newUnitPrices = new Map(unitPrices)
    const newErrors = new Map(unitPriceErrors)

    // Remove decimal point and any minus signs for digit count validation
    const numericOnly = price.replace(/\./g, '').replace(/-/g, '').replace(/\s/g, '')
    
    // Prevent input if it would exceed 10 digits (excluding decimal point)
    if (numericOnly.length > 10) {
      // Don't update the value, just set error
      newErrors.set(unitId, 'Please enter a realistic amount (max 10 digits)')
      setUnitPriceErrors(newErrors)
      return
    }

    // Update the value
    newUnitPrices.set(unitId, price)

    // Validate and set error
    const error = validateUnitPrice(price)
    if (error) {
      newErrors.set(unitId, error)
    } else {
      newErrors.delete(unitId) // Clear error if valid
    }

    setUnitPrices(newUnitPrices)
    setUnitPriceErrors(newErrors)

    // Recalculate total amount only if valid
    if (!error) {
      updateTotalAmount(selectedUnitIds, newUnitPrices)
    }
  }

  // Recalculate total whenever unit prices or selected units change
  useEffect(() => {
    if (hasInventoryFeature) {
      updateTotalAmount(selectedUnitIds, unitPrices)
    }
  }, [selectedUnitIds, unitPrices, hasInventoryFeature, updateTotalAmount])

  // Apply initial values to form fields when loaded
  useEffect(() => {
    if (initialValues && isOpen) {
      // Set form values from initial values
      setQuotationAmount(initialValues.amount || '')
      setExpiryDate(initialValues.expiryDate || '')
      setNotes(initialValues.notes || '')
      
      // Set unit prices from initial values (only if not already set)
      if (hasInventoryFeature && initialValues.unitPrices.size > 0) {
        setUnitPrices(prevPrices => {
          const newPrices = new Map(prevPrices)
          // Only set prices that aren't already set (to avoid overwriting user edits)
          initialValues.unitPrices.forEach((price, unitId) => {
            if (!newPrices.has(unitId) || !newPrices.get(unitId)) {
              newPrices.set(unitId, price)
            }
          })
          return newPrices
        })
      }
    }
  }, [initialValues, isOpen, hasInventoryFeature])

  useEffect(() => {
    if (isOpen && currentProjectName && projects.length > 0) {
      // Try to find project by current name
      const project = projects.find(p => p.name === currentProjectName)
      if (project) {
        setSelectedProjectId(project.id)
      }
    }
  }, [isOpen, currentProjectName, projects])

  const loadExistingNegotiationUnits = async () => {
    if (!hasInventoryFeature) {
      setExistingNegotiationUnits(new Set())
      setExistingNegotiationUnitDetails([])
      setKeepExistingUnits(true)
      return
    }

    try {
      // Get current deal stage to check if we're coming from negotiation
      const { data: currentLead } = await supabase
        .from('leads')
        .select('deal_stage, plot_id, primary_plot_id, plot_ids')
        .eq('id', leadId)
        .single()

      // Only load existing units if coming from negotiation stage
      const normalizedPlotIds = normalizeLeadPlotIds(currentLead || undefined)

      if (currentLead?.deal_stage === 'Negotiation' && normalizedPlotIds.length > 0) {
        // Check ALL units to find those that are still on hold (not released)
        const validUnitIds = new Set<string>()
        const validUnits: Plot[] = []
        
        for (const plotId of normalizedPlotIds) {
          const { data: unitData } = await supabase
            .from('plots')
            .select('id, plot_number, status, hold_by, project_id, block_id')
            .eq('id', plotId)
            .single()

          // Only include if unit is still on hold or strong_hold (not released)
          if (unitData && (unitData.status === 'hold' || unitData.status === 'strong_hold')) {
            validUnitIds.add(unitData.id)
            validUnits.push(unitData as Plot)
          }
        }

        if (validUnitIds.size > 0) {
          setExistingNegotiationUnits(validUnitIds)
          setExistingNegotiationUnitDetails(validUnits) // Store unit details for display
          setKeepExistingUnits(true) // Default to keeping all existing units
          
          // Pre-select ALL existing negotiation units in the selectedUnitIds
          const newSelectedIds = new Set(selectedUnitIds)
          const newPrices = new Map(unitPrices)
          
          validUnitIds.forEach(unitId => {
            newSelectedIds.add(unitId)
            if (!newPrices.has(unitId)) {
              newPrices.set(unitId, '')
            }
          })
          
          setSelectedUnitIds(newSelectedIds)
          setUnitPrices(newPrices)
        } else {
          // No valid units on hold found (all released)
          setExistingNegotiationUnits(new Set())
          setExistingNegotiationUnitDetails([])
          setKeepExistingUnits(true)
        }
      } else {
        setExistingNegotiationUnits(new Set())
        setExistingNegotiationUnitDetails([])
        setKeepExistingUnits(true)
      }
    } catch (error) {
      console.error('Error loading existing negotiation units:', error)
      setExistingNegotiationUnits(new Set())
      setExistingNegotiationUnitDetails([])
      setKeepExistingUnits(true)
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
          unitIds: new Set(),
          unitPrices: new Map()
        })
      } catch (error) {
        console.error('Error loading initial values:', error)
        setInitialValues(null)
      }
      return
    }

    try {
      // First try to load from actual quotation table (more reliable)
      let latestQuotation = null
      try {
        latestQuotation = await QuotationService.getLatestQuotation(leadId)
      } catch (quotationError) {
        console.error('Error loading latest quotation:', quotationError)
        // Continue to try timeline event as fallback
      }

      let initialProjectId = ''
      let initialAmount = ''
      let initialDate = ''
      let initialExpiryDate = ''
      let initialNotes = ''
      let initialUnitIds = new Set<string>()
      let initialUnitPrices = new Map<string, string>()

      if (latestQuotation) {
        // Load from quotation table
        if (latestQuotation.project_id && fetchedProjects) {
          const project = fetchedProjects.find(p => p.id === latestQuotation.project_id)
          if (project) {
            initialProjectId = project.id
          }
        }

        initialAmount = latestQuotation.total_amount ? String(latestQuotation.total_amount) : ''
        initialDate = new Date().toISOString().split('T')[0] // Always use today for quotation date
        initialExpiryDate = latestQuotation.expiry_date ? String(latestQuotation.expiry_date) : ''
        initialNotes = latestQuotation.notes || ''

        // Load unit IDs and prices from quotation items
        if (latestQuotation.items && latestQuotation.items.length > 0) {
          latestQuotation.items.forEach(item => {
            if (item.plot_id) {
              initialUnitIds.add(item.plot_id)
              if (item.unit_price) {
                initialUnitPrices.set(item.plot_id, String(item.unit_price))
              }
            }
          })
        }
      } else {
        // Fallback to timeline event for existing data
        const events = await timelineService.getLeadTimelineEvents(leadId)
        const quotationEvent = events.find(
          (event) =>
            event.title === 'Deal Stage Changed to Quotation' &&
            event.metadata &&
            typeof event.metadata === 'object' &&
            'new_stage' in event.metadata &&
            event.metadata.new_stage === 'Quotation'
        )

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
          // Note: quotation date is always set to today (non-editable), so use today for comparison
          initialAmount = metadata.quotation_amount ? String(metadata.quotation_amount) : ''
          initialDate = new Date().toISOString().split('T')[0] // Always use today for quotation date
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
      }

      setInitialValues({
        projectId: initialProjectId,
        amount: initialAmount,
        date: initialDate,
        expiryDate: initialExpiryDate,
        notes: initialNotes,
        unitIds: initialUnitIds,
        unitPrices: initialUnitPrices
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
          // Verify which units are still on hold (not released) before pre-selecting
          const validUnitIds: string[] = []
          
          // Check status of each unit
          await Promise.all(
            previousUnitIds.map(async (unitId) => {
              try {
                const { data: unitData } = await supabase
                  .from('plots')
                  .select('id, status, project_id')
                  .eq('id', unitId)
                  .single()

                // Only include units that are still on hold or strong_hold (not released)
                if (unitData && (unitData.status === 'hold' || unitData.status === 'strong_hold')) {
                  validUnitIds.push(unitId)
                }
              } catch (unitError) {
                // Unit might not exist or error occurred, skip it
                console.error(`Error checking unit ${unitId} status:`, unitError)
              }
            })
          )

          // Store previous unit IDs to track removals (store all, not just valid ones)
          const previousIdsSet = new Set(previousUnitIds)
          setPreviousUnitIds(previousIdsSet)
          
          // Load quotation prices for these units
          const quotationPricesMap = new Map<string, number>()
          try {
            const latestQuotation = await QuotationService.getLatestQuotation(leadId)
            if (latestQuotation && latestQuotation.items) {
              latestQuotation.items.forEach(item => {
                if (item.plot_id && item.unit_price) {
                  quotationPricesMap.set(item.plot_id, Number(item.unit_price))
                }
              })
            }
          } catch (quotationError) {
            console.error('Error loading quotation prices for units:', quotationError)
            // Continue without quotation prices
          }
          
          // Store quotation prices in state for use in handleUnitToggle
          setQuotationPrices(quotationPricesMap)

          // Only pre-select units that are still on hold
          if (validUnitIds.length > 0) {
            setSelectedUnitIds(prev => {
              const newSet = new Set(prev)
              validUnitIds.forEach(unitId => {
                newSet.add(unitId)
                // Initialize price for pre-selected unit - use quotation price if available
                setUnitPrices(prevPrices => {
                  const newPrices = new Map(prevPrices)
                  if (!newPrices.has(unitId)) {
                    const quotationPrice = quotationPricesMap.get(unitId)
                    if (quotationPrice && quotationPrice > 0) {
                      // Auto-populate with quotation price
                      newPrices.set(unitId, String(quotationPrice))
                    } else {
                      // Initialize as empty if no quotation price available
                      newPrices.set(unitId, '')
                    }
                  }
                  return newPrices
                })
              })
              return newSet
            })

            // Load project details from first valid unit
            try {
              const { data: unitData } = await supabase
                .from('plots')
                .select('project_id')
                .eq('id', validUnitIds[0])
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

    // Validate unit prices if inventory feature is enabled and units are selected
    if (hasInventoryFeature && selectedUnitIds.size > 0) {
      const selectedUnitIdsArray = Array.from(selectedUnitIds)
      // Check for validation errors first
      if (unitPriceErrors.size > 0) {
        const errorMessages: string[] = []
        selectedUnitIdsArray.forEach(unitId => {
          if (unitPriceErrors.has(unitId)) {
            const unit = projectDetails?.plots.find(p => p.id === unitId)
            const unitNumber = unit?.plot_number || unitId
            const errorMsg = unitPriceErrors.get(unitId)
            errorMessages.push(`${unitNumber}: ${errorMsg}`)
          }
        })
        await Swal.fire({
          title: 'Unit Price Validation Error!',
          html: errorMessages.join('<br>'),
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

      const missingPrices: string[] = []
      const invalidPrices: string[] = []

      for (const unitId of selectedUnitIdsArray) {
        const unit = projectDetails?.plots.find(p => p.id === unitId)
        const unitNumber = unit?.plot_number || unitId
        const priceStr = unitPrices.get(unitId) || ''
        const price = Number(priceStr)

        if (!priceStr || priceStr.trim() === '') {
          missingPrices.push(unitNumber)
        } else if (isNaN(price) || price <= 0) {
          invalidPrices.push(unitNumber)
        }
      }

      if (missingPrices.length > 0 || invalidPrices.length > 0) {
        let errorMsg = ''
        if (missingPrices.length > 0) {
          errorMsg += `Please enter price for: ${missingPrices.join(', ')}\n`
        }
        if (invalidPrices.length > 0) {
          errorMsg += `Invalid price for: ${invalidPrices.join(', ')}`
        }
        await Swal.fire({
          title: 'Unit Prices Required!',
          html: errorMsg.replace(/\n/g, '<br>'),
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

    // Quotation date is always set to today automatically, so no validation needed
    // Ensure it's set if somehow it's not
    if (!quotationDate) {
      const today = new Date().toISOString().split('T')[0]
      setQuotationDate(today)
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

      // Handle existing negotiation units: release if not keeping them
      if (hasInventoryFeature && existingNegotiationUnits.size > 0 && !keepExistingUnits) {
        // Remove from selected units if they were selected
        const newSelectedIds = new Set(selectedUnitIds)
        const newPrices = new Map(unitPrices)
        
        existingNegotiationUnits.forEach(unitId => {
          newSelectedIds.delete(unitId)
          newPrices.delete(unitId)
        })
        
        setSelectedUnitIds(newSelectedIds)
        setUnitPrices(newPrices)

        // Release ALL existing negotiation units back to available
        const releasePromises = Array.from(existingNegotiationUnits).map(async (unitId) => {
          try {
            const { error: releaseError } = await supabase
              .from('plots')
              .update({
                status: 'available',
                hold_by: null,
                updated_at: new Date().toISOString()
              })
              .eq('id', unitId)

            if (releaseError) {
              console.error(`Error releasing existing negotiation unit ${unitId}:`, releaseError)
            }
          } catch (releaseError) {
            console.error(`Error releasing existing negotiation unit ${unitId}:`, releaseError)
          }
        })

        await Promise.all(releasePromises)
      }

      // Handle unit selection and hold status if inventory feature is enabled
      // If keeping existing units, make sure they're all included
      const finalSelectedUnitIds = new Set(selectedUnitIds)
      if (hasInventoryFeature && existingNegotiationUnits.size > 0 && keepExistingUnits) {
        existingNegotiationUnits.forEach(unitId => {
          finalSelectedUnitIds.add(unitId)
        })
      }
      
      // Release units that were previously selected but are now removed
      if (hasInventoryFeature && previousUnitIds.size > 0) {
        // Find units that were in previous selection but not in current selection
        const unitsToRelease: string[] = []
        previousUnitIds.forEach(unitId => {
          // Don't release if it's an existing negotiation unit (handled separately above)
          if (existingNegotiationUnits.has(unitId)) {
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

      // Get current user ID for quotation creation
      let userId = ''
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession) as UserSession
          if (parsed.user_id) {
            userId = parsed.user_id
          }
        } catch (e) {
          console.error('Error parsing user session:', e)
        }
      }

      if (!userId) {
        throw new Error('User ID not found')
      }

      // Create quotation using QuotationService (if inventory feature is enabled and units are selected)
      let quotationId: string | null = null
      if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
        try {
          // Prepare quotation items from unit prices
          const quotationItems = selectedUnitIdsArray.map(unitId => {
            const priceStr = unitPrices.get(unitId) || ''
            const price = Number(priceStr)
            if (isNaN(price) || price <= 0) {
              throw new Error(`Invalid price for unit ${unitId}`)
            }
            return {
              plot_id: unitId,
              unit_price: price,
              quantity: 1,
              discount_amount: 0
            }
          })

          // Create quotation
          const quotation = await QuotationService.createQuotation({
            lead_id: leadId,
            project_id: selectedProjectId,
            quotation_date: formattedQuotationDate,
            expiry_date: formattedExpiryDate || null,
            items: quotationItems,
            notes: notes.trim() || null,
            created_by: userId
          })

          quotationId = quotation.id
          // Update quotation amount to match calculated total from quotation
          setQuotationAmount(String(quotation.total_amount))
        } catch (quotationError) {
          console.error('Error creating quotation:', quotationError)
          await Swal.fire({
            title: 'Error Creating Quotation!',
            text: quotationError instanceof Error ? quotationError.message : 'Failed to create quotation. Please try again.',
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
        }
      }

      if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
        // First, validate all units before setting to hold
        // Skip validation for existing negotiation unit if we're keeping it
        const unitValidationErrors: string[] = []
        const validUnits: string[] = []
        
        // Check for pending release requests for all units at once
        const pendingRequests = await unitReleaseRequestService.checkPendingReleaseRequests(selectedUnitIdsArray)
        
        for (const unitId of selectedUnitIdsArray) {
          // Skip validation for existing negotiation units if keeping them
          if (existingNegotiationUnits.has(unitId) && keepExistingUnits) {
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

            // Check if unit belongs to current lead - allow reselection
            const belongsToCurrentLead = leadPlotIds.has(unitId)

            // Check if unit is on hold or strong_hold
            if (unitData.status === 'hold' || unitData.status === 'strong_hold') {
              // Allow if already linked to current lead (for reselection)
              if (belongsToCurrentLead) {
                validUnits.push(unitId)
                continue
              }

              // Unit is on hold/strong_hold and not part of current deal
              // Check if it's already linked to another deal
              const { data: linkedLeads, error: linkedLeadsError } = await supabase
                .from('leads')
                .select('id, full_name, deal_stage')
                .neq('id', leadId)
                .or(`plot_id.eq.${unitId},primary_plot_id.eq.${unitId}`)

              // Also check if unit is in plot_ids array for any other lead
              // Only check if first query didn't find the unit in plot_id or primary_plot_id
              if (!linkedLeadsError && linkedLeads && linkedLeads.length === 0) {
                // Query for leads where unit might be in plot_ids array
                // Note: Supabase doesn't support direct array containment queries, so we fetch and check in memory
                const { data: leadsWithPlotIds, error: plotIdsError } = await supabase
                  .from('leads')
                  .select('id, full_name, deal_stage, plot_ids')
                  .neq('id', leadId)
                  .limit(1000) // Reasonable limit to prevent excessive data fetching

                if (!plotIdsError && leadsWithPlotIds) {
                  for (const lead of leadsWithPlotIds) {
                    if (lead.plot_ids && Array.isArray(lead.plot_ids) && lead.plot_ids.includes(unitId)) {
                      linkedLeads.push(lead)
                      break
                    }
                  }
                }
              }

              if (!linkedLeadsError && linkedLeads && linkedLeads.length > 0) {
                // Unit is already linked to another deal
                const linkedLead = linkedLeads[0]
                const leadName = linkedLead.full_name || 'Another deal'
                const dealStage = linkedLead.deal_stage || 'Unknown stage'
                unitValidationErrors.push(
                  `Unit ${unitData.plot_number}: Already on ${unitData.status === 'strong_hold' ? 'strong hold' : 'hold'} and linked to deal "${leadName}" (${dealStage})`
                )
                continue
              }

              // Unit is on hold/strong_hold but not linked to any deal
              // Still prevent selection - unit must be available before it can be held for another deal
              const holderInfo = unitData.hold_by ? ` (held by ${unitData.hold_by})` : ''
              unitValidationErrors.push(
                `Unit ${unitData.plot_number}: Already on ${unitData.status === 'strong_hold' ? 'strong hold' : 'hold'}${holderInfo}. Unit must be available before it can be held for another deal.`
              )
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
      // If quotation was created, use its total_amount; otherwise use manual entry
      const finalDealValue = quotationId && hasInventoryFeature && selectedUnitIdsArray.length > 0
        ? Number(quotationAmount) // This should match quotation.total_amount
        : Number(quotationAmount)
      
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
        deal_value: finalDealValue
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

        // Check if this is an update to existing quotation
        const isUpdate = oldStage === 'Quotation'
        
        // Get previous quotation values for comparison
        const previousExpiryDate = initialValues?.expiryDate || ''
        const previousAmount = initialValues?.amount || ''
        const previousNotes = initialValues?.notes || ''
        const previousUnitIds = initialValues?.unitIds || new Set<string>()
        const previousUnitPrices = initialValues?.unitPrices || new Map<string, string>()

        // Detect what changed
        const expiryDateChanged = formattedExpiryDate !== previousExpiryDate
        const amountChanged = quotationAmount !== previousAmount
        const notesChanged = notes.trim() !== previousNotes
        
        // Check if units changed
        const unitsAdded = Array.from(selectedUnitIdsArray).filter(id => !previousUnitIds.has(id))
        const unitsRemoved = Array.from(previousUnitIds).filter(id => !selectedUnitIdsArray.includes(id))
        const unitsChanged = unitsAdded.length > 0 || unitsRemoved.length > 0
        
        // Check if unit prices changed
        let unitPricesChanged = false
        if (!unitsChanged && selectedUnitIdsArray.length > 0) {
          unitPricesChanged = selectedUnitIdsArray.some(unitId => {
            const currentPrice = unitPrices.get(unitId) || ''
            const previousPrice = previousUnitPrices.get(unitId) || ''
            return currentPrice !== previousPrice
          })
        }

        // Create timeline events based on what changed
        const timelineEvents: Array<{
          title: string
          description: string
          metadata: Record<string, unknown>
        }> = []

        if (isUpdate) {
          // This is an update - create specific events for each change
          
          if (expiryDateChanged) {
            const newExpiry = formattedExpiryDate ? formatDateForDescription(formattedExpiryDate) : 'Not Set'
            timelineEvents.push({
              title: `Update Expiry date for quotation`,
              description: `Update Expiry date for quotation (quotation details) (Expiry date: ${newExpiry}) by ${userName}.`,
              metadata: {
                field: 'expiry_date',
                old_value: previousExpiryDate || null,
                new_value: formattedExpiryDate || null,
                changed_by: userName,
                quotation_amount: Number(quotationAmount),
                quotation_date: formattedQuotationDate,
                old_stage: oldStage,
                new_stage: 'Quotation'
              }
            })
          }

          if (amountChanged) {
            const oldAmount = previousAmount ? Number(previousAmount).toLocaleString('en-IN') : '0'
            const newAmount = Number(quotationAmount).toLocaleString('en-IN')
            timelineEvents.push({
              title: `Update Quotation amount for quotation`,
              description: `Quotation amount updated for quotation (quotation details) by ${userName}. Previous Amount: ₹${oldAmount}, New Amount: ₹${newAmount}.`,
              metadata: {
                field: 'quotation_amount',
                old_value: previousAmount || '0',
                new_value: quotationAmount,
                changed_by: userName,
                quotation_date: formattedQuotationDate,
                expiry_date: formattedExpiryDate,
                old_stage: oldStage,
                new_stage: 'Quotation'
              }
            })
          }

          if (unitsChanged) {
            const unitNumbersAdded: string[] = []
            const unitNumbersRemoved: string[] = []
            
            for (const unitId of unitsAdded) {
              const unit = projectDetails?.plots.find(p => p.id === unitId)
              if (unit) {
                unitNumbersAdded.push(unit.plot_number)
              }
            }
            
            for (const unitId of unitsRemoved) {
              const unit = projectDetails?.plots.find(p => p.id === unitId)
              if (unit) {
                unitNumbersRemoved.push(unit.plot_number)
              }
            }

            let changeDescription = `Units updated for quotation by ${userName}.`
            if (unitNumbersAdded.length > 0) {
              changeDescription += ` Added: ${unitNumbersAdded.join(', ')}.`
            }
            if (unitNumbersRemoved.length > 0) {
              changeDescription += ` Removed: ${unitNumbersRemoved.join(', ')}.`
            }

            timelineEvents.push({
              title: `Update Units for quotation`,
              description: changeDescription,
              metadata: {
                field: 'selected_units',
                units_added: unitsAdded,
                units_removed: unitsRemoved,
                changed_by: userName,
                quotation_amount: Number(quotationAmount),
                quotation_date: formattedQuotationDate,
                expiry_date: formattedExpiryDate,
                old_stage: oldStage,
                new_stage: 'Quotation'
              }
            })
          }

          if (unitPricesChanged && !unitsChanged) {
            const priceChangedUnits: string[] = []
            selectedUnitIdsArray.forEach(unitId => {
              const currentPrice = unitPrices.get(unitId) || ''
              const previousPrice = previousUnitPrices.get(unitId) || ''
              if (currentPrice !== previousPrice) {
                const unit = projectDetails?.plots.find(p => p.id === unitId)
                if (unit) {
                  priceChangedUnits.push(unit.plot_number)
                }
              }
            })

            if (priceChangedUnits.length > 0) {
              timelineEvents.push({
                title: `Update Unit prices for quotation`,
                description: `Unit prices updated for quotation (quotation details) by ${userName}. Units affected: ${priceChangedUnits.join(', ')}.`,
                metadata: {
                  field: 'unit_prices',
                  units_updated: priceChangedUnits,
                  changed_by: userName,
                  quotation_amount: Number(quotationAmount),
                  quotation_date: formattedQuotationDate,
                  expiry_date: formattedExpiryDate,
                  old_stage: oldStage,
                  new_stage: 'Quotation'
                }
              })
            }
          }

          if (notesChanged) {
            timelineEvents.push({
              title: `Update Notes for quotation`,
              description: `Notes updated for quotation (quotation details) by ${userName}.`,
              metadata: {
                field: 'notes',
                old_value: previousNotes || null,
                new_value: notes.trim() || null,
                changed_by: userName,
                quotation_amount: Number(quotationAmount),
                quotation_date: formattedQuotationDate,
                expiry_date: formattedExpiryDate,
                old_stage: oldStage,
                new_stage: 'Quotation'
              }
            })
          }
        } else {
          // This is a new quotation - create the standard event
          let description = `Deal stage changed from "${oldStage}" to "Quotation" by ${userName}. Project: ${selectedProject.name}. Quotation Amount: ₹${Number(quotationAmount).toLocaleString('en-IN')}. Quotation Date: ${formatDateForDescription(formattedQuotationDate)}.`
          if (formattedExpiryDate) {
            description += ` Expiry Date: ${formatDateForDescription(formattedExpiryDate)}.`
          }
          if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
            // Get unit numbers with project and block/section info for selected units
            const unitDescriptions: string[] = []
            for (const unitId of selectedUnitIdsArray) {
              // Try to find unit in allSelectedUnitDetails first (includes units from all projects)
              let unit = allSelectedUnitDetails.find(p => p.id === unitId)
              if (!unit) {
                // Fallback to projectDetails if not found
                unit = projectDetails?.plots.find(p => p.id === unitId)
              }
              
              if (unit) {
                let unitDesc = unit.plot_number
                
                // Fetch project name
                let projectName = selectedProject.name // Default to selected project
                if (unit.project_id && unit.project_id !== selectedProjectId) {
                  try {
                    const { data: projectData } = await supabase
                      .from('projects')
                      .select('name')
                      .eq('id', unit.project_id)
                      .single()
                    if (projectData?.name) {
                      projectName = projectData.name
                    }
                  } catch (e) {
                    console.error('Error fetching project name:', e)
                  }
                }
                
                // Fetch block/section name if available
                let blockName: string | null = null
                if (unit.block_id) {
                  try {
                    const { data: blockData } = await supabase
                      .from('blocks')
                      .select('name')
                      .eq('id', unit.block_id)
                      .single()
                    if (blockData?.name) {
                      blockName = blockData.name
                    }
                  } catch (e) {
                    console.error('Error fetching block name:', e)
                  }
                }
                
                // Format: Unit A-1 (Project Name, Section Name) or Unit A-1 (Project Name)
                if (blockName) {
                  unitDesc = `${unit.plot_number} (${projectName}, ${blockName})`
                } else {
                  unitDesc = `${unit.plot_number} (${projectName})`
                }
                
                unitDescriptions.push(unitDesc)
              }
            }
            if (unitDescriptions.length > 0) {
              description += ` Units on hold: ${unitDescriptions.join(', ')}.`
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
              }
            }
            metadata.units_on_hold = unitsOnHoldData
          }

          timelineEvents.push({
            title: 'Deal Stage Changed to Quotation',
            description,
            metadata
          })
        }

        // Store selected unit IDs in metadata for Negotiation modal (for all events)
        if (hasInventoryFeature && selectedUnitIdsArray.length > 0) {
          for (const event of timelineEvents) {
            event.metadata.selected_unit_ids = selectedUnitIdsArray
            event.metadata.primary_unit_id = primaryUnitId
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
            event.metadata.units_on_hold = unitsOnHoldData
          }
        }

        // Create timeline events
        // Use 'status_change' and 'status_updated' for both new quotations and updates
        // since 'update' and 'quotation_updated' are not valid timeline event types
        let eventId: string | null = null
        for (const event of timelineEvents) {
          eventId = await timelineService.createTimelineEvent({
            lead_id: leadId,
            event_type: 'status_change',
            event_subtype: 'status_updated',
            title: event.title,
            description: event.description,
            metadata: event.metadata as Json,
            priority: 'normal',
            is_private: false
          })
        }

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

          {/* Existing Negotiation Units Section */}
          {hasInventoryFeature && existingNegotiationUnits.size > 0 && (
            <div className="border-t border-neutral-200 pt-6 space-y-4">
              <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-neutral-800 mb-1">
                      <i className="fas fa-info-circle mr-2 text-warning"></i>
                      Existing Units from Negotiation Stage
                    </h3>
                    <p className="text-xs text-neutral-600 mb-2">
                      {existingNegotiationUnitDetails.length > 0 ? (
                        <>
                          Unit{existingNegotiationUnitDetails.length > 1 ? 's' : ''}{' '}
                          <strong>
                            {existingNegotiationUnitDetails.map(u => u.plot_number).join(', ')}
                          </strong>{' '}
                          {existingNegotiationUnitDetails.length > 1 ? 'are' : 'is'} currently on hold from the Negotiation stage.
                        </>
                      ) : (
                        <>
                          {existingNegotiationUnits.size} unit{existingNegotiationUnits.size > 1 ? 's' : ''}{' '}
                          {existingNegotiationUnits.size > 1 ? 'are' : 'is'} currently on hold from the Negotiation stage.
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepExistingUnits}
                        onChange={(e) => {
                          setKeepExistingUnits(e.target.checked)
                          const newSelectedIds = new Set(selectedUnitIds)
                          if (e.target.checked) {
                            // Add all existing negotiation units
                            existingNegotiationUnits.forEach(unitId => {
                              newSelectedIds.add(unitId)
                            })
                          } else {
                            // Remove all existing negotiation units
                            existingNegotiationUnits.forEach(unitId => {
                              newSelectedIds.delete(unitId)
                            })
                          }
                          setSelectedUnitIds(newSelectedIds)
                        }}
                        className="w-4 h-4 text-primary border-primary rounded focus:ring-primary cursor-pointer"
                      />
                      <span className="ml-2 text-sm text-neutral-700">
                        Keep {existingNegotiationUnits.size > 1 ? 'these units' : 'this unit'} in the quotation
                      </span>
                    </label>
                  </div>
                  {!keepExistingUnits && (
                    <span className="text-xs text-warning font-medium">
                      Unit{existingNegotiationUnits.size > 1 ? 's' : ''} will be released when quotation is saved
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Unit Selection Section (Only if inventory feature is enabled) */}
          {hasInventoryFeature && selectedProjectId && projectDetails && (
            <div className={`border-t border-neutral-200 pt-6 space-y-4 ${existingNegotiationUnits.size > 0 ? 'mt-0' : ''}`}>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-neutral-700">
                  <i className="fas fa-layer-group mr-2 text-primary"></i>
                  Select Units {existingNegotiationUnits.size > 0 && keepExistingUnits ? '(Existing units included)' : '(Optional)'} - Will be set to Hold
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

                  {/* Selected Units List with Price Inputs */}
                  {selectedUnits.length > 0 && (
                    <div className="bg-primary/5 border border-primary/20 rounded-lg p-3">
                      <div className="text-xs font-semibold text-neutral-700 mb-2">Selected Units & Prices:</div>
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {selectedUnits.map(unit => (
                          <div
                            key={unit.id}
                            className="bg-white border border-primary/30 rounded px-2 py-2 space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-neutral-900 text-xs">{unit.plot_number}</span>
                              <button
                                type="button"
                                onClick={() => handleUnitToggle(unit.id)}
                                className="text-error hover:text-error-dark cursor-pointer text-xs"
                              >
                                <i className="fas fa-times"></i>
                              </button>
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center gap-1">
                                <span className="text-xs text-neutral-600">₹</span>
                              <NumberInput
                                value={unitPrices.get(unit.id) || ''}
                                onChange={(e) => handleUnitPriceChange(unit.id, e.target.value)}
                                onBlur={(e) => {
                                  // Validate on blur to ensure errors are shown even if user didn't type
                                  const error = validateUnitPrice(e.target.value)
                                  const newErrors = new Map(unitPriceErrors)
                                  if (error) {
                                    newErrors.set(unit.id, error)
                                  } else {
                                    newErrors.delete(unit.id)
                                  }
                                  setUnitPriceErrors(newErrors)
                                }}
                                placeholder="Enter price"
                                className={`flex-1 px-2 py-1 text-xs border rounded focus:ring-1 focus:ring-primary focus:outline-none ${
                                    unitPriceErrors.has(unit.id)
                                      ? 'border-error focus:border-error focus:ring-error'
                                      : 'border-primary/30 focus:border-primary'
                                  }`}
                                  min="0"
                                  step="0.01"
                                />
                              </div>
                              {unitPriceErrors.has(unit.id) && (
                                <p className="text-xs text-error ml-4">
                                  {unitPriceErrors.get(unit.id)}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                      {selectedUnits.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-primary/20 text-xs">
                            <div className="flex justify-between items-center">
                              <span className="text-neutral-700 font-medium">Total:</span>
                              <span className="text-primary font-semibold">
                                ₹{quotationAmount && Number(quotationAmount) > 0 ? Number(quotationAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
                              </span>
                            </div>
                          </div>
                      )}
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
                            allowedUnitIds={leadPlotIds} // Allow units linked to this lead to be reselected
                            currentHoldByName={profile?.name || undefined} // Allow units held by current user to be reselected
                            hidePriceInTooltip={profile?.role === 'agent'} // Hide price in tooltip for agents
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
                {hasInventoryFeature && selectedUnitIds.size > 0 && (
                  <span className="ml-2 text-xs text-neutral-500">(Auto-calculated from unit prices)</span>
                )}
              </label>
              <NumberInput
                value={quotationAmount}
                onChange={(e) => setQuotationAmount(e.target.value)}
                placeholder="Enter amount"
                className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                disabled={hasInventoryFeature && selectedUnitIds.size > 0}
                readOnly={hasInventoryFeature && selectedUnitIds.size > 0}
              />
              <p className="mt-1 text-xs text-neutral-500">
                {hasInventoryFeature && selectedUnitIds.size > 0
                  ? 'Total is calculated from unit prices above'
                  : 'Enter the quotation amount'}
              </p>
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
                readOnly
                disabled
                className="w-full px-4 py-2 border-2 border-primary rounded-lg bg-neutral-100 cursor-not-allowed opacity-75"
              />
              <p className="mt-1 text-xs text-neutral-500">Date when quotation is created (automatically set to today)</p>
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

