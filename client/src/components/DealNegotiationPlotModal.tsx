import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Swal from 'sweetalert2'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../hooks/useProfile'
import { ProjectService } from '../services/projectService'
import { timelineService } from '../services/timelineService'
import { unitReleaseRequestService } from '../services/unitReleaseRequestService'
import { QuotationExpiryService } from '../services/quotationExpiryService.ts'
import { UnitSelectionList } from './UnitSelectionList'
import { formatDate } from '../utils/dateFormat'
import type { Project, ProjectWithPlots, HoldEntry } from '../types/project'
import type { CrmUserProfile } from '../types/user'
import OtpVerificationModal from './OtpVerificationModal'
import { API_BASE_URL } from '../api'

const bringSwalToFront = () => {
  const container = document.querySelector('.swal2-container') as HTMLElement | null
  if (container) {
    container.style.zIndex = '10001'
  }
  const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement | null
  if (backdrop) {
    backdrop.style.zIndex = '10000'
  }
}

interface DealNegotiationPlotModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  leadName?: string | null
  assignedUserName?: string | null
  currentPlotId?: string | null
}

type HoldStatus = 'hold' | 'strong_hold'

const HOLD_STATUS_OPTIONS: Array<{ value: HoldStatus; label: string; description: string }> = [
  {
    value: 'hold',
    label: 'Hold',
    description: 'Temporarily reserve this unit while negotiations are in progress.'
  },
  {
    value: 'strong_hold',
    label: 'Strong Hold',
    description: 'High-priority reservation that blocks other agents from selecting this unit.'
  }
]

const getOrganizationId = (profile: CrmUserProfile | null): string | null => {
  if (!profile) return null
  if (profile.role === 'organization') return profile.id
  return profile.organization_id
}

/**
 * Normalizes lead plot IDs from various fields (plot_ids, primary_plot_id, plot_id)
 * Ensures consistent access across all storage patterns
 */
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

