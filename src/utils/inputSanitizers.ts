// Field length constants
const MAX_NAME_LENGTH = 30
const MAX_EMAIL_LENGTH = 50
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 16
const MAX_PHONE_LENGTH = 10
const MAX_COMPANY_LENGTH = 50
const MAX_ADDRESS_LENGTH = 200
const MAX_GENERAL_TEXT_LENGTH = 200
const MAX_TITLE_LENGTH = 30
const MAX_UNIT_NUMBER_LENGTH = 10
const MAX_UNIT_LOCATION_LENGTH = 100
const MAX_UNIT_DESCRIPTION_LENGTH = 100
const MAX_PRICE_LENGTH = 10

/**
 * Validates unit number
 */
export const validateUnitNumber = (value: string): string | null => {
  if (!value) return 'Unit number is required'
  const trimmed = value.trim()
  if (trimmed.length > MAX_UNIT_NUMBER_LENGTH) {
    return `Unit number cannot exceed ${MAX_UNIT_NUMBER_LENGTH} characters`
  }
  if (!/[A-Za-z0-9]/.test(trimmed)) {
    return 'Unit number must contain at least one alphanumeric character'
  }
  return null
}

/**
 * Validates unit location
 */
export const validateUnitLocation = (value: string): string | null => {
  if (!value) return 'Unit location is required'
  const trimmed = value.trim()
  if (trimmed.length > MAX_UNIT_LOCATION_LENGTH) {
    return `Unit location cannot exceed ${MAX_UNIT_LOCATION_LENGTH} characters`
  }
  if (!/[A-Za-z]/.test(trimmed)) {
    return 'Unit location must include at least one alphabet'
  }
  return null
}

/**
 * Validates unit description (optional field)
 */
export const validateUnitDescription = (value: string): string | null => {
  // If empty, it's valid (description is optional)
  if (!value || !value.trim()) {
    return null
  }

  const trimmed = value.trim()

  // Check if contains at least one alphabet character
  if (!/[A-Za-z]/.test(trimmed)) {
    return 'Unit description must contain at least one alphabet character'
  }

  // Check max length
  if (trimmed.length > MAX_UNIT_DESCRIPTION_LENGTH) {
    return `Unit description cannot exceed ${MAX_UNIT_DESCRIPTION_LENGTH} characters`
  }

  return null
}

/**
 * Validates price
 */
export const validatePrice = (value: string, required: boolean = false): string | null => {
  const trimmed = value?.trim() || ''

  // Check if required
  if (required && !trimmed) {
    return 'Price is required'
  }

  // If not required and empty, it's valid
  if (!required && !trimmed) {
    return null
  }

  // Validate length if value is provided
  if (trimmed && trimmed.length > MAX_PRICE_LENGTH) {
    return `Price cannot exceed ${MAX_PRICE_LENGTH} digits`
  }

  // Validate that it's a valid number
  if (trimmed) {
    const numValue = Number(trimmed)
    if (isNaN(numValue)) {
      return 'Price must be a valid number'
    }
    if (numValue < 0) {
      return 'Price cannot be negative'
    }
  }

  return null
}

/**
 * Sanitizes alphabetic input by removing numbers and special characters
 * Also limits the length to MAX_NAME_LENGTH characters
 */
export const sanitizeAlphabeticInput = (value: string): string => {
  const sanitized = value.replace(/[^A-Za-z\s]/g, '').replace(/\s+/g, ' ')
  return sanitized.slice(0, MAX_NAME_LENGTH)
}

/**
 * Validates name input and returns error message if invalid
 * @param value - The name value to validate (can be original or sanitized)
 * @param originalValue - Optional original input value before sanitization (to detect limit attempts)
 * @returns Error message string or null if valid
 */
export const validateNameInput = (value: string, originalValue?: string): string | null => {
  const sanitized = sanitizeAlphabeticInput(value)
  const original = originalValue ?? value

  // Check if original input has multiple spaces in the middle (ignore leading/trailing as they will be trimmed on submit)
  if (/\s\s+/.test(original)) {
    return 'Only a single space is allowed between words'
  }

  // Check if user has reached the character limit
  if (sanitized.length >= MAX_NAME_LENGTH) {
    return `You have reached the maximum character limit for the name (${MAX_NAME_LENGTH} characters)`
  }

  // Check if value contains invalid characters
  if (original !== sanitized && original.length > 0) {
    return 'Name should only contain letters and spaces'
  }

  return null
}

export const sanitizeTitleInput = (value: string): string => {
  const sanitized = value.replace(/[^A-Za-z\s\-_,.&()]/g, '')
  return sanitized.slice(0, MAX_TITLE_LENGTH)
}

export const validateTitleInput = (value: string, originalValue?: string, maxLength: number = MAX_TITLE_LENGTH): string | null => {
  const sanitized = sanitizeTitleInput(value)
  const original = originalValue ?? value
  if (sanitized.length >= maxLength) {
    return `You have reached the maximum character limit for the title (${maxLength} characters)`
  }
  if (original !== sanitized && original.length > 0) {
    return 'Title should only contain letters, spaces, and limited symbols'
  }
  if (sanitized.length > 0 && !/[A-Za-z]/.test(sanitized)) {
    return 'Title must contain at least one letter'
  }
  return null
}

