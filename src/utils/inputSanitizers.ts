const MAX_NAME_LENGTH = 30

/**
 * Sanitizes alphabetic input by removing numbers and special characters
 * Also limits the length to MAX_NAME_LENGTH characters
 */
export const sanitizeAlphabeticInput = (value: string): string => {
  const sanitized = value.replace(/[^A-Za-z\s]/g, '')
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
  
  // Check if user has reached the character limit (show error when at max length)
  if (sanitized.length >= MAX_NAME_LENGTH) {
    return `You have reached the maximum character limit for the name (${MAX_NAME_LENGTH} characters)`
  }
  
  // Check if value contains invalid characters (numbers or special chars)
  if (original !== sanitized && original.length > 0) {
    return 'Name should only contain letters and spaces'
  }
  
  return null
}

export { MAX_NAME_LENGTH }