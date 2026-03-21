import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../../../api'
import * as XLSX from 'xlsx'
import Swal from 'sweetalert2'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import LeadsPreviewTable from '../../components/LeadsPreviewTable'
import { sendBulkImportNotification } from '../../utils/notifications'
import { useProfile } from '../../hooks/useProfile'
import { createAutoTimelineEvent } from '../../utils/timelineUtils'
import { RuleManagementService } from '../../services/ruleManagementService'
import type { AssignmentRule } from '../../types/assignment'
import {
  loadSampleFileFormats,
  deleteSampleFileFormat,
  type SampleFileData
} from '../../utils/sampleFileFormats'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { countCharacters } from '../lead_profile/leadProfileFormatting'

const VALID_AGENT_STATUSES = new Set(['active', 'available', 'pending'])

// Duplicate lead types
type DuplicateLeadInfo = {
  id: string
  full_name: string | null
  phone: string | null
  email: string | null
  assigned_user: {
    name: string
    email: string | null
  } | null
} | null

// Duplicate detection utility functions
function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  const normalized = phone.replace(/[^\d+]/g, '').trim()
  if (normalized.startsWith('+')) {
    return normalized
  }
  return normalized.replace(/\+/g, '') || null
}

async function checkDuplicateLeadsBulk(
  leads: LeadsInsert[],
  organizationId: string
): Promise<Map<string, DuplicateLeadInfo>> {
  if (!organizationId || leads.length === 0) {
    return new Map()
  }

  const phoneMap = new Map<string, DuplicateLeadInfo>()

  // Extract all non-empty phones
  const phones = leads
    .map(l => l.phone)
    .filter(p => p) as string[]

  if (phones.length === 0) {
    return phoneMap
  }

  // Process in chunks of 50 to avoid URL length limits
  const CHUNK_SIZE = 50
  for (let i = 0; i < phones.length; i += CHUNK_SIZE) {
    const chunk = phones.slice(i, i + CHUNK_SIZE)

    // Check strict matches
    const { data: strictMatches, error } = await supabase
      .from('leads')
      .select(`
        id,
        full_name,
        phone,
        email,
        assigned_user:users!leads_assigned_to_fkey(name, email)
      `)
      .eq('organization_id', organizationId)
      .in('phone', chunk)

    if (error) {
      console.error('Error checking duplicates:', error)
      continue
    }

    if (strictMatches && strictMatches.length > 0) {
      strictMatches.forEach(lead => {
        if (lead.phone) {
          let assignedUser = null
          if (lead.assigned_user) {
            const user = Array.isArray(lead.assigned_user) ? lead.assigned_user[0] : lead.assigned_user
            if (user) {
              assignedUser = {
                name: user.name,
                email: user.email
              }
            }
          }

          phoneMap.set(lead.phone, {
            id: lead.id,
            full_name: lead.full_name,
            phone: lead.phone,
            email: lead.email,
            assigned_user: assignedUser
          })
        }
      })
    }
  }

  return phoneMap
}

type LeadsInsert = Database['public']['Tables']['leads']['Insert']

type ExcelRow = Record<string, unknown>

function parseBoolean(value: unknown): boolean | null {
  if (value === null || value === undefined) return null
  const s = String(value).trim().toLowerCase()
  if (s === 'true' || s === '1' || s === 'yes') return true
  if (s === 'false' || s === '0' || s === 'no') return false
  return null
}

function parseIsDeal(value: unknown): boolean | null {
  if (value === null || value === undefined) return null
  const s = String(value).trim().toLowerCase()
  // Only accept strict true/false values
  if (s === 'true') return true
  if (s === 'false') return false
  return null
}

function parseDateTime(value: unknown): string | null {
  if (!value) return null

  const s = String(value).trim()

  // Handle various date formats and clean up malformed strings
  let cleanedDate = s

  // Remove any extra characters and fix common Excel date issues
  cleanedDate = cleanedDate.replace(new RegExp('[^\\d/\\-\\s:T]', 'g'), '') // Keep only digits, slashes, dashes, spaces, colons, T

  // Handle specific malformed patterns like "10-12-12/10/2016 23:33:23T2016:23:33"
  // Extract just the first valid date-time part
  const firstDateTimeMatch = cleanedDate.match(/(\d{2}[-/]\d{2}[-/]\d{4}\s+\d{2}:\d{2}:\d{2})/)
  if (firstDateTimeMatch) {
    cleanedDate = firstDateTimeMatch[1]
  }

  // Try multiple date format patterns
  const patterns = [
    // dd/mm/yyyy HH:MM:SS
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // dd-mm-yyyy HH:MM:SS  
    /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // mm/dd/yyyy HH:MM:SS
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // yyyy-mm-dd HH:MM:SS
    /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // Handle malformed dates like "10-12-12/10/2016 23:33:23"
    /^(\d{2})-(\d{2})-(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/
  ]

  for (const pattern of patterns) {
    const match = cleanedDate.match(pattern)
    if (match) {
      let dd, mm, yyyy, HH, MM, SS

      if (pattern.source.includes('\\d{4}-\\d{2}-\\d{2}')) {
        // yyyy-mm-dd format
        [, yyyy, mm, dd, HH, MM, SS] = match
      } else if (pattern.source.includes('\\d{2}-\\d{2}-\\d{2}\\/\\d{2}\\/\\d{4}')) {
        // Handle malformed format: dd-mm-dd/mm/yyyy
        [, dd, mm, , , yyyy, HH, MM, SS] = match
      } else {
        // dd/mm/yyyy or dd-mm-yyyy format
        [, dd, mm, yyyy, HH, MM, SS] = match
      }

      // Validate the date components
      const day = parseInt(dd, 10)
      const month = parseInt(mm, 10)
      const year = parseInt(yyyy, 10)

      if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
        return `${year}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T${HH}:${MM}:${SS}`
      }
    }
  }

  // If no pattern matches, try to parse as a JavaScript Date
  try {
    const date = new Date(s)
    if (!isNaN(date.getTime())) {
      return date.toISOString().replace('Z', '')
    }
  } catch (_e) {
    // Ignore parsing errors
  }

  return null
}

// Helper function to get value from row with multiple possible column name variations
function getRowValue(row: ExcelRow, possibleKeys: string[]): string | null {
  for (const key of possibleKeys) {
    const value = row[key]
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value).trim()
    }
  }
  return null
}

/**
 * Validates a lead according to the same rules as the create lead form
 * @param lead - The lead data to validate
 * @param rawRow - Optional raw Excel row data for additional validation
 * @returns Validation errors object, empty if valid
 */
function validateLead(lead: LeadsInsert, rawRow?: ExcelRow): ValidationErrors {
  const errors: ValidationErrors = {}

  // First name is required
  if (!lead.first_name || !lead.first_name.trim()) {
    errors.firstName = 'First name is required'
  }

  // Lead source is required (should be set during mapping, but validate anyway)
  if (!lead.lead_source || !lead.lead_source.trim()) {
    errors.leadSource = 'Lead Source is required'
  }

  // Email format validation (if provided)
  if (lead.email && lead.email.trim()) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(lead.email.trim())) {
      errors.email = 'Please enter a valid email address'
    }
  }

  // Phone number is required
  const phoneValue = lead.phone ? lead.phone.trim() : ''
  if (!phoneValue) {
    errors.phone = 'Phone number is required'
  } else {
    // Mobile validation (phone field):
    // - If starting with +91: must have exactly 10 digits after the country code (total 12 digits)
    // - Otherwise: must be exactly 10 digits
    const phoneDigits = phoneValue.replace(/\D/g, '') // Remove non-digits

    if (phoneValue.startsWith('+91')) {
      const digitsAfterPrefix = phoneDigits.length - 2 // subtract country code 91
      if (digitsAfterPrefix !== 10) {
        errors.phone = 'Mobile number must be exactly 10 digits after +91 (e.g., +919876543210)'
      }
    } else if (phoneDigits.length !== 10) {
      errors.phone = 'Mobile number must be exactly 10 digits'
    }
  }

  // Alternate Number validation (mobile field): optional, but if provided, must be valid
  const mobileValue = lead.mobile ? lead.mobile.trim() : ''
  const mobileDigits = mobileValue.replace(/\D/g, '') // Remove non-digits
  // Check if mobile has actual digits beyond the country code (more than 2 digits means user entered a number)
  if (mobileValue && mobileDigits.length > 2) {
    // If mobile starts with +91, ensure it has exactly 12 digits total (91 country code + 10 digits)
    if (mobileValue.startsWith('+91')) {
      const digitsAfterPrefix = mobileDigits.length - 2 // Subtract 91 from total
      if (digitsAfterPrefix !== 10) {
        errors.mobile = 'Alternate number must be exactly 10 digits after +91'
      }
    } else if (mobileDigits.length !== 10) {
      errors.mobile = 'Alternate number must be exactly 10 digits'
    }
  }

  // Street validation: if provided, must include alphabetic characters
  const streetValue = lead.street ? lead.street.trim() : ''
  if (streetValue && !/[A-Za-z]/.test(streetValue)) {
    errors.street = 'Street must include alphabetic characters'
  }

  // City validation: if provided, must contain only alphabets and spaces
  const cityValue = lead.city ? lead.city.trim() : ''
  if (cityValue && !/^[A-Za-z\s]+$/.test(cityValue)) {
    errors.city = 'City can contain only alphabets and spaces'
  }

  // State validation: if provided, must contain only alphabets and spaces
  const stateValue = lead.state ? lead.state.trim() : ''
  if (stateValue && !/^[A-Za-z\s]+$/.test(stateValue)) {
    errors.state = 'State can contain only alphabets and spaces'
  }

  // Country validation: if provided, must contain only alphabets and spaces
  const countryValue = lead.country ? lead.country.trim() : ''
  if (countryValue && !/^[A-Za-z\s]+$/.test(countryValue)) {
    errors.country = 'Country can contain only alphabets and spaces'
  }

  // Postal code validation: if provided, must be exactly 6 digits
  const postalValue = lead.postal_code ? lead.postal_code.trim() : ''
  if (postalValue) {
    if (postalValue.length !== 6) {
      errors.postalCode = 'Postal code must be exactly 6 digits'
    } else if (!/^\d+$/.test(postalValue)) {
      errors.postalCode = 'Postal code must contain only digits'
    }
  }

  // Is Deal validation: must be true or false if provided
  if (rawRow) {
    const isDealValue = getRowValue(rawRow, ['Is Deal', 'IS DEAL', 'is deal', 'IsDeal', 'isDeal', 'IS_DEAL'])
    if (isDealValue) {
      const parsed = parseIsDeal(isDealValue)
      if (parsed === null) {
        errors.isDeal = 'Is Deal must be either true or false'
      } else if (parsed !== true && parsed !== false) {
        errors.isDeal = 'Is Deal must be either true or false'
      }
    }
  } else if (lead.is_deal !== null && lead.is_deal !== undefined) {
    if (lead.is_deal !== true && lead.is_deal !== false) {
      errors.isDeal = 'Is Deal must be either true or false'
    }
  }

  // Title validation: if provided, must be 30 characters or fewer
  const titleValue = lead.title ? lead.title.trim() : ''
  if (titleValue && titleValue.length > 30) {
    errors.title = 'Title must be 30 characters or fewer'
  }

  // Description validation: if provided, must be 200 characters or fewer
  const descriptionValue = lead.description ? lead.description.trim() : ''
  if (descriptionValue && countCharacters(descriptionValue) > 200) {
    errors.description = `Description must contain at most 200 characters. Current character count: ${countCharacters(descriptionValue)}`
  }

  return errors
}

function mapExcelRowToDb(row: ExcelRow, organizationId?: string): LeadsInsert {
  // Get first name - try multiple variations
  const firstName = getRowValue(row, ['First Name', 'FIRST NAME', 'First Name', 'first name', 'FirstName', 'FIRSTNAME', 'Name', 'NAME', 'name']) || null

  // Get last name - try multiple variations
  const lastName = getRowValue(row, ['Last Name', 'LAST NAME', 'last name', 'LastName', 'LASTNAME']) || null

  // Get full name - try multiple variations
  const fullName = getRowValue(row, ['Full Name', 'FULL NAME', 'full name', 'FullName', 'FULLNAME', 'Name', 'NAME', 'name']) || null

  // Get phone - try multiple variations (Phone, Mobile, etc.)
  const phone = getRowValue(row, [
    'Phone', 'PHONE', 'phone', 'Mobile', 'MOBILE', 'mobile',
    'Phone Number', 'PHONE NUMBER', 'phone number', 'PhoneNumber',
    'Mobile Number', 'MOBILE NUMBER', 'mobile number', 'MobileNumber',
    'Contact', 'CONTACT', 'contact', 'Contact Number', 'CONTACT NUMBER'
  ]) || null

  // Get email - try multiple variations
  const email = getRowValue(row, [
    'EMail', 'Email', 'EMAIL', 'email', 'E-Mail', 'E-MAIL', 'e-mail',
    'Email Address', 'EMAIL ADDRESS', 'email address'
  ]) || null

  // Build full_name if not provided but first/last name are available
  const finalFullName = fullName || (firstName && lastName ? `${firstName} ${lastName}`.trim() : firstName || lastName) || null

  // Generate unique ID if not provided - use index to ensure uniqueness
  const rowIndex = (row as { __index?: number }).__index ?? Math.random()
  const generateId = () => {
    const timestamp = Date.now()
    const random = Math.random().toString(36).substring(2, 15)
    return `lead_${timestamp}_${random}_${rowIndex}`
  }

  const providedId = String(row['Id'] ?? row['ID'] ?? row['id'] ?? '').trim()

  return {
    id: providedId || generateId(),
    title: getRowValue(row, ['Title', 'TITLE', 'title']) || null,
    first_name: firstName,
    last_name: lastName,
    full_name: finalFullName,
    company: getRowValue(row, ['Company', 'COMPANY', 'company', 'Organization', 'ORGANIZATION']) || null,
    street: getRowValue(row, ['Street', 'STREET', 'street', 'Address', 'ADDRESS', 'address']) || null,
    city: getRowValue(row, ['City', 'CITY', 'city']) || null,
    state: getRowValue(row, ['State', 'STATE', 'state', 'Province', 'PROVINCE']) || null,
    postal_code: getRowValue(row, ['Postal Code', 'POSTAL CODE', 'postal code', 'PostalCode', 'ZIP', 'zip', 'Zip Code', 'ZIP CODE']) || null,
    country: getRowValue(row, ['Country', 'COUNTRY', 'country']) || null,
    fax: getRowValue(row, ['Fax', 'FAX', 'fax']) || null,
    phone: phone,
    activity_time: getRowValue(row, ['Activity Time', 'ACTIVITY TIME', 'activity time', 'ActivityTime']) ? parseDateTime(getRowValue(row, ['Activity Time', 'ACTIVITY TIME', 'activity time', 'ActivityTime'])!) : null,
    currency: getRowValue(row, ['Currency', 'CURRENCY', 'currency']) || null,
    is_deal: (() => {
      const isDealValue = getRowValue(row, ['Is Deal', 'IS DEAL', 'is deal', 'IsDeal', 'isDeal', 'IS_DEAL'])
      if (!isDealValue) return null
      return parseIsDeal(isDealValue)
    })(),
    email: email,
    priority: getRowValue(row, ['Priority', 'PRIORITY', 'priority']) ? (getRowValue(row, ['Priority', 'PRIORITY', 'priority']) as Database['public']['Enums']['crm_lead_priority']) : null,
    private: getRowValue(row, ['Private', 'PRIVATE', 'private']) ? parseBoolean(getRowValue(row, ['Private', 'PRIVATE', 'private'])!) : null,
    web_page: getRowValue(row, ['Web Page', 'WEB PAGE', 'web page', 'WebPage', 'Website', 'WEBSITE', 'URL', 'url']) || null,
    email_opt_out: getRowValue(row, ['Email Opt Out', 'EMAIL OPT OUT', 'email opt out', 'EmailOptOut']) ? parseBoolean(getRowValue(row, ['Email Opt Out', 'EMAIL OPT OUT', 'email opt out', 'EmailOptOut'])!) : null,
    description: getRowValue(row, ['Description', 'DESCRIPTION', 'description']) || null,
    // Add required fields for the current database schema
    status: 'Not Contacted', // Default status
    organization_id: organizationId || null, // Link to organization
    lead_source: 'Excel Import', // Mark as imported from Excel
    created_at: new Date().toISOString(), // Explicit creation timestamp
  }
}

