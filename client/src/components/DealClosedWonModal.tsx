import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { ProjectService } from '../services/projectService'
import { unitReleaseRequestService } from '../services/unitReleaseRequestService'
import { SaleService } from '../services/saleService'
import { QuotationService } from '../services/quotationService'
import { NumberInput } from './NumberInput'
import { useFeatures } from '../hooks/useFeatures'
import { useProfile } from '../hooks/useProfile'
import type { HoldEntry } from '../types/project'
import { DEAL_VALUE_DIGIT_LIMIT, formatDealValueInput, isDealValueWithinLimit } from '../utils/dealValue'
import Loader from './Loader'
import { API_BASE_URL } from '../api'
import { UI_TERMINOLOGY } from '../constants/terminology'
import OtpVerificationModal from './OtpVerificationModal'
import { notifyDealWon } from '../utils/notifications'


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

interface DealClosedWonModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  currentDealValue?: number | null
}

interface DealUnitDetail {
  id: string
  unitNumber: string
  projectName: string
  sectionName?: string | null
  holdBy?: string | null
  status: string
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

const getFormattedHoldBy = (holdBy: string | null | undefined): string => {
  if (!holdBy) return 'N/A'
  try {
    const holdByStr = typeof holdBy === 'string' ? holdBy : JSON.stringify(holdBy)
    if (holdByStr.trim().startsWith('[')) {
      const holds = JSON.parse(holdByStr) as Array<string | HoldEntry>
      if (Array.isArray(holds)) {
        return holds.map((h) => typeof h === 'string' ? h : h.name).join(', ')
      }
    }
    return holdByStr
  } catch {
    return String(holdBy)
  }
}

export default function DealClosedWonModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  currentDealValue
}: DealClosedWonModalProps) {
  const { hasFeature } = useFeatures()
  const hasInventoryFeature = hasFeature('inventory_management')
  const { data: profile } = useProfile()
  const [amount, setAmount] = useState('')
  const [unitSoldPrices, setUnitSoldPrices] = useState<Map<string, string>>(new Map()) // Map<unitId, price>
  const [unitSoldPriceErrors, setUnitSoldPriceErrors] = useState<Map<string, string>>(new Map()) // Map<unitId, error message>
  const [quotationPrices, setQuotationPrices] = useState<Map<string, number>>(new Map()) // Map<unitId, quotation price>
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [soldTo, setSoldTo] = useState('')
  const [soldBy, setSoldBy] = useState('')
  const [plotIds, setPlotIds] = useState<string[]>([])
  const [unitDetails, setUnitDetails] = useState<DealUnitDetail[]>([])
  const [selectedSoldUnitIds, setSelectedSoldUnitIds] = useState<Set<string>>(new Set())
  const [userSuggestions, setUserSuggestions] = useState<string[]>([])
  const defaultUserName = profile?.name ?? ''
  const [isSoldByValid, setIsSoldByValid] = useState(true)
  const [showOtpModal, setShowOtpModal] = useState(false)
  const [isOtpVerifying, setIsOtpVerifying] = useState(false)
  const [expectedRegistryDate, setExpectedRegistryDate] = useState('')
  const [expectedRegistryDateError, setExpectedRegistryDateError] = useState<string | null>(null)
  const [initialValues, setInitialValues] = useState<{
    amount: string
    soldTo: string
    soldBy: string
    unitIds: Set<string>
    unitSoldPrices: Map<string, string> // Map<unitId, price>
    expectedRegistryDate: string
  } | null>(null)
  const isUserInOrg = useCallback(
    (input: string) => {
      if (!input.trim()) return true
      if (userSuggestions.length === 0) return true
      const normalized = input.trim().toLowerCase()
      return userSuggestions.some((name) => name.trim().toLowerCase() === normalized)
    },
    [userSuggestions]
  )

  /** Ref to current amount so updateTotalAmount can read it without being in deps (avoids re-run of open effect when user types in Final Amount). */
  const amountRef = useRef(amount)
  amountRef.current = amount

  const handleSoldUnitToggle = (unitId: string) => {
    setSelectedSoldUnitIds(prev => {
      const next = new Set(prev)
      const newPrices = new Map(unitSoldPrices)
      const newErrors = new Map(unitSoldPriceErrors)
      if (next.has(unitId)) {
        next.delete(unitId)
        newPrices.delete(unitId)
        newErrors.delete(unitId) // Clear error when unit is removed
      } else {
        next.add(unitId)
        // Initialize price when unit is added - auto-populate from quotation if available
        if (!newPrices.has(unitId)) {
          const quotationPrice = quotationPrices.get(unitId)
          if (quotationPrice && quotationPrice > 0) {
            // Auto-populate with quotation price
            newPrices.set(unitId, formatDealValueInput(String(quotationPrice)))
          } else {
            // Initialize as empty if no quotation price available
            newPrices.set(unitId, '')
          }
        }
      }
      setUnitSoldPrices(newPrices)
      setUnitSoldPriceErrors(newErrors)
      // Recalculate total amount
      updateTotalAmount(next, newPrices)
      return next
    })
  }

  // Update total amount based on unit sold prices (stable identity so typing in Final Amount doesn't retrigger loadDealDetails / open effect)
  const updateTotalAmount = useCallback(
    (unitIds: Set<string>, prices: Map<string, string>) => {
      if (!hasInventoryFeature || unitIds.size === 0) {
        return
      }

      let total = 0
      let hasValidPrices = false
      unitIds.forEach(unitId => {
        const priceStr = prices.get(unitId) || ''
        const price = Number(priceStr)
        if (!isNaN(price) && price > 0) {
          total += price
          hasValidPrices = true
        }
      })

      if (hasValidPrices && unitIds.size > 0) {
        const allPricesValid = Array.from(unitIds).every(unitId => {
          const priceStr = prices.get(unitId) || ''
          const price = Number(priceStr)
          return !isNaN(price) && price > 0
        })
        if (allPricesValid) {
          setAmount(String(total))
        } else {
          const currentAmount = amountRef.current
          if (currentAmount && !currentAmount.match(/^\d+$/)) {
            return
          }
        }
      }
    },
    [hasInventoryFeature]
  )

  // Validate unit sold price input (same validation as quotation price)
  const validateUnitSoldPrice = (price: string): string | null => {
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

  const handleUnitSoldPriceChange = (unitId: string, price: string) => {
    const newPrices = new Map(unitSoldPrices)
    const newErrors = new Map(unitSoldPriceErrors)

    // Remove decimal point and any minus signs for digit count validation
    const numericOnly = price.replace(/\./g, '').replace(/-/g, '').replace(/\s/g, '')

    // Prevent input if it would exceed 10 digits (excluding decimal point)
    if (numericOnly.length > 10) {
      // Don't update the value, just set error
      newErrors.set(unitId, 'Please enter a realistic amount (max 10 digits)')
      setUnitSoldPriceErrors(newErrors)
      return
    }

    // Update the value (format it using formatDealValueInput)
    const formattedPrice = formatDealValueInput(price)
    newPrices.set(unitId, formattedPrice)

    // Validate and set error
    const error = validateUnitSoldPrice(formattedPrice)
    if (error) {
      newErrors.set(unitId, error)
    } else {
      newErrors.delete(unitId) // Clear error if valid
    }

    setUnitSoldPrices(newPrices)
    setUnitSoldPriceErrors(newErrors)

    // Recalculate total amount only if valid
    if (!error) {
      updateTotalAmount(selectedSoldUnitIds, newPrices)
    }
  }

  useEffect(() => {
    const fetchOrganizationUsers = async () => {
      if (!profile) {
        setUserSuggestions([])
        return
      }
      const organizationScopeId =
        profile.role === 'organization'
          ? profile.id
          : profile.organization_id ?? profile.parent_id

      try {
        if (!organizationScopeId) {
          setUserSuggestions(profile.name ? [profile.name] : [])
          return
        }

        const { data, error } = await supabase
          .from('users')
          .select('id, name, organization_id')
          .eq('organization_id', organizationScopeId)
          .order('name', { ascending: true })

        if (error) {
          throw error
        }

        const uniqueNames = new Set<string>()
        if (profile.name) {
          uniqueNames.add(profile.name)
        }
        data?.forEach(user => {
          if (user?.name) {
            uniqueNames.add(user.name)
          }
        })
        setUserSuggestions(Array.from(uniqueNames))
      } catch (fetchError) {
        console.error('Error fetching organization users:', fetchError)
        setUserSuggestions(profile.name ? [profile.name] : [])
      }
    }

    void fetchOrganizationUsers()
  }, [profile])

  const loadDealDetails = useCallback(async () => {
    setIsLoadingDetails(true)
    try {
      const { data: leadData, error: leadError } = await supabase
        .from('leads')
        .select('full_name, plot_id, primary_plot_id, plot_ids, assigned_to, deal_stage')
        .eq('id', leadId)
        .single()

      if (leadError) {
        throw leadError
      }

      setSoldTo(leadData?.full_name || '')
      const linkedPlotIds = normalizeLeadPlotIds(leadData || undefined)
      setPlotIds(linkedPlotIds)
      const newSelectedIds = new Set(linkedPlotIds)
      setSelectedSoldUnitIds(newSelectedIds)

      // Try to load quotation prices and auto-populate sold prices
      const loadedQuotationPrices = new Map<string, number>()
      try {
        const latestQuotation = await QuotationService.getLatestQuotation(leadId)
        if (latestQuotation && latestQuotation.items) {
          // Map quotation items to unit prices
          latestQuotation.items.forEach(item => {
            if (item.plot_id && item.unit_price) {
              loadedQuotationPrices.set(item.plot_id, Number(item.unit_price))
            }
          })
        }
      } catch (quotationError) {
        console.error('Error loading quotation prices:', quotationError)
        // Continue without quotation prices
      }

      // Store quotation prices in state for later use
      setQuotationPrices(loadedQuotationPrices)

      // Initialize prices for all linked units (auto-populate from quotation if available)
      const newPrices = new Map<string, string>()
      linkedPlotIds.forEach(unitId => {
        const quotationPrice = loadedQuotationPrices.get(unitId)
        if (quotationPrice && quotationPrice > 0) {
          // Auto-populate with quotation price
          newPrices.set(unitId, formatDealValueInput(String(quotationPrice)))
        } else {
          // Initialize as empty if no quotation price available
          newPrices.set(unitId, '')
        }
      })
      setUnitSoldPrices(newPrices)

      // Clear any previous errors
      setUnitSoldPriceErrors(new Map())

      // Recalculate total if we have quotation prices
      if (loadedQuotationPrices.size > 0) {
        updateTotalAmount(newSelectedIds, newPrices)
      }

      let assignedUserName = ''
      if (leadData?.assigned_to) {
        const { data: assignedUser } = await supabase
          .from('users')
          .select('name')
          .eq('id', leadData.assigned_to)
          .single()
        assignedUserName = assignedUser?.name || ''
      }

      setSoldBy(assignedUserName || defaultUserName)

      if (hasInventoryFeature && linkedPlotIds.length > 0) {
        const { data: plotRecords, error: plotsError } = await supabase
          .from('plots')
          .select('id, plot_number, status, hold_by, project_id, block_id')
          .in('id', linkedPlotIds)

        if (plotsError) {
          throw plotsError
        }

        const enrichedUnits: DealUnitDetail[] = []
        if (plotRecords) {
          for (const plot of plotRecords) {
            let projectName = 'Unknown Project'
            if (plot.project_id) {
              const { data: projectData } = await supabase
                .from('projects')
                .select('name')
                .eq('id', plot.project_id)
                .single()
              if (projectData?.name) {
                projectName = projectData.name
              }
            }

            let sectionName: string | null = null
            if (plot.block_id) {
              const { data: blockData } = await supabase
                .from('blocks')
                .select('name')
                .eq('id', plot.block_id)
                .single()
              sectionName = blockData?.name || null
            }

            enrichedUnits.push({
              id: plot.id,
              unitNumber: plot.plot_number || 'N/A',
              projectName,
              sectionName,
              holdBy: plot.hold_by || undefined,
              status: plot.status || 'available'
            })
          }
        }

        const sortedUnits = linkedPlotIds
          .map(id => enrichedUnits.find(unit => unit.id === id))
          .filter((unit): unit is DealUnitDetail => Boolean(unit))

        setUnitDetails(sortedUnits)

        const holdOwnerRaw = sortedUnits.find(unit => unit.holdBy)?.holdBy
        if (holdOwnerRaw) {
          const formatted = getFormattedHoldBy(holdOwnerRaw)
          setSoldBy(formatted.split(',')[0].trim())
        } else if (assignedUserName) {
          setSoldBy(assignedUserName)
        } else {
          setSoldBy(defaultUserName)
        }
      } else {
        setUnitDetails([])
        setSelectedSoldUnitIds(new Set())
        setSoldBy(assignedUserName || defaultUserName)
      }
    } catch (error) {
      console.error('Error loading deal details:', error)
      await Swal.fire({
        title: 'Error',
        text: 'Failed to load deal details. Please try again.',
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setIsLoadingDetails(false)
    }
  }, [defaultUserName, hasInventoryFeature, leadId, updateTotalAmount])

  useEffect(() => {
    if (isOpen) {
      // Set current deal value if it exists, otherwise empty
      const initialAmount = formatDealValueInput(currentDealValue?.toString() || '')
      setAmount(initialAmount)
      setSoldBy(defaultUserName)
      void loadDealDetails()
    } else {
      // Reset form state when modal closes
      setSoldTo('')
      setSoldBy(defaultUserName)
      setPlotIds([])
      setUnitDetails([])
      setSelectedSoldUnitIds(new Set())
      setUnitSoldPrices(new Map())
      setUnitSoldPriceErrors(new Map())
      setQuotationPrices(new Map())
      setExpectedRegistryDate('')
      setExpectedRegistryDateError(null)
      setInitialValues(null)
    }
  }, [isOpen, currentDealValue, hasInventoryFeature, defaultUserName, loadDealDetails])

  // Capture initial values after form is fully loaded
  // Only set once when form is loaded, not every time values change
  useEffect(() => {
    if (isOpen && !isLoadingDetails && initialValues === null) {
      // Only set initial values once when the form first loads
      // Check if we have the necessary data
      const hasRequiredData = hasInventoryFeature ? plotIds.length > 0 : true

      if (hasRequiredData) {
        const initialAmount = formatDealValueInput(currentDealValue?.toString() || '')
        setInitialValues({
          amount: initialAmount,
          soldTo: soldTo,
          soldBy: soldBy,
          unitIds: new Set(selectedSoldUnitIds),
          unitSoldPrices: new Map(unitSoldPrices), // Store initial unit sold prices
          expectedRegistryDate: expectedRegistryDate
        })
      }
    }
  }, [isOpen, isLoadingDetails, hasInventoryFeature, plotIds.length, currentDealValue, soldTo, soldBy, selectedSoldUnitIds, unitSoldPrices, initialValues, expectedRegistryDate])

  useEffect(() => {
    setIsSoldByValid(isUserInOrg(soldBy))
  }, [soldBy, userSuggestions, isUserInOrg])

  // Check if values have changed from initial values
  const hasValuesChanged = useMemo(() => {
    if (!initialValues) return true // If no initial values, allow save

    const amountChanged = amount !== initialValues.amount
    const soldToChanged = soldTo.trim() !== initialValues.soldTo.trim()
    const soldByChanged = soldBy.trim() !== initialValues.soldBy.trim()
    const expectedRegistryDateChanged = expectedRegistryDate !== initialValues.expectedRegistryDate

    const unitIdsChanged =
      selectedSoldUnitIds.size !== initialValues.unitIds.size ||
      Array.from(selectedSoldUnitIds).some(id => !initialValues.unitIds.has(id)) ||
      Array.from(initialValues.unitIds).some(id => !selectedSoldUnitIds.has(id))

    // Compare unit sold prices - normalize prices for comparison (convert to numbers)
    let unitSoldPricesChanged = false

    // Helper to normalize price strings for comparison
    const normalizePrice = (priceStr: string): number => {
      if (!priceStr || !priceStr.trim()) return 0
      const num = Number(priceStr.replace(/,/g, ''))
      return isNaN(num) ? 0 : num
    }

    // Check if any currently selected unit has different sold price than initial
    for (const unitId of selectedSoldUnitIds) {
      const currentPriceStr = unitSoldPrices.get(unitId) || ''
      const initialPriceStr = initialValues.unitSoldPrices.get(unitId) || ''

      // If unit was in initial values, compare normalized prices
      if (initialValues.unitIds.has(unitId)) {
        const currentPriceNum = normalizePrice(currentPriceStr)
        const initialPriceNum = normalizePrice(initialPriceStr)
        if (currentPriceNum !== initialPriceNum) {
          unitSoldPricesChanged = true
          break
        }
      } else {
        // Unit was newly added - check if it has a non-zero price
        // Empty or zero price means no change yet, but having a non-zero price means it's new
        const currentPriceNum = normalizePrice(currentPriceStr)
        if (currentPriceNum > 0) {
          unitSoldPricesChanged = true
          break
        }
      }
    }

    // Check if any initially selected unit was removed or has different sold price
    if (!unitSoldPricesChanged) {
      for (const unitId of initialValues.unitIds) {
        const initialPriceStr = initialValues.unitSoldPrices.get(unitId) || ''
        const currentPriceStr = unitSoldPrices.get(unitId) || ''

        // If unit is no longer selected, it's a change
        if (!selectedSoldUnitIds.has(unitId)) {
          unitSoldPricesChanged = true
          break
        }

        // If unit is still selected, compare normalized prices
        const currentPriceNum = normalizePrice(currentPriceStr)
        const initialPriceNum = normalizePrice(initialPriceStr)
        if (currentPriceNum !== initialPriceNum) {
          unitSoldPricesChanged = true
          break
        }
      }
    }

    return amountChanged || soldToChanged || soldByChanged || unitIdsChanged || unitSoldPricesChanged || expectedRegistryDateChanged
  }, [initialValues, amount, soldTo, soldBy, selectedSoldUnitIds, unitSoldPrices, expectedRegistryDate])

  const handleVerifyOtp = async (otpCode: string) => {
    setIsOtpVerifying(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotIds: hasInventoryFeature ? Array.from(selectedSoldUnitIds) : [],
          leadId: leadId,
          otpCode
        })
      })
      const result = await response.json()
      if (result.success) {
        setShowOtpModal(false)
        await executeSave()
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

  const validateForm = (): boolean => {
    if (hasInventoryFeature && plotIds.length === 0) {
      Swal.fire({
        title: 'Unit Required',
        text: 'Please associate a unit with this deal before closing it as Won.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    // Check for validation errors first
    if (hasInventoryFeature && unitSoldPriceErrors.size > 0) {
      const errorMessages: string[] = []
      selectedSoldUnitIds.forEach(unitId => {
        if (unitSoldPriceErrors.has(unitId)) {
          const unit = unitDetails.find(u => u.id === unitId)
          const unitNumber = unit?.unitNumber || unitId
          const errorMsg = unitSoldPriceErrors.get(unitId)
          errorMessages.push(`${unitNumber}: ${errorMsg}`)
        }
      })
      Swal.fire({
        title: `${UI_TERMINOLOGY.SOLD} Price Validation Error!`,
        html: errorMessages.join('<br>'),
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    // Validate unit sold prices if inventory feature is enabled and units are selected
    if (hasInventoryFeature && selectedSoldUnitIds.size > 0) {
      const missingPrices: string[] = []
      const invalidPrices: string[] = []

      selectedSoldUnitIds.forEach(unitId => {
        const unit = unitDetails.find(u => u.id === unitId)
        const unitNumber = unit?.unitNumber || unitId
        const priceStr = unitSoldPrices.get(unitId) || ''
        const price = Number(priceStr)

        if (!priceStr || priceStr.trim() === '') {
          missingPrices.push(unitNumber)
        } else if (isNaN(price) || price <= 0) {
          invalidPrices.push(unitNumber)
        } else if (!isDealValueWithinLimit(priceStr)) {
          invalidPrices.push(unitNumber)
        }
      })

      if (missingPrices.length > 0 || invalidPrices.length > 0) {
        let errorMsg = ''
        if (missingPrices.length > 0) {
          errorMsg += `Please enter sold price for: ${missingPrices.join(', ')}\n`
        }
        if (invalidPrices.length > 0) {
          errorMsg += `Invalid price for: ${invalidPrices.join(', ')}`
        }
        Swal.fire({
          title: 'Unit Prices Required!',
          html: errorMsg.replace(/\n/g, '<br>'),
          icon: 'warning',
          didOpen: bringSwalToFront
        })
        return false
      }
    }

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      Swal.fire({
        title: 'Invalid Amount!',
        text: 'Please enter a valid amount greater than 0.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    if (!isDealValueWithinLimit(amount)) {
      Swal.fire({
        title: 'Amount Too Large',
        text: `Please keep the amount within ${DEAL_VALUE_DIGIT_LIMIT} digits before the decimal point.`,
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    const isAlphaOnly = (value: string) => /^[A-Za-z\s]+$/.test(value)

    if (hasInventoryFeature && selectedSoldUnitIds.size === 0) {
      Swal.fire({
        title: 'Select Units to Sell',
        text: `Please select at least one unit to mark as ${UI_TERMINOLOGY.SOLD.toLowerCase()} or release the deal instead.`,
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    if (hasInventoryFeature && !soldTo.trim()) {
      Swal.fire({
        title: `${UI_TERMINOLOGY.SOLD_TO} Required!`,
        text: `Please enter who the unit is ${UI_TERMINOLOGY.SOLD.toLowerCase()} to.`,
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    if (hasInventoryFeature && !isAlphaOnly(soldTo.trim())) {
      Swal.fire({
        title: 'Letters Only',
        text: 'Sold To should contain letters only.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    if (hasInventoryFeature && !soldBy.trim()) {
      Swal.fire({
        title: `${UI_TERMINOLOGY.SOLD_BY} Required!`,
        text: `Please enter who ${UI_TERMINOLOGY.SOLD.toLowerCase()} this unit.`,
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    if (hasInventoryFeature && !isAlphaOnly(soldBy.trim())) {
      Swal.fire({
        title: 'Letters Only',
        text: 'Sold By should contain letters only.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    if (hasInventoryFeature && !isUserInOrg(soldBy)) {
      Swal.fire({
        title: 'Unknown Team Member',
        text: 'Please select an agent from your organization.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      setIsSoldByValid(false)
      return false
    }

    if (hasInventoryFeature && !expectedRegistryDate) {
      setExpectedRegistryDateError('Expected Registry Date is required')
      Swal.fire({
        title: 'Registry Date Required',
        text: 'Please select an expected registry date.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return false
    }

    return true
  }

  const handleSave = async () => {
    if (!validateForm()) return

    // Trigger OTP for marking as Sold
    try {
      setIsSaving(true)
      const response = await fetch(`${API_BASE_URL}/api/otp/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile?.id,
          plotIds: hasInventoryFeature ? Array.from(selectedSoldUnitIds) : [],
          leadId: leadId,
          action: 'sold'
        })
      })
      const result = await response.json()
      if (result.success) {
        if (result.otpRequired === false) {
          await executeSave()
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
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setIsSaving(false)
    }
  }

  const executeSave = async () => {
    if (!profile) return

    setIsSaving(true)
    try {
      const soldUnitIds = hasInventoryFeature ? Array.from(selectedSoldUnitIds) : []
      const unitsToReleaseIds = hasInventoryFeature
        ? plotIds.filter(id => !selectedSoldUnitIds.has(id))
        : []
      const nowIso = new Date().toISOString()

      // Get current deal data to track old stage
      const { data: currentLead } = await supabase
        .from('leads')
        .select('deal_stage, plot_id, primary_plot_id, plot_ids')
        .eq('id', leadId)
        .single()

      const oldStage = currentLead?.deal_stage || 'Not Set'

      // Get current user session
      const savedSession = localStorage.getItem('user_session')

      // Get current user ID for sale creation
      let userId = ''
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession) as { user_id: string }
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

      // Get latest quotation ID if exists
      let quotationId: string | null = null
      try {
        const latestQuotation = await QuotationService.getLatestQuotation(leadId)
        if (latestQuotation) {
          quotationId = latestQuotation.id
        }
      } catch (quotationError) {
        console.error('Error fetching latest quotation:', quotationError)
        // Continue without quotation reference
      }

      // Create sale using SaleService (if inventory feature is enabled and units are selected)
      let saleCreated = false
      if (hasInventoryFeature && soldUnitIds.length > 0) {
        try {
          // Prepare sale items from unit sold prices
          const saleItems = soldUnitIds.map(unitId => {
            const priceStr = unitSoldPrices.get(unitId) || ''
            const price = Number(priceStr)
            if (isNaN(price) || price <= 0) {
              throw new Error(`Invalid sold price for unit ${unitId}`)
            }
            return {
              plot_id: unitId,
              sold_price: price
            }
          })

          // Create sale - this will also update plots and lead.deal_value
          if (!profile) {
            throw new Error('User profile not found')
          }

          const sale = await SaleService.createSale({
            lead_id: leadId,
            quotation_id: quotationId,
            items: saleItems,
            sold_to: soldTo.trim(),
            sold_by: soldBy.trim(),
            created_by: userId,
            total_amount: Number(amount),
            expected_registry_date: expectedRegistryDate || null
          }, profile)

          // Update amount to match calculated total from sale
          setAmount(String(sale.total_amount))
          saleCreated = true
        } catch (saleError) {
          console.error('Error creating sale:', saleError)
          await Swal.fire({
            title: 'Error Creating Sale!',
            text: saleError instanceof Error ? saleError.message : 'Failed to create sale. Please try again.',
            icon: 'error',
            didOpen: bringSwalToFront
          })
          setIsSaving(false)
          return
        }
      }

      // For non-inventory mode or if sale wasn't created, update plots manually (old flow)
      if (hasInventoryFeature && plotIds.length > 0 && !saleCreated) {
        const { data: latestUnits, error: latestUnitsError } = await supabase
          .from('plots')
          .select('id, plot_number, status')
          .in('id', plotIds)

        if (latestUnitsError) {
          throw latestUnitsError
        }

        const alreadySoldUnits =
          latestUnits?.filter(unit => soldUnitIds.includes(unit.id) && unit.status === 'sold') || []

        if (alreadySoldUnits.length > 0) {
          await Swal.fire({
            title: 'Unit Already Sold',
            html: `The following units are already marked as sold:<br>${alreadySoldUnits
              .map(unit => unit.plot_number || unit.id)
              .join(', ')}`,
            icon: 'warning',
            didOpen: bringSwalToFront
          })
          setIsSaving(false)
          return
        }

        // Check for pending release requests
        const pendingRequests = await unitReleaseRequestService.checkPendingReleaseRequests(soldUnitIds)
        if (pendingRequests.size > 0) {
          const affectedUnits = Array.from(pendingRequests.values())
            .map(req => `${req.plot_number} (${req.reason})`)
            .join('<br>')
          await Swal.fire({
            title: 'Cannot Sell Units',
            html: `The following units have pending release requests and cannot be sold:<br>${affectedUnits}<br><br>Please wait for the release request to be processed.`,
            icon: 'warning',
            didOpen: bringSwalToFront
          })
          setIsSaving(false)
          return
        }

        // Update units using ProjectService to ensure timeline events are created
        if (!profile) {
          throw new Error('User profile not found')
        }

        // Note: SaleService already updated plots, so we skip this if sale was created
        // This block only runs for non-inventory mode or if sale creation was skipped
        await Promise.all(
          soldUnitIds.map(unitId =>
            ProjectService.updatePlot(
              unitId,
              {
                status: 'sold',
                sold_to: soldTo.trim(),
                sold_by: soldBy.trim(),
                hold_by: null,
                hold_valid_till: null,
                price: Number(amount),
                expected_registry_date: expectedRegistryDate || null,
                exclude_lead_id: leadId
              },
              profile
            )
          )
        )

        if (unitsToReleaseIds.length > 0) {
          await Promise.all(
            unitsToReleaseIds.map(unitId =>
              ProjectService.updatePlot(
                unitId,
                {
                  status: 'available',
                  hold_by: null,
                  hold_valid_till: null,
                  sold_to: undefined,
                  sold_by: undefined,
                  price: undefined
                },
                profile
              )
            )
          )
        }
      }

      const primaryUnitId = hasInventoryFeature ? soldUnitIds[0] || null : null

      // Update lead (SaleService already updated deal_value if sale was created)
      const finalDealValue = hasInventoryFeature && soldUnitIds.length > 0 && unitSoldPrices.size > 0
        ? Number(amount) // This should match sale.total_amount
        : Number(amount)

      const { error } = await supabase
        .from('leads')
        .update({
          deal_stage: 'Closed Won',
          deal_value: finalDealValue,
          deal_end_date: nowIso.split('T')[0],
          plot_id: hasInventoryFeature ? primaryUnitId : null,
          primary_plot_id: hasInventoryFeature ? primaryUnitId : null,
          plot_ids: hasInventoryFeature ? soldUnitIds : []
        })
        .eq('id', leadId)

      if (error) throw error

      const soldUnitsList = hasInventoryFeature
        ? unitDetails.filter(unit => soldUnitIds.includes(unit.id))
        : []
      const releasedUnitsList = hasInventoryFeature
        ? unitDetails.filter(unit => unitsToReleaseIds.includes(unit.id))
        : []

      // Get current user info for timeline event
      let userName = 'Unknown User'
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession)
          const { data: userProfile } = await supabase
            .from('users')
            .select('name')
            .eq('id', parsed.user_id)
            .single()
          if (userProfile?.name) {
            userName = userProfile.name
          }
        } catch (e) {
          console.error('Error getting user name:', e)
        }
      }

      // Create timeline event for closing deal as Won using timelineService directly to get eventId
      try {
        const soldUnitsDescription =
          hasInventoryFeature && soldUnitsList.length > 0
            ? `${soldUnitsList.length === 1 ? 'Unit' : 'Units'} ${soldUnitsList
              .map(unit => {
                // Format: Unit A-1 (Project Name, Section Name) or Unit A-1 (Project Name)
                if (unit.sectionName) {
                  return `${unit.unitNumber} (${unit.projectName}, ${unit.sectionName})`
                }
                return `${unit.unitNumber} (${unit.projectName})`
              })
              .join(', ')} sold to ${soldTo.trim()}.`
            : ''
        const releasedUnitsDescription =
          hasInventoryFeature && releasedUnitsList.length > 0
            ? ` Released units: ${releasedUnitsList.map(unit => {
              // Format: Unit A-1 (Project Name, Section Name) or Unit A-1 (Project Name)
              if (unit.sectionName) {
                return `${unit.unitNumber} (${unit.projectName}, ${unit.sectionName})`
              }
              return `${unit.unitNumber} (${unit.projectName})`
            }).join(', ')}.`
            : ''

        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Closed Won',
          description: `Deal stage changed from "${oldStage}" to "Closed Won" by ${userName}. Final deal amount: ₹${Number(amount).toLocaleString('en-IN')}. ${soldUnitsDescription}${releasedUnitsDescription}`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Closed Won',
            field: 'deal_stage',
            changed_by: userName,
            deal_amount: Number(amount),
            deal_end_date: new Date().toISOString().split('T')[0],
            sold_units:
              hasInventoryFeature && soldUnitsList.length > 0
                ? soldUnitsList.map(unit => ({
                  id: unit.id,
                  unit_number: unit.unitNumber,
                  project_name: unit.projectName,
                  section_name: unit.sectionName
                }))
                : undefined,
            released_units:
              hasInventoryFeature && releasedUnitsList.length > 0
                ? releasedUnitsList.map(unit => ({
                  id: unit.id,
                  unit_number: unit.unitNumber,
                  project_name: unit.projectName,
                  section_name: unit.sectionName
                }))
                : undefined,
            sold_to: hasInventoryFeature ? soldTo.trim() : undefined,
            sold_by: hasInventoryFeature ? soldBy.trim() : undefined,
            expected_registry_date: hasInventoryFeature ? expectedRegistryDate : undefined
          },
          priority: 'normal',
          is_private: false
        })

        // Dispatch custom event to notify timeline components to refresh
        window.dispatchEvent(new CustomEvent('timelineEventCreated', {
          detail: { leadId: leadId, eventId }
        }))

        // Send notifications to stakeholders
        const { data: leadData } = await supabase
          .from('leads')
          .select('organization_id, assigned_to, full_name')
          .eq('id', leadId)
          .single()

        if (leadData) {
          await notifyDealWon({
            leadId: leadId,
            leadName: leadData.full_name || 'Unknown Lead',
            organizationId: leadData.organization_id || '',
            agentId: leadData.assigned_to || userId,
            value: Number(amount)
          })
        }


        // Add note with deal amount details
        if (eventId) {
          try {
            await timelineService.addTimelineNote({
              event_id: eventId,
              content: [
                `Deal closed successfully with final amount of ₹${Number(amount).toLocaleString('en-IN')}.`,
                hasInventoryFeature && soldUnitsList.length > 0
                  ? `Sold Units: ${soldUnitsList.map(unit => {
                    // Format: Unit A-1 (Project Name, Section Name) or Unit A-1 (Project Name)
                    if (unit.sectionName) {
                      return `${unit.unitNumber} (${unit.projectName}, ${unit.sectionName})`
                    }
                    return `${unit.unitNumber} (${unit.projectName})`
                  }).join(', ')}`
                  : null,
                hasInventoryFeature && releasedUnitsList.length > 0
                  ? `Released Units: ${releasedUnitsList.map(unit => {
                    // Format: Unit A-1 (Project Name, Section Name) or Unit A-1 (Project Name)
                    if (unit.sectionName) {
                      return `${unit.unitNumber} (${unit.projectName}, ${unit.sectionName})`
                    }
                    return `${unit.unitNumber} (${unit.projectName})`
                  }).join(', ')}`
                  : null,
                hasInventoryFeature ? `Sold To: ${soldTo.trim()}` : null,
                hasInventoryFeature ? `Sold By: ${soldBy.trim()}` : null,
                hasInventoryFeature && expectedRegistryDate ? `Expected Registry Date: ${new Date(expectedRegistryDate).toLocaleDateString()}` : null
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
        console.error('Error creating timeline event:', timelineError)
        // Don't throw - allow the deal update to succeed even if timeline event fails
      }

      // Close modal first, then show success message
      onClose()
      onSuccess()

      // Use setTimeout to ensure modal is fully closed and removed from DOM before showing SweetAlert
      setTimeout(async () => {
        await Swal.fire({
          title: 'Congratulations!',
          html: `
            <div style="text-align: center; padding: 1rem 0;">
              <p style="font-size: 1.25rem; color: #059669; font-weight: 600; margin-bottom: 0.5rem;">
                Deal Closed Won!
              </p>
              <p style="font-size: 1.5rem; color: #047857; font-weight: bold; margin: 1rem 0;">
                ₹${Number(amount).toLocaleString('en-IN')}
              </p>
              <p style="color: #6b7280; margin-top: 1rem;">
                Your deal has been successfully closed. Great job!
              </p>
            </div>
          `,
          icon: 'success',
          iconColor: '#10b981',
          confirmButtonText: '<i class="fas fa-check-circle"></i> Awesome!',
          confirmButtonColor: '#10b981',
          timer: 5000,
          timerProgressBar: true,
          showConfirmButton: true,
          allowOutsideClick: false,
          customClass: {
            popup: 'congratulatory-popup',
            title: 'congratulatory-title',
            htmlContainer: 'congratulatory-content',
            confirmButton: 'congratulatory-button'
          },
          didOpen: () => {
            // Ensure SweetAlert appears above everything
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10001'
              container.style.animation = 'fadeInScale 0.5s ease-out'
            }
            // Also set backdrop z-index higher
            const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement
            if (backdrop) {
              backdrop.style.zIndex = '10000'
            }

            // Add custom styles for celebratory popup
            const style = document.createElement('style')
            style.textContent = `
              @keyframes fadeInScale {
                from {
                  opacity: 0;
                  transform: scale(0.8);
                }
                to {
                  opacity: 1;
                  transform: scale(1);
                }
              }
              .congratulatory-popup {
                border-radius: 20px !important;
                box-shadow: 0 20px 60px rgba(16, 185, 129, 0.3) !important;
                border: 3px solid #10b981 !important;
              }
              .congratulatory-title {
                padding-top: 1rem !important;
              }
              .congratulatory-button {
                padding: 0.75rem 2rem !important;
                font-size: 1.1rem !important;
                font-weight: 600 !important;
                border-radius: 10px !important;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3) !important;
                transition: all 0.3s ease !important;
              }
              .congratulatory-button:hover {
                transform: translateY(-2px) !important;
                box-shadow: 0 6px 16px rgba(16, 185, 129, 0.4) !important;
              }
              .swal2-icon.swal2-success {
                border-color: #10b981 !important;
              }
              .swal2-icon.swal2-success .swal2-success-ring {
                border-color: rgba(16, 185, 129, 0.3) !important;
              }
              .swal2-timer-progress-bar {
                background: linear-gradient(90deg, #10b981, #059669) !important;
              }
            `
            document.head.appendChild(style)
          }
        })
      }, 300)
    } catch (error) {
      console.error('Error updating deal:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update deal. Please try again.',
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setAmount('')
    onClose()
  }

  if (!isOpen) return null

  const renderUnitDetails = () => {
    if (!hasInventoryFeature) {
      return (
        <p className="text-sm text-neutral-500">
          Inventory module is disabled for this organization. Unit details are not required to close the deal.
        </p>
      )
    }

    if (isLoadingDetails) {
      return <Loader embedded />
    }

    if (!plotIds.length || unitDetails.length === 0) {
      return (
        <div className="text-sm text-warning flex items-start gap-2">
          <i className="fas fa-info-circle text-warning mt-0.5" />
          <span>No unit is associated with this deal. Please select a unit during Negotiation before closing the deal.</span>
        </div>
      )
    }

    return (
      <div className="space-y-4 text-sm text-neutral-700">
        {unitDetails.map(unit => {
          const isSelected = selectedSoldUnitIds.has(unit.id)
          return (
            <div key={unit.id} className="border border-neutral-200 rounded-lg p-4 bg-white shadow-sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1">
                  <p>
                    <span className="font-medium text-neutral-900">Project:</span> {unit.projectName}
                  </p>
                  <p>
                    <span className="font-medium text-neutral-900">Unit:</span> {unit.unitNumber}
                  </p>
                  {unit.sectionName && (
                    <p>
                      <span className="font-medium text-neutral-900">Section:</span> {unit.sectionName}
                    </p>
                  )}
                  {unit.holdBy && profile?.role !== 'agent' && (
                    <p>
                      <span className="font-medium text-neutral-900">Previously Held By:</span> {getFormattedHoldBy(unit.holdBy)}
                    </p>
                  )}
                  <p>
                    <span className="font-medium text-neutral-900">Status:</span> {unit.status}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleSoldUnitToggle(unit.id)}
                      className="w-4 h-4 text-primary border-primary rounded focus:ring-primary cursor-pointer"
                    />
                    <div className="text-sm text-neutral-800 font-medium">
                      {isSelected ? `Mark as ${UI_TERMINOLOGY.SOLD}` : 'Release this Unit'}
                    </div>
                  </div>
                  {isSelected && (
                    <div className="flex items-center gap-1 mt-2">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-neutral-600 font-medium">{UI_TERMINOLOGY.SOLD} Price: ₹</span>
                          <NumberInput
                            value={unitSoldPrices.get(unit.id) || ''}
                            onChange={(e) => handleUnitSoldPriceChange(unit.id, e.target.value)}
                            onBlur={(e) => {
                              // Validate on blur to ensure errors are shown even if user didn't type
                              const error = validateUnitSoldPrice(e.target.value)
                              const newErrors = new Map(unitSoldPriceErrors)
                              if (error) {
                                newErrors.set(unit.id, error)
                              } else {
                                newErrors.delete(unit.id)
                              }
                              setUnitSoldPriceErrors(newErrors)
                            }}
                            placeholder="Enter price"
                            className={`flex-1 px-2 py-1 text-xs border rounded focus:ring-1 focus:ring-primary focus:outline-none ${unitSoldPriceErrors.has(unit.id)
                              ? 'border-error focus:border-error focus:ring-error'
                              : 'border-primary/30 focus:border-primary'
                              }`}
                            min="0"
                            step="0.01"
                          />
                        </div>
                        {unitSoldPriceErrors.has(unit.id) && (
                          <p className="text-xs text-error ml-4">
                            {unitSoldPriceErrors.get(unit.id)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {!isSelected && (
                <p className="text-xs text-warning mt-2">
                  This unit will be released back to inventory when the deal closes.
                </p>
              )}
            </div>
          )
        })}
      </div>
    )
  }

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
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-2xl mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <h2 className="text-2xl font-semibold text-neutral-800">Verify Details</h2>
          <button
            onClick={handleCancel}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {hasInventoryFeature && (
            <>
              <div className="bg-background-secondary border border-neutral-200 rounded-lg p-4 shadow-sm">
                <h3 className="text-lg font-semibold text-neutral-900 mb-3 flex items-center gap-2">
                  <i className="fas fa-building text-primary" />
                  Unit Details
                </h3>
                {renderUnitDetails()}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Sold To */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">{UI_TERMINOLOGY.SOLD_TO} <span className="text-error">*</span></label>
                  <div className="relative">
                    <input
                      type="text"
                      value={soldTo}
                      onChange={(e) => setSoldTo(e.target.value)}
                      placeholder="Enter buyer name"
                      className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    />
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">Defaults to lead name but can be changed.</p>
                </div>

                {/* Sold By */}
                <OrgUserInput
                  label={UI_TERMINOLOGY.SOLD_BY}
                  value={soldBy}
                  onChange={setSoldBy}
                  placeholder="Enter agent/salesperson name"
                  suggestions={userSuggestions}
                  disabled={isSaving}
                  error={!isSoldByValid ? 'Please select a user from your organization' : undefined}
                  helperText="Defaults to the team member who placed the unit on hold. Update if the closing agent changed."
                />
              </div>

              {/* Expected Registry Date */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Expected Registry Date <span className="text-error">*</span></label>
                <input
                  type="date"
                  value={expectedRegistryDate}
                  onChange={(e) => {
                    setExpectedRegistryDate(e.target.value)
                    if (e.target.value) setExpectedRegistryDateError(null)
                  }}
                  required
                  className={`w-full px-4 py-2 border-2 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary ${expectedRegistryDateError ? 'border-error' : 'border-primary'}`}
                />
                {expectedRegistryDateError && (
                  <p className="mt-1 text-xs text-error">{expectedRegistryDateError}</p>
                )}
                <p className="mt-1 text-xs text-neutral-500">The date when this unit is expected to be registered.</p>
              </div>
            </>
          )}

          {/* Amount Field */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Final Amount <span className="text-error">*</span>
              {hasInventoryFeature && selectedSoldUnitIds.size > 0 && (
                <span className="ml-2 text-xs text-neutral-500">(Calculated from unit sold prices, can be adjusted)</span>
              )}
            </label>
            <div className="relative">
              <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <i className="fas fa-indian-rupee-sign text-neutral-500"></i>
              </div>
              <NumberInput
                value={amount}
                onChange={(e) => setAmount(formatDealValueInput(e.target.value))}
                placeholder="Enter amount"
                min="0"
                step="0.01"
                className="w-full pl-8 pr-10 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
              <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <i className="fas fa-info-circle text-neutral-400"></i>
              </div>
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              {hasInventoryFeature && selectedSoldUnitIds.size > 0
                ? 'Total is calculated from units but can be adjusted for taxes or fees'
                : `Enter the final deal amount (max ${DEAL_VALUE_DIGIT_LIMIT} digits before the decimal)`}
            </p>
          </div>

          {/* Stage Display (Read-only) */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Stage
            </label>
            <div className="relative">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-success rounded-l-lg"></div>
              <input
                type="text"
                value="Closed Won"
                readOnly
                className="w-full pl-4 py-2 border border-neutral-300 rounded-lg bg-neutral-50 text-neutral-700 cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
          <button
            onClick={handleCancel}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={
              isSaving ||
              !amount ||
              !hasValuesChanged ||
              (hasInventoryFeature && (!plotIds.length || !soldTo.trim() || !soldBy.trim() || !expectedRegistryDate))
            }
            className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            {isSaving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Save
              </>
            )}
          </button>
        </div>
      </div>
      {showOtpModal && (
        <OtpVerificationModal
          isOpen={showOtpModal}
          onClose={() => setShowOtpModal(false)}
          onVerify={handleVerifyOtp}
          onResend={() => handleSave()}
          loading={isOtpVerifying}
          action="sold"
        />
      )}
    </div>
  )
}

function OrgUserInput({
  label,
  value,
  onChange,
  placeholder,
  suggestions,
  disabled,
  error,
  helperText
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  suggestions: string[]
  disabled?: boolean
  error?: string
  helperText?: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState(value || '')

  useEffect(() => {
    setQuery(value)
  }, [value])

  const filtered = suggestions
    .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 6)

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-neutral-700">
        {label} <span className="text-error">*</span>
      </label>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            onChange(e.target.value)
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setTimeout(() => setIsOpen(false), 120)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          className={`w-full px-4 py-2 border-2 rounded-lg focus:ring-2 ${error ? 'border-error focus:ring-error' : 'border-primary focus:ring-primary'
            }`}
        />
        {isOpen && filtered.length > 0 && (
          <div className="absolute z-50 mt-1 w-full rounded-lg border border-neutral-200 bg-white shadow-lg max-h-40 overflow-auto">
            {filtered.map((name) => (
              <button
                key={name}
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-primary/10"
                onMouseDown={(e) => {
                  e.preventDefault()
                  onChange(name)
                  setQuery(name)
                  setIsOpen(false)
                }}
              >
                <div className="font-medium text-neutral-900">{name}</div>
                <div className="text-xs text-neutral-500">Team member</div>
              </button>
            ))}
          </div>
        )}
      </div>
      {helperText && <p className="text-xs text-neutral-500">{helperText}</p>}
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  )
}

