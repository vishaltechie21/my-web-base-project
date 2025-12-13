// Validation constants
export const MAX_PROJECT_NAME_LENGTH = 50
export const MAX_DESCRIPTION_LENGTH = 100
export const MAX_BLOCK_NAME_LENGTH = 50
export const MAX_ADDRESS_LENGTH = 200
export const MAX_PLOTS = 9999
export const MAX_UNIT_SERIES_LENGTH = 10

/**
 * Sanitize project name - must contain at least one alphabet, max 50 characters
 */
export const sanitizeProjectName = (value: string): string => {
  // Allow alphanumeric and common project name characters (spaces, hyphens, etc.)
  const sanitized = value.replace(/[^A-Za-z0-9\s\-_]/g, '')
  return sanitized.slice(0, MAX_PROJECT_NAME_LENGTH)
}

/**
 * Sanitize description - max 100 characters
 */
export const sanitizeDescription = (value: string): string => {
  return value.slice(0, MAX_DESCRIPTION_LENGTH)
}

/**
 * Sanitize project address - alphanumeric with address characters
 */
export const sanitizeProjectAddress = (value: string): string => {
  // Allow alphanumeric and common address characters
  return value.replace(/[^A-Za-z0-9\s,./#-]/g, '')
}

/**
 * Sanitize block name - must contain at least one alphabet, max 50 characters
 */
export const sanitizeBlockName = (value: string): string => {
  // Allow alphanumeric and common block name characters
  const sanitized = value.replace(/[^A-Za-z0-9\s\-_]/g, '')
  return sanitized.slice(0, MAX_BLOCK_NAME_LENGTH)
}

/**
 * Sanitize unit series - alphanumeric with separators, max length enforced
 */
export const sanitizeUnitSeries = (value: string): string => {
  // Allow alphanumeric characters and common separators (hyphen, underscore, space)
  // Remove only special characters that might cause issues
  return value.replace(/[^a-zA-Z0-9\s\-_]/g, '').slice(0, MAX_UNIT_SERIES_LENGTH)
}

/**
 * Validate project name - must contain at least one alphabet
 */
export const validateProjectName = (value: string): string | null => {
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
export const validateDescription = (value: string): string | null => {
  if (value.length > MAX_DESCRIPTION_LENGTH) {
    return `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters`
  }
  return null
}

/**
 * Validate project address - must contain at least one alphabet
 */
export const validateProjectAddress = (value: string): string | null => {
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
export const validateBlockName = (value: string): string | null => {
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