export default function DealNegotiationPlotModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  leadName,
  assignedUserName,
  currentPlotId
}: DealNegotiationPlotModalProps) {
  const { data: profile } = useProfile()
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [projectDetails, setProjectDetails] = useState<ProjectWithPlots | null>(null)
  const [selectedSectionId, setSelectedSectionId] = useState<string>('')
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(new Set())
  const [searchTerm, setSearchTerm] = useState('')
  const [holdStatus, setHoldStatus] = useState<HoldStatus>('hold')
  const [holdByName, setHoldByName] = useState(profile?.name || '')
  const [holdExpiryDate, setHoldExpiryDate] = useState<string>('')
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [loadingUnits, setLoadingUnits] = useState(false)
  const [saving, setSaving] = useState(false)
  const [currentLeadPlotIds, setCurrentLeadPlotIds] = useState<Set<string>>(new Set())
  const [leadAssignedTo, setLeadAssignedTo] = useState<string | null>(null) // Current lead's assigned_to
  const [unitsLinkedToUserLeads, setUnitsLinkedToUserLeads] = useState<Set<string>>(new Set()) // Units linked to leads assigned to current user
  const [quotationUnitIds, setQuotationUnitIds] = useState<Set<string>>(new Set()) // Units that were quoted for this deal
  const [initialValues, setInitialValues] = useState<{
    projectId: string
    unitIds: Set<string>
    holdStatus: HoldStatus
    holdByName: string
    holdExpiryDate: string
  } | null>(null)
  const [showOtpModal, setShowOtpModal] = useState(false)
  const [isOtpVerifying, setIsOtpVerifying] = useState(false)

  /** Guard to prevent overlapping project fetches when effect re-runs. */
  const loadingProjectsRef = useRef(false)
  const onSuccessRef = useRef(onSuccess)
  onSuccessRef.current = onSuccess
  const loadInitialValuesRef = useRef<() => Promise<void>>(() => Promise.resolve())

  // Reset modal state when closed
  useEffect(() => {
    if (!isOpen) {
      loadingProjectsRef.current = false
      setSelectedProjectId('')
      setProjectDetails(null)
      setSelectedSectionId('')
      setSelectedUnitIds(new Set())
      setSearchTerm('')
      setHoldStatus('hold')
      setHoldByName(profile?.name || '')
      setHoldExpiryDate('')
      setLoadingProjects(false)
      setLoadingUnits(false)
      setSaving(false)
      setCurrentLeadPlotIds(new Set())
      setInitialValues(null)
      setLeadAssignedTo(null)
      setUnitsLinkedToUserLeads(new Set())
      setQuotationUnitIds(new Set())
    }
  }, [isOpen, profile?.name])

  // Load current lead data when modal opens to track associated units
  useEffect(() => {
    const loadCurrentLead = async () => {
      if (!isOpen || !leadId) {
        setCurrentLeadPlotIds(new Set())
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
          setCurrentLeadPlotIds(new Set(normalizedIds))
          setLeadAssignedTo(currentLead.assigned_to)
        }
      } catch (error) {
        console.error('Error loading current lead:', error)
        setCurrentLeadPlotIds(new Set())
        setLeadAssignedTo(null)
        // Don't block modal if this fails
      }
    }

    void loadCurrentLead()
  }, [isOpen, leadId])

  // Load units linked to leads assigned to current user
  useEffect(() => {
    const loadUnitsLinkedToUserLeads = async () => {
      if (!isOpen || !profile?.id) {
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
  }, [isOpen, profile?.id])

  // Load quotation units when modal opens
  useEffect(() => {
    const loadQuotationUnits = async () => {
      if (!isOpen || !leadId) {
        setQuotationUnitIds(new Set())
        return
      }

      try {
        const events = await timelineService.getLeadTimelineEvents(leadId)
        const quotationEvent = events.find(
          (event) =>
            event.title === 'Deal Stage Changed to Quotation' &&
            event.metadata &&
            typeof event.metadata === 'object' &&
            'new_stage' in event.metadata &&
            event.metadata.new_stage === 'Quotation' &&
            'selected_unit_ids' in event.metadata
        )

        if (quotationEvent && quotationEvent.metadata && typeof quotationEvent.metadata === 'object') {
          const metadata = quotationEvent.metadata as Record<string, unknown>
          const selectedUnitIds = metadata.selected_unit_ids as string[] | undefined
          const primaryUnitId = metadata.primary_unit_id as string | undefined

          if (selectedUnitIds && selectedUnitIds.length > 0) {
            setQuotationUnitIds(new Set(selectedUnitIds))
          } else if (primaryUnitId) {
            // Fallback to primary unit if selected_unit_ids not available
            setQuotationUnitIds(new Set([primaryUnitId]))
          } else {
            setQuotationUnitIds(new Set())
          }
        } else {
          setQuotationUnitIds(new Set())
        }
      } catch (error) {
        console.error('Error loading quotation units:', error)
        setQuotationUnitIds(new Set())
      }
    }

    void loadQuotationUnits()
  }, [isOpen, leadId])

  // Load initial values when modal opens (defined here so loadProjects effect can depend on it)
  const loadInitialValues = useCallback(async () => {
    try {
      // Get negotiation timeline event
      const events = await timelineService.getLeadTimelineEvents(leadId)
      const negotiationEvent = events.find(
        (event) =>
          event.title === 'Deal Moved to Negotiation' &&
          event.metadata &&
          typeof event.metadata === 'object' &&
          'new_stage' in event.metadata &&
          event.metadata.new_stage === 'Negotiation'
      )

      let initialProjectId = ''
      let initialUnitIds = new Set<string>()
      let initialHoldStatus: HoldStatus = 'hold'
      let initialHoldByName = profile?.name || ''
      let initialHoldExpiryDate = ''

      if (negotiationEvent?.metadata && typeof negotiationEvent.metadata === 'object') {
        const metadata = negotiationEvent.metadata as Record<string, unknown>

        // Get unit IDs and project
        const units = metadata.units as Array<{ id: string; project_id: string }> | undefined
        if (units && units.length > 0) {
          initialUnitIds = new Set(units.map(u => u.id))
          if (units[0]?.project_id) {
            initialProjectId = units[0].project_id
          }
        }

        // Get hold status and details
        initialHoldStatus = (metadata.hold_status as HoldStatus) || 'hold'
        initialHoldByName = (metadata.hold_by as string) || profile?.name || ''
        initialHoldExpiryDate = (metadata.hold_expiry_date as string) || ''
      } else {
        // Fallback to current lead data
        const { data: currentLead } = await supabase
          .from('leads')
          .select('plot_id, primary_plot_id, plot_ids')
          .eq('id', leadId)
          .single()

        if (currentLead) {
          const normalizedIds = normalizeLeadPlotIds(currentLead)
          initialUnitIds = new Set(normalizedIds)
        }
      }

      setInitialValues({
        projectId: initialProjectId,
        unitIds: initialUnitIds,
        holdStatus: initialHoldStatus,
        holdByName: initialHoldByName,
        holdExpiryDate: initialHoldExpiryDate
      })
    } catch (error) {
      console.error('Error loading initial values:', error)
      setInitialValues(null)
    }
  }, [leadId, profile])

  loadInitialValuesRef.current = loadInitialValues

  // Load projects and check for quotation units when modal opens (run only on open/lead/profile change to prevent fluctuation)
  useEffect(() => {
    const loadProjects = async () => {
      if (!isOpen || !profile) return
      if (loadingProjectsRef.current) return
      loadingProjectsRef.current = true
      setLoadingProjects(true)

      void QuotationExpiryService.checkAndProcessExpiredQuotation(leadId).then((wasProcessed: boolean) => {
        if (wasProcessed) onSuccessRef.current()
      }).catch((error: unknown) => {
        console.error('Error checking quotation expiry:', error)
      })

      try {
        const fetchedProjects = await ProjectService.getProjects(profile)
        setProjects(fetchedProjects)

        let didSelectProject = false

        try {
          const events = await timelineService.getLeadTimelineEvents(leadId)
          const quotationEvent = events.find(
            (event) =>
              event.title === 'Deal Stage Changed to Quotation' &&
              event.metadata &&
              typeof event.metadata === 'object' &&
              'new_stage' in event.metadata &&
              event.metadata.new_stage === 'Quotation' &&
              'selected_unit_ids' in event.metadata
          )

          if (quotationEvent && quotationEvent.metadata && typeof quotationEvent.metadata === 'object') {
            const metadata = quotationEvent.metadata as Record<string, unknown>
            const selectedUnitIds = metadata.selected_unit_ids as string[] | undefined
            const primaryUnitId = metadata.primary_unit_id as string | undefined
            const expiryDate = metadata.expiry_date as string | undefined

            if (expiryDate) {
              const formattedExpiry = expiryDate.includes('T')
                ? expiryDate.split('T')[0]
                : expiryDate.split(' ')[0]
              setHoldExpiryDate(formattedExpiry)
            }

            if (selectedUnitIds && selectedUnitIds.length > 0 && primaryUnitId) {
              const { data: unitData } = await supabase
                .from('plots')
                .select('project_id')
                .eq('id', primaryUnitId)
                .single()

              if (unitData?.project_id) {
                const project = fetchedProjects.find(p => p.id === unitData.project_id)
                if (project) {
                  setSelectedProjectId(project.id)
                  didSelectProject = true
                }
              }
            }
          }
        } catch (timelineError) {
          console.error('Error loading quotation units:', timelineError)
        }

        if (fetchedProjects.length === 1 && !didSelectProject) {
          setSelectedProjectId(fetchedProjects[0].id)
        }

        await loadInitialValuesRef.current()
      } catch (error) {
        console.error('Error loading projects:', error)
        await Swal.fire({
          title: 'Error',
          text: error instanceof Error ? error.message : 'Failed to load projects',
          icon: 'error'
        })
      } finally {
        loadingProjectsRef.current = false
        setLoadingProjects(false)
      }
    }

    void loadProjects()
  }, [isOpen, profile, leadId])

  // Update holdByName when profile or assigned user changes
  useEffect(() => {
    setHoldByName(assignedUserName || profile?.name || '')
  }, [profile?.name, assignedUserName])

  // Load project details when a project is selected
  useEffect(() => {
    const loadProjectDetails = async () => {
      if (!selectedProjectId || !profile) {
        setProjectDetails(null)
        setSelectedSectionId('')
        // Don't clear selectedUnitIds here - preserve units from other projects
        return
      }

      setLoadingUnits(true)
      try {
        const details = await ProjectService.getProject(selectedProjectId, profile)
        setProjectDetails(details)

        // Don't auto-select a section - let user choose "All Sections" to see unassigned units
        setSelectedSectionId('')

        // Pre-select units from quotation that exist in current project
        const unitsToPreSelect = new Set<string>()

        // First check currentPlotId if provided
        if (currentPlotId && details.plots.some(plot => plot.id === currentPlotId)) {
          unitsToPreSelect.add(currentPlotId)
        }

        // Then check for units from Quotation timeline event
        try {
          const events = await timelineService.getLeadTimelineEvents(leadId)
          const quotationEvent = events.find(
            (event) =>
              event.title === 'Deal Stage Changed to Quotation' &&
              event.metadata &&
              typeof event.metadata === 'object' &&
              'selected_unit_ids' in event.metadata
          )

          if (quotationEvent && quotationEvent.metadata && typeof quotationEvent.metadata === 'object') {
            const metadata = quotationEvent.metadata as Record<string, unknown>
            const selectedUnitIdsFromQuotation = metadata.selected_unit_ids as string[] | undefined
            const primaryUnitId = metadata.primary_unit_id as string | undefined

            // Pre-select ALL units from quotation that exist in current project
            if (selectedUnitIdsFromQuotation && selectedUnitIdsFromQuotation.length > 0) {
              selectedUnitIdsFromQuotation.forEach(unitId => {
                if (details.plots.some(plot => plot.id === unitId)) {
                  unitsToPreSelect.add(unitId)
                }
              })
            } else if (primaryUnitId && details.plots.some(plot => plot.id === primaryUnitId)) {
              // Fallback to primary if selected_unit_ids not available
              unitsToPreSelect.add(primaryUnitId)
            }
          }
        } catch (timelineError) {
          console.error('Error loading quotation units:', timelineError)
        }

        // Preserve existing selected units (from other projects) and merge with units from quotation
        setSelectedUnitIds(prevSelected => {
          const mergedUnits = new Set(prevSelected)
          // Merge quotation units with existing selected units
          unitsToPreSelect.forEach(id => mergedUnits.add(id))
          return mergedUnits
        })

        // Set section and hold status from first unit in current project (if any)
        if (unitsToPreSelect.size > 0) {
          const firstUnitId = Array.from(unitsToPreSelect)[0]
          const firstUnit = details.plots.find(plot => plot.id === firstUnitId)
          if (firstUnit) {
            if (firstUnit.block_id) {
              setSelectedSectionId(firstUnit.block_id)
            }
            if (firstUnit.status === 'strong_hold') {
              setHoldStatus('strong_hold')
            }
            // Don't change holdByName - always use logged-in user's name
            // holdByName is already set to profile.name via useEffect
          }
        }
      } catch (error) {
        console.error('Error loading project details:', error)
        await Swal.fire({
          title: 'Error',
          text: error instanceof Error ? error.message : 'Failed to load units for the selected project',
          icon: 'error'
        })
      } finally {
        setLoadingUnits(false)
      }
    }

    void loadProjectDetails()
  }, [selectedProjectId, profile, currentPlotId, leadId])

  const sectionOptions = useMemo(() => {
    if (!projectDetails?.blocks?.length) {
      return []
    }
    return projectDetails.blocks
  }, [projectDetails])

  const filteredUnits = useMemo(() => {
    if (!projectDetails || !profile) return []

    // Filter: Only show units that:
    // 1. Were quoted for this deal (in quotationUnitIds)
    // 2. Are currently on hold (status === 'hold' or 'strong_hold')
    // 3. Already selected units (so they don't disappear when user deselects)
    // 4. Units linked to current lead (for backward compatibility)

    return projectDetails.plots.filter(plot => {
      // Section and search filters
      const matchesSection = selectedSectionId
        ? (plot.block_id === selectedSectionId || !plot.block_id || plot.block_id === '')
        : true
      const matchesSearch = searchTerm
        ? plot.plot_number.toLowerCase().includes(searchTerm.toLowerCase())
        : true

      // Check if unit was quoted for this deal
      const wasQuoted = quotationUnitIds.has(plot.id)

      // Status checks
      const isRegularHold = plot.status === 'hold'
      const isStrongHold = plot.status === 'strong_hold'
      const isSold = plot.status === 'sold'

      // Check if unit is already selected (preserve selection)
      const isSelected = selectedUnitIds.has(plot.id)

      // Check if unit is linked to current lead (backward compatibility)
      const isLinkedToCurrentLead = currentLeadPlotIds.has(plot.id)

      // Check if unit is linked to current user's other leads (allow viewing/selecting)
      const isLinkedToUserLeads = unitsLinkedToUserLeads.has(plot.id)

      // Base visibility criteria
      const shouldShow = wasQuoted || isSelected || isLinkedToCurrentLead || isLinkedToUserLeads || isRegularHold

      // STRICT HIDE for Agents:
      // 1. Hide sold units unless already selected or linked to this lead
      if (isSold && !isSelected && !isLinkedToCurrentLead) {
        return false
      }

      // 2. Hide strong hold units unless already selected or linked to this lead
      if (isStrongHold && !isSelected && !isLinkedToCurrentLead) {
        return false
      }

      return matchesSection && matchesSearch && shouldShow
    })
  }, [projectDetails, profile, selectedSectionId, searchTerm, selectedUnitIds, quotationUnitIds, currentLeadPlotIds, unitsLinkedToUserLeads])

  const organizationId = getOrganizationId(profile)

  // Check if values have changed from initial values
  const hasValuesChanged = useMemo(() => {
    if (!initialValues) return true // If no initial values, allow save

    const projectChanged = selectedProjectId !== initialValues.projectId

    const unitIdsChanged =
      selectedUnitIds.size !== initialValues.unitIds.size ||
      Array.from(selectedUnitIds).some(id => !initialValues.unitIds.has(id)) ||
      Array.from(initialValues.unitIds).some(id => !selectedUnitIds.has(id))

    const holdStatusChanged = holdStatus !== initialValues.holdStatus
    const holdByNameChanged = holdByName.trim() !== initialValues.holdByName.trim()
    const holdExpiryChanged = holdExpiryDate !== initialValues.holdExpiryDate

    return projectChanged || unitIdsChanged || holdStatusChanged || holdByNameChanged || holdExpiryChanged
  }, [initialValues, selectedProjectId, selectedUnitIds, holdStatus, holdByName, holdExpiryDate])

  const handleUnitSelection = (unitId: string) => {
    setSelectedUnitIds(prev => {
      const next = new Set(prev)
      if (next.has(unitId)) {
        next.delete(unitId)
      } else {
        next.add(unitId)
      }
      return next
    })
  }

  const validateSelection = async () => {
    if (!selectedProjectId) {
      await Swal.fire({
        title: 'Project Required',
        text: 'Please select a project before continuing.',
        icon: 'warning'
      })
      return false
    }

    if (selectedUnitIds.size === 0) {
      await Swal.fire({
        title: 'Unit Required',
        text: 'Please select at least one unit to continue.',
        icon: 'warning'
      })
      return false
    }

    if (!holdByName.trim()) {
      await Swal.fire({
        title: 'Hold By Required',
        text: 'Please specify who is holding this unit.',
        icon: 'warning'
      })
      return false
    }

    // Validate hold expiry date (mandatory and must be future date)
    if (!holdExpiryDate) {
      await Swal.fire({
        title: 'Hold Expiry Date Required',
        text: 'Please select a hold expiry date. This date must be in the future.',
        icon: 'warning'
      })
      return false
    }

    // Check if expiry date is in the future
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const expiryDateObj = new Date(holdExpiryDate)
    expiryDateObj.setHours(0, 0, 0, 0)

    return true
  }

  const handleSave = async () => {
    const isValid = await validateSelection()
    if (!isValid || selectedUnitIds.size === 0) {
      return
    }

    if (holdStatus === 'strong_hold') {
      try {
        setSaving(true)
        const response = await fetch(`${API_BASE_URL}/api/otp/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: profile?.id,
            plotIds: Array.from(selectedUnitIds),
            leadId: leadId
          })
        })
        const result = await response.json()
        if (result.success) {
          if (result.otpRequired === false) {
            await executeSave(true)
          } else {
            setShowOtpModal(true)
          }
        } else {
          throw new Error(result.message || 'Failed to generate OTP')
        }
      } catch (_error) {
        Swal.fire({
          title: 'Error',
          text: 'Failed to start OTP verification',
          icon: 'error'
        })
      } finally {
        setSaving(false)
      }
      return
    }

    await executeSave()
  }

  const handleVerifyOtp = async (otpCode: string) => {
    setIsOtpVerifying(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotIds: Array.from(selectedUnitIds),
          leadId: leadId,
          otpCode
        })
      })
      const result = await response.json()
      if (result.success) {
        setShowOtpModal(false)
        await executeSave(true)
      } else {
        await Swal.fire({
          title: 'Verification Failed',
          text: result.message || 'Invalid or expired OTP',
          icon: 'error',
          didOpen: bringSwalToFront
        })
      }
    } catch (_error) {
      await Swal.fire({
        title: 'Error',
        text: 'Failed to verify OTP. Please try again.',
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setIsOtpVerifying(false)
    }
  }

  const executeSave = async (otpVerified = false) => {
    setSaving(true)
    try {
      const selectedUnitIdsArray = Array.from(selectedUnitIds)

      // Fetch current lead data BEFORE validation (fixes race condition)
      const { data: currentLead, error: leadFetchError } = await supabase
        .from('leads')
        .select('deal_stage, plot_id, primary_plot_id, plot_ids')
        .eq('id', leadId)
        .single()

      if (leadFetchError) {
        throw leadFetchError
      }

      const currentLeadUnitIds = normalizeLeadPlotIds(currentLead || undefined)
      const currentLeadUnitIdsSet = new Set(currentLeadUnitIds)

      const { data: unitsData, error: unitsFetchError } = await supabase
        .from('plots')
        .select('id, status, hold_by, plot_number, project_id, block_id')
        .in('id', selectedUnitIdsArray)

      if (unitsFetchError) {
        throw unitsFetchError
      }

      if (!unitsData || unitsData.length === 0) {
        throw new Error('Selected units not found.')
      }

      const soldUnits: string[] = []
      const heldByOthers: string[] = []

      // Validate each unit: check if sold, on hold, or already linked to another deal
      for (const unit of unitsData) {
        if (unit.status === 'sold') {
          soldUnits.push(unit.plot_number)
          continue
        }

        // Check if unit belongs to current lead - allow reselection
        const belongsToCurrentLead = currentLeadUnitIdsSet.has(unit.id)

        // If unit is on hold or strong_hold, check if it can be held for this deal
        if (unit.status === 'hold' || unit.status === 'strong_hold') {
          // Allow if already linked to current lead (for reselection)
          if (belongsToCurrentLead) {
            continue
          }

          // Unit is on hold/strong_hold and not part of current deal
          // Check if it's already linked to another deal
          const { data: linkedLeads, error: linkedLeadsError } = await supabase
            .from('leads')
            .select('id, full_name, deal_stage')
            .neq('id', leadId)
            .or(`plot_id.eq.${unit.id},primary_plot_id.eq.${unit.id}`)

          // Also check if unit is in plot_ids array for any other lead
          if (!linkedLeadsError && linkedLeads && linkedLeads.length === 0) {
            const { data: leadsWithPlotIds, error: plotIdsError } = await supabase
              .from('leads')
              .select('id, full_name, deal_stage, plot_ids')
              .neq('id', leadId)
              .limit(1000)

            if (!plotIdsError && leadsWithPlotIds) {
              for (const lead of leadsWithPlotIds) {
                if (lead.plot_ids && Array.isArray(lead.plot_ids) && lead.plot_ids.includes(unit.id)) {
                  linkedLeads.push(lead)
                  break
                }
              }
            }
          }

          if (!linkedLeadsError && linkedLeads && linkedLeads.length > 0) {
            const linkedLead = linkedLeads[0]
            const leadName = linkedLead.full_name || 'Another deal'
            const dealStage = linkedLead.deal_stage || 'Unknown stage'
            heldByOthers.push(
              `${unit.plot_number}: Already on ${unit.status === 'strong_hold' ? 'strong hold' : 'hold'} and linked to deal "${leadName}" (${dealStage})`
            )
            continue
          }

          const holderInfo = unit.hold_by ? ` (held by ${unit.hold_by})` : ''
          heldByOthers.push(
            `${unit.plot_number}: Already on ${unit.status === 'strong_hold' ? 'strong hold' : 'hold'}${holderInfo}. Unit must be available before it can be held for another deal.`
          )
        }
      }

      if (soldUnits.length > 0) {
        setSaving(false)
        onClose()
        await Swal.fire({
          title: 'Unit Already Sold',
          html: `The following units are already sold and cannot be selected:<br>${soldUnits.join(', ')}`,
          icon: 'error',
          didOpen: bringSwalToFront
        })
        return
      }

      if (heldByOthers.length > 0) {
        setSaving(false)
        onClose()
        await Swal.fire({
          title: 'Units Already Held',
          html: `These units are held by someone else:<br>${heldByOthers.join('<br>')}<br><br>Please deselect them or coordinate with the holder.`,
          icon: 'warning',
          didOpen: bringSwalToFront
        })
        return
      }

      // Check for pending release requests
      const pendingRequests = await unitReleaseRequestService.checkPendingReleaseRequests(selectedUnitIdsArray)
      if (pendingRequests.size > 0) {
        const affectedUnits = Array.from(pendingRequests.values())
          .map(req => `${req.plot_number} (${req.reason})`)
          .join('<br>')
        setSaving(false)
        onClose()
        await Swal.fire({
          title: 'Cannot Change Status',
          html: `The following units have pending release requests and cannot be updated:<br>${affectedUnits}<br><br>Please wait for the release request to be processed.`,
          icon: 'warning',
          didOpen: bringSwalToFront
        })
        return
      }

      const holdBy = holdByName.trim()
      const formattedHoldExpiry = holdExpiryDate
        ? new Date(`${holdExpiryDate}T00:00:00Z`).toISOString()
        : null

      if (!profile) {
        throw new Error('User profile not found')
      }

      await Promise.all(
        unitsData.map(async (unit) => {
          let holdEntries: HoldEntry[] = []
          try {
            const holdByStr = typeof unit.hold_by === 'string' ? unit.hold_by : JSON.stringify(unit.hold_by)
            if (holdByStr.trim().startsWith('[')) {
              holdEntries = JSON.parse(holdByStr)
            } else if (typeof unit.hold_by === 'string' && unit.hold_by.trim()) {
              const names = unit.hold_by.split(',').map(s => s.trim()).filter(Boolean)
              holdEntries = names.map(name => ({ name, till: null }))
            }
          } catch (e) {
            console.error('Error parsing existing holds:', e)
          }

          const existingIndex = holdEntries.findIndex(h => h.name.toLowerCase() === holdBy.toLowerCase())
          if (existingIndex >= 0) {
            holdEntries[existingIndex].till = formattedHoldExpiry
            holdEntries[existingIndex].lead_id = leadId
            if (otpVerified) {
              holdEntries[existingIndex].otp_verified = true
            }
          } else {
            holdEntries.push({
              name: holdBy,
              till: formattedHoldExpiry,
              lead_id: leadId,
              otp_verified: otpVerified
            })
          }

          return ProjectService.updatePlot(
            unit.id,
            {
              status: holdStatus,
              hold_by: JSON.stringify(holdEntries),
              hold_valid_till: holdEntries.reduce((max, h) => {
                if (!h.till) return max
                if (!max) return h.till
                return new Date(h.till) > new Date(max) ? h.till : max
              }, null as string | null),
              sold_to: undefined,
              sold_by: undefined,
              price: undefined
            },
            profile
          )
        })
      )

      const oldStage = currentLead?.deal_stage || 'Not Set'

      // Update lead with new stage and unit references
      const primaryUnitId = selectedUnitIdsArray[0]
      const { error: leadUpdateError } = await supabase
        .from('leads')
        .update({
          deal_stage: 'Negotiation',
          plot_id: primaryUnitId,
          primary_plot_id: primaryUnitId,
          plot_ids: selectedUnitIdsArray
        })
        .eq('id', leadId)

      if (leadUpdateError) {
        throw leadUpdateError
      }

      // Release other units from Quotation stage or previous selections if they exist
      try {
        const releaseCandidates = new Set<string>()
        const previousPlotIds =
          (currentLead?.plot_ids && currentLead.plot_ids.length > 0
            ? currentLead.plot_ids
            : currentLead?.primary_plot_id
              ? [currentLead.primary_plot_id]
              : currentLead?.plot_id
                ? [currentLead.plot_id]
                : []) as string[]
        previousPlotIds.forEach(id => releaseCandidates.add(id))

        const quotationEvents = await timelineService.getLeadTimelineEvents(leadId)
        const quotationEvent = quotationEvents.find(
          (event) =>
            event.title === 'Deal Stage Changed to Quotation' &&
            event.metadata &&
            typeof event.metadata === 'object' &&
            'new_stage' in event.metadata &&
            event.metadata.new_stage === 'Quotation' &&
            'selected_unit_ids' in event.metadata
        )

        if (quotationEvent && quotationEvent.metadata && typeof quotationEvent.metadata === 'object') {
          const metadata = quotationEvent.metadata as Record<string, unknown>
          const quotationUnitIds = metadata.selected_unit_ids as string[] | undefined
          quotationUnitIds?.forEach(id => releaseCandidates.add(id))
        }

        const unitsToRelease = Array.from(releaseCandidates).filter(
          id => id && !selectedUnitIds.has(id)
        )

        if (unitsToRelease.length > 0) {
          const releasedUnits: string[] = []
          const failedUnits: string[] = []

          for (const unitId of unitsToRelease) {
            try {
              const { data: unitData } = await supabase
                .from('plots')
                .select('plot_number, status')
                .eq('id', unitId)
                .single()

              if (unitData && (unitData.status === 'hold' || unitData.status === 'strong_hold')) {
                try {
                  if (!profile) {
                    throw new Error('User profile not found')
                  }
                  await ProjectService.updatePlot(
                    unitId,
                    {
                      status: 'available',
                      hold_by: null
                    },
                    profile
                  )
                  releasedUnits.push(unitData.plot_number || unitId)
                } catch (releaseError) {
                  console.error(`Error releasing unit ${unitId}:`, releaseError)
                  failedUnits.push(unitData.plot_number || unitId)
                }
              }
            } catch (releaseError) {
              console.error(`Error processing unit ${unitId} for release:`, releaseError)
              failedUnits.push(unitId)
            }
          }

          if (releasedUnits.length > 0 || failedUnits.length > 0) {
            console.log(
              `Released ${releasedUnits.length} unit(s) from previous stages. Failed: ${failedUnits.length}`
            )
          }
        }
      } catch (releaseError) {
        // Don't block negotiation if unit release fails
        console.error('Error releasing other quotation units:', releaseError)
      }

      // Resolve current user name for timeline metadata
      let userName = 'Unknown User'
      const savedSession = localStorage.getItem('user_session')
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession) as { user_id?: string }
          if (parsed?.user_id) {
            const { data: userProfile } = await supabase
              .from('users')
              .select('name')
              .eq('id', parsed.user_id)
              .single()
            if (userProfile?.name) {
              userName = userProfile.name
            }
          }
        } catch (error) {
          console.error('Error parsing user session:', error)
        }
      }

      // Create timeline event
      try {
        const holdLabel = holdStatus === 'hold' ? 'Hold' : 'Strong Hold'

        // Fetch project and block names for all units
        const unitDescriptions: string[] = []
        for (const unit of unitsData) {
          let projectName = 'Unknown Project'
          if (unit.project_id) {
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
          let unitDesc = unit.plot_number
          if (blockName) {
            unitDesc = `${unit.plot_number} (${projectName}, ${blockName})`
          } else {
            unitDesc = `${unit.plot_number} (${projectName})`
          }
          unitDescriptions.push(unitDesc)
        }

        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Moved to Negotiation',
          description: `Deal stage changed from "${oldStage}" to "Negotiation" by ${userName}. ${unitDescriptions.length === 1 ? `Unit ${unitDescriptions[0]} is` : `Units ${unitDescriptions.join(', ')} are`} now on ${holdLabel} by ${holdBy}. Hold expires on ${formatDate(new Date(holdExpiryDate))}.`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Negotiation',
            field: 'deal_stage',
            changed_by: userName,
            units: unitsData.map(unit => ({
              id: unit.id,
              number: unit.plot_number,
              project_id: unit.project_id,
              section_id: unit.block_id
            })),
            hold_status: holdStatus,
            hold_by: holdBy,
            hold_expiry_date: holdExpiryDate,
            organization_id: organizationId
          },
          priority: 'normal',
          is_private: false
        })

        window.dispatchEvent(
          new CustomEvent('timelineEventCreated', {
            detail: { leadId, eventId }
          })
        )

        if (eventId) {
          try {
            // Create unit descriptions with project and block info for the note
            const unitNoteDescriptions = unitDescriptions.map(desc => `• ${desc}`)

            await timelineService.addTimelineNote({
              event_id: eventId,
              content: [
                'Units reserved for negotiation:',
                ...unitNoteDescriptions,
                holdStatus === 'hold' ? '• Hold Type: Hold' : '• Hold Type: Strong Hold',
                `• Hold By: ${holdBy}`,
                `• Hold Expiry: ${formatDate(new Date(holdExpiryDate))}`
              ]
                .filter(Boolean)
                .join('\n'),
              is_private: false
            })
          } catch (noteError) {
            console.error('Error adding timeline note:', noteError)
          }
        }
      } catch (timelineError) {
        console.error('Error creating negotiation timeline event:', timelineError)
      }

      onClose()
      onSuccess()

      setTimeout(() => {
        void Swal.fire({
          title: 'Success!',
          text: `Deal moved to Negotiation and ${selectedUnitIdsArray.length === 1 ? 'unit reserved' : 'units reserved'} successfully.`,
          icon: 'success',
          timer: 2500,
          showConfirmButton: false,
          didOpen: bringSwalToFront
        })
      }, 150)
    } catch (error) {
      console.error('Error updating negotiation data:', error)
      setSaving(false)
      onClose()
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to move deal to Negotiation. Please try again.',
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setSaving(false)
    }
  }

  if (!isOpen) {
    return null
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-5xl mx-4 border border-neutral-200 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <div>
            <h2 className="text-2xl font-semibold text-neutral-900">Move Deal to Negotiation</h2>
            <p className="text-neutral-500 text-sm mt-1">
              Reserve a unit for {leadName || 'this lead'} and mark the deal as Negotiation.
              {leadAssignedTo === profile?.id && (
                <span className="block mt-1 text-primary font-medium">You are assigned to this lead.</span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded"
          >
            <i className="fas fa-times text-xl" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-6">
              <div className="bg-background-secondary border border-neutral-200 rounded-lg p-4 shadow-sm">
                <label className="block text-sm font-medium text-neutral-700 mb-2">Project <span className="text-error">*</span></label>
                {loadingProjects ? (
                  <div className="flex items-center justify-center py-6 text-neutral-500">
                    <i className="fas fa-spinner fa-spin mr-2" />
                    Loading projects...
                  </div>
                ) : (
                  <select
                    value={selectedProjectId}
                    onChange={(event) => setSelectedProjectId(event.target.value)}
                    className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                  >
                    <option value="">Select Project</option>
                    {projects.map(project => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {sectionOptions.length > 0 && (
                <div className="bg-background-secondary border border-neutral-200 rounded-lg p-4 shadow-sm">
                  <label className="block text-sm font-medium text-neutral-700 mb-2">Section</label>
                  <select
                    value={selectedSectionId}
                    onChange={(event) => setSelectedSectionId(event.target.value)}
                    className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                  >
                    <option value="">All Sections</option>
                    {sectionOptions.map(section => (
                      <option key={section.id} value={section.id}>
                        {section.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-neutral-500 mt-2">Sections represent blocks/towers/wings. "All Sections" includes unassigned units.</p>
                </div>
              )}

              <div className="bg-background-secondary border border-neutral-200 rounded-lg p-4 shadow-sm">
                <label className="block text-sm font-medium text-neutral-700 mb-2">Search Units</label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Search by unit number"
                    className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                  <i className="fas fa-search absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-6">
              <div className="bg-background-secondary border border-neutral-200 rounded-lg p-4 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
                    <i className="fas fa-layer-group text-primary" />
                    Quoted Units on Hold
                  </h3>
                  <span className="text-sm text-neutral-500">
                    {filteredUnits.length} unit{filteredUnits.length !== 1 ? 's' : ''} found
                  </span>
                </div>

                {loadingUnits ? (
                  <div className="flex items-center justify-center py-10 text-neutral-500">
                    <i className="fas fa-spinner fa-spin mr-2" />
                    Loading units...
                  </div>
                ) : (
                  <UnitSelectionList
                    units={filteredUnits}
                    selectedUnitIds={selectedUnitIds}
                    selectionMode="multiple"
                    onSelect={handleUnitSelection}
                    className="max-h-[360px] overflow-y-auto pr-1"
                    allowedUnitIds={currentLeadPlotIds}
                    currentHoldByName={holdByName}
                    hidePriceInTooltip={profile?.role === 'agent'} // Hide price in tooltip for agents
                  />
                )}
              </div>

              <div className="bg-background-secondary border border-neutral-200 rounded-lg p-4 shadow-sm space-y-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-3">Hold Type <span className="text-error">*</span></label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {HOLD_STATUS_OPTIONS.map(option => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setHoldStatus(option.value)}
                        className={`border rounded-lg p-3 text-left transition ${holdStatus === option.value
                          ? 'border-primary bg-primary/5'
                          : 'border-neutral-200 hover:border-primary'
                          }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-semibold text-neutral-900">{option.label}</span>
                          {holdStatus === option.value && <i className="fas fa-check text-primary" />}
                        </div>
                        <p className="text-sm text-neutral-500">{option.description}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">Hold By <span className="text-error">*</span></label>
                  <input
                    type="text"
                    value={holdByName}
                    readOnly
                    disabled
                    className="w-full px-4 py-2 border-2 border-neutral-300 rounded-lg bg-neutral-50 text-neutral-700 cursor-not-allowed"
                  />
                  <p className="text-xs text-neutral-500 mt-2">
                    This field is automatically set to the logged-in user's name.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    <i className="fas fa-calendar-times mr-2 text-warning"></i>
                    Hold Expiry Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="date"
                    value={holdExpiryDate}
                    onChange={(e) => setHoldExpiryDate(e.target.value)}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    required
                  />
                  <p className="text-xs text-neutral-500 mt-2">
                    Date when the hold expires. Must be a future date.{' '}
                    {holdExpiryDate ? '' : 'If not provided, this will inherit from the quotation expiry date.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !selectedProjectId || selectedUnitIds.size === 0 || !holdByName.trim() || !holdExpiryDate || !hasValuesChanged}
            className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            {saving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2" />
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-handshake mr-2" />
                Move to Negotiation
              </>
            )}
          </button>
        </div>
      </div>

      <OtpVerificationModal
        isOpen={showOtpModal}
        onClose={() => setShowOtpModal(false)}
        onVerify={handleVerifyOtp}
        onResend={async () => {
          await fetch(`${API_BASE_URL}/api/otp/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: profile?.id,
              plotIds: Array.from(selectedUnitIds),
              leadId: leadId
            })
          })
        }}
        phoneNumber={profile?.phone || ''}
        loading={isOtpVerifying}
      />
    </div>
  )
}

