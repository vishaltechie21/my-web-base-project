/**
 * Utility functions for managing custom sample file formats in localStorage
 */

export interface SampleFileData {
  id: string
  name: string
  columns: string[]
  headers: string[]
  timestamp: number
}

const STORAGE_KEY = 'sampleFileFormats'
const LEGACY_STORAGE_KEY = 'sampleFileFormat'

/**
 * Column definitions mapping internal keys to Excel headers
 */
export const COLUMN_DEFINITIONS: Record<string, string> = {
  firstName: 'First Name',
  lastName: 'Last Name',
  mobile: 'Mobile',
  street: 'Street',
  city: 'City',
  state: 'State',
  postalCode: 'Postal Code',
  country: 'Country',
  fax: 'Fax',
  phone: 'Phone',
  isDeal: 'Is Deal',
  email: 'Email',
  title: 'Title',
  description: 'Description',
  projectInterested: 'Project Interested',
  visitTime: 'Visit Time',
  visitDate: 'Visit Date',
  numberOfVisitors: 'Number of Visitors',
  industry: 'Industry',
  whatsapp: 'WhatsApp',
  secondaryEmail: 'Secondary Email'
}

/**
 * Required columns that cannot be removed
 */
export const REQUIRED_COLUMNS = ['firstName', 'mobile'] as const

/**
 * All available columns (required + optional)
 */
export const ALL_COLUMNS: string[] = Object.keys(COLUMN_DEFINITIONS)

/**
 * Optional columns (all columns except required)
 */
export const OPTIONAL_COLUMNS = ALL_COLUMNS.filter(
  col => !REQUIRED_COLUMNS.includes(col as typeof REQUIRED_COLUMNS[number])
)

/**
 * Generate a unique ID for a sample file format
 */
function generateId(): string {
  const timestamp = Date.now()
  const random = Math.random().toString(36).substring(2, 11)
  return `file-${timestamp}-${random}`
}

/**
 * Migrate legacy storage format (single object) to new format (array)
 */
function migrateLegacyFormat(): SampleFileData[] {
  try {
    const legacyData = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacyData) {
      const parsed = JSON.parse(legacyData) as SampleFileData
      if (parsed && typeof parsed === 'object' && 'columns' in parsed) {
        // Convert single object to array
        const migrated = [parsed]
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated))
        localStorage.removeItem(LEGACY_STORAGE_KEY)
        return migrated
      }
    }
  } catch (error) {
    // Ignore migration errors
  }
  return []
}

/**
 * Load all sample file formats from localStorage
 */
export function loadSampleFileFormats(): SampleFileData[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY)
    if (data) {
      const parsed = JSON.parse(data) as SampleFileData[]
      if (Array.isArray(parsed)) {
        return parsed
      }
    }
    
    // Try to migrate legacy format
    return migrateLegacyFormat()
  } catch (error) {
    // Return empty array on error
    return []
  }
}

/**
 * Save sample file formats to localStorage
 */
export function saveSampleFileFormats(formats: SampleFileData[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(formats))
  } catch (error) {
    // Handle storage errors (e.g., quota exceeded)
    throw new Error('Failed to save sample file format. Storage may be full.')
  }
}

/**
 * Create a new sample file format
 */
export function createSampleFileFormat(
  name: string,
  columns: string[]
): SampleFileData {
  const headers = columns.map(col => COLUMN_DEFINITIONS[col] || col)
  
  return {
    id: generateId(),
    name: name.trim(),
    columns,
    headers,
    timestamp: Date.now()
  }
}

/**
 * Add a new sample file format
 */
export function addSampleFileFormat(
  name: string,
  columns: string[]
): SampleFileData {
  const formats = loadSampleFileFormats()
  
  // Check for duplicate name (case-insensitive)
  const duplicate = formats.find(
    f => f.name.toLowerCase() === name.trim().toLowerCase()
  )
  
  if (duplicate) {
    throw new Error('A custom sample file with this name already exists')
  }
  
  const newFormat = createSampleFileFormat(name, columns)
  formats.push(newFormat)
  saveSampleFileFormats(formats)
  
  return newFormat
}

/**
 * Delete a sample file format by ID
 */
export function deleteSampleFileFormat(id: string): void {
  const formats = loadSampleFileFormats()
  const filtered = formats.filter(f => f.id !== id)
  saveSampleFileFormats(filtered)
}

/**
 * Check if a format name is unique (case-insensitive)
 */
export function isFormatNameUnique(name: string, excludeId?: string): boolean {
  const formats = loadSampleFileFormats()
  const trimmedName = name.trim().toLowerCase()
  
  return !formats.some(
    f => f.name.toLowerCase() === trimmedName && f.id !== excludeId
  )
}

/**
 * Validate format name
 */
export function validateFormatName(name: string): {
  isValid: boolean
  error?: string
} {
  const trimmed = name.trim()
  
  if (!trimmed) {
    return {
      isValid: false,
      error: 'File name is required'
    }
  }
  
  if (trimmed.length > 30) {
    return {
      isValid: false,
      error: 'File name must be 30 characters or fewer'
    }
  }
  
  // Check if at least one alphabet character exists
  const hasAlphabet = /[a-zA-Z]/.test(trimmed)
  if (!hasAlphabet) {
    return {
      isValid: false,
      error: 'File name must contain at least one alphabet character'
    }
  }
  
  if (!isFormatNameUnique(trimmed)) {
    return {
      isValid: false,
      error: 'A custom sample file with this name already exists'
    }
  }
  
  return { isValid: true }
}

