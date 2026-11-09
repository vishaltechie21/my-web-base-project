import * as XLSX from 'xlsx'
import Swal from 'sweetalert2'
import { ProjectService } from '@crm/projects/api/projectService'
import { UserService } from '@shared/api/userService'
import { formatDatePreserveInput } from '@shared/utils/dateFormat'
import { STATUS_LABELS } from '@crm/projects/constants/inventory'
import type { ProjectWithPlots, Plot } from '@crm/projects/types'
import type { CrmUserProfile } from '@shared/types/user'
import type { QuotationHoldInfo } from '@crm/projects/constants/inventory'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

/**
 * Parse plot size from string (e.g., "1200 sqft" -> { value: 1200, unit: "sqft" })
 * Supports sqft and sqyd
 */
export const parsePlotSize = (plotSize: string | null): { value: number; unit: string } | null => {
  if (!plotSize || !plotSize.trim()) return null

  const trimmed = plotSize.trim()
  // Match patterns like "1200 sqft", "1200 sq ft", "100 sqyd", "100 sq yd"
  const match = trimmed.match(/^([\d.]+)\s*(sq\s*ft|sqft|sq\s*yd|sqyd)/i)
  if (!match) return null

  const value = parseFloat(match[1])
  if (isNaN(value) || value <= 0) return null

  const unitStr = match[2].toLowerCase().replace(/\s+/g, '')
  // Normalize unit
  const unit = (unitStr === 'sqyd' || unitStr === 'sqyard') ? 'sq yd' : 'sq ft'

  return { value, unit }
}

export type ValidatedImportRow = {
  plot_number: string
  block_id: string | null
  blockName?: string
  status: 'available' | 'sold' | 'hold' | 'strong_hold' | 'registry'
  unit_location: string | null
  unit_description: string | null
  plot_size: string | null
  width: number | null
  length: number | null
  dimension_unit: string | null
  price: number
  sold_to: string | null
  sold_by: string | null
  hold_by: string | null
  hold_valid_till: string | null
  grid_row: number | null
  grid_col: number | null
}

export type ValidationResult = {
  isValid: boolean
  errors: string[]
  validRows: ValidatedImportRow[]
  invalidRows: Array<Record<string, unknown>>
  blocksToCreate: Array<{ name: string; unitCount: number }>
  blockNameToIdMap: Record<string, string>
}

export type ImportResult = {
  success: boolean
  successCount: number
  errorCount: number
  existingPlotsBeforeImport: number
  projectTotalUnits: number
}

/**
 * Validate import data
 */
