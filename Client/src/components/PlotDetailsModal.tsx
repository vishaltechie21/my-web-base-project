import { useState, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useProfile } from '../hooks/useProfile'
import { ProjectService } from '../services/projectService'
import { ProjectAgentService } from '../services/projectAgentService'
import type { Plot, CreatePlotData, UpdatePlotData, PlotStatus, HoldEntry } from '../types/project'
import { NumberInput } from './NumberInput'
import Swal from 'sweetalert2'
import UnitTimelineModal from './UnitTimelineModal'
import {
  validateUnitNumber,
  validateUnitLocation,
  validateUnitDescription,
  validatePrice,
  MAX_UNIT_NUMBER_LENGTH,
  MAX_UNIT_LOCATION_LENGTH,
  MAX_UNIT_DESCRIPTION_LENGTH,
  MAX_PRICE_LENGTH
} from '../utils/inputSanitizers'
import OtpVerificationModal from './OtpVerificationModal'
import { API_BASE_URL } from '../api'
import { UI_TERMINOLOGY } from '../constants/terminology'
import { notifyUnitEvent } from '../utils/notifications'
import { supabase } from '../lib/supabase'
import { usePermissions } from './layout/permissions-context'
import type { OrganizationPermission } from '../types/user'
import { UserService } from '../services/userService'


interface PlotDetailsModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: () => void
  projectId: string
  plot: Plot | null
  gridRow: number
  gridCol: number
  blockId?: string
}

const PLOT_STATUSES: Array<{ value: PlotStatus; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'hold', label: 'Hold' },
  { value: 'strong_hold', label: 'Strong Hold' },
  { value: 'sold', label: UI_TERMINOLOGY.SOLD },
  { value: 'registry', label: 'Registry' },
  { value: 'resell', label: 'Resell' }
]

const UNIT_SIZE_UNITS = ['sq ft', 'sq yd', 'sq m', 'gaj'] as const
type UnitSizeUnit = (typeof UNIT_SIZE_UNITS)[number]

const DIMENSION_UNITS = ['ft', 'm', 'yd'] as const
type DimensionUnit = (typeof DIMENSION_UNITS)[number]

const AREA_TO_DIMENSION_UNIT: Record<UnitSizeUnit, DimensionUnit> = {
  'sq ft': 'ft',
  'sq yd': 'ft', // Changed default to ft for SQ YD calculation
  'sq m': 'm',
  gaj: 'ft'
}

// Unit conversion factors to square feet
const AREA_TOLERANCE_SQ_METERS = 0.01

const AREA_UNIT_TO_SQ_METERS: Record<string, number> = {
  'sq ft': 0.09290304,
  'sq yd': 0.83612736,
  'sq m': 1,
  'gaj': 0.83612736
}

// Helper to truncate to 2 decimal places without rounding
const truncateToTwoDecimals = (num: number): string => {
  const factor = 100
  const truncated = Math.floor(num * factor) / factor
  return Number.isInteger(truncated) ? truncated.toString() : truncated.toFixed(2)
}

// Linear unit to meter conversion
const DIMENSION_TO_METERS: Record<string, number> = {
  'ft': 0.3048,
  'yd': 0.9144,
  'm': 1
}