type RowDuplicateInfo = {
  rowIndex: number
  phoneDuplicate: DuplicateLeadInfo | null
  emailDuplicate: DuplicateLeadInfo | null
}

type ValidationErrors = {
  firstName?: string
  leadSource?: string
  email?: string
  phone?: string
  mobile?: string
  street?: string
  city?: string
  state?: string
  country?: string
  postalCode?: string
  isDeal?: string
  title?: string
  description?: string
}

type RowValidationInfo = {
  rowIndex: number
  errors: ValidationErrors
}

function addInFileMobileDuplicateErrors(
  leads: LeadsInsert[],
  validationMap: Map<number, RowValidationInfo>
): { updatedMap: Map<number, RowValidationInfo>; addedCount: number } {
  const phoneToIndices = new Map<string, number[]>()

  // Build map of normalized phones to row indices
  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i]
    const normalized = normalizePhone(lead.phone)
    if (!normalized) continue

    const indices = phoneToIndices.get(normalized) ?? []
    indices.push(i)
    phoneToIndices.set(normalized, indices)
  }

  let addedCount = 0
  const updatedMap = new Map(validationMap)

  // For any number appearing more than once, mark all its rows with a phone error
  phoneToIndices.forEach(indices => {
    if (indices.length <= 1) return

    indices.forEach(index => {
      const existing = updatedMap.get(index)
      const errors = existing?.errors ?? {}

      if (!errors.phone) {
        errors.phone = 'Duplicate mobile number in import file'
        addedCount += 1
      }

      updatedMap.set(index, {
        rowIndex: existing?.rowIndex ?? index,
        errors
      })
    })
  })

  return { updatedMap, addedCount }
}