export const validateImportData = async (
  rawData: Array<Record<string, unknown>>,
  project: ProjectWithPlots,
  userProfile: CrmUserProfile
): Promise<ValidationResult> => {
  const errors: string[] = []
  const validRows: ValidatedImportRow[] = []
  const invalidRows: Array<Record<string, unknown>> = []

  // Fetch organization users for validation
  const organizationScopeId =
    userProfile.role === 'organization'
      ? userProfile.id
      : userProfile.organization_id ?? userProfile.parent_id

  const organizationUserNames = new Set<string>()
  if (organizationScopeId) {
    try {
      const orgUsers = await UserService.listUsers()

      if (orgUsers) {
        orgUsers.forEach(user => {
          if (user?.name) {
            organizationUserNames.add(user.name.trim().toLowerCase())
          }
        })
      }
      // Also add current user's name if available
      if (userProfile.name) {
        organizationUserNames.add(userProfile.name.trim().toLowerCase())
      }
    } catch (fetchError) {
      console.error('Error fetching organization users for validation:', fetchError)
      // Continue validation even if fetch fails - will validate against empty set
    }
  }

  // Helper function to check if a name exists in organization
  const isUserInOrganization = (name: string | null | undefined): boolean => {
    if (!name || !name.trim()) return true // Empty is valid (will be validated separately)
    if (organizationUserNames.size === 0) return true // If no users fetched, allow (shouldn't happen)
    const normalized = name.trim().toLowerCase()
    return organizationUserNames.has(normalized)
  }

  // Helper function to resolve aliased keys from a row object (case-insensitive and trimmed)
  const getRowValue = (row: Record<string, unknown>, aliases: string[]) => {
    const rowKeys = Object.keys(row)
    const normalizedAliases = aliases.map(a => a.toLowerCase().trim())

    for (const key of rowKeys) {
      const keyLower = key.toLowerCase().trim()
      if (normalizedAliases.includes(keyLower)) {
        return row[key]
      }
    }
    return undefined
  }

  // Header Aliases
  const UNIT_NUMBER_ALIASES = [
    'unit number', 'unit #', 'plot number', 'plot #', 'unit id', 'id', 'housedrv_id', 'flat no', 'flat number', 'unit no', 'plot no', 'plot_number',
    'house number', 'house #', 'house no', 'villa number', 'villa #', 'villa no', 'shop number', 'shop #', 'shop no', 'unitname'
  ]
  const BLOCK_ALIASES = [
    'block', 'section', 'block/section', 'block name', 'section name', 'tower', 'building', 'wing', 'phase',
    'tower name', 'tower/block', 'tower / block', 'block/tower', 'block / tower', 'building name',
    'unit block', 'plot block', 'unit section', 'plot section', 'tower #', 'tower no', 'block #', 'block no',
    'sector', 'sub-project', 'sub project', 'tower name', 'block name', 'tower/ block', 'tower/block ',
    'section #', 'section no', 'blok', 'seksyen', 'zon', 'fasa', 'pocket', 'cluster', 'group', 'division',
    'wing name', 'subproject', 'subproject name', 'project section', 'tower/wing', 'tower / wing', 'tower-wing',
    'block-section', 'block name/number', 'tower name/number'
  ]
  const STATUS_ALIASES = ['status', 'unit status', 'plot status']
  const PRICE_ALIASES = ['price (numeric)', 'price', 'rate', 'base price', 'amount', 'total price']
  const PLOT_SIZE_ALIASES = ['plot_size', 'plot size', 'plot size (sqft only)', 'area', 'unit size', 'sqft', 'total area']
  const DIMENSION_UNIT_ALIASES = ['dimension unit', 'dimension unit (ft only)', 'unit', 'dimension_unit', 'unit of measure']

  // Find actual headers present in the file
  const firstRow = rawData[0] || {}
  const allRowKeys = Object.keys(firstRow)
  const hasUnitNumber = UNIT_NUMBER_ALIASES.some(alias => allRowKeys.some(k => k.toLowerCase().trim() === alias))
  const hasStatus = STATUS_ALIASES.some(alias => allRowKeys.some(k => k.toLowerCase().trim() === alias))
  const hasPrice = PRICE_ALIASES.some(alias => allRowKeys.some(k => k.toLowerCase().trim() === alias))

  // Smart Block Header Detection Backup: 
  // 1. Exact alias match
  let detectedBlockHeader = ''
  const blockTitleMatch = BLOCK_ALIASES.find(alias => allRowKeys.some(k => k.toLowerCase().trim() === alias))

  if (blockTitleMatch) {
    detectedBlockHeader = allRowKeys.find(k => k.toLowerCase().trim() === blockTitleMatch) || ''
  } else {
    // 2. Fuzzy match (column name contains "block", "section", "tower", "phase", "wing")
    const fuzzyKeywords = ['block', 'section', 'tower', 'phase', 'wing', 'blok', 'seksyen']
    const fuzzyMatch = allRowKeys.find(key => {
      const kl = key.toLowerCase()
      return fuzzyKeywords.some(keyword => kl.includes(keyword)) &&
        !kl.includes('number') && !kl.includes('count') && !kl.includes('total') // Avoid matching "Unit Number" or "Total Units"
    })

    if (fuzzyMatch) {
      detectedBlockHeader = fuzzyMatch
    } else if (project.blocks && project.blocks.length > 0) {
      // 3. Content match (values match current project's block names)
      const existingBlockNames = new Set(project.blocks.map(b => b.name.toLowerCase().trim()))
      const sampleRows = rawData.slice(0, 50) // Increased sample size for better detection
      for (const key of allRowKeys) {
        if (UNIT_NUMBER_ALIASES.some(alias => key.toLowerCase().trim() === alias)) continue // Skip if it's the Unit Number column

        const matchCount = sampleRows.filter(r => {
          const val = String(r[key] || '').toLowerCase().trim()
          return val && existingBlockNames.has(val)
        }).length

        if (matchCount > 0) {
          detectedBlockHeader = key
          break
        }
      }
    }
  }

  if (!hasUnitNumber || !hasStatus || !hasPrice) {
    const missing = []
    if (!hasUnitNumber) missing.push('Unit Number (or Plot Number)')
    if (!hasStatus) missing.push('Status')
    if (!hasPrice) missing.push('Price')
    errors.push(`Missing required columns: ${missing.join(', ')}`)
    return { isValid: false, errors, validRows: [], invalidRows: [], blocksToCreate: [], blockNameToIdMap: {} }
  }

  // Normalize status labels to status values
  const statusLabelToValue: Record<string, 'available' | 'sold' | 'hold' | 'strong_hold' | 'registry'> = {
    'Available': 'available',
    'available': 'available',
    'Sold': 'sold',
    'sold': 'sold',
    'Hold': 'hold',
    'hold': 'hold',
    'Strong Hold': 'strong_hold',
    'strong_hold': 'strong_hold',
    'Registry': 'registry',
    'registry': 'registry'
  }

  // Get existing blocks
  const existingBlocks = project.blocks || []
  const existingBlockNameMap = new Map<string, string>()
  existingBlocks.forEach(block => {
    existingBlockNameMap.set(block.name.toLowerCase(), block.id)
  })

  // Track blocks from import file
  const blocksFromImport = new Map<string, number>() // blockName -> unitCount
  const blockNameToIdMap: Record<string, string> = {}

  // Track unit numbers for duplicate detection (per block)
  // Map of block name/ID to set of unit numbers in that block
  const unitNumbersInFilePerBlock = new Map<string | null, Set<string>>()

  // Parse and validate each row
  for (let i = 0; i < rawData.length; i++) {
    const row = rawData[i]
    const rowNum = i + 2 // Excel row number (1-indexed, +1 for header)

    // Unit Number (required) - skip rows without Unit Number (empty rows)
    const unitNumberRaw = getRowValue(row, UNIT_NUMBER_ALIASES)
    const unitNumber = String(unitNumberRaw || '').trim()
    if (!unitNumber) {
      // Skip empty rows silently - they've already been filtered, but double-check here
      continue
    }

    // Block (for duplicate check)
    // Use detected block header if found, otherwise search by aliases
    const rowBlockNameRaw = detectedBlockHeader ? row[detectedBlockHeader] : getRowValue(row, BLOCK_ALIASES)
    const rowBlockName = String(rowBlockNameRaw || '').trim()
    const blockKey = (!rowBlockName || rowBlockName === '—' || rowBlockName === 'Other')
      ? null
      : rowBlockName.toLowerCase()

    if (!unitNumbersInFilePerBlock.has(blockKey)) {
      unitNumbersInFilePerBlock.set(blockKey, new Set<string>())
    }

    const unitNumberLower = unitNumber.toLowerCase()
    const blockUnitNumbers = unitNumbersInFilePerBlock.get(blockKey)!

    if (blockUnitNumbers.has(unitNumberLower)) {
      const blockContext = blockKey
        ? ` in section "${rowBlockName}"`
        : ` (no block detected - please check if your "Block", "Section", or "Tower" column header is correct)`
      const msg = `Row ${rowNum}: Duplicate Unit Number "${unitNumber}" found${blockContext} in import file. Unnamed or unassigned units must have unique numbers across the entire import.`
      errors.push(msg)
      invalidRows.push({ ...row, ErrorReason: msg })
      continue
    }

    // Check against existing plots in the database for this specific block
    const isDuplicateInDb = project.plots.some(plot => {
      const plotNumberMatch = plot.plot_number.toLowerCase() === unitNumberLower
      if (!plotNumberMatch) return false

      // Check block match
      if (blockKey === null) {
        return plot.block_id === null
      } else {
        // blockKey is blockNameLower or existing blockId
        // We need to resolve blockId if blockKey is a blockName
        const existingBlockId = existingBlockNameMap.get(blockKey)
        return plot.block_id === existingBlockId
      }
    })

    if (isDuplicateInDb) {
      const blockContext = blockKey ? ` in block "${rowBlockName}"` : ' in this project (no block)'
      const msg = `Row ${rowNum}: Unit Number "${unitNumber}" already exists${blockContext} in the database`
      errors.push(msg)
      invalidRows.push({ ...row, ErrorReason: msg })
      continue
    }

    blockUnitNumbers.add(unitNumberLower)

    // Status (required)
    const statusLabelRaw = getRowValue(row, STATUS_ALIASES)
    const statusLabel = String(statusLabelRaw || '').trim()
    const status = statusLabelToValue[statusLabel]
    if (!status) {
      const msg = `Row ${rowNum}: Invalid Status "${statusLabel}". Must be one of: Available, Sold, Hold, Strong Hold, Registry`
      errors.push(msg)
      invalidRows.push({ ...row, ErrorReason: msg })
      continue
    }

    // Price (mandatory)
    const priceValue = getRowValue(row, PRICE_ALIASES)
    let price: number | null = null
    if (priceValue !== undefined && priceValue !== null && priceValue !== '' && priceValue !== '—') {
      const priceStr = String(priceValue).trim().replace(/[₹,]/g, '')
      const parsedPrice = parseFloat(priceStr)
      if (isNaN(parsedPrice) || parsedPrice <= 0) {
        const msg = `Row ${rowNum}: Invalid Price. Must be a positive number.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
      price = parsedPrice
    }
    if (price === null || price <= 0) {
      const msg = `Row ${rowNum}: Price is mandatory. Unit "${unitNumber}" has no valid price.`
      errors.push(msg)
      invalidRows.push({ ...row, ErrorReason: msg })
      continue
    }

    // Sold/Registry status validation
    if (status === 'sold' || status === 'registry') {
      const soldBy = String(row['Sold By'] || '').trim()
      if (!soldBy || soldBy === '—' || soldBy === '') {
        const msg = `Row ${rowNum}: ${status === 'registry' ? 'Registry' : 'Sold'} units must have "Sold By". Unit "${unitNumber}" is missing Sold By.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
      // Validate Sold By exists in organization
      if (!isUserInOrganization(soldBy)) {
        const msg = `Row ${rowNum}: "Sold By" name "${soldBy}" for unit "${unitNumber}" does not exist in your organization. Please use a valid user name from your organization.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
    }

    // Hold/Strong Hold validation
    if (status === 'hold' || status === 'strong_hold') {
      const holdBy = String(row['Hold By'] || '').trim()
      const holdTill = String(row['Hold Till'] || '').trim()
      if (!holdBy || holdBy === '—' || holdBy === '') {
        const msg = `Row ${rowNum}: Hold/Strong Hold units must have "Hold By". Unit "${unitNumber}" is missing Hold By.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
      // Validate Hold By exists in organization
      if (!isUserInOrganization(holdBy)) {
        const msg = `Row ${rowNum}: "Hold By" name "${holdBy}" for unit "${unitNumber}" does not exist in your organization. Please use a valid user name from your organization.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
      if (!holdTill || holdTill === '—' || holdTill === '') {
        const msg = `Row ${rowNum}: Hold/Strong Hold units must have "Hold Till" (expiry date). Unit "${unitNumber}" is missing Hold Till.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
      // Validate date format
      const holdTillDate = new Date(holdTill)
      if (isNaN(holdTillDate.getTime())) {
        const msg = `Row ${rowNum}: Invalid Hold Till date format for unit "${unitNumber}". Use YYYY-MM-DD format.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
    }

    // Support multiple column names for dimensions
    const plotSizeRaw = getRowValue(row, PLOT_SIZE_ALIASES)
    const plotSizeStr = String(plotSizeRaw || '').trim()
    let finalPlotSize = plotSizeStr

    const widthValue = row['Width'] ? parseFloat(String(row['Width'])) : null
    const lengthValue = row['Length'] ? parseFloat(String(row['Length'])) : null

    const dimensionUnitRaw = getRowValue(row, DIMENSION_UNIT_ALIASES)
    const dimensionUnitStr = dimensionUnitRaw ? String(dimensionUnitRaw).trim().toLowerCase() : null

    // If any dimension field is provided, validate all
    if (plotSizeStr || widthValue !== null || lengthValue !== null || dimensionUnitStr) {
      // Validate Plot Size format (must be in sqft or sqyd)
      const parsedPlotSize = parsePlotSize(plotSizeStr || null)
      if (!parsedPlotSize) {
        const msg = `Row ${rowNum}: Plot Size "${plotSizeStr}" for unit "${unitNumber}" is invalid. Must be in "1200 sqft" or "100 sqyd" format.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }

      // Validate Dimension Unit (must be "ft")
      if (!dimensionUnitStr) {
        const msg = `Row ${rowNum}: Dimension Unit is required when Plot Size is provided for unit "${unitNumber}".`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
      if (dimensionUnitStr !== 'ft') {
        const msg = `Row ${rowNum}: Dimension Unit "${dimensionUnitStr.toUpperCase()}" for unit "${unitNumber}" is invalid. Only "FT" (feet) is allowed.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }

      // Validate Width and Length are provided
      if (widthValue === null || lengthValue === null) {
        const msg = `Row ${rowNum}: Width and Length are required when Plot Size is provided for unit "${unitNumber}".`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }

      // Validate Width and Length are positive numbers
      if (isNaN(widthValue) || widthValue <= 0) {
        const msg = `Row ${rowNum}: Invalid Width "${row['Width']}" for unit "${unitNumber}". Must be a positive number.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }
      if (isNaN(lengthValue) || lengthValue <= 0) {
        const msg = `Row ${rowNum}: Invalid Length "${row['Length']}" for unit "${unitNumber}". Must be a positive number.`
        errors.push(msg)
        invalidRows.push({ ...row, ErrorReason: msg })
        continue
      }

      // Validate Sq Yard calculation (Width * Length / 9) if unit is sqyd
      if (parsedPlotSize.unit === 'sq yd') {
        const calculatedSqYd = (widthValue * lengthValue) / 9
        // Check match up to 1 decimal place as requested ("point mai last one to number only")
        if (parseFloat(calculatedSqYd.toFixed(1)) !== parseFloat(parsedPlotSize.value.toFixed(1))) {
          const msg = `Row ${rowNum}: Plot Size "${parsedPlotSize.value} sqyd" does not match calculated dimensions (${widthValue} * ${lengthValue} / 9 = ${calculatedSqYd.toFixed(2)} sqyd).`
          errors.push(msg)
          invalidRows.push({ ...row, ErrorReason: msg })
          continue
        } else {
          // If match confirms, ensure we save the formatted value (1 decimal place)
          finalPlotSize = `${parsedPlotSize.value.toFixed(1)} ${parsedPlotSize.unit}`
        }
      }

    }

    // Block
    const blockName = rowBlockName // Re-use resolved rowBlockName
    if (!blockName || blockName === '—' || blockName === 'Other') {
      // Unit without block
      validRows.push({
        plot_number: unitNumber,
        block_id: null,
        status,
        unit_location: String(row['Unit Location'] || '').trim() || null,
        unit_description: String(row['Unit Description'] || '').trim() || null,
        plot_size: finalPlotSize || null,
        width: row['Width'] ? parseFloat(String(row['Width'])) : null,
        length: row['Length'] ? parseFloat(String(row['Length'])) : null,
        dimension_unit: (row['Dimension Unit'] || row['Dimension Unit (FT Only)'])
          ? String(row['Dimension Unit'] || row['Dimension Unit (FT Only)']).trim().toLowerCase()
          : null,
        price,
        sold_to: (status === 'sold' || status === 'registry') ? String(row['Sold To'] || '').trim() || null : null,
        sold_by: (status === 'sold' || status === 'registry') ? String(row['Sold By'] || '').trim() || null : null,
        hold_by: (status === 'hold' || status === 'strong_hold') ? String(row['Hold By'] || '').trim() || null : null,
        hold_valid_till: (status === 'hold' || status === 'strong_hold') ? String(row['Hold Till'] || '').trim() || null : null,
        grid_row: row['Grid Row'] && row['Grid Row'] !== '—' ? parseInt(String(row['Grid Row']), 10) : null,
        grid_col: row['Grid Column'] && row['Grid Column'] !== '—' ? parseInt(String(row['Grid Column']), 10) : null
      })
      continue
    }

    // Check if block exists or needs to be created
    const blockNameLower = blockName.toLowerCase()
    let blockId: string | null = null

    if (existingBlockNameMap.has(blockNameLower)) {
      blockId = existingBlockNameMap.get(blockNameLower)!
      blockNameToIdMap[blockName] = blockId
    } else {
      // Track block for creation
      if (!blocksFromImport.has(blockNameLower)) {
        blocksFromImport.set(blockNameLower, 0)
      }
      blocksFromImport.set(blockNameLower, blocksFromImport.get(blockNameLower)! + 1)
    }

    validRows.push({
      plot_number: unitNumber,
      block_id: blockId,
      blockName: blockId ? undefined : blockName, // Store block name if block needs to be created
      status,
      unit_location: String(row['Unit Location'] || '').trim() || null,
      unit_description: String(row['Unit Description'] || '').trim() || null,
      plot_size: finalPlotSize || null,
      width: row['Width'] ? parseFloat(String(row['Width'])) : null,
      length: row['Length'] ? parseFloat(String(row['Length'])) : null,
      dimension_unit: (row['Dimension Unit'] || row['Dimension Unit (FT Only)'])
        ? String(row['Dimension Unit'] || row['Dimension Unit (FT Only)']).trim().toLowerCase()
        : null,
      price,
      sold_to: (status === 'sold' || status === 'registry') ? String(row['Sold To'] || '').trim() || null : null,
      sold_by: (status === 'sold' || status === 'registry') ? String(row['Sold By'] || '').trim() || null : null,
      hold_by: (status === 'hold' || status === 'strong_hold') ? String(row['Hold By'] || '').trim() || null : null,
      hold_valid_till: (status === 'hold' || status === 'strong_hold') ? String(row['Hold Till'] || '').trim() || null : null,
      grid_row: row['Grid Row'] && row['Grid Row'] !== '—' ? parseInt(String(row['Grid Row']), 10) : null,
      grid_col: row['Grid Column'] && row['Grid Column'] !== '—' ? parseInt(String(row['Grid Column']), 10) : null
    })
  }

  // Prepare blocks to create (if project has no blocks) - declare before usage
  const blocksToCreate: Array<{ name: string; unitCount: number }> = []

  // Validate capacity constraints
  // Count units per existing block
  const blockUnitCounts = new Map<string, number>()
  validRows.forEach(row => {
    if (row.block_id) {
      const blockId = row.block_id
      blockUnitCounts.set(blockId, (blockUnitCounts.get(blockId) || 0) + 1)
    }
  })

  // Check existing block capacities
  existingBlocks.forEach(block => {
    const unitCount = blockUnitCounts.get(block.id) || 0
    if (unitCount > block.number_of_plots) {
      errors.push(`Block "${block.name}" has capacity of ${block.number_of_plots} units, but import file contains ${unitCount} units for this block.`)
    }
  })

  // Validate blocks to be created have correct unit counts
  if (blocksToCreate.length > 0) {
    blocksToCreate.forEach(blockData => {
      // The unitCount in blocksToCreate should match the actual count from blocksFromImport
      const actualCount = blocksFromImport.get(blockData.name.toLowerCase()) || 0
      if (actualCount !== blockData.unitCount) {
        errors.push(`Block "${blockData.name}" unit count mismatch. Expected ${blockData.unitCount}, found ${actualCount}.`)
      }
    })
  }

  // Check project capacity
  const totalUnitsInImport = validRows.length
  if (totalUnitsInImport > project.number_of_plots) {
    errors.push(`Project has capacity of ${project.number_of_plots} units, but import file contains ${totalUnitsInImport} units.`)
  }
  if (existingBlocks.length === 0 && blocksFromImport.size > 0) {
    blocksFromImport.forEach((unitCount, blockNameLower) => {
      // Find original case block name
      const originalBlockName = Array.from(new Set(
        rawData.map(r => String(getRowValue(r, BLOCK_ALIASES) || '').trim()).filter(b => b.toLowerCase() === blockNameLower)
      ))[0]
      if (originalBlockName) {
        blocksToCreate.push({ name: originalBlockName, unitCount })
      }
    })

    // Validate total units in blocks don't exceed project capacity
    const totalUnitsInBlocks = blocksToCreate.reduce((sum, b) => sum + b.unitCount, 0)
    if (totalUnitsInBlocks > project.number_of_plots) {
      errors.push(`Total units in blocks (${totalUnitsInBlocks}) exceeds project capacity (${project.number_of_plots} units).`)
    }
  } else if (existingBlocks.length > 0 && blocksFromImport.size > 0) {
    // Project has blocks but import file contains new block names
    errors.push(`Project already has blocks, but import file contains new block names. Please use existing block names: ${existingBlocks.map(b => b.name).join(', ')}`)
  }

  return {
    isValid: errors.length === 0,
    errors,
    validRows,
    invalidRows,
    blocksToCreate,
    blockNameToIdMap
  }
}

/**
 * Find next available grid position
 * Queries database for latest plots to avoid race conditions during parallel imports
 */
export const findNextAvailableGridPosition = async (
  projectId: string,
  blockId: string | undefined
): Promise<{ row: number; col: number }> => {
  return await ProjectService.findNextAvailableGridPosition(projectId, blockId)
}

/**
 * Execute import
 */
export const executeImport = async (
  validationResult: ValidationResult,
  project: ProjectWithPlots,
  userProfile: CrmUserProfile,
  fetchProject: () => Promise<void>
): Promise<ImportResult> => {
  // Count existing plots before import
  const existingPlotsBeforeImport = project.plots?.length || 0

  Swal.fire({
    title: 'Importing Units...',
    text: 'Please wait while we import your units.',
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => {
      Swal.showLoading()
    }
  })

  // Starting import logic
  // Track created blocks for cleanup if import fails
  const createdBlockIds = new Set<string>()
  const blockUnitSuccessCounts = new Map<string, number>()

  try {
    // Step 1: Create blocks if needed
    const finalBlockNameToIdMap: Record<string, string> = { ...validationResult.blockNameToIdMap }
    if (validationResult.blocksToCreate.length > 0) {
      // We need to update the project object locally so findNextAvailableGridPosition can see the new blocks
      // Create a shallow copy of blocks array to modify
      if (!project.blocks) {
        project.blocks = []
      }

      for (const blockData of validationResult.blocksToCreate) {
        // Calculate grid dimensions (using same logic as ProjectService)
        const numPlots = blockData.unitCount
        // Reuse calculation logic to match service
        const rows = Math.ceil(Math.sqrt(numPlots))
        const cols = Math.ceil(numPlots / rows)

        try {
          const block = await ProjectService.createBlock(
            project.id,
            {
              name: blockData.name,
              number_of_plots: blockData.unitCount,
              grid_rows: rows,
              grid_cols: cols,
              // Add default series start if needed, or leave optional
            },
            userProfile
          )
          finalBlockNameToIdMap[blockData.name] = block.id
          createdBlockIds.add(block.id)

          // CRITICAL: Update local project blocks so subsequent logic can find this block's dimensions
          project.blocks.push(block)
        } catch (createBlockError) {
          console.error(`Failed to create block ${blockData.name}:`, createBlockError)
          // We continue? If block creation fails, units for this block will fail too.
          // We should probably just log and let unit creation fail gracefully.
        }
      }
    }

    // Step 2: Import units sequentially to avoid race conditions when auto-assigning grid positions
    let successCount = 0
    let errorCount = 0
    const errors: string[] = []

    // Process imports sequentially to prevent race conditions in position assignment
    for (const row of validationResult.validRows) {
      let currentBlockId: string | undefined = undefined
      try {
        // Resolve block ID
        if (row.block_id) {
          currentBlockId = row.block_id
        } else if (row.blockName && finalBlockNameToIdMap[row.blockName]) {
          // Block name was provided and block was just created
          currentBlockId = finalBlockNameToIdMap[row.blockName]
        }

        // Auto-assign grid position if not provided
        let gridRow = row.grid_row
        let gridCol = row.grid_col

        // Only calculate grid position if we are creating a new plot (or updating grid)
        // However, since we don't know if it's new or existing yet without querying, 
        // and we want to avoid N+1 queries, we prepare for creation.
        // NOTE: If grid is full, this might throw, preventing update of existing units. 
        // But typically imports are for new units or fills.
        if (gridRow === null || gridCol === null) {
          try {
            const position = await findNextAvailableGridPosition(project.id, currentBlockId)
            gridRow = position.row
            gridCol = position.col
          } catch {
            // If grid is full, we can't create. But maybe we can update?
            // Proceed with null gridRow/Col - createPlot will fail if required, 
            // but we can try update in the catch block.
          }
        }

        // Attempt to create plot
        // If gridRow/Col is missing (because grid full), createPlot will likely fail, 
        // triggering the catch block where we can try update.
        if (gridRow !== null && gridCol !== null) {
          await ProjectService.createPlot(
            project.id,
            {
              plot_number: row.plot_number,
              grid_row: gridRow,
              grid_col: gridCol,
              status: row.status,
              unit_location: row.unit_location || '',
              unit_description: row.unit_description ?? undefined,
              block_id: currentBlockId,
              sold_to: row.sold_to ?? undefined,
              sold_by: row.sold_by ?? undefined,
              hold_by: row.hold_by ?? undefined,
              hold_valid_till: row.hold_valid_till ?? undefined,
              plot_size: row.plot_size ?? undefined,
              width: row.width ?? undefined,
              length: row.length ?? undefined,
              dimension_unit: row.dimension_unit ?? undefined,
              price: row.price
            },
            userProfile
          )
          successCount++
          // Track success for this block
          if (currentBlockId) {
            blockUnitSuccessCounts.set(currentBlockId, (blockUnitSuccessCounts.get(currentBlockId) || 0) + 1)
          }
        } else {
          // Force an error to trigger catch block for update attempt
          throw new Error('Grid full or invalid position')
        }

      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error'

        // Check if error is due to duplicate plot number
        if (errorMsg.includes('already exists') || errorMsg.includes('duplicate') || errorMsg.includes('Grid full')) {
          try {
            // Attempt to find existing plot to update
            const findIdResponse = await fetch(`${API_BASE_URL}/api/plots/find-id?projectId=${project.id}&plotNumber=${encodeURIComponent(row.plot_number.trim())}${currentBlockId ? `&blockId=${currentBlockId}` : ''}`, {
              headers: getAuthHeaders()
            });
            
            if (!findIdResponse.ok) {
              const errorResult = await findIdResponse.json();
              throw new Error(errorResult.error || 'Failed to find plot');
            }

            const existingPlots = await findIdResponse.json();
            const existingPlot = existingPlots[0];

            if (existingPlot) {
              await ProjectService.updatePlot(existingPlot.id, {
                status: row.status,
                unit_location: row.unit_location || undefined,
                unit_description: row.unit_description ?? undefined,
                sold_to: row.sold_to ?? undefined,
                sold_by: row.sold_by ?? undefined,
                hold_by: row.hold_by ?? undefined,
                hold_valid_till: row.hold_valid_till ?? undefined,
                plot_size: row.plot_size ?? undefined,
                width: row.width ?? undefined,
                length: row.length ?? undefined,
                dimension_unit: row.dimension_unit ?? undefined,
                price: row.price
              }, userProfile)

              successCount++
              if (currentBlockId) {
                blockUnitSuccessCounts.set(currentBlockId, (blockUnitSuccessCounts.get(currentBlockId) || 0) + 1)
              }
              continue // Recovered successfully
            }
          } catch {
            // Update failed too, or plot didn't exist (so it was a legitimate creation error)
            // console.error('Upsert failed logic:', upsertError)
          }
        }

        errorCount++
        errors.push(`Unit "${row.plot_number}": ${errorMsg}`)
      }
    }

    // Cleanup: Delete created blocks that have 0 successful units
    if (createdBlockIds.size > 0) {
      for (const blockId of createdBlockIds) {
        const successCountForBlock = blockUnitSuccessCounts.get(blockId) || 0
        if (successCountForBlock === 0) {
          try {
            await ProjectService.deleteBlock(blockId, userProfile)
          } catch (cleanupError) {
            console.error(`Failed to cleanup empty block ${blockId}:`, cleanupError)
            // Don't error the whole import for cleanup failure, just log
          }
        }
      }
    }

    await Swal.close()

    if (errorCount > 0) {
      await Swal.fire({
        title: 'Import Completed with Errors',
        html: `
            <div style="text-align: left;">
              <p><strong>Import Summary:</strong></p>
              <ul style="margin-left: 20px;">
                <li>Successfully imported: ${successCount} units</li>
                <li>Failed: ${errorCount} units</li>
              </ul>
              ${createdBlockIds.size > 0 ? `<p><small>Note: Empty blocks created during this failed import have been automatically removed.</small></p>` : ''}
              ${errors.length > 0 ? `<p style="margin-top: 10px;"><strong>Errors:</strong></p><pre style="white-space: pre-wrap; font-size: 11px; max-height: 200px; overflow-y: auto; background: #f5f5f5; padding: 10px;">${errors.slice(0, 10).join('\n')}${errors.length > 10 ? `\n... and ${errors.length - 10} more errors` : ''}</pre>` : ''}
            </div>
          `,
        icon: errorCount === validationResult.validRows.length ? 'error' : 'warning',
        confirmButtonText: 'OK',
        width: '600px'
      })
    } else {
      // Success alert removed to allow parent to handle success flow (e.g. check for remaining units first)
    }

    // Refresh project data
    await fetchProject()

    // Return import result for remaining units check
    return {
      success: errorCount === 0,
      successCount,
      errorCount,
      existingPlotsBeforeImport,
      projectTotalUnits: project.number_of_plots
    }
  } catch (error) {
    await Swal.close()
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'

    // Attempt cleanup even on catastrophic failure if blocks were created
    // Note: This block might not be reachable if caught inside, but good for safety

    await Swal.fire({
      title: 'Import Failed',
      text: `Failed to import units: ${errorMessage}`,
      icon: 'error',
      confirmButtonText: 'OK'
    })

    // Return failed result
    return {
      success: false,
      successCount: 0,
      errorCount: 0,
      existingPlotsBeforeImport: project.plots?.length || 0,
      projectTotalUnits: project.number_of_plots
    }
  }
}

/**
 * Download sample import template file
 */
export const downloadSampleTemplate = (): void => {
  // Sample data rows with examples
  const sampleData = [
    {
      'Unit Number': 'A-101',
      'Block': 'Tower A',
      'Status': 'Available',
      'Unit Location': 'Ground Floor',
      'Unit Description': 'Corner unit with garden view',
      'Plot Size (sqft only)': '1200 sqft',
      'Width': '30',
      'Length': '40',
      'Dimension Unit (FT Only)': 'FT',
      'Price (Numeric)': '5000000',
      'Sold To': '',
      'Sold By': '',
      'Hold By': '',
      'Hold Till': '',
      'Hold Date': ''
    },
    {
      'Unit Number': 'A-102',
      'Block': 'Tower A',
      'Status': 'Hold',
      'Unit Location': 'First Floor',
      'Unit Description': 'Premium unit with balcony',
      'Plot Size (sqft only)': '1500 sqft',
      'Width': '30',
      'Length': '50',
      'Dimension Unit (FT Only)': 'FT',
      'Price (Numeric)': '6500000',
      'Sold To': '',
      'Sold By': '',
      'Hold By': 'John Doe',
      'Hold Till': '2024-12-31',
      'Hold Date': ''
    },
    {
      'Unit Number': 'B-201',
      'Block': 'Tower B',
      'Status': 'Sold',
      'Unit Location': 'Second Floor',
      'Unit Description': 'Spacious unit',
      'Plot Size (sqft only)': '1800 sqft',
      'Width': '40',
      'Length': '45',
      'Dimension Unit (FT Only)': 'FT',
      'Price (Numeric)': '8000000',
      'Sold To': 'Jane Smith',
      'Sold By': 'Agent Name',
      'Hold By': '',
      'Hold Till': '',
      'Hold Date': ''
    }
  ]

  // Create workbook and worksheet
  const workbook = XLSX.utils.book_new()
  const worksheet = XLSX.utils.json_to_sheet(sampleData)

  // Set column widths for better readability
  const columnWidths = [
    { wch: 15 }, // Unit Number
    { wch: 20 }, // Block
    { wch: 15 }, // Status
    { wch: 25 }, // Unit Location
    { wch: 30 }, // Unit Description
    { wch: 20 }, // Plot Size (sqft only)
    { wch: 12 }, // Width
    { wch: 12 }, // Length
    { wch: 20 }, // Dimension Unit (FT Only)
    { wch: 15 }, // Price (Numeric)
    { wch: 25 }, // Sold To
    { wch: 20 }, // Sold By
    { wch: 20 }, // Hold By
    { wch: 20 }, // Hold Till
    { wch: 20 }  // Hold Date
  ]
  worksheet['!cols'] = columnWidths

  // Add worksheet to workbook
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Sample Template')

  // Generate Excel file and trigger download
  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })

  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'units_import_template.xlsx'
  link.click()
  window.URL.revokeObjectURL(url)
}

/**
 * List of exportable fields for inventory
 */
export const EXPORTABLE_FIELDS = [
  { key: 'id', label: 'Unit ID' },
  { key: 'project_id', label: 'Project ID' },
  { key: 'plot_number', label: 'Unit Number' },
  { key: 'block_id', label: 'Block Name' },
  { key: 'status', label: 'Status' },
  { key: 'unit_location', label: 'Unit Location' },
  { key: 'unit_description', label: 'Unit Description' },
  { key: 'grid_row', label: 'Grid Row' },
  { key: 'grid_col', label: 'Grid Column' },
  { key: 'plot_size', label: 'Plot Size' },
  { key: 'width', label: 'Width' },
  { key: 'length', label: 'Length' },
  { key: 'dimension_unit', label: 'Dimension Unit' },
  { key: 'price', label: 'Price' },
  { key: 'sold_to', label: 'Sold To' },
  { key: 'sold_by', label: 'Sold By' },
  { key: 'sold_date', label: 'Booking Date' },
  { key: 'registry_name', label: 'Registry Name' },
  { key: 'registry_date', label: 'Registry Date' },
  { key: 'expected_registry_date', label: 'Expected Registry Date' },
  { key: 'hold_by', label: 'Hold By' },
  { key: 'hold_till', label: 'Hold Till' },
  { key: 'hold_date', label: 'Hold Date' },
  { key: 'created_at', label: 'Created At' },
  { key: 'updated_at', label: 'Updated At' }
] as const

/**
 * Export filtered inventory data to Excel format
 */
export const exportFilteredResults = async (
  filteredPlots: Plot[],
  project: ProjectWithPlots,
  blockNameMap: Record<string, string>,
  quotationHoldInfoMap: Record<string, QuotationHoldInfo>,
  selectedFields?: string[]
): Promise<void> => {
  try {
    if (filteredPlots.length === 0) {
      await Swal.fire({
        title: 'No Results',
        text: 'There are no units matching the current filters to export.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    if (!project) {
      await Swal.fire({
        title: 'Error',
        text: 'Project information is not available.',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    
    // Show loading indicator (don't await, so it doesn't block)
    Swal.fire({
      title: 'Preparing Export...',
      text: 'Please wait while we prepare your data.',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading()
      }
    })

    // Format plots data for Excel export with human-readable labels
    const hasProjectBlocks = project.blocks && project.blocks.length > 0;
    
    const excelData = filteredPlots.map((plot) => {
      const defaultBlockName = hasProjectBlocks ? 'Other' : '—';
      const blockName = plot.block_id ? (blockNameMap[plot.block_id] || defaultBlockName) : defaultBlockName;
      const statusLabel = STATUS_LABELS[plot.status] || plot.status

      // Format price with currency symbol
      const priceFormatted = plot.price
        ? `₹${Number(plot.price).toLocaleString('en-IN')}`
        : '—'

      // Get hold information from quotation hold map
      const holdInfo = quotationHoldInfoMap[plot.id]
      const holdDate = holdInfo?.holdDate

      /**
       * Parse hold_by which can be:
       * - null/undefined → "—"
       * - A plain string like "vishal" → return as-is
       * - An array of strings ["vishal", "rahul"] → join with comma
       * - A JSON string of HoldEntry objects like [{"name":"vishal","till":null,"lead_id":"..."}] → extract names
       */
      const parseHoldByData = (holdBy: string | string[] | null | undefined): { names: string; till: string | null } => {
        if (!holdBy) return { names: '—', till: null }

        // Already an array of strings
        if (Array.isArray(holdBy)) {
          return { names: holdBy.join(', '), till: null }
        }

        const holdByStr = String(holdBy).trim()

        // Try parsing as JSON (could be HoldEntry[] serialized as string)
        if (holdByStr.startsWith('[') || holdByStr.startsWith('{')) {
          try {
            const parsed: unknown = JSON.parse(holdByStr)
            if (Array.isArray(parsed)) {
              const names: string[] = []
              let latestTill: string | null = null

              for (const entry of parsed) {
                if (typeof entry === 'string') {
                  names.push(entry)
                } else if (typeof entry === 'object' && entry !== null && 'name' in entry) {
                  const holdEntry = entry as { name: string; till?: string | null }
                  if (holdEntry.name) names.push(holdEntry.name)
                  if (holdEntry.till) latestTill = holdEntry.till
                }
              }

              return {
                names: names.length > 0 ? names.join(', ') : '—',
                till: latestTill
              }
            }
          } catch {
            // Not valid JSON, treat as plain string
          }
        }

        return { names: holdByStr || '—', till: null }
      }

      const holdByData = parseHoldByData(plot.hold_by)
      // Use hold_valid_till first, then quotation hold info, then extracted till from HoldEntry
      const holdTill = plot.hold_valid_till || holdInfo?.holdTill || holdByData.till
      
      // If no quotation hold date exists but plot is manually on hold, fallback to its last updated time
      const finalHoldDate = holdDate || ((plot.status === 'hold' || plot.status === 'strong_hold') ? plot.updated_at : null)

      const row: Record<string, string | number> = {}
      
      const fieldMappings: Record<string, { label: string, value: string | number }> = {
        'id': { label: 'Unit ID', value: plot.id || '—' },
        'project_id': { label: 'Project ID', value: plot.project_id || '—' },
        'plot_number': { label: 'Unit Number', value: plot.plot_number || '—' },
        'block_id': { label: 'Block Name', value: blockName },
        'status': { label: 'Status', value: statusLabel },
        'unit_location': { label: 'Unit Location', value: plot.unit_location || '—' },
        'unit_description': { label: 'Unit Description', value: plot.unit_description || '—' },
        'grid_row': { label: 'Grid Row', value: plot.grid_row ?? '—' },
        'grid_col': { label: 'Grid Column', value: plot.grid_col ?? '—' },
        'plot_size': { label: 'Plot Size', value: plot.plot_size || '—' },
        'width': { label: 'Width', value: plot.width ?? '—' },
        'length': { label: 'Length', value: plot.length ?? '—' },
        'dimension_unit': { label: 'Dimension Unit', value: plot.dimension_unit ? plot.dimension_unit.toUpperCase() : '—' },
        'price': { label: 'Price', value: priceFormatted },
        'sold_to': { label: 'Sold To', value: plot.sold_to || '—' },
        'sold_by': { label: 'Sold By', value: plot.sold_by || '—' },
        'sold_date': { label: 'Booking Date', value: plot.sold_date ? formatDatePreserveInput(plot.sold_date) : '—' },
        'registry_name': { label: 'Registry Name', value: plot.registry_name || '—' },
        'registry_date': { label: 'Registry Date', value: plot.registry_date ? formatDatePreserveInput(plot.registry_date) : '—' },
        'expected_registry_date': { label: 'Expected Registry Date', value: plot.expected_registry_date ? formatDatePreserveInput(plot.expected_registry_date) : '—' },
        'hold_by': { label: 'Hold By', value: holdByData.names },
        'hold_till': { label: 'Hold Till', value: holdTill ? formatDatePreserveInput(holdTill) : '—' },
        'hold_date': { label: 'Hold Date', value: finalHoldDate ? formatDatePreserveInput(finalHoldDate) : '—' },
        'created_at': { label: 'Created At', value: plot.created_at ? formatDatePreserveInput(plot.created_at) : '—' },
        'updated_at': { label: 'Updated At', value: plot.updated_at ? formatDatePreserveInput(plot.updated_at) : '—' }
      }

      // If selectedFields is provided, only include those fields
      if (selectedFields && selectedFields.length > 0) {
        selectedFields.forEach(fieldKey => {
          const mapping = fieldMappings[fieldKey]
          if (mapping) {
            row[mapping.label] = mapping.value
          }
        })
      } else {
        // Default to all fields if none specified (backward compatibility)
        Object.values(fieldMappings).forEach(mapping => {
          row[mapping.label] = mapping.value
        })
      }

      return row
    })

    // Create workbook and worksheet
    const workbook = XLSX.utils.book_new()
    
    // Create data with headers for the worksheet
    const finalData = [
      [`Project: ${project.name}`],
      [], // Empty row for spacing
      Object.keys(excelData[0] || {}), // Table Headers
      ...excelData.map(row => Object.values(row)) // Data rows
    ]
    const finalWorksheet = XLSX.utils.aoa_to_sheet(finalData)

    // Set column widths based on selected fields
    const columnWidths: { wch: number }[] = []
    
    const allColumnWidths: Record<string, number> = {
      'Unit ID': 36,
      'Project ID': 36,
      'Unit Number': 15,
      'Block Name': 20,
      'Status': 15,
      'Unit Location': 25,
      'Unit Description': 30,
      'Grid Row': 12,
      'Grid Column': 12,
      'Plot Size': 15,
      'Width': 12,
      'Length': 12,
      'Dimension Unit': 15,
      'Price': 18,
      'Sold To': 25,
      'Sold By': 20,
      'Booking Date': 20,
      'Registry Name': 25,
      'Registry Date': 20,
      'Expected Registry Date': 20,
      'Hold By': 20,
      'Hold Till': 20,
      'Hold Date': 20,
      'Created At': 20,
      'Updated At': 20
    }

    if (excelData.length > 0) {
      const headers = Object.keys(excelData[0])
      headers.forEach(header => {
        columnWidths.push({ wch: allColumnWidths[header] || 15 })
      })
    }

    finalWorksheet['!cols'] = columnWidths

    // Add worksheet to workbook with project name (Excel sheet names max 31 chars)
    const sheetName = `${project.name} - Inventory`.substring(0, 31)
    XLSX.utils.book_append_sheet(workbook, finalWorksheet, sheetName)

    // Generate Excel file and trigger download
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
    const blob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })

    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const projectName = project.name.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'project'
    const dateStr = new Date().toISOString().split('T')[0]
    link.download = `${projectName}_inventory_${dateStr}.xlsx`
    link.click()
    window.URL.revokeObjectURL(url)

    // Close loading modal and show success message
    // Use setTimeout to ensure modal is fully closed and removed from DOM before showing success
    await Swal.close()
    // Small delay to ensure loading state is fully cleared from DOM
    await new Promise(resolve => setTimeout(resolve, 200))
    await Swal.fire({
      icon: 'success',
      title: 'Export Complete!',
      text: `Successfully exported ${filteredPlots.length} unit(s) to Excel.`,
      confirmButtonText: 'OK'
    })
  } catch (error) {
    console.error('Export failed:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    await Swal.close()
    // Small delay to ensure loading state is cleared
    await new Promise(resolve => setTimeout(resolve, 100))
    await Swal.fire({
      title: 'Export Failed',
      text: `Failed to export filtered results: ${errorMessage}. Please try again.`,
      icon: 'error',
      confirmButtonText: 'OK'
    })
  }
}

/**
 * Generate and download Excel file with invalid rows and error reasons
 */
export const downloadErrorRowsExcel = (invalidRows: Array<Record<string, unknown>>) => {
  if (invalidRows.length === 0) return

  // Create workbook and worksheet
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(invalidRows)

  // Add worksheet to workbook
  XLSX.utils.book_append_sheet(wb, ws, 'Invalid Rows')

  // Write file and trigger download
  XLSX.writeFile(wb, 'Inventory_Import_Errors.xlsx')
}