export default function PlotDetailsModal({
  isOpen,
  onClose,
  onSave,
  projectId,
  plot,
  gridRow,
  gridCol,
  blockId
}: PlotDetailsModalProps) {
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const isAdministrator = profile?.role === 'administrator'
  const canShowAssignableUsersDropdown =
    isAdministrator || profile?.role === 'organization' || hasPermission('access_all_org_agents_booked_by')

  // Logic: Visible if empty (permissions is null or empty array)
  // OR if edit_unit_btn is explicitly granted
  // AND NOT if edit_unit_btn:false is explicitly present
  const canEditUnit = useMemo(() => {
    if (profile?.role === 'administrator' || profile?.role === 'organization') return true;

    const currentStatus = plot?.status || 'available';
    const statusSuffix = currentStatus === 'empty' ? 'available' : currentStatus;
    const permKey = `edit_unit_${statusSuffix}` as OrganizationPermission;

    return hasPermission(permKey);
  }, [profile, plot?.status, hasPermission]);

  const [formData, setFormData] = useState<{
    plot_number: string
    status: PlotStatus
    sold_to: string
    sold_by: string
    hold_by: string
    hold_valid_till: string
    price: string
    registry_date: string
    sold_date: string
    registry_name: string
    expected_registry_date: string
    overdue_price_date: string
    overdue_price: string
  }>({
    plot_number: '',
    status: 'available',
    sold_to: '',
    sold_by: '',
    hold_by: '',
    hold_valid_till: '',
    price: '',
    registry_date: '',
    sold_date: '',
    registry_name: '',
    expected_registry_date: '',
    overdue_price_date: '',
    overdue_price: ''
  })
  const [plotSizeValue, setPlotSizeValue] = useState('')
  const [plotSizeUnit, setPlotSizeUnit] = useState<UnitSizeUnit>('sq ft')
  const [unitLocation, setUnitLocation] = useState('')
  const [unitDescription, setUnitDescription] = useState('')
  const [width, setWidth] = useState('')
  const [length, setLength] = useState('')
  // Irregular dimensions state
  const [isIrregular, setIsIrregular] = useState(false)
  const [widthSide1, setWidthSide1] = useState('')
  const [widthSide2, setWidthSide2] = useState('')
  const [lengthSide1, setLengthSide1] = useState('')
  const [lengthSide2, setLengthSide2] = useState('')

  const [dimensionUnit, setDimensionUnit] = useState<DimensionUnit>('ft')
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [submitting, setSubmitting] = useState(false)
  const [userSuggestions, setUserSuggestions] = useState<string[]>([])
  const [showOtpModal, setShowOtpModal] = useState(false)
  const [isOtpVerifying, setIsOtpVerifying] = useState(false)

  const defaultUserName = profile?.name ?? ''
  const [isHoldByValid, setIsHoldByValid] = useState(true)
  const [isSoldByValid, setIsSoldByValid] = useState(true)
  const [showTimelineModal, setShowTimelineModal] = useState(false)
  const isUserInOrg = useCallback(
    (input: string) => {
      if (!input.trim()) return true
      if (userSuggestions.length === 0) return true
      const normalized = input.trim().toLowerCase()
      return userSuggestions.some((name) => name.trim().toLowerCase() === normalized)
    },
    [userSuggestions]
  )

  const hasFormChanges = useMemo(() => {
    const currentPlotSize = plotSizeValue.trim() ? `${plotSizeValue.trim()} ${plotSizeUnit}` : ''
    const originalHoldTill = plot?.hold_valid_till
      ? new Date(plot.hold_valid_till).toISOString().slice(0, 10)
      : ''
    const originalSoldBy = plot?.sold_by || defaultUserName
    const originalHoldBy = plot?.hold_by || defaultUserName

    if (plot) {
      return (
        formData.plot_number !== (plot.plot_number || '') ||
        formData.status !== plot.status ||
        formData.sold_to !== (plot.sold_to || '') ||
        formData.sold_by !== originalSoldBy ||
        formData.hold_by !== originalHoldBy ||
        formData.hold_valid_till !== originalHoldTill ||
        currentPlotSize !== (plot.plot_size || '') ||
        formData.price !== (plot.price ? String(plot.price) : '') ||
        unitLocation.trim() !== (plot.unit_location || '').trim() ||
        unitDescription.trim() !== (plot.unit_description || '').trim() ||
        width !== (plot.width ? String(plot.width) : '') ||
        length !== (plot.length ? String(plot.length) : '') ||
        dimensionUnit !== (plot.dimension_unit || 'ft') ||
        formData.registry_date !== (plot.registry_date ? new Date(plot.registry_date).toISOString().slice(0, 10) : '') ||
        formData.sold_date !== (plot.sold_date ? new Date(plot.sold_date).toISOString().slice(0, 10) : '') ||
        formData.registry_name !== (plot.registry_name || '') ||
        formData.expected_registry_date !== (plot.expected_registry_date ? new Date(plot.expected_registry_date).toISOString().slice(0, 10) : '') ||
        formData.overdue_price_date !== (plot.overdue_price_date ? new Date(plot.overdue_price_date).toISOString().slice(0, 10) : '') ||
        formData.overdue_price !== (plot.overdue_price ? String(plot.overdue_price) : '')
      )
    }

    return (
      formData.plot_number.trim() !== '' ||
      formData.status !== 'available' ||
      formData.sold_to.trim() !== '' ||
      formData.sold_by.trim() !== defaultUserName ||
      formData.hold_by.trim() !== defaultUserName ||
      formData.hold_valid_till.trim() !== '' ||
      plotSizeValue.trim() !== '' ||
      unitLocation.trim() !== '' ||
      unitDescription.trim() !== '' ||
      width.trim() !== '' ||
      length.trim() !== '' ||
      width.trim() !== '' ||
      length.trim() !== '' ||
      formData.price.trim() !== '' ||
      formData.registry_date.trim() !== '' ||
      formData.sold_date.trim() !== '' ||
      formData.registry_name.trim() !== '' ||
      formData.expected_registry_date.trim() !== '' ||
      formData.overdue_price_date.trim() !== '' ||
      formData.overdue_price.trim() !== ''
    )
  }, [plot, formData, plotSizeValue, plotSizeUnit, unitLocation, unitDescription, width, length, dimensionUnit, defaultUserName])

  useEffect(() => {
    const active = isOpen && hasFormChanges
    const detail = active
      ? { disabled: true, message: 'Please save or cancel the unit before navigating away.' }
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
  }, [isOpen, hasFormChanges])

  useEffect(() => {
    const fetchAssignableUsers = async () => {
      if (!profile) {
        setUserSuggestions([])
        return
      }

      const uniqueNames = new Set<string>()

      // 1. Add current user/profile
      if (profile.name) {
        uniqueNames.add(profile.name)
      }

      // 2. Add current hold_by and sold_by values from the plot
      if (plot) {
        if (plot.sold_by) {
          uniqueNames.add(plot.sold_by.trim())
        }
        if (plot.hold_by) {
          const currentHoldBy = (() => {
            if (Array.isArray(plot.hold_by)) {
              return plot.hold_by.map(h => typeof h === 'string' ? h.trim() : ((h as HoldEntry).name || '').trim()).join(', ')
            }
            if (typeof plot.hold_by === 'string' && plot.hold_by.trim().startsWith('[')) {
              try {
                const parsed = JSON.parse(plot.hold_by) as Array<string | HoldEntry>
                if (Array.isArray(parsed)) {
                  return parsed.map(h => typeof h === 'string' ? h.trim() : (h.name || '').trim()).join(', ')
                }
              } catch {
                // Ignore
              }
            }
            return String(plot.hold_by).trim()
          })()

          if (currentHoldBy) {
            currentHoldBy.split(',').forEach(name => {
              const trimmed = name.trim()
              if (trimmed) uniqueNames.add(trimmed)
            })
          }
        }
      }

      try {
        // 3. Fetch organization users for dropdown suggestions
        const organizationScopeId =
          profile.role === 'organization'
            ? profile.id
            : profile.organization_id ?? profile.parent_id

        if (organizationScopeId) {
          const orgUsers = await UserService.listUsers(
            canShowAssignableUsersDropdown
              ? { organization_id: organizationScopeId, allOrgUsers: true, status: 'active' }
              : { organization_id: organizationScopeId, status: 'active' }
          )
          orgUsers?.forEach(user => {
            if (user?.name) {
              uniqueNames.add(user.name)
            }
          })
        }

        // 4. Fetch project agents
        if (projectId) {
          const agents = await ProjectAgentService.getProjectAgentsWithDetails(projectId)
          agents.forEach(agent => {
            if (agent.users?.name) {
              uniqueNames.add(agent.users.name)
            }
          })
        }

        setUserSuggestions(Array.from(uniqueNames))
      } catch (error) {
        console.error('Error fetching assignable users:', error)
        setUserSuggestions(Array.from(uniqueNames))
      }
    }

    void fetchAssignableUsers()
  }, [profile, projectId, plot, canShowAssignableUsersDropdown])

  // Keep dimension unit aligned with selected plot size unit
  useEffect(() => {
    const mappedUnit = AREA_TO_DIMENSION_UNIT[plotSizeUnit] ?? 'ft'
    setDimensionUnit(mappedUnit)
  }, [plotSizeUnit])

  useEffect(() => {
    setIsHoldByValid(isUserInOrg(formData.hold_by))
    setIsSoldByValid(isUserInOrg(formData.sold_by))
  }, [userSuggestions, formData.hold_by, formData.sold_by, isUserInOrg])

  // Calculate average dimensions when in irregular mode
  useEffect(() => {
    if (isIrregular) {
      const w1 = parseFloat(widthSide1) || 0
      const w2 = parseFloat(widthSide2) || 0
      // Calculate average width if either input has a value
      if (widthSide1 || widthSide2) {
        const avgW = (w1 + w2) / 2
        // If integer, don't show decimals, otherwise max 2 decimals
        setWidth(Number.isInteger(avgW) ? avgW.toString() : avgW.toFixed(2))
      } else {
        setWidth('')
      }

      const l1 = parseFloat(lengthSide1) || 0
      const l2 = parseFloat(lengthSide2) || 0
      // Calculate average length if either input has a value
      if (lengthSide1 || lengthSide2) {
        const avgL = (l1 + l2) / 2
        setLength(Number.isInteger(avgL) ? avgL.toString() : avgL.toFixed(2))
      } else {
        setLength('')
      }
    }
  }, [widthSide1, widthSide2, lengthSide1, lengthSide2, isIrregular])

  // Automatically calculate Unit Size based on dimensions
  useEffect(() => {
    if (width && length) {
      const w = parseFloat(width)
      const l = parseFloat(length)
      if (!isNaN(w) && !isNaN(l)) {
        let area: number
        if (plotSizeUnit === 'sq yd') {
          // Formula: length * width / 9 (assuming dimensions in feet)
          area = (w * l) / 9
        } else if (plotSizeUnit === 'sq ft') {
          // Formula: length * width
          area = w * l
        } else {
          // For other units, we don't automatically override the size
          return
        }

        const formattedArea = truncateToTwoDecimals(area)
        setPlotSizeValue(formattedArea)
      }
    }
  }, [width, length, plotSizeUnit, dimensionUnit])

  // Initialize form data when plot changes
  useEffect(() => {
    if (plot) {
      setFormData({
        plot_number: plot.plot_number || '',
        status: plot.status,
        sold_to: plot.sold_to || '',
        sold_by: plot.sold_by ? plot.sold_by.trim() : defaultUserName,
        hold_by: (() => {
          if (!plot.hold_by) return defaultUserName
          if (Array.isArray(plot.hold_by)) {
            return plot.hold_by.map(h => typeof h === 'string' ? h.trim() : ((h as HoldEntry).name || '').trim()).join(', ')
          }
          if (typeof plot.hold_by === 'string' && plot.hold_by.trim().startsWith('[')) {
            try {
              const parsed = JSON.parse(plot.hold_by) as Array<string | HoldEntry>
              if (Array.isArray(parsed)) {
                return parsed.map(h => typeof h === 'string' ? h.trim() : (h.name || '').trim()).join(', ')
              }
            } catch {
              // Ignore parsing errors, fall back to string representation
            }
          }
          return String(plot.hold_by).trim()
        })(),
        hold_valid_till: plot.hold_valid_till
          ? new Date(plot.hold_valid_till).toISOString().slice(0, 10)
          : '',
        price: plot.price ? String(plot.price) : '',
        registry_date: plot.registry_date ? new Date(plot.registry_date).toISOString().slice(0, 10) : '',
        sold_date: plot.sold_date ? new Date(plot.sold_date).toISOString().slice(0, 10) : '',
        registry_name: plot.registry_name || '',
        expected_registry_date: plot.expected_registry_date ? new Date(plot.expected_registry_date).toISOString().slice(0, 10) : '',
        overdue_price_date: plot.overdue_price_date ? new Date(plot.overdue_price_date).toISOString().slice(0, 10) : '',
        overdue_price: plot.overdue_price ? String(plot.overdue_price) : ''
      })
      if (plot.plot_size) {
        const sizeMatch = plot.plot_size.match(/^([\d.]+)/)
        const numericPart = sizeMatch ? sizeMatch[1] : ''
        const unitPart = plot.plot_size.replace(numericPart, '').trim()
        const detectedUnit = UNIT_SIZE_UNITS.includes(unitPart as UnitSizeUnit) ? (unitPart as UnitSizeUnit) : 'sq ft'
        setPlotSizeValue(numericPart)
        setPlotSizeUnit(detectedUnit)
        // If plot size is in gaj, ensure dimension unit is ft
        if (detectedUnit === 'gaj') {
          setDimensionUnit('ft')
        } else {
          setDimensionUnit((plot.dimension_unit as DimensionUnit) || 'ft')
        }
      } else {
        setPlotSizeValue('')
        setPlotSizeUnit('sq ft')
      }
      setUnitLocation(plot.unit_location || '')
      setUnitDescription(plot.unit_description || '')
      setWidth(plot.width ? String(plot.width) : '')
      setLength(plot.length ? String(plot.length) : '')
    } else {
      // Reset form for new plot
      setFormData({
        plot_number: '',
        status: 'available',
        sold_to: '',
        sold_by: defaultUserName,
        hold_by: defaultUserName,
        hold_valid_till: '',
        price: '',
        registry_date: '',
        sold_date: '',
        registry_name: '',
        expected_registry_date: '',
        overdue_price_date: '',
        overdue_price: ''
      })
      setPlotSizeValue('')
      setPlotSizeUnit('sq ft')
      setUnitLocation('')
      setUnitDescription('')
      setWidth('')
      setLength('')
      setDimensionUnit('ft')
    }
    setErrors({})
  }, [plot, isOpen, defaultUserName])

  const updateField = (field: string, value: string) => {
    // specialized handling for price with blocking
    if (field === 'price') {
      if (value.length > MAX_PRICE_LENGTH) {
        setErrors(prev => ({
          ...prev,
          price: `You have reached the maximum character limit for the price (${MAX_PRICE_LENGTH} digits)`
        }))
        return // Block update
      }

      // Show warning at limit
      if (value.length === MAX_PRICE_LENGTH) {
        setErrors(prev => ({
          ...prev,
          price: `You have reached the maximum character limit for the price (${MAX_PRICE_LENGTH} digits)`
        }))
      } else if (errors.price) {
        setErrors(prev => ({ ...prev, price: undefined }))
      }
    }

    setFormData(prev => ({ ...prev, [field]: value }))

    // Immediate validation for Unit Number
    if (field === 'plot_number') {
      if (value.length >= MAX_UNIT_NUMBER_LENGTH) {
        setErrors(prev => ({
          ...prev,
          plot_number: `You have reached the maximum character limit for the unit number (${MAX_UNIT_NUMBER_LENGTH} characters)`
        }))
      } else if (errors.plot_number) {
        setErrors(prev => ({ ...prev, plot_number: undefined }))
      }
    }
    // Default error clearing for other fields (excluding price which is handled above)
    else if (field !== 'price' && errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }))
    }

    if (field === 'hold_by') {
      setIsHoldByValid(isUserInOrg(value))
    }
    if (field === 'sold_by') {
      setIsSoldByValid(isUserInOrg(value))
    }
  }

  // Calculate area from width × length in square meters
  const calculateAreaFromDimensions = (
    w: number,
    l: number,
    dimUnit: DimensionUnit,
    unitSizeUnit: UnitSizeUnit
  ): number => {
    if (unitSizeUnit === 'sq yd') {
      // Regional formula: (Width * Length) / 9 = Square Yards
      // This assumes dimensions are entered as values intended for this formula
      return ((w * l) / 9) * AREA_UNIT_TO_SQ_METERS['sq yd']
    }
    if (unitSizeUnit === 'sq ft') {
      // Regional formula: Width * Length = Square Feet
      return (w * l) * AREA_UNIT_TO_SQ_METERS['sq ft']
    }
    const widthInMeters = w * (DIMENSION_TO_METERS[dimUnit] || 1)
    const lengthInMeters = l * (DIMENSION_TO_METERS[dimUnit] || 1)
    return widthInMeters * lengthInMeters
  }

  // Convert plot size to square meters
  const convertPlotSizeToSqMeters = (value: string, unit: string): number => {
    const numValue = parseFloat(value)
    if (isNaN(numValue) || numValue <= 0) return 0
    const conversionFactor = AREA_UNIT_TO_SQ_METERS[unit] || 1
    return numValue * conversionFactor
  }

  const convertSqMetersToUnit = (valueSqMeters: number, unit: string): number => {
    const conversionFactor = AREA_UNIT_TO_SQ_METERS[unit] || 1
    return valueSqMeters / conversionFactor
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<string, string>> = {}

    const unitNumber = formData.plot_number.trim()
    const unitLocationValue = unitLocation.trim()

    // Validate unit number
    const unitNumberError = validateUnitNumber(unitNumber)
    if (unitNumberError) {
      newErrors.plot_number = unitNumberError
    } else {
      // Additional specific checks if sanitizer passes
      if (/[\s-]{2,}/.test(unitNumber)) {
        newErrors.plot_number = 'Unit number cannot contain repeated separators'
      }
    }

    // Validate unit location
    const unitLocationError = validateUnitLocation(unitLocationValue)
    if (unitLocationError) {
      newErrors.unit_location = unitLocationError
    }

    // Validate unit description (optional)
    const unitDescriptionValue = unitDescription.trim()
    const unitDescriptionError = validateUnitDescription(unitDescriptionValue)
    if (unitDescriptionError) {
      newErrors.unit_description = unitDescriptionError
    }

    if (formData.status === 'sold' || formData.status === 'registry') {
      const isAlphaOnly = (value: string) => /^[A-Za-z\s]+$/.test(value)
      if (!formData.sold_to.trim()) {
        newErrors.sold_to = `${UI_TERMINOLOGY.SOLD_TO} is required when status is ${formData.status === 'registry' ? 'Registry' : UI_TERMINOLOGY.SOLD}`
      } else if (!isAlphaOnly(formData.sold_to.trim())) {
        newErrors.sold_to = `${UI_TERMINOLOGY.SOLD_TO} must contain letters only`
      }
      if (!formData.sold_by.trim()) {
        newErrors.sold_by = `${UI_TERMINOLOGY.SOLD_BY} is required when status is ${formData.status === 'registry' ? 'Registry' : UI_TERMINOLOGY.SOLD}`
      } else if (!isAlphaOnly(formData.sold_by.trim())) {
        newErrors.sold_by = `${UI_TERMINOLOGY.SOLD_BY} must contain letters only`
      } else if (!isUserInOrg(formData.sold_by)) {
        newErrors.sold_by = 'Please select a user from your organization'
        setIsSoldByValid(false)
      } else {
        setIsSoldByValid(true)
      }

      if (!formData.sold_date.trim()) {
        newErrors.sold_date = `${UI_TERMINOLOGY.SOLD_DATE} is required`
      }
      if (formData.status === 'sold') {
        if (!formData.expected_registry_date.trim()) {
          newErrors.expected_registry_date = 'Expected Registry Date is required'
        }
        if (!formData.overdue_price_date.trim()) {
          newErrors.overdue_price_date = 'Overdue Price Date is required'
        } else {
          const opDate = new Date(formData.overdue_price_date)
          const tomorrow = new Date()
          tomorrow.setDate(tomorrow.getDate() + 1)
          tomorrow.setHours(0, 0, 0, 0)
          if (isNaN(opDate.getTime())) {
            newErrors.overdue_price_date = 'Overdue Price Date must be a valid date'
          } else if (opDate < tomorrow) {
            newErrors.overdue_price_date = 'Overdue Price Date must be a future date'
          }
        }
        if (!formData.overdue_price.trim()) {
          newErrors.overdue_price = 'Overdue Price is required'
        } else {
          const opPrice = Number(formData.overdue_price)
          if (isNaN(opPrice) || opPrice <= 0) {
            newErrors.overdue_price = 'Overdue Price must be greater than 0'
          }
        }
      }
      if (formData.status === 'registry' && !formData.registry_date.trim()) {
        newErrors.registry_date = 'Registry Date is required'
      }
    }

    const isHoldStatus = formData.status === 'hold' || formData.status === 'strong_hold'
    if (isHoldStatus) {
      const isAlphaOnly = (value: string) => /^[A-Za-z\s]+$/.test(value)
      if (!formData.hold_by.trim()) {
        newErrors.hold_by = 'Hold By is required when the unit is on hold'
      } else if (!isAlphaOnly(formData.hold_by.trim())) {
        newErrors.hold_by = 'Hold By must contain letters only'
      } else if (!isUserInOrg(formData.hold_by)) {
        newErrors.hold_by = 'Please select a user from your organization'
        setIsHoldByValid(false)
      } else {
        setIsHoldByValid(true)
      }
      if (!formData.hold_valid_till.trim()) {
        newErrors.hold_valid_till = 'Hold till date is required when the unit is on hold'
      } else {
        const holdDate = new Date(formData.hold_valid_till)
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        if (Number.isNaN(holdDate.getTime())) {
          newErrors.hold_valid_till = 'Hold till must be a valid date'
        } else if (holdDate < today) {
          newErrors.hold_valid_till = 'Hold till cannot be in the past'
        }
      }
    }

    // Validate price (mandatory)
    const priceError = validatePrice(formData.price, true)
    if (priceError) {
      newErrors.price = priceError
    }

    // Validate dimensions and plot size (only if unit size is NOT "gaj")
    const isGajUnit = plotSizeUnit === 'gaj'
    const hasPlotSize = plotSizeValue.trim() !== ''
    const hasWidth = width.trim() !== ''
    const hasLength = length.trim() !== ''

    // For non-gaj units: if any dimension is provided, all should be provided and validated
    if (!isGajUnit && (hasPlotSize || hasWidth || hasLength)) {
      // If any dimension is provided, all should be provided
      if (!hasPlotSize) {
        newErrors.plot_size = 'Plot size is required when dimensions are provided'
      }
      if (!hasWidth) {
        newErrors.width = 'Width is required when plot size is provided'
      }
      if (!hasLength) {
        newErrors.length = 'Length is required when plot size is provided'
      }

      // If all are provided, validate that width × length = plot_size
      if (hasPlotSize && hasWidth && hasLength) {
        const widthNum = parseFloat(width)
        const lengthNum = parseFloat(length)
        const plotSizeNum = parseFloat(plotSizeValue)

        if (isNaN(widthNum) || widthNum <= 0) {
          newErrors.width = 'Width must be a positive number'
        } else if (isNaN(lengthNum) || lengthNum <= 0) {
          newErrors.length = 'Length must be a positive number'
        } else if (isNaN(plotSizeNum) || plotSizeNum <= 0) {
          newErrors.plot_size = 'Plot size must be a positive number'
        } else {
          // Calculate area from dimensions in square meters
          const areaFromDimensions = calculateAreaFromDimensions(widthNum, lengthNum, dimensionUnit, plotSizeUnit)
          // Convert plot size to square meters
          const plotSizeInSqMeters = convertPlotSizeToSqMeters(plotSizeValue, plotSizeUnit)

          const difference = Math.abs(areaFromDimensions - plotSizeInSqMeters)
          if (difference > AREA_TOLERANCE_SQ_METERS) {
            const areaDisplay = convertSqMetersToUnit(areaFromDimensions, plotSizeUnit)
            const plotSizeDisplay = convertSqMetersToUnit(plotSizeInSqMeters, plotSizeUnit)
            const differenceDisplay = convertSqMetersToUnit(difference, plotSizeUnit)
            const unitLabel = plotSizeUnit
            newErrors.dimensions = `Width × Length (${truncateToTwoDecimals(areaDisplay)} ${unitLabel}) does not equal Plot Size (${truncateToTwoDecimals(plotSizeDisplay)} ${unitLabel}). Difference: ${truncateToTwoDecimals(differenceDisplay)} ${unitLabel}`
          }
        }
      }
    }
    // For gaj units: dimensions are optional, no validation required

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleClose = useCallback(() => {
    if (submitting) {
      void Swal.fire({
        title: 'Please wait',
        text: 'We are still saving the unit. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    const canSave = canEditUnit

    if (!hasFormChanges || !canSave) {
      onClose()
      return
    }

    void Swal.fire({
      title: 'Unsaved Changes',
      text: 'You have unsaved changes. Do you want to save or discard them before leaving?',
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Save Changes',
      denyButtonText: 'Discard Changes',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#6366f1',
      denyButtonColor: '#ef4444',
      allowOutsideClick: false,
      allowEscapeKey: false,
      reverseButtons: true,
      focusCancel: true,
      didOpen: () => {
        const container = document.querySelector('.swal2-container') as HTMLElement | null
        if (container) {
          container.style.zIndex = '10000'
        }
      }
    }).then(async (result) => {
      if (result.isConfirmed) {
        // Save changes
        const formElement = document.querySelector('form') as HTMLFormElement | null
        if (formElement) {
          formElement.requestSubmit()
        }
      } else if (result.isDenied) {
        // Discard changes
        onClose()
      }
      // If cancelled, do nothing - stay in modal
    })
  }, [submitting, hasFormChanges, onClose, canEditUnit])

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen, handleClose])

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  const executeSave = async (otpVerified = false) => {
    if (!profile) return
    setSubmitting(true)

    try {
      const priceValue = formData.price.trim() ? Number(formData.price) : undefined
      const plotSizeString = plotSizeValue.trim()
        ? `${plotSizeValue.trim()} ${plotSizeUnit}`
        : undefined
      const widthValue = width.trim() ? Number(width) : undefined
      const lengthValue = length.trim() ? Number(length) : undefined
      const unitLocationValue = unitLocation.trim()
      const unitDescriptionValue = unitDescription.trim() || undefined
      const dimensionUnitValue = (widthValue && lengthValue)
        ? (plotSizeUnit === 'gaj' ? 'ft' : dimensionUnit)
        : undefined
      const isHoldStatus = formData.status === 'hold' || formData.status === 'strong_hold'
      const holdByValue = isHoldStatus ? formData.hold_by.trim() : null
      const holdValidTillIso =
        isHoldStatus && formData.hold_valid_till
          ? (() => {
            const holdDate = new Date(formData.hold_valid_till)
            holdDate.setHours(23, 59, 59, 999)
            return holdDate.toISOString()
          })()
          : null
      const registryDateIso =
        formData.status === 'registry' && formData.registry_date
          ? (() => {
            const regDate = new Date(formData.registry_date)
            // Save as noon to avoid timezone shift issues for dates
            regDate.setHours(12, 0, 0, 0)
            return regDate.toISOString()
          })()
          : (formData.status === 'sold' ? null : (plot?.registry_date || null))

      const soldDateIso =
        (formData.status === 'sold' || formData.status === 'registry') && formData.sold_date
          ? (() => {
            const sDate = new Date(formData.sold_date)
            sDate.setHours(12, 0, 0, 0)
            return sDate.toISOString()
          })()
          : (formData.status === 'available' || formData.status === 'resell' ? null : (plot?.sold_date || null))

      const expectedRegistryDateIso =
        formData.status === 'sold' && formData.expected_registry_date
          ? (() => {
            const regDate = new Date(formData.expected_registry_date)
            // Save as noon to avoid timezone shift issues for dates
            regDate.setHours(12, 0, 0, 0)
            return regDate.toISOString()
          })()
          : (formData.status === 'registry' ? null : (plot?.expected_registry_date || null))

      const overduePriceDateIso =
        formData.status === 'sold' && formData.overdue_price_date
          ? (() => {
            const opDate = new Date(formData.overdue_price_date)
            opDate.setHours(12, 0, 0, 0)
            return opDate.toISOString()
          })()
          : (formData.status === 'sold' ? (plot?.overdue_price_date || null) : null)

      const overduePriceValue =
        formData.status === 'sold' && formData.overdue_price
          ? Number(formData.overdue_price)
          : (formData.status === 'sold' ? (plot?.overdue_price || null) : null)

      // If OTP was verified, we need to ensure the hold entry is marked as verified
      let finalHoldBy = holdByValue
      if (otpVerified && isHoldStatus && holdByValue) {
        let holdEntries: HoldEntry[] = []
        if (plot?.hold_by) {
          try {
            const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by)
            if (holdByStr.trim().startsWith('[')) {
              holdEntries = JSON.parse(holdByStr) as HoldEntry[]
            } else {
              holdEntries = holdByValue.split(',').map(name => ({ name: name.trim(), till: holdValidTillIso }))
            }
          } catch {
            holdEntries = holdByValue.split(',').map(name => ({ name: name.trim(), till: holdValidTillIso }))
          }
        } else {
          holdEntries = holdByValue.split(',').map(name => ({ name: name.trim(), till: holdValidTillIso }))
        }

        // Find or create entry for current user and mark as verified
        const userName = profile.name || holdByValue
        const existingIndex = holdEntries.findIndex(h => h.name.toLowerCase() === userName.toLowerCase())
        if (existingIndex >= 0) {
          holdEntries[existingIndex].otp_verified = true
          holdEntries[existingIndex].till = holdValidTillIso
        } else {
          holdEntries.push({
            name: userName,
            till: holdValidTillIso,
            otp_verified: true
          })
        }
        finalHoldBy = JSON.stringify(holdEntries)
      }

      if (plot) {
        const updateData: UpdatePlotData = {
          plot_number: formData.plot_number.trim(),
          unit_location: unitLocationValue,
          unit_description: unitDescriptionValue,
          status: formData.status,
          sold_to: (formData.status === 'sold' || formData.status === 'registry')
            ? formData.sold_to.trim()
            : (formData.status === 'available' || formData.status === 'resell' ? null : undefined),
          sold_by: (formData.status === 'sold' || formData.status === 'registry')
            ? formData.sold_by.trim()
            : (formData.status === 'available' || formData.status === 'resell' ? null : undefined),
          hold_by: finalHoldBy,
          hold_valid_till: holdValidTillIso,
          plot_size: plotSizeString,
          width: widthValue,
          length: lengthValue,
          dimension_unit: dimensionUnitValue,
          price: priceValue || undefined,
          registry_date: registryDateIso,
          sold_date: soldDateIso,
          registry_name: formData.status === 'registry' ? formData.registry_name.trim() : (formData.status === 'available' || formData.status === 'resell' ? null : (plot?.registry_name || null)),
          expected_registry_date: expectedRegistryDateIso,
          overdue_price_date: overduePriceDateIso,
          overdue_price: overduePriceValue ?? undefined
        }

        await ProjectService.updatePlot(plot.id, updateData, profile)
        
        // Notify stakeholders and inventory permissioned users on status change
        if (plot && formData.status !== plot.status) {
          const { data: project } = await supabase
            .from('projects')
            .select('name')
            .eq('id', projectId)
            .single()

          await notifyUnitEvent({
            projectId,
            projectName: project?.name || 'Unknown Project',
            unitNumber: formData.plot_number.trim(),
            organizationId: profile.organization_id || profile.id,
            status: formData.status
          })
        }

        void Swal.fire({

          title: 'Success!',
          text: 'Unit details updated successfully.',
          icon: 'success',
          confirmButtonText: 'OK'
        })
      } else {
        const createData: CreatePlotData = {
          plot_number: formData.plot_number.trim(),
          grid_row: gridRow,
          grid_col: gridCol,
          status: formData.status,
          unit_location: unitLocationValue,
          unit_description: unitDescriptionValue,
          block_id: blockId || undefined,
          sold_to: (formData.status === 'sold' || formData.status === 'registry') ? formData.sold_to.trim() : undefined,
          sold_by: (formData.status === 'sold' || formData.status === 'registry') ? formData.sold_by.trim() : undefined,
          hold_by: finalHoldBy,
          hold_valid_till: holdValidTillIso,
          plot_size: plotSizeString,
          width: widthValue,
          length: lengthValue,
          dimension_unit: dimensionUnitValue,
          price: priceValue,
          registry_date: registryDateIso,
          expected_registry_date: expectedRegistryDateIso,
          overdue_price_date: overduePriceDateIso,
          overdue_price: overduePriceValue ?? undefined
        }

        await ProjectService.createPlot(projectId, createData, profile)

        // Notify stakeholders and inventory permissioned users on creation
        const { data: project } = await supabase
          .from('projects')
          .select('name')
          .eq('id', projectId)
          .single()

        await notifyUnitEvent({
          projectId,
          projectName: project?.name || 'Unknown Project',
          unitNumber: formData.plot_number.trim(),
          organizationId: profile.organization_id || profile.id,
          status: formData.status
        })

        void Swal.fire({

          title: 'Success!',
          text: 'Unit created successfully.',
          icon: 'success',
          confirmButtonText: 'OK'
        })
      }

      onSave()
      onClose()
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save plot'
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

  const handleVerifyOtp = async (otpCode: string) => {
    setIsOtpVerifying(true)
    try {
      // Find leadId if any
      let leadId = 'manual'
      if (plot?.hold_by) {
        try {
          const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by)
          if (holdByStr.trim().startsWith('[')) {
            const holds = JSON.parse(holdByStr) as HoldEntry[]
            const entryWithLead = holds.find((h) => h.lead_id)
            if (entryWithLead && entryWithLead.lead_id) leadId = entryWithLead.lead_id
          }
        } catch {
          // Ignore parsing errors
        }
      }

      const response = await fetch(`${API_BASE_URL}/api/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotIds: [plot?.id || 'new-plot'],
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
          icon: 'error'
        })
      }
    } catch (_error) {
      await Swal.fire({
        title: 'Error',
        text: 'Failed to verify OTP. Please try again.',
        icon: 'error'
      })
    } finally {
      setIsOtpVerifying(false)
    }
  }

  const handleDelete = useCallback(async () => {
    if (!plot || !profile) return

    const result = await Swal.fire({
      title: 'Delete Unit',
      text: 'Are you sure you want to delete this unit? This will also re-order the grid to remove empty spaces. This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444'
    })

    if (result.isConfirmed) {
      setSubmitting(true)
      try {
        await ProjectService.deletePlot(plot.id, profile)
        void Swal.fire('Deleted!', 'Unit deleted and grid re-ordered.', 'success')
        onSave()
        onClose()
      } catch (error) {
        void Swal.fire('Error', error instanceof Error ? error.message : 'Failed to delete unit', 'error')
      } finally {
        setSubmitting(false)
      }
    }
  }, [plot, profile, onSave, onClose])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm() || !profile) {
      return
    }

    // Trigger OTP for Strong Hold/Sold/Registry change
    const otpStatuses = ['strong_hold', 'sold', 'registry']
    const isResellTransition = formData.status === 'resell' && (plot?.status === 'sold' || plot?.status === 'registry')

    if (plot && (otpStatuses.includes(formData.status) || isResellTransition) && plot.status !== formData.status) {
      try {
        setSubmitting(true)
        let leadId = 'manual'
        if (plot?.hold_by) {
          try {
            const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by)
            if (holdByStr.trim().startsWith('[')) {
              const holds = JSON.parse(holdByStr) as HoldEntry[]
              const entryWithLead = holds.find((h) => h.lead_id)
              if (entryWithLead && entryWithLead.lead_id) leadId = entryWithLead.lead_id
            }
          } catch {
            // Ignore parsing errors
          }
        }

        const response = await fetch(`${API_BASE_URL}/api/otp/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: profile.id,
            plotIds: plot ? [plot.id] : ['new-plot'],
            leadId: leadId,
            action: formData.status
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
        setSubmitting(false)
      }
      return
    }

    await executeSave()
  }

  if (!isOpen) return null

  const isSoldOrRegistry = formData.status === 'sold' || formData.status === 'registry'
  const isHoldStatus = formData.status === 'hold' || formData.status === 'strong_hold'
  const isSoldOrRegistryUnit = plot?.status === 'sold' || plot?.status === 'registry'

  // General details (number, location, description, status, dimensions, price)
  // are read-only if the user does not have permission to edit units of the current status.
  const isGeneralReadOnly = !canEditUnit

  // Sale info (sold_to, sold_by) is read-only if the user does not have permission to edit units of the current status.
  const isSaleReadOnly = !canEditUnit

  // The modal is effectively read-only for non-administrators on sold units when they lack the status-specific permission.
  const isEffectivelyReadOnly = isSoldOrRegistryUnit && !canEditUnit

  const disableSubmitButton =
    submitting ||
    isEffectivelyReadOnly ||
    (plot ? !hasFormChanges : false) ||
    (isHoldStatus && !isHoldByValid) ||
    (isSoldOrRegistry && !isSoldByValid)

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity cursor-pointer"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={handleClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-3xl w-full transform transition-all">
        
        <div
          className="px-6 py-4 text-white rounded-t-lg"
          style={{
            background: formData.status === 'resell'
              ? 'linear-gradient(to right, #166534, #d4af37, #000000)' // Green-Gold-Black gradient for Resell
              : formData.status === 'sold' || formData.status === 'registry'
                ? 'linear-gradient(to right, var(--color-error), #b91c1c)' // Red gradient for Sold
                : formData.status === 'hold' || formData.status === 'strong_hold'
                  ? 'linear-gradient(to right, var(--color-warning), #d97706)' // Orange/Yellow for Hold
                  : 'linear-gradient(to right, var(--color-success), #15803d)' // Green for Available
          }}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">
                {isEffectivelyReadOnly ? 'View Unit' : (plot ? 'Edit Unit' : 'Add Unit')}
              </h2>
              <p className="text-success-light text-sm mt-1">
                Grid Position: Row {gridRow + 1}, Col {gridCol + 1}
              </p>
            </div>
            <button
              onClick={handleClose}
              disabled={submitting}
              className="text-white hover:text-neutral-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[75vh]">
          <div className="p-6 space-y-4 overflow-y-auto max-h-[60vh]">
            
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Number <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={formData.plot_number}
                onChange={(e) => updateField('plot_number', e.target.value)}
                onBlur={(e) => {
                  const error = validateUnitNumber(e.target.value)
                  if (error) {
                    setErrors(prev => ({ ...prev, plot_number: error }))
                  } else if (errors.plot_number) {
                    setErrors(prev => ({ ...prev, plot_number: undefined }))
                  }
                }}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.plot_number
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                maxLength={MAX_UNIT_NUMBER_LENGTH}
                placeholder={`e.g., Unit No. 1 (Max ${MAX_UNIT_NUMBER_LENGTH} chars)`}
                required
                disabled={submitting || isGeneralReadOnly}
                readOnly={isGeneralReadOnly}
              />
              {errors.plot_number && (
                <p className="text-error text-xs mt-1">{errors.plot_number}</p>
              )}
            </div>

            
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Location <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={unitLocation}
                onChange={(e) => {
                  const val = e.target.value
                  setUnitLocation(val)
                  // Immediate validation for Unit Location
                  if (val.length >= MAX_UNIT_LOCATION_LENGTH) {
                    setErrors(prev => ({
                      ...prev,
                      unit_location: `You have reached the maximum character limit for the unit location (${MAX_UNIT_LOCATION_LENGTH} characters)`
                    }))
                  } else if (errors.unit_location) {
                    setErrors(prev => ({ ...prev, unit_location: undefined }))
                  }
                }}
                onBlur={(e) => {
                  const error = validateUnitLocation(e.target.value)
                  if (error) {
                    setErrors(prev => ({ ...prev, unit_location: error }))
                  } else if (errors.unit_location) {
                    setErrors(prev => ({ ...prev, unit_location: undefined }))
                  }
                }}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.unit_location ? 'border-error focus:ring-error' : 'border-neutral-300 focus:ring-success'
                  } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                maxLength={MAX_UNIT_LOCATION_LENGTH}
                placeholder={`e.g., Near 30ft road (Max ${MAX_UNIT_LOCATION_LENGTH} chars)`}
                required
                disabled={submitting || isGeneralReadOnly}
                readOnly={isGeneralReadOnly}
              />
              {errors.unit_location && (
                <p className="text-error text-xs mt-1">{errors.unit_location}</p>
              )}
              <p className="text-xs text-neutral-500 mt-1">
                Mention landmarks or access notes to help agents locate the unit quickly.
              </p>
            </div>

            
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Description
              </label>
              <textarea
                value={unitDescription}
                onChange={(e) => {
                  const val = e.target.value
                  // Block input if max length reached
                  if (val.length > MAX_UNIT_DESCRIPTION_LENGTH) {
                    setErrors(prev => ({
                      ...prev,
                      unit_description: `You have reached the maximum character limit for the unit description (${MAX_UNIT_DESCRIPTION_LENGTH} characters)`
                    }))
                    return // Block update
                  }

                  setUnitDescription(val)

                  // Show warning at limit
                  if (val.length === MAX_UNIT_DESCRIPTION_LENGTH) {
                    setErrors(prev => ({
                      ...prev,
                      unit_description: `You have reached the maximum character limit for the unit description (${MAX_UNIT_DESCRIPTION_LENGTH} characters)`
                    }))
                  } else if (errors.unit_description) {
                    setErrors(prev => ({ ...prev, unit_description: undefined }))
                  }
                }}
                onBlur={(e) => {
                  const error = validateUnitDescription(e.target.value)
                  if (error) {
                    setErrors(prev => ({ ...prev, unit_description: error }))
                  } else if (errors.unit_description) {
                    setErrors(prev => ({ ...prev, unit_description: undefined }))
                  }
                }}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.unit_description ? 'border-error focus:ring-error' : 'border-neutral-300 focus:ring-success'
                  } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                maxLength={MAX_UNIT_DESCRIPTION_LENGTH}
                placeholder={`Enter unit description (Max ${MAX_UNIT_DESCRIPTION_LENGTH} chars, optional)`}
                rows={3}
                disabled={submitting || isGeneralReadOnly}
                readOnly={isGeneralReadOnly}
              />
              {errors.unit_description && (
                <p className="text-error text-xs mt-1">{errors.unit_description}</p>
              )}
              <p className="text-xs text-neutral-500 mt-1">
                Optional description of the unit. Must contain at least one alphabet character.
              </p>
            </div>

            
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Status <span className="text-error">*</span>
              </label>
              <select
                value={formData.status}
                onChange={(e) => updateField('status', e.target.value as PlotStatus)}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.status
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                required
                disabled={submitting || isGeneralReadOnly}
              >
                {PLOT_STATUSES.filter(status => {
                  if (status.value === 'resell') {
                    // Always show if it's the current status to avoid confusion
                    if (formData.status === 'resell') return true
                    // Show if administrator, organization, or has edit_unit_resell permission
                    const hasResellPerm = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermission('edit_unit_resell')
                    if (!hasResellPerm) return false
                    // AND only if the unit was previously Sold or Registered
                    const wasSoldOrRegistered = plot?.status === 'sold' || plot?.status === 'registry'
                    return wasSoldOrRegistered || profile?.role === 'organization' || profile?.role === 'administrator'
                  }
                  return true
                }).map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
              {errors.status && (
                <p className="text-error text-xs mt-1">{errors.status}</p>
              )}
            </div>

            {isHoldStatus && (
              canShowAssignableUsersDropdown ? (
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-neutral-600">
                    Hold By <span className="text-error">*</span>
                  </label>
                  <select
                    value={formData.hold_by}
                    onChange={(e) => updateField('hold_by', e.target.value)}
                    disabled={submitting || isGeneralReadOnly}
                    className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.hold_by || (!isHoldByValid && formData.hold_by)
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-success'
                      } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                    required={isHoldStatus}
                  >
                    <option value="">Select User</option>
                    {userSuggestions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  {errors.hold_by && (
                    <p className="text-error text-xs mt-1">{errors.hold_by}</p>
                  )}
                  {!isHoldByValid && formData.hold_by && !errors.hold_by && (
                    <p className="text-error text-xs mt-1">Please pick a user from your organization</p>
                  )}
                  <p className="text-xs text-neutral-500 mt-1">
                    This overrides the hold owner set during deal stages.
                  </p>
                </div>
              ) : (
                <UserSuggestionInput
                  label="Hold By"
                  placeholder="Agent or salesperson name"
                  value={formData.hold_by}
                  onChange={(val) => updateField('hold_by', val)}
                  suggestions={userSuggestions}
                  disabled={submitting || isGeneralReadOnly}
                  error={errors.hold_by || (!isHoldByValid ? 'Please pick a user from your organization' : undefined)}
                  helperText="This overrides the hold owner set during deal stages."
                />
              )
            )}

            {isHoldStatus && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Hold Till <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={formData.hold_valid_till}
                  onChange={(e) => updateField('hold_valid_till', e.target.value)}
                  min={new Date().toISOString().slice(0, 10)}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.hold_valid_till
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-warning'
                    } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  disabled={submitting || isGeneralReadOnly}
                  required
                />
                {errors.hold_valid_till && (
                  <p className="text-error text-xs mt-1">{errors.hold_valid_till}</p>
                )}
                <p className="text-xs text-neutral-500 mt-1">
                  The unit will automatically release after this date.
                </p>
              </div>
            )}

            
            {isSoldOrRegistry && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  {UI_TERMINOLOGY.SOLD_TO} <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  value={formData.sold_to}
                  onChange={(e) => updateField('sold_to', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.sold_to
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
                    } ${isSaleReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  placeholder="Buyer name"
                  required={isSoldOrRegistry}
                  disabled={submitting || isSaleReadOnly}
                  readOnly={isSaleReadOnly}
                />
                {errors.sold_to && (
                  <p className="text-error text-xs mt-1">{errors.sold_to}</p>
                )}
              </div>
            )}

            
            {isSoldOrRegistry && (
              canShowAssignableUsersDropdown ? (
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-neutral-600">
                    {UI_TERMINOLOGY.SOLD_BY} <span className="text-error">*</span>
                  </label>
                  <select
                    value={formData.sold_by}
                    onChange={(e) => updateField('sold_by', e.target.value)}
                    disabled={submitting || isSaleReadOnly}
                    className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.sold_by || (!isSoldByValid && formData.sold_by)
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-success'
                      } ${isSaleReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                    required={isSoldOrRegistry}
                  >
                    <option value="">Select User</option>
                    {userSuggestions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  {errors.sold_by && (
                    <p className="text-error text-xs mt-1">{errors.sold_by}</p>
                  )}
                  {!isSoldByValid && formData.sold_by && !errors.sold_by && (
                    <p className="text-error text-xs mt-1">Please pick a user from your organization</p>
                  )}
                  <p className="text-xs text-neutral-500 mt-1">
                    Select the agent responsible for closing this unit.
                  </p>
                </div>
              ) : (
                <UserSuggestionInput
                  label={UI_TERMINOLOGY.SOLD_BY}
                  placeholder="Agent/Salesperson name"
                  value={formData.sold_by}
                  onChange={(val) => updateField('sold_by', val)}
                  suggestions={userSuggestions}
                  disabled={submitting || isSaleReadOnly}
                  error={errors.sold_by || (!isSoldByValid ? 'Please pick a user from your organization' : undefined)}
                  helperText="Select the agent responsible for closing this unit."
                />
              )
            )}

            
            {isSoldOrRegistry && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  {UI_TERMINOLOGY.SOLD_DATE} <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={formData.sold_date}
                  onChange={(e) => {
                    updateField('sold_date', e.target.value)
                    if (e.target.value.trim() && errors.sold_date) {
                      setErrors(prev => ({ ...prev, sold_date: undefined }))
                    }
                  }}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) {
                      setErrors(prev => ({ ...prev, sold_date: `${UI_TERMINOLOGY.SOLD_DATE} is required` }))
                    } else if (errors.sold_date) {
                      setErrors(prev => ({ ...prev, sold_date: undefined }))
                    }
                  }}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.sold_date
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
                    } ${isSaleReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  required={isSoldOrRegistry}
                  disabled={submitting || isSaleReadOnly}
                />
                {errors.sold_date && (
                  <p className="text-error text-xs mt-1">{errors.sold_date}</p>
                )}
              </div>
            )}

            
            {formData.status === 'registry' && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Registry Name
                </label>
                <input
                  type="text"
                  value={formData.registry_name}
                  onChange={(e) => updateField('registry_name', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 border-neutral-300 focus:ring-success ${isSaleReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  placeholder="Registry holder name"
                  disabled={submitting || isSaleReadOnly}
                />
              </div>
            )}

            
            {formData.status === 'sold' && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Expected Registry Date <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={formData.expected_registry_date}
                  onChange={(e) => updateField('expected_registry_date', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.expected_registry_date
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
                    } ${isEffectivelyReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  required
                  disabled={submitting || isEffectivelyReadOnly}
                />
                {errors.expected_registry_date && (
                  <p className="text-error text-xs mt-1">{errors.expected_registry_date}</p>
                )}
                <p className="text-xs text-neutral-500 mt-1">
                  Expected date of registry for this unit.
                </p>
              </div>
            )}

            {formData.status === 'sold' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-600 mb-1">
                    Overdue Price Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.overdue_price_date}
                    onChange={(e) => updateField('overdue_price_date', e.target.value)}
                    min={new Date(new Date().setDate(new Date().getDate() + 1)).toISOString().slice(0, 10)}
                    className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.overdue_price_date
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-success'
                      } ${isEffectivelyReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                    disabled={submitting || isEffectivelyReadOnly}
                    required
                  />
                  {errors.overdue_price_date && (
                    <p className="text-error text-xs mt-1">{errors.overdue_price_date}</p>
                  )}
                  <p className="text-xs text-neutral-500 mt-1">
                    Date after which overdue price applies. Only future dates allowed.
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-600 mb-1">
                    Overdue Price <span className="text-error">*</span>
                  </label>
                  <input
                    type="number"
                    value={formData.overdue_price}
                    onChange={(e) => updateField('overdue_price', e.target.value)}
                    placeholder="Enter overdue price"
                    min="0"
                    className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.overdue_price
                      ? 'border-error focus:ring-error'
                      : 'border-neutral-300 focus:ring-success'
                      } ${isEffectivelyReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                    disabled={submitting || isEffectivelyReadOnly}
                    required
                  />
                  {errors.overdue_price && (
                    <p className="text-error text-xs mt-1">{errors.overdue_price}</p>
                  )}
                  <p className="text-xs text-neutral-500 mt-1">
                    Price to apply after overdue date.
                  </p>
                </div>
              </div>
            )}

            
            {formData.status === 'registry' && (
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Registry Date <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={formData.registry_date}
                  onChange={(e) => updateField('registry_date', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.registry_date
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
                    } ${isEffectivelyReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  required
                  disabled={submitting || isEffectivelyReadOnly}
                />
                {errors.registry_date && (
                  <p className="text-error text-xs mt-1">{errors.registry_date}</p>
                )}
                <p className="text-xs text-neutral-500 mt-1">
                  Actual or final date of registry.
                </p>
              </div>
            )}

            
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Unit Size
              </label>
              <div className="flex items-center gap-3">
                <NumberInput
                  value={plotSizeValue}
                  onChange={(e) => {
                    const sanitized = e.target.value.replace(/[^0-9.]/g, '')
                    setPlotSizeValue(sanitized)
                    if (errors.plot_size || errors.dimensions) {
                      setErrors(prev => ({ ...prev, plot_size: undefined, dimensions: undefined }))
                    }
                  }}
                  className={`flex-1 px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.plot_size
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
                    } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  placeholder="e.g., 1200"
                  min="0"
                  step="0.01"
                  disabled={submitting || isGeneralReadOnly}
                />
                <select
                  value={plotSizeUnit}
                  onChange={(e) => {
                    const newUnit = e.target.value as UnitSizeUnit
                    setPlotSizeUnit(newUnit)
                    // If changing to gaj, lock dimension unit to ft
                    if (newUnit === 'gaj') {
                      setDimensionUnit('ft')
                    }
                    if (errors.plot_size || errors.dimensions) {
                      setErrors(prev => ({ ...prev, plot_size: undefined, dimensions: undefined }))
                    }
                  }}
                  className={`px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success text-sm font-medium ${isGeneralReadOnly
                    ? 'bg-neutral-100 cursor-not-allowed text-neutral-500'
                    : 'bg-white'
                    }`}
                  disabled={submitting || isGeneralReadOnly}
                >
                  {UNIT_SIZE_UNITS.map(unit => (
                    <option key={unit} value={unit}>
                      {unit.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              {errors.plot_size && (
                <p className="text-error text-xs mt-1">{errors.plot_size}</p>
              )}
              <p className="text-xs text-neutral-500 mt-1">
                Enter numeric value and select measurement unit.
              </p>
            </div>

            
            <div className="border-t border-neutral-200 pt-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                  <i className="fas fa-ruler-combined text-primary text-sm"></i>
                </div>
                <div className="flex-1">
                  <label className="block text-sm font-semibold text-neutral-700">
                    Dimensions
                    {plotSizeUnit === 'gaj' && (
                      <span className="ml-2 text-xs font-normal text-neutral-500">(Optional)</span>
                    )}
                  </label>
                </div>
              </div>

              {plotSizeUnit === 'gaj' && (
                <div className="mb-4 p-3 bg-warning/10 border border-warning/20 rounded-lg">
                  <div className="flex items-start gap-2">
                    <i className="fas fa-info-circle text-warning mt-0.5"></i>
                    <p className="text-xs text-neutral-700 leading-relaxed">
                      When unit size is in <span className="font-semibold">Gaj</span>, dimensions are optional and don't need to match the unit size. Dimension unit is locked to <span className="font-semibold">"ft"</span>.
                    </p>
                  </div>
                </div>
              )}
              {plotSizeUnit !== 'gaj' && (
                <div className="mb-4 p-2.5 bg-info/5 border border-info/20 rounded-lg">
                  <p className="text-xs text-neutral-600 flex items-center gap-1.5">
                    <i className="fas fa-calculator text-info text-xs"></i>
                    <span><span className="font-semibold">Width × Length</span> should equal the Unit Size above</span>
                  </p>
                </div>
              )}

              
              <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 space-y-4">
                <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 space-y-4">
                  
                  <div className="flex items-center gap-2 mb-2 pb-2 border-b border-neutral-200">
                    <input
                      type="checkbox"
                      id="irregular-dims"
                      checked={isIrregular}
                      disabled={submitting || isGeneralReadOnly}
                      onChange={(e) => {
                        setIsIrregular(e.target.checked)
                        // Reset side inputs when toggling
                        if (!e.target.checked) {
                          setWidthSide1('')
                          setWidthSide2('')
                          setLengthSide1('')
                          setLengthSide2('')
                        }
                      }}
                      className="rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer disabled:cursor-not-allowed"
                    />
                    <label
                      htmlFor="irregular-dims"
                      className={`text-sm font-medium select-none cursor-pointer ${isGeneralReadOnly ? 'text-neutral-400 cursor-not-allowed' : 'text-neutral-700'}`}
                    >
                      Irregular Dimensions (Calculate Average)
                    </label>
                  </div>

                  {!isIrregular ? (
                    <div className="grid grid-cols-2 gap-4">
                      
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                          <i className="fas fa-arrows-alt-h text-neutral-500 text-xs"></i>
                          Width
                        </label>
                        <div className="relative">
                          <NumberInput
                            value={width}
                            onChange={(e) => {
                              const sanitized = e.target.value.replace(/[^0-9.]/g, '')
                              setWidth(sanitized)
                              if (errors.width || errors.dimensions) {
                                setErrors(prev => ({ ...prev, width: undefined, dimensions: undefined }))
                              }
                            }}
                            className={`w-full px-3 py-2.5 border rounded-lg focus:outline-none focus:ring-2 transition-all ${errors.width
                              ? 'border-error focus:ring-error bg-error-light/30'
                              : (isGeneralReadOnly ? 'bg-neutral-100 border-neutral-300 cursor-not-allowed text-neutral-500' : 'border-neutral-300 focus:ring-primary focus:border-primary bg-white')
                              }`}
                            placeholder="0.00"
                            min="0"
                            step="0.01"
                            disabled={submitting || isGeneralReadOnly}
                          />
                        </div>
                        {errors.width && (
                          <p className="text-error text-xs mt-1 flex items-center gap-1">
                            <i className="fas fa-exclamation-circle text-xs"></i>
                            {errors.width}
                          </p>
                        )}
                      </div>

                      
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                          <i className="fas fa-arrows-alt-v text-neutral-500 text-xs"></i>
                          Length
                        </label>
                        <div className="relative">
                          <NumberInput
                            value={length}
                            onChange={(e) => {
                              const sanitized = e.target.value.replace(/[^0-9.]/g, '')
                              setLength(sanitized)
                              if (errors.length || errors.dimensions) {
                                setErrors(prev => ({ ...prev, length: undefined, dimensions: undefined }))
                              }
                            }}
                            className={`w-full px-3 py-2.5 border rounded-lg focus:outline-none focus:ring-2 transition-all ${errors.length
                              ? 'border-error focus:ring-error bg-error-light/30'
                              : (isGeneralReadOnly ? 'bg-neutral-100 border-neutral-300 cursor-not-allowed text-neutral-500' : 'border-neutral-300 focus:ring-primary focus:border-primary bg-white')
                              }`}
                            placeholder="0.00"
                            min="0"
                            step="0.01"
                            disabled={submitting || isGeneralReadOnly}
                          />
                        </div>
                        {errors.length && (
                          <p className="text-error text-xs mt-1 flex items-center gap-1">
                            <i className="fas fa-exclamation-circle text-xs"></i>
                            {errors.length}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4">
                      
                      <div className="p-3 bg-white rounded-lg border border-neutral-200 shadow-sm space-y-3">
                        <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
                          <label className="text-xs font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5">
                            <i className="fas fa-arrows-alt-h text-primary/70"></i>
                            Avg Width
                          </label>
                          <span className="font-mono text-sm font-bold text-primary bg-primary/5 px-2 py-0.5 rounded">
                            {width || '0.00'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase font-semibold text-neutral-500">Width 1</label>
                            <NumberInput
                              value={widthSide1}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9.]/g, '')
                                setWidthSide1(val)
                                if (errors.width || errors.dimensions) {
                                  setErrors(prev => ({ ...prev, width: undefined, dimensions: undefined }))
                                }
                              }}
                              className="w-full px-2 py-1.5 text-sm border border-neutral-200 rounded focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                              placeholder="0.00"
                              disabled={submitting || isGeneralReadOnly}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase font-semibold text-neutral-500">Width 2</label>
                            <NumberInput
                              value={widthSide2}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9.]/g, '')
                                setWidthSide2(val)
                                if (errors.width || errors.dimensions) {
                                  setErrors(prev => ({ ...prev, width: undefined, dimensions: undefined }))
                                }
                              }}
                              className="w-full px-2 py-1.5 text-sm border border-neutral-200 rounded focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                              placeholder="0.00"
                              disabled={submitting || isGeneralReadOnly}
                            />
                          </div>
                        </div>
                        {errors.width && (
                          <p className="text-error text-[10px] mt-1 break-words leading-tight">
                            {errors.width}
                          </p>
                        )}
                      </div>

                      
                      <div className="p-3 bg-white rounded-lg border border-neutral-200 shadow-sm space-y-3">
                        <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
                          <label className="text-xs font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5">
                            <i className="fas fa-arrows-alt-v text-primary/70"></i>
                            Avg Length
                          </label>
                          <span className="font-mono text-sm font-bold text-primary bg-primary/5 px-2 py-0.5 rounded">
                            {length || '0.00'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase font-semibold text-neutral-500">Length 1</label>
                            <NumberInput
                              value={lengthSide1}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9.]/g, '')
                                setLengthSide1(val)
                                if (errors.length || errors.dimensions) {
                                  setErrors(prev => ({ ...prev, length: undefined, dimensions: undefined }))
                                }
                              }}
                              className="w-full px-2 py-1.5 text-sm border border-neutral-200 rounded focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                              placeholder="0.00"
                              disabled={submitting || isGeneralReadOnly}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase font-semibold text-neutral-500">Length 2</label>
                            <NumberInput
                              value={lengthSide2}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9.]/g, '')
                                setLengthSide2(val)
                                if (errors.length || errors.dimensions) {
                                  setErrors(prev => ({ ...prev, length: undefined, dimensions: undefined }))
                                }
                              }}
                              className="w-full px-2 py-1.5 text-sm border border-neutral-200 rounded focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                              placeholder="0.00"
                              disabled={submitting || isGeneralReadOnly}
                            />
                          </div>
                        </div>
                        {errors.length && (
                          <p className="text-error text-[10px] mt-1 break-words leading-tight">
                            {errors.length}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  
                  <div className="space-y-1.5 pt-2 border-t border-neutral-200">
                    <label className="block text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                      <i className="fas fa-ruler text-neutral-500 text-xs"></i>
                      Dimension Unit
                    </label>
                    <div className="relative">
                      <select
                        value={dimensionUnit}
                        onChange={(e) => {
                          setDimensionUnit(e.target.value as DimensionUnit)
                          if (errors.dimensions) {
                            setErrors(prev => ({ ...prev, dimensions: undefined }))
                          }
                        }}
                        disabled={submitting || plotSizeUnit === 'gaj' || isGeneralReadOnly}
                        className={`w-full px-3 py-2.5 border rounded-lg focus:outline-none focus:ring-2 transition-all text-sm font-medium ${plotSizeUnit === 'gaj' || isGeneralReadOnly
                          ? 'bg-neutral-100 border-neutral-300 cursor-not-allowed text-neutral-500'
                          : 'bg-white border-neutral-300 focus:ring-primary focus:border-primary text-neutral-700'
                          }`}
                      >
                        {(plotSizeUnit === 'gaj' ? ['ft'] : DIMENSION_UNITS).map(unit => (
                          <option key={unit} value={unit}>
                            {unit.toUpperCase()}
                          </option>
                        ))}
                      </select>
                      {plotSizeUnit === 'gaj' && (
                        <div className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
                          <i className="fas fa-lock text-xs"></i>
                          <span>Dimension unit is locked to "ft" when unit size is in "gaj"</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {errors.dimensions && (
                  <div className="mt-3 p-3 bg-error-light border border-error/30 rounded-lg">
                    <p className="text-error text-xs flex items-center gap-2">
                      <i className="fas fa-exclamation-triangle"></i>
                      <span>{errors.dimensions}</span>
                    </p>
                  </div>
                )}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                {formData.status === 'resell' ? 'Resell Price' : 'Price'} <span className="text-error">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-600 font-medium">
                  ₹
                </span>
                <NumberInput
                  value={formData.price}
                  onChange={(e) => updateField('price', e.target.value)}
                  onBlur={(e) => {
                    const error = validatePrice(e.target.value, true)
                    if (error) {
                      setErrors(prev => ({ ...prev, price: error }))
                    } else if (errors.price) {
                      setErrors(prev => ({ ...prev, price: undefined }))
                    }
                  }}
                  className={`w-full pl-8 pr-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.price
                    ? 'border-error focus:ring-error'
                    : 'border-neutral-300 focus:ring-success'
                    } ${isGeneralReadOnly ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                  required
                  disabled={submitting || isGeneralReadOnly}
                />
              </div>
              {errors.price && (
                <p className="text-error text-xs mt-1">{errors.price}</p>
              )}
              {formData.price && !errors.price && (
                <p className="text-neutral-500 text-xs mt-1">
                  {Number(formData.price).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                  })}
                </p>
              )}
            </div>
            {isEffectivelyReadOnly && (
              <div className="bg-warning-light border border-warning rounded-lg p-3">
                <div className="flex items-center gap-2">
                  <i className="fas fa-info-circle text-warning"></i>
                  <p className="text-sm text-neutral-700">
                    This unit is sold and cannot be edited.{(isAdministrator || hasPermission('view_unit_timeline')) && " You can view the timeline to see its complete history."}
                  </p>
                </div>
              </div>
            )}
          </div>

          
          <div className="flex items-center justify-between space-x-3 px-6 py-4 border-t border-neutral-200">
            <div className="flex items-center space-x-3">
              {plot && (isAdministrator || hasPermission('view_unit_timeline')) && (
                <button
                  type="button"
                  onClick={() => setShowTimelineModal(true)}
                  disabled={submitting}
                  className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                >
                  <i className="fas fa-history mr-2"></i>
                  Timeline
                </button>
              )}
              {plot && isAdministrator && UI_TERMINOLOGY.ENABLE_UNIT_DELETION && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={submitting}
                  className="px-4 py-2 bg-error text-white text-sm font-medium rounded-md hover:bg-error-dark transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                >
                  <i className="fas fa-trash-alt mr-2"></i>
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-600 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              {canEditUnit && (
                <button
                  type="submit"
                  disabled={disableSubmitButton}
                  className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Saving...
                    </>
                  ) : (
                    <>
                      {plot ? 'Update' : 'Create'}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </form>
      </div >
    </div >
  )

  // Render modal using portal to document body
  return (
    <>
      {createPortal(modalContent, document.body)}
      {plot && (
        <UnitTimelineModal
          isOpen={showTimelineModal}
          onClose={() => setShowTimelineModal(false)}
          plotId={plot.id}
          plotNumber={plot.plot_number || undefined}
          unitTitle={plot.plot_number || undefined}
          plotStatus={plot.status}
        />
      )}
      {showOtpModal && (
        <OtpVerificationModal
          isOpen={showOtpModal}
          onClose={() => setShowOtpModal(false)}
          onVerify={handleVerifyOtp}
          onResend={() => handleSubmit({ preventDefault: () => { } } as React.FormEvent)}
          loading={isOtpVerifying}
          action={formData.status}
        />
      )}
    </>
  )
}

function UserSuggestionInput({
  label,
  value,
  onChange,
  placeholder,
  error,
  disabled,
  suggestions,
  helperText
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  error?: string
  disabled?: boolean
  suggestions: string[]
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
      <label className="block text-sm font-medium text-neutral-600">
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
          className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${error ? 'border-error focus:ring-error' : 'border-neutral-300 focus:ring-primary'
            } ${disabled ? 'bg-neutral-100 cursor-not-allowed text-neutral-500' : 'bg-white'}`}
        />
        {isOpen && filtered.length > 0 && (
          <div className="absolute z-50 mt-1 w-full bg-white border border-neutral-200 rounded-lg shadow-lg max-h-40 overflow-auto">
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
                <div className="text-xs text-neutral-500">Agent</div>
              </button>
            ))}
          </div>
        )}
      </div>
      {helperText && <p className="text-xs text-neutral-500">{helperText}</p>}
      {error && <p className="text-error text-xs">{error}</p>}
    </div>
  )
}