export default function ImportLeads() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  // const [selectedCrm, setSelectedCrm] = useState('')
  const [previewData, setPreviewData] = useState<ExcelRow[] | null>(null)
  const [isImporting, setIsImporting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [duplicateErrors, setDuplicateErrors] = useState<Map<number, RowDuplicateInfo>>(new Map())
  const [validationErrors, setValidationErrors] = useState<Map<number, RowValidationInfo>>(new Map())
  const [assignmentRules, setAssignmentRules] = useState<AssignmentRule[]>([])
  const [selectedRuleId, setSelectedRuleId] = useState<string>('')
  const [, setLoadingRules] = useState(false)
  const [, setImportedLeadIds] = useState<string[]>([])
  const [customFormats, setCustomFormats] = useState<SampleFileData[]>([])

  const logLeadCreationEvents = async (leads: Array<Database['public']['Tables']['leads']['Row']>) => {
    if (!profile || leads.length === 0) {
      return
    }

    await Promise.allSettled(
      leads.map(async lead => {
        try {
          const leadName =
            lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'Unknown Lead'
          await createAutoTimelineEvent({
            leadId: lead.id,
            eventType: 'assignment',
            eventSubtype: 'lead_assigned',
            title: 'Lead Created',
            description: `New lead "${leadName}" was imported${lead.company ? ` from ${lead.company}` : ''
              }${lead.lead_source ? ` via ${lead.lead_source}` : ''}`,
            metadata: {
              created_by: profile.name,
              lead_source: lead.lead_source || 'Import',
              company: lead.company || null,
              email: lead.email || null,
              phone: lead.phone || null,
              imported: true
            }
          })
        } catch (timelineError) {
          console.error(`Error creating timeline event for imported lead ${lead.id}:`, timelineError)
        }
      })
    )
  }

  // Load assignment rules
  useEffect(() => {
    const loadRules = async () => {
      if (!profile) return

      const organizationId = profile.role === 'organization' ? profile.id : profile.organization_id
      if (!organizationId) return

      try {
        setLoadingRules(true)
        const rules = await RuleManagementService.getOrganizationRules(organizationId)
        // Filter to only show active rules
        const activeRules = rules.filter(rule => rule.is_active !== false)
        setAssignmentRules(activeRules)

        // Set default rule if available
        const defaultRule = activeRules.find(rule => rule.is_default)
        if (defaultRule) {
          setSelectedRuleId(defaultRule.id)
        }
      } catch (error) {
        console.error('Error loading assignment rules:', error)
      } finally {
        setLoadingRules(false)
      }
    }

    loadRules()
  }, [profile])

  const processExcelData = async (json: ExcelRow[]) => {
    setPreviewData(json)

    // Validate leads when file is parsed
    const organizationId = profile?.role === 'organization' ? profile.id : profile?.organization_id || undefined
    if (organizationId && json.length > 0) {
      const mapped: LeadsInsert[] = json.map((row, index) => {
        const rowWithIndex = { ...row, __index: index }
        return mapExcelRowToDb(rowWithIndex, organizationId)
      })

      // 1. Static Validation
      const validationMap = new Map<number, RowValidationInfo>()
      for (let i = 0; i < mapped.length; i++) {
        const errors = validateLead(mapped[i], json[i])
        if (Object.keys(errors).length > 0) {
          validationMap.set(i, {
            rowIndex: i,
            errors
          })
        }
      }

      // 2. In-File Duplicates
      const { updatedMap } = addInFileMobileDuplicateErrors(mapped, validationMap)
      setValidationErrors(updatedMap)

      // 3. Database Duplicates (Bulk Check)
      // Check for duplicates against DB immediately so they show up in preview
      const dbDuplicates = await checkDuplicateLeadsBulk(mapped, organizationId)
      const dbDuplicateMap = new Map<number, RowDuplicateInfo>()

      mapped.forEach((lead, index) => {
        if (lead.phone && dbDuplicates.has(lead.phone)) {
          const dupInfo = dbDuplicates.get(lead.phone)!
          dbDuplicateMap.set(index, {
            rowIndex: index,
            phoneDuplicate: dupInfo,
            emailDuplicate: null
          })
        }
      })
      setDuplicateErrors(dbDuplicateMap)
    }
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setMessage(null)
      setDuplicateErrors(new Map())
      setValidationErrors(new Map())

      try {
        const buffer = await file.arrayBuffer()
        const workbook = XLSX.read(buffer)
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const json = XLSX.utils.sheet_to_json<ExcelRow>(worksheet, { defval: '' })
        await processExcelData(json)
      } catch (error) {
        console.error('Error parsing file:', error)
        setMessage('Failed to parse file. Please ensure it is a valid Excel, CSV, or VCF file.')
        setPreviewData(null)
      }
    }
  }

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0] || event.dataTransfer.files[0]
    if (file) {
      setSelectedFile(file)
      setMessage(null)
      setDuplicateErrors(new Map())
      setValidationErrors(new Map())

      try {
        const buffer = await file.arrayBuffer()
        const workbook = XLSX.read(buffer)
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const json = XLSX.utils.sheet_to_json<ExcelRow>(worksheet, { defval: '' })
        await processExcelData(json)
      } catch (error) {
        console.error('Error parsing file:', error)
        setMessage('Failed to parse file. Please ensure it is a valid Excel, CSV, or VCF file.')
        setPreviewData(null)
      }
    }
  }

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
  }

  // const handleCrmChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
  //   setSelectedCrm(event.target.value)
  // }

  const assignLeadsToRule = async (leadIds: string[], ruleId: string) => {
    if (!profile || !ruleId || leadIds.length === 0) {
      return { assignedCount: 0, assignedLeadIds: new Set<string>() }
    }

    const organizationId = profile.role === 'organization' ? profile.id : profile.organization_id
    if (!organizationId) {
      console.error('❌ assignLeadsToRule: No organization ID found')
      return { assignedCount: 0, assignedLeadIds: new Set<string>() }
    }


    try {
      // 1. Fetch Rule & Logic
      const { data: ruleData, error: ruleError } = await supabase
        .from('assignment_rules')
        .select('rule_name, assignment_method, is_active')
        .eq('id', ruleId)
        .single()

      if (ruleError || !ruleData) {
        console.error('❌ Rule not found or error:', ruleError)
        return { assignedCount: 0, assignedLeadIds: new Set<string>() }
      }

      if (ruleData.is_active === false) {
        console.error('❌ Rule is inactive:', ruleId)
        return { assignedCount: 0, assignedLeadIds: new Set<string>() }
      }

      // 2. Fetch Agents (bulk)
      const { data: ruleAgents, error: agentsError } = await supabase
        .from('assignment_rule_agents')
        .select(`
          agent_id,
          assignment_order,
          users!assignment_rule_agents_agent_id_fkey(id, name, email, role, status, address, city, state)
        `)
        .eq('rule_id', ruleId)
        .eq('is_active', true)

      if (agentsError || !ruleAgents || ruleAgents.length === 0) {
        console.error('❌ Error fetching rule agents or no agents found:', agentsError || 'No agents')
        return { assignedCount: 0, assignedLeadIds: new Set<string>() }
      }

      const validAgents = ruleAgents.filter(item => {
        const user = Array.isArray(item.users) ? item.users[0] : item.users
        if (!user) return false
        const normalizedRole = (user.role || '').toLowerCase()
        const normalizedStatus = (user.status || 'active').toLowerCase()
        const isValidRole = normalizedRole === 'agent' || normalizedRole === 'independent_agent' || normalizedRole === 'channel_partner'
        return isValidRole && VALID_AGENT_STATUSES.has(normalizedStatus)
      }).map(item => ({
        agent_id: item.agent_id,
        assignment_order: item.assignment_order || 0,
        user: Array.isArray(item.users) ? item.users[0] : item.users
      }))

      if (validAgents.length === 0) {
        console.error('❌ No valid active agents found in rule')
        return { assignedCount: 0, assignedLeadIds: new Set<string>() }
      }

      validAgents.sort((a, b) => a.assignment_order - b.assignment_order)

      const normalizeLocation = (value?: string | null) =>
        (value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()

      const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const wordBoundaryMatch = (value: string, text: string) =>
        value && text ? new RegExp(`\\b${escapeRegExp(value)}\\b`, 'i').test(text) : false

      const buildLeadParts = (lead: Record<string, unknown>) => ({
        city: normalizeLocation(lead.city as string),
        state: normalizeLocation(lead.state as string),
        street: normalizeLocation(lead.street as string)
      })

      const buildAgentParts = (agent: { user: { address?: string | null; city?: string | null; state?: string | null } }) => ({
        city: normalizeLocation(agent.user.city || ''),
        state: normalizeLocation(agent.user.state || ''),
        address: normalizeLocation(agent.user.address || '')
      })

      const locationMatches = (
        leadParts: { city: string; state: string; street: string },
        agentParts: { city: string; state: string; address: string }
      ) => {
        if (leadParts.city && agentParts.city) {
          if (leadParts.city === agentParts.city) return true
          return wordBoundaryMatch(leadParts.city, agentParts.city) || wordBoundaryMatch(agentParts.city, leadParts.city)
        }
        if (leadParts.city && !agentParts.city && agentParts.address) {
          return wordBoundaryMatch(leadParts.city, agentParts.address)
        }
        if (!leadParts.city && leadParts.state && agentParts.state) {
          return leadParts.state === agentParts.state
        }
        if (!leadParts.city && !leadParts.state && leadParts.street && agentParts.address) {
          return wordBoundaryMatch(leadParts.street, agentParts.address)
        }
        return false
      }

      // 3. Pre-calculate assignments
      let maxOrder = 0
      validAgents.forEach(agent => {
        if (agent.assignment_order > maxOrder) maxOrder = agent.assignment_order
      })

      const { data: maxOrderData } = await supabase
        .from('assignment_rule_agents')
        .select('assignment_order')
        .eq('rule_id', ruleId)
        .order('assignment_order', { ascending: false })
        .limit(1)

      if (maxOrderData && maxOrderData.length > 0 && maxOrderData[0].assignment_order > maxOrder) {
        maxOrder = maxOrderData[0].assignment_order
      }

      const maxOrderAgentIndex = validAgents.findIndex(a => a.assignment_order === maxOrder)
      let nextAgentIndex = (maxOrderAgentIndex + 1) % validAgents.length
      const isLocationBased = ruleData.assignment_method === 'location_based'
      const locationRoundRobinMap = new Map<string, number>()

      const timelineEvents = []
      const notificationsMap = new Map<string, {
        agentId: string,
        agentName: string,
        count: number
      }>()

      const CHUNK_SIZE = 50
      let processedCount = 0
      const assignedLeadIds = new Set<string>()

      for (let i = 0; i < leadIds.length; i += CHUNK_SIZE) {
        const chunkIds = leadIds.slice(i, i + CHUNK_SIZE)

        const { data: leadsChunk } = await supabase
          .from('leads')
          .select('id, first_name, last_name, full_name, company, lead_source, phone, email, city, state, street')
          .in('id', chunkIds)

        if (!leadsChunk || leadsChunk.length === 0) continue

        const updatesForChunk = []

        for (const lead of leadsChunk) {
          let agent = validAgents[nextAgentIndex]
          if (isLocationBased) {
            const leadParts = buildLeadParts(lead as Record<string, unknown>)
            const locationKey = leadParts.city || leadParts.state || leadParts.street
            if (!locationKey) {
              continue
            }
            const matchingAgents = validAgents.filter(item => locationMatches(leadParts, buildAgentParts(item)))
            if (matchingAgents.length === 0) {
              continue
            }
            const sortedMatching = [...matchingAgents].sort((a, b) => {
              if (a.assignment_order !== b.assignment_order) return a.assignment_order - b.assignment_order
              return a.agent_id.localeCompare(b.agent_id)
            })
            const currentIndex = locationRoundRobinMap.get(locationKey) ?? 0
            agent = sortedMatching[currentIndex % sortedMatching.length]
            locationRoundRobinMap.set(locationKey, (currentIndex + 1) % sortedMatching.length)
          } else {
            nextAgentIndex = (nextAgentIndex + 1) % validAgents.length
          }

          if (!agent) continue

          updatesForChunk.push(
            supabase
              .from('leads')
              .update({ assigned_to: agent.agent_id })
              .eq('id', lead.id)
          )

          const leadName = lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'Unknown Lead'
          timelineEvents.push({
            lead_id: lead.id,
            organization_id: organizationId,
            event_type: 'assignment',
            event_subtype: 'lead_assigned',
            title: 'Lead Created & Assigned',
            description: `Lead "${leadName}" was imported and assigned to ${agent.user.name} via rule "${ruleData.rule_name}"`,
            metadata: {
              assigned_to: agent.agent_id,
              assigned_to_name: agent.user.name,
              assigned_by: profile.id,
              assigned_by_name: profile.name,
              assignment_rule_id: ruleId,
              assignment_rule_name: ruleData.rule_name,
              imported: true
            }
          })

          const notif = notificationsMap.get(agent.agent_id) || {
            agentId: agent.agent_id,
            agentName: agent.user.name,
            count: 0
          }
          notif.count++
          notificationsMap.set(agent.agent_id, notif)

          assignedLeadIds.add(lead.id)
        }

        await Promise.all(updatesForChunk)
      }

      if (timelineEvents.length > 0) {
        const TIMELINE_CHUNK_SIZE = 100
        for (let i = 0; i < timelineEvents.length; i += TIMELINE_CHUNK_SIZE) {
          await supabase
            .from('timeline_events')
            .insert(timelineEvents.slice(i, i + TIMELINE_CHUNK_SIZE))
        }
      }

      // Update Last Assigned Agent's order
      const lastUsedIndex = (nextAgentIndex - 1 + validAgents.length) % validAgents.length
      const lastUsedAgent = validAgents[lastUsedIndex]
      const newMaxOrder = maxOrder >= 2100000000 ? 1 : maxOrder + 1

      await supabase
        .from('assignment_rule_agents')
        .update({ assignment_order: newMaxOrder })
        .eq('rule_id', ruleId)
        .eq('agent_id', lastUsedAgent.agent_id)

      // Send ONE notification per agent

      const notificationPromises = Array.from(notificationsMap.values()).map(data => {
        return supabase.from('notifications').insert({
          user_id: data.agentId,
          organization_id: organizationId,
          title: 'New Leads Assigned',
          body: `You have been assigned ${data.count} new leads via bulk import.`,
          type: 'lead_assigned',
          action_type: 'bulk_assignment',
          metadata: {
            count: data.count,
            assigned_by: profile.name,
            assignment_timestamp: new Date().toISOString()
          }
        })
      })

      await Promise.allSettled(notificationPromises)


      return { assignedCount: assignedLeadIds.size, assignedLeadIds }

    } catch (error) {
      console.error('❌ Error in bulk assignment:', error)
      return { assignedCount: 0, assignedLeadIds: new Set<string>() }
    }
  }

  const showSuccessPopup = async (
    importedCount: number,
    leadIds: string[],
    insertedLeads: Array<Database['public']['Tables']['leads']['Row']>,
    skippedCount: number = 0,
    skippedMessage: string = ''
  ) => {
    setImportedLeadIds(leadIds)

    // Always show rule selection after import if rules are available
    if (assignmentRules.length > 0 && leadIds.length > 0) {
      const result = await Swal.fire({
        title: 'Import Successful!',
        html: `
          <div class="text-center">
            <div class="mb-4">
              <i class="fas fa-check-circle text-success text-6xl"></i>
            </div>
            <p class="text-lg text-neutral-700 mb-4">
              Successfully imported <strong class="text-primary">${importedCount}</strong> leads
            </p>
            ${skippedCount > 0 ? `
              <div class="mb-4 p-2 bg-warning-light/50 border border-warning/20 rounded text-sm text-neutral-600">
                ${skippedMessage}
              </div>
            ` : ''}
            <div class="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-4 text-left">
              <div class="flex items-center gap-2 mb-2">
                <i class="fas fa-sitemap text-primary"></i>
                <p class="text-sm font-medium text-primary">Assign to Rule (Optional)</p>
              </div>
              <p class="text-sm text-neutral-600 mb-3">
                Select an assignment rule to automatically assign imported leads to agents
              </p>
              <select id="rule-select" class="w-full px-4 py-2.5 border-2 border-primary rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white font-medium">
                <option value="">-- No Assignment (Assign Later) --</option>
                ${assignmentRules.map(rule => `
                  <option value="${rule.id}">
                    ${rule.rule_name}${rule.is_default ? ' (Default)' : ''}
                  </option>
                `).join('')}
              </select>
              ${selectedRuleId && assignmentRules.find(r => r.id === selectedRuleId) ? (
            `<p class="text-xs text-neutral-500 mt-2">
                  <i class="fas fa-info-circle mr-1"></i>
                  Leads will be assigned to agents based on the selected rule's algorithm
                </p>`
          ) : ''}
            </div>
            <p class="text-sm text-neutral-500">
              You can assign leads later from the Leads page if you skip this step.
            </p>
          </div>
        `,
        icon: 'success',
        confirmButtonText: 'Continue',
        confirmButtonColor: '#2d65bc',
        showCancelButton: true,
        cancelButtonText: 'Skip Assignment',
        cancelButtonColor: '#6b7280',
        customClass: {
          popup: 'rounded-lg',
          confirmButton: 'px-6 py-2 rounded-md font-medium',
          cancelButton: 'px-6 py-2 rounded-md font-medium'
        },
        buttonsStyling: false,
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => {
          const select = document.getElementById('rule-select') as HTMLSelectElement
          if (select) {
            // Set default rule if available
            const defaultRule = assignmentRules.find(r => r.is_default)
            if (defaultRule) {
              select.value = defaultRule.id
            }

            select.addEventListener('change', (e) => {
              const target = e.target as HTMLSelectElement
              setSelectedRuleId(target.value)
            })
          }
        }
      })

      // If user clicked Continue, check if rule was selected
      if (result.isConfirmed) {
        const select = document.getElementById('rule-select') as HTMLSelectElement
        const selectedRule = select?.value

        if (selectedRule) {
          Swal.fire({
            title: 'Assigning Leads...',
            html: 'Please wait while we assign leads to the selected rule.',
            allowOutsideClick: false,
            allowEscapeKey: false,
            didOpen: () => {
              Swal.showLoading()
            }
          })

          
          const { assignedCount } = await assignLeadsToRule(leadIds, selectedRule)

          if (assignedCount === 0) {
            // No leads were assigned - show error message
            await Swal.fire({
              title: 'Assignment Failed',
              html: `
                <div class="text-center">
                  <div class="mb-4">
                    <i class="fas fa-exclamation-triangle text-warning text-6xl"></i>
                  </div>
                  <p class="text-lg text-neutral-700 mb-2">
                    No leads could be assigned
                  </p>
                  <div class="bg-warning-light border border-warning/20 rounded-md p-3 mb-4 text-left">
                    <p class="text-sm text-neutral-700 mb-1">
                      <strong>Possible reasons:</strong>
                    </p>
                    <ul class="text-sm text-neutral-600 list-disc list-inside space-y-1">
                      <li>The rule has no active agents</li>
                      <li>All agents in the rule are inactive</li>
                      <li>The rule is inactive</li>
                    </ul>
                  </div>
                  <p class="text-sm text-neutral-500">
                    Please check the rule configuration and try again. Leads were imported but not assigned.
                  </p>
                </div>
              `,
              icon: 'warning',
              confirmButtonText: 'View Leads',
              confirmButtonColor: '#2d65bc',
              showCancelButton: true,
              cancelButtonText: 'Import More',
              cancelButtonColor: '#6b7280',
              customClass: {
                popup: 'rounded-lg',
                confirmButton: 'px-6 py-2 rounded-md font-medium',
                cancelButton: 'px-6 py-2 rounded-md font-medium'
              },
              buttonsStyling: false
            }).then((finalResult) => {
              if (finalResult.isConfirmed) {
                navigate('/leads')
              } else if (finalResult.dismiss === Swal.DismissReason.cancel) {
                setSelectedFile(null)
                setPreviewData(null)
                setMessage(null)
                setImportedLeadIds([])
                setSelectedRuleId('')
                const fileInput = document.getElementById('file-input') as HTMLInputElement
                if (fileInput) fileInput.value = ''
              }
            })
            return
          }

          // Some or all leads were assigned successfully
          const allAssigned = assignedCount === importedCount

          await Swal.fire({
            title: allAssigned ? 'Assignment Complete!' : 'Assignment Partially Complete',
            html: `
              <div class="text-center">
                <div class="mb-4">
                  <i class="fas fa-check-circle text-success text-6xl"></i>
                </div>
                <p class="text-lg text-neutral-700 mb-2">
                  Assigned <strong class="text-primary">${assignedCount}</strong> of ${importedCount} leads to the rule
                </p>
                ${!allAssigned ? (
                `<div class="bg-warning-light border border-warning/20 rounded-md p-3 mb-4">
                    <p class="text-sm text-neutral-700">
                      ${importedCount - assignedCount} lead(s) could not be assigned. Check the console for details.
                    </p>
                  </div>`
              ) : (
                `<p class="text-sm text-neutral-500">
                    Leads have been distributed to agents based on the rule's algorithm.
                  </p>`
              )}
              </div>
            `,
            icon: allAssigned ? 'success' : 'warning',
            confirmButtonText: 'View Leads',
            confirmButtonColor: '#2d65bc',
            showCancelButton: true,
            cancelButtonText: 'Import More',
            cancelButtonColor: '#6b7280',
            customClass: {
              popup: 'rounded-lg',
              confirmButton: 'px-6 py-2 rounded-md font-medium',
              cancelButton: 'px-6 py-2 rounded-md font-medium'
            },
            buttonsStyling: false
          }).then((finalResult) => {
            if (finalResult.isConfirmed) {
              navigate('/leads')
            } else if (finalResult.dismiss === Swal.DismissReason.cancel) {
              setSelectedFile(null)
              setPreviewData(null)
              setMessage(null)
              setImportedLeadIds([])
              setSelectedRuleId('')
              const fileInput = document.getElementById('file-input') as HTMLInputElement
              if (fileInput) fileInput.value = ''
            }
          })
        } else {
          // No rule selected, show normal success popup
          showSuccessPopupFinal(importedCount, skippedCount, skippedMessage)
        }
      } else {
        // User skipped assignment
        showSuccessPopupFinal(importedCount, skippedCount, skippedMessage)
      }
    } else {
      // No rules available, show normal success popup
      showSuccessPopupFinal(importedCount, skippedCount, skippedMessage)
    }
  }

  const showSuccessPopupFinal = (
    importedCount: number,
    skippedCount: number = 0,
    skippedMessage: string = ''
  ) => {
    Swal.fire({
      title: 'Import Successful!',
      html: `
        <div class="text-center">
          <div class="mb-4">
            <i class="fas fa-check-circle text-success text-6xl"></i>
          </div>
          <p class="text-lg text-neutral-700 mb-2">
            Successfully imported <strong class="text-primary">${importedCount}</strong> leads
          </p>
          ${skippedCount > 0 ? `
            <div class="mb-4 p-2 bg-warning-light/50 border border-warning/20 rounded text-sm text-neutral-600">
              ${skippedMessage}
            </div>
          ` : ''}
          <p class="text-sm text-neutral-500">
            Your leads have been added to the system and are ready for management.
          </p>
        </div>
      `,
      icon: 'success',
      confirmButtonText: 'View Leads',
      confirmButtonColor: '#2d65bc',
      showCancelButton: true,
      cancelButtonText: 'Import More',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'rounded-lg',
        confirmButton: 'px-6 py-2 rounded-md font-medium',
        cancelButton: 'px-6 py-2 rounded-md font-medium'
      },
      buttonsStyling: false,
      allowOutsideClick: false,
      allowEscapeKey: false
    }).then((result) => {
      if (result.isConfirmed) {
        navigate('/leads')
      } else if (result.dismiss === Swal.DismissReason.cancel) {
        setSelectedFile(null)
        setPreviewData(null)
        setMessage(null)
        setImportedLeadIds([])
        const fileInput = document.getElementById('file-input') as HTMLInputElement
        if (fileInput) fileInput.value = ''
      }
    })
  }

  const showErrorPopup = (errorMessage: string) => {
    Swal.fire({
      title: 'Import Failed',
      html: `
        <div class="text-center">
          <div class="mb-4">
            <i class="fas fa-exclamation-triangle text-error text-6xl"></i>
          </div>
          <p class="text-lg text-neutral-700 mb-2">
            Import could not be completed
          </p>
          <div class="bg-error-light border border-error rounded-md p-3 mb-4">
            <p class="text-sm text-error font-medium">
              ${errorMessage}
            </p>
          </div>
          <p class="text-sm text-neutral-500">
            Please check your file format and try again.
          </p>
        </div>
      `,
      icon: 'error',
      confirmButtonText: 'Try Again',
      confirmButtonColor: '#d3322f',
      showCancelButton: true,
      cancelButtonText: 'Cancel',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'rounded-lg',
        confirmButton: 'px-6 py-2 rounded-md font-medium',
        cancelButton: 'px-6 py-2 rounded-md font-medium'
      },
      buttonsStyling: false,
      allowOutsideClick: false,
      allowEscapeKey: false
    }).then((result) => {
      if (result.isConfirmed) {
        // Reset form for retry
        setSelectedFile(null)
        setPreviewData(null)
        setMessage(null)
        setValidationErrors(new Map())
        setDuplicateErrors(new Map())
        // Clear file input
        const fileInput = document.getElementById('file-input') as HTMLInputElement
        if (fileInput) fileInput.value = ''
      } else if (result.dismiss === Swal.DismissReason.cancel) {
        // Navigate back to leads page
        navigate('/leads')
      }
    })
  }

  // Load custom sample file formats on mount
  useEffect(() => {
    const formats = loadSampleFileFormats()
    setCustomFormats(formats)
  }, [])

  // Reload formats when navigating back to this page
  useEffect(() => {
    const handleFocus = () => {
      const formats = loadSampleFileFormats()
      setCustomFormats(formats)
    }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [])

  // Download custom sample file
  const handleDownloadCustomSample = (format: SampleFileData) => {
    try {
      // Create worksheet with headers only
      const headers = format.headers
      const worksheet = XLSX.utils.aoa_to_sheet([headers])

      // Create workbook
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads')

      // Generate Excel file buffer
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })

      // Create and download the file
      const blob = new Blob([excelBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      const sanitizedName = format.name.replace(/[^a-zA-Z0-9]/g, '_')
      link.setAttribute('href', url)
      link.setAttribute('download', `${sanitizedName}_sample.xlsx`)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (_error) {
      void Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to generate sample file'
      })
    }
  }

  // Delete custom sample file
  const handleDeleteCustomSample = async (format: SampleFileData) => {
    const result = await Swal.fire({
      icon: 'question',
      title: 'Delete Sample File Format?',
      text: `Are you sure you want to delete '${format.name}'?`,
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-neutral-500)'
    })

    if (result.isConfirmed) {
      try {
        deleteSampleFileFormat(format.id)
        const formats = loadSampleFileFormats()
        setCustomFormats(formats)

        await Swal.fire({
          icon: 'success',
          title: 'Deleted',
          text: 'Custom sample file format deleted successfully',
          timer: 2000,
          showConfirmButton: false
        })
      } catch (_error) {
        await Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to delete sample file format'
        })
      }
    }
  }

  // Navigate to create sample file page
  const handleCreateCustomSample = () => {
    navigate(getRoleBasedRoute('/leads/import/create-sample', profile?.role))
  }


  const parseSelectedFile = async () => {
    if (!selectedFile) return []
    const buffer = await selectedFile.arrayBuffer()
    const workbook = XLSX.read(buffer)
    const sheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[sheetName]
    const json = XLSX.utils.sheet_to_json<ExcelRow>(worksheet, { defval: '' })
    setPreviewData(json)
    return json
  }

  const handleImport = async () => {
    setMessage(null)
    if (!selectedFile) {
      setMessage('Please select a file first.')
      return
    }

    setIsImporting(true)
    setDuplicateErrors(new Map())
    setValidationErrors(new Map())

    // Show loading popup
    Swal.fire({
      title: 'Importing Leads',
      html: `
        <div class="text-center">
          <p class="text-lg text-neutral-700 mb-4">
            Please wait while we import your leads...
          </p>
        </div>
      `,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading()
      }
    })

    try {
      const rows = await parseSelectedFile()
      if (rows.length === 0) {
        setIsImporting(false)
        Swal.close()
        showErrorPopup('No rows found in the file. Please check your Excel file and try again.')
        return
      }

      // Get organization ID from profile
      const organizationId = profile?.role === 'organization' ? profile.id : profile?.organization_id || undefined

      if (!organizationId) {
        setIsImporting(false)
        Swal.close()
        showErrorPopup('Organization ID is required for import.')
        return
      }

      // Map rows to database format - add index to each row for unique ID generation
      const mapped: LeadsInsert[] = rows
        .map((row, index) => {
          // Add index to row for unique ID generation
          const rowWithIndex = { ...row, __index: index }
          return mapExcelRowToDb(rowWithIndex, organizationId)
        })

      if (mapped.length === 0) {
        setIsImporting(false)
        Swal.close()
        showErrorPopup('No records found in the file.')
        return
      }

      // Validate all leads
      let validationMap = new Map<number, RowValidationInfo>()
      let validationErrorCount = 0

      for (let i = 0; i < mapped.length; i++) {
        const lead = mapped[i]
        const rawRow = rows[i]
        const errors = validateLead(lead, rawRow)

        if (Object.keys(errors).length > 0) {
          validationMap.set(i, {
            rowIndex: i,
            errors
          })
          validationErrorCount++
        }
      }

      // Add in-file duplicate mobile number errors
      const duplicateInFileResult = addInFileMobileDuplicateErrors(mapped, validationMap)
      validationMap = duplicateInFileResult.updatedMap
      validationErrorCount += duplicateInFileResult.addedCount

      // If validation errors found, show them and ask user if they want to proceed
      if (validationErrorCount > 0) {
        setValidationErrors(validationMap)
        setIsImporting(false)
        Swal.close()

        const result = await Swal.fire({
          title: 'Validation Errors Found',
          html: `
            <div class="text-center">
              <div class="mb-4">
                <i class="fas fa-exclamation-triangle text-warning text-6xl"></i>
              </div>
              <p class="text-lg text-neutral-700 mb-2">
                Found <strong class="text-error">${validationErrorCount}</strong> lead(s) with validation errors in your import file.
              </p>
              <p class="text-sm text-neutral-500 mb-4">
                Invalid leads will be skipped. Only valid leads will be imported.
              </p>
              <div class="bg-warning-light border border-warning/20 rounded-md p-3 mb-4 text-left">
                <p class="text-sm text-neutral-700">
                  <strong>Note:</strong> Review the validation errors below and fix them in your file, or proceed to import only valid leads.
                </p>
              </div>
            </div>
          `,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Import Valid Leads',
          cancelButtonText: 'Cancel',
          confirmButtonColor: '#2d65bc',
          cancelButtonColor: '#6b7280',
          customClass: {
            popup: 'rounded-lg',
            confirmButton: 'px-6 py-2 rounded-md font-medium',
            cancelButton: 'px-6 py-2 rounded-md font-medium'
          },
          buttonsStyling: false
        })

        if (!result.isConfirmed) {
          return
        }
      }

      // Filter out invalid leads
      const validLeads = mapped.filter((lead, index) => {
        const validationInfo = validationMap.get(index)
        return !validationInfo || Object.keys(validationInfo.errors).length === 0
      })

      if (validLeads.length === 0) {
        setIsImporting(false)
        Swal.close()
        showErrorPopup('No valid leads found to import. Please fix validation errors and try again.')
        return
      }

      // Check for duplicates (only on valid leads)
      // Create a map from valid lead to its original index in mapped array
      const validLeadToOriginalIndex = new Map<LeadsInsert, number>()
      for (let i = 0; i < mapped.length; i++) {
        const validationInfo = validationMap.get(i)
        if (!validationInfo || Object.keys(validationInfo.errors).length === 0) {
          validLeadToOriginalIndex.set(mapped[i], i)
        }
      }

      // Check for duplicates using bulk query
      const duplicateMap = new Map<number, RowDuplicateInfo>()
      let duplicateCount = 0

      if (validLeads.length > 0) {
        // Create duplicate info map from bulk query
        const duplicatesFound = await checkDuplicateLeadsBulk(validLeads, organizationId)

        // Map duplicates back to original rows
        for (let i = 0; i < validLeads.length; i++) {
          const lead = validLeads[i]

          if (lead.phone && duplicatesFound.has(lead.phone)) {
            const originalIndex = validLeadToOriginalIndex.get(lead) ?? i
            const duplicateLead = duplicatesFound.get(lead.phone)!

            duplicateMap.set(originalIndex, {
              rowIndex: originalIndex,
              phoneDuplicate: duplicateLead,
              emailDuplicate: null
            })
            duplicateCount++
          }
        }
      }

      // If duplicates found, show errors and ask user if they want to proceed
      if (duplicateCount > 0) {
        setDuplicateErrors(duplicateMap)
        setIsImporting(false)
        Swal.close()

        const result = await Swal.fire({
          title: 'Duplicate Leads Found',
          html: `
            <div class="text-center">
              <div class="mb-4">
                <i class="fas fa-exclamation-triangle text-warning text-6xl"></i>
              </div>
              <p class="text-lg text-neutral-700 mb-2">
                Found <strong class="text-error">${duplicateCount}</strong> duplicate lead(s) in your import file.
              </p>
              <p class="text-sm text-neutral-500 mb-4">
                Duplicate leads will be skipped. Only unique leads will be imported.
              </p>
              <div class="bg-warning-light border border-warning/20 rounded-md p-3 mb-4 text-left">
                <p class="text-sm text-neutral-700">
                  <strong>Note:</strong> Review the duplicate errors below and click "View Lead" to see existing leads.
                </p>
              </div>
            </div>
          `,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Import Non-Duplicates',
          cancelButtonText: 'Cancel',
          confirmButtonColor: '#2d65bc',
          cancelButtonColor: '#6b7280',
          customClass: {
            popup: 'rounded-lg',
            confirmButton: 'px-6 py-2 rounded-md font-medium',
            cancelButton: 'px-6 py-2 rounded-md font-medium'
          },
          buttonsStyling: false
        })

        if (!result.isConfirmed) {
          return
        }
      }

      // Filter out duplicates and import only unique valid leads
      const leadsToImport = validLeads.filter((lead) => {
        const originalIndex = validLeadToOriginalIndex.get(lead)
        if (originalIndex === undefined) return false
        const duplicateInfo = duplicateMap.get(originalIndex)
        return !duplicateInfo || (!duplicateInfo.phoneDuplicate && !duplicateInfo.emailDuplicate)
      })

      if (leadsToImport.length === 0) {
        setIsImporting(false)
        Swal.close()
        showErrorPopup('All leads in the file are duplicates. No leads to import.')
        return
      }

      // Use insert instead of upsert to create new leads
      // Ensure all IDs are unique by regenerating them if needed
      const leadsToInsert = leadsToImport.map((lead, index) => {
        // Generate a fresh unique ID for each lead to avoid conflicts
        // This ensures all leads are imported as new records
        const timestamp = Date.now()
        const random = Math.random().toString(36).substring(2, 15)
        const uniqueId = `lead_${timestamp}_${random}_${index}_${Math.random().toString(36).substring(2, 9)}`
        return { ...lead, id: uniqueId }
      })

      const authData = localStorage.getItem('supabase.auth.token');
      let token = '';
      if (authData) {
        const parsed = JSON.parse(authData);
        token = parsed.currentSession?.access_token || '';
      }

      let insertData;
      let error = null;

      try {
        const response = await fetch(`${API_BASE_URL}/api/leads/import`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ leads: leadsToInsert, organization_id: organizationId })
        });
        
        const result = await response.json();
        if (response.ok && result.success) {
          insertData = result.leads;
        } else {
          error = new Error(result.error || 'Import failed via API');
        }
      } catch (e) {
        error = e as Error;
      }

      if (error) {
        setIsImporting(false)
        Swal.close()
        console.error('Import error:', error)
        showErrorPopup(`API error: ${error.message}. Please check your data and try again.`)
        return
      }

      // Verify all leads were inserted
      if (!insertData || insertData.length === 0) {
        setIsImporting(false)
        Swal.close()
        showErrorPopup('No leads were imported. Please check your data format and try again.')
        return
      }

      // Check if all leads were imported
      if (insertData.length < leadsToImport.length) {
        // Some leads were not imported due to errors
      }

      if (insertData && insertData.length > 0) {
        setIsImporting(false)
        setDuplicateErrors(new Map())
        setValidationErrors(new Map())

        const leadIds = insertData?.map(lead => lead.id) || []

        // Create timeline events for ALL imported leads immediately after import
        // This ensures timeline is created even if assignment is skipped or fails
        if (insertData && insertData.length > 0) {
          logLeadCreationEvents(insertData).catch(err => console.error('Background timeline creation error:', err))
        }

        try {
          if (profile && leadsToImport.length > 0) {
            const organizationId = profile.role === 'organization' ? profile.id : profile.organization_id
            if (organizationId) {
              sendBulkImportNotification({
                organizationId,
                organizationName: profile.role === 'organization' ? profile.name : 'Organization',
                leadCount: leadsToImport.length
              }).catch(err => console.error('Background notification error:', err))
            }
          }
        } catch (sideEffectError) {
          console.error('Import side effect error:', sideEffectError)
        }
        Swal.close()
        // Display success popup via unified function
        const skippedCount = validationErrorCount + duplicateCount
        let skippedMessage = ''
        if (skippedCount > 0) {
          if (validationErrorCount > 0 && duplicateCount > 0) {
            skippedMessage = `${validationErrorCount} invalid lead(s) and ${duplicateCount} duplicate lead(s) were skipped.`
          } else if (validationErrorCount > 0) {
            skippedMessage = `${validationErrorCount} invalid lead(s) were skipped.`
          } else {
            skippedMessage = `${duplicateCount} duplicate lead(s) were skipped.`
          }
        }

        await showSuccessPopup(
          leadsToImport.length,
          leadIds,
          insertData ?? [],
          skippedCount,
          skippedMessage
        )
      }
    } catch (e) {
      const err = e as Error
      setIsImporting(false)
      Swal.close()
      showErrorPopup(`Import failed: ${err.message}`)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-upload text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Import Leads</h1>
              <p className="text-neutral-600 text-lg">Import leads from Excel, CSV, or VCF files</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-lg">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-success/10 rounded-lg flex items-center justify-center">
            <i className="fas fa-file-lines text-success text-lg"></i>
          </div>
          <h2 className="text-2xl font-semibold text-neutral-800">From File</h2>
        </div>

        {/* Drag and Drop Area */}
        <div
          className="border-2 border-dashed border-neutral-300 rounded-lg p-6 text-center mb-4 hover:border-neutral-400 transition-colors cursor-pointer"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onClick={() => document.getElementById('file-input')?.click()}
        >
          <p className="text-neutral-700 text-lg mb-4 font-medium">Drag and drop your file here</p>
          <div className="text-neutral-500 text-base mb-4">- or -</div>
          <button className="bg-primary text-white px-6 py-2 rounded-md hover:bg-primary-dark transition-colors">
            Browse
          </button>
          <input
            id="file-input"
            type="file"
            accept=".xls,.xlsx,.vcf,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Selected File Display */}
        {selectedFile && (
          <div className="mb-6 p-4 bg-success/10 border border-success/20 rounded-lg">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-success/20 rounded-lg flex items-center justify-center">
                <i className="fas fa-check-circle text-success text-lg"></i>
              </div>
              <div>
                <p className="text-sm font-medium text-success">File Selected</p>
                <p className="text-sm text-neutral-600">{selectedFile.name}</p>
              </div>
            </div>
          </div>
        )}

        {/* Error Message Display */}
        {message && (
          <div className="mb-6 p-4 bg-error/10 border border-error/20 rounded-lg">
            <div className="flex items-center gap-3">
              <i className="fas fa-exclamation-triangle text-error text-lg"></i>
              <div>
                <p className="text-sm font-medium text-error">Error</p>
                <p className="text-sm text-neutral-600">{message}</p>
              </div>
            </div>
          </div>
        )}

        {previewData && previewData.length > 0 && (
          <LeadsPreviewTable
            data={previewData as unknown as Record<string, unknown>[]}

            duplicateErrors={duplicateErrors.size > 0 ? duplicateErrors : undefined}
            validationErrors={validationErrors.size > 0 ? validationErrors : undefined}
          />
        )}

        {/* Create Custom Sample File Format */}
        <div className="mb-6">
          <button
            onClick={handleCreateCustomSample}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors font-medium"
          >
            <i className="fas fa-plus"></i>
            Create Your Own Sample File Format
          </button>
        </div>

        {/* Custom Sample Files */}
        {customFormats.length > 0 && (
          <div className="mb-6">
            <h3 className="text-lg font-medium text-neutral-800 mb-4">Your Custom Sample Files</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {customFormats.map(format => (
                <div
                  key={format.id}
                  className="bg-background-secondary p-4 rounded-lg shadow-lg border border-neutral-200 hover:shadow-xl transition-shadow"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h4 className="text-base font-semibold text-neutral-900 mb-1">{format.name}</h4>
                      <p className="text-sm text-neutral-600">
                        {format.columns.length} column{format.columns.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteCustomSample(format)}
                      className="ml-2 text-error hover:text-error-dark transition-colors"
                      title="Delete format"
                    >
                      <i className="fas fa-trash"></i>
                    </button>
                  </div>
                  <button
                    onClick={() => handleDownloadCustomSample(format)}
                    className="w-full mt-3 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors font-medium text-sm"
                  >
                    <i className="fas fa-download mr-2"></i>
                    Download
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Import Instructions */}
        <div className="mb-6 p-4 bg-info/10 border border-info/20 rounded-lg">
          <div className="flex items-start gap-3">
            <i className="fas fa-info-circle text-info text-lg mt-0.5"></i>
            <div>
              <h4 className="text-sm font-medium text-info mb-1">Import Guidelines</h4>
              <p className="text-sm text-neutral-600">
                You can import up to 5000 records through an .xls, .xlsx file.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-4 pt-6 border-t border-neutral-200">
          <button
            className="px-6 py-3 border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors font-medium"
            onClick={() => navigate(getRoleBasedRoute('/leads', profile?.role))}
          >
            Cancel
          </button>
          <button
            className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 font-medium shadow-sm hover:shadow-md"
            onClick={handleImport}
            disabled={!selectedFile || isImporting}
          >
            {isImporting ? 'Importing...' : 'Import'}
          </button>
        </div>
      </div>
    </div>
  )
}