export const sanitizeCompanyInput = (value: string): string => {
  const sanitized = value.replace(/[^A-Za-z0-9\s\-_,.&()']/g, '')
  return sanitized.slice(0, MAX_COMPANY_LENGTH)
}

export const validateCompanyInput = (value: string, originalValue?: string, maxLength: number = MAX_COMPANY_LENGTH): string | null => {
  const sanitized = sanitizeCompanyInput(value)
  const original = originalValue ?? value
  if (sanitized.length >= maxLength) {
    return `You have reached the maximum character limit for the company name (${maxLength} characters)`
  }
  if (original !== sanitized && original.length > 0) {
    return 'Company name can use letters, numbers, spaces, and basic symbols'
  }
  if (sanitized.length > 0 && !/[A-Za-z0-9]/.test(sanitized)) {
    return 'Company name must contain at least one alphanumeric character'
  }
  return null
}

/**
 * Validates input field and returns error message if limit is reached
 * @param value - The input value to validate
 * @param fieldType - Type of field (password, email, phone, company, address, text)
 * @param maxLength - Optional custom max length (overrides default for field type)
 * @returns Error message string or null if valid
 */
export const validateInputLength = (
  value: string,
  fieldType: 'password' | 'email' | 'phone' | 'company' | 'address' | 'text' | 'title' | 'unit_number' | 'unit_location' | 'price',
  maxLength?: number
): string | null => {
  const length = maxLength ?? getMaxLengthForFieldType(fieldType)

  if (value.length >= length) {
    const fieldLabel = getFieldLabel(fieldType)
    return `You have reached the maximum character limit for ${fieldLabel} (${length} characters)`
  }

  return null
}

/**
 * Validates password length and returns error message if outside the allowed range
 */
export const validatePasswordLength = (value: string): string | null => {
  const length = value.trim().length
  if (!length) {
    return 'Password is required'
  }
  if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH) {
    return `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`
  }
  return null
}

export const sanitizeEmailInput = (value: string): string => {
  const sanitized = value.replace(/[^A-Za-z0-9@._+-]/g, '')
  return sanitized.slice(0, MAX_EMAIL_LENGTH)
}

/**
 * Validates email format and returns error message if invalid
 * @param value - The email value to validate
 * @returns Error message string or null if valid
 */
export const validateEmailFormat = (value: string): string | null => {
  if (!value || !value.trim()) {
    return null // Empty is handled by required attribute
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(value.trim())) {
    return 'Please enter a valid email address'
  }

  return null
}

/**
 * Gets the maximum length for a field type
 */
const getMaxLengthForFieldType = (fieldType: 'password' | 'email' | 'phone' | 'company' | 'address' | 'text' | 'title' | 'unit_number' | 'unit_location' | 'price'): number => {
  switch (fieldType) {
    case 'password':
      return MAX_PASSWORD_LENGTH
    case 'email':
      return MAX_EMAIL_LENGTH
    case 'phone':
      return MAX_PHONE_LENGTH
    case 'company':
      return MAX_COMPANY_LENGTH
    case 'address':
      return MAX_ADDRESS_LENGTH
    case 'text':
      return MAX_GENERAL_TEXT_LENGTH
    case 'title':
      return MAX_TITLE_LENGTH
    case 'unit_number':
      return MAX_UNIT_NUMBER_LENGTH
    case 'unit_location':
      return MAX_UNIT_LOCATION_LENGTH
    case 'price':
      return MAX_PRICE_LENGTH
    default:
      return MAX_GENERAL_TEXT_LENGTH
  }
}

/**
 * Gets a user-friendly label for a field type
 */
const getFieldLabel = (fieldType: 'password' | 'email' | 'phone' | 'company' | 'address' | 'text' | 'title' | 'unit_number' | 'unit_location' | 'price'): string => {
  switch (fieldType) {
    case 'password':
      return 'the password'
    case 'email':
      return 'the email'
    case 'phone':
      return 'the phone number'
    case 'company':
      return 'the company name'
    case 'address':
      return 'the address'
    case 'text':
      return 'this field'
    case 'title':
      return 'the title'
    case 'unit_number':
      return 'the unit number'
    case 'unit_location':
      return 'the unit location'
    case 'price':
      return 'the price'
    default:
      return 'this field'
  }
}

/**
 * Validates notes input
 * @param value - The notes value to validate
 * @returns Error message string or null if valid
 */
export const validateNotesInput = (value: string): string | null => {
  // If empty, it's valid (notes are optional)
  if (!value || !value.trim()) {
    return null
  }

  const trimmed = value.trim()

  // Check if contains at least one alphabet character
  if (!/[A-Za-z]/.test(trimmed)) {
    return 'Notes must contain at least one alphabet character'
  }

  // Count words (split by whitespace and filter empty strings)
  const words = trimmed.split(/\s+/).filter(word => word.length > 0)

  if (words.length > 100) {
    return 'Notes cannot exceed 100 words'
  }

  return null
}

/**
 * Sanitizes notes input by trimming and limiting to reasonable length
 * @param value - The notes value to sanitize
 * @returns Sanitized notes string
 */
export const sanitizeNotesInput = (value: string): string => {
  // Trim whitespace
  const trimmed = value.trim()

  // Limit to a reasonable character length (assuming average 5 chars per word, 100 words = ~500 chars, add buffer)
  const maxChars = 600
  return trimmed.slice(0, maxChars)
}

export {
  MAX_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  MAX_PHONE_LENGTH,
  MAX_COMPANY_LENGTH,
  MAX_ADDRESS_LENGTH,
  MAX_GENERAL_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_UNIT_NUMBER_LENGTH,
  MAX_UNIT_LOCATION_LENGTH,
  MAX_UNIT_DESCRIPTION_LENGTH,
  MAX_PRICE_LENGTH
}
