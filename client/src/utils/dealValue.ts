const MAX_DEAL_VALUE_DIGITS = 10

const sanitizeNumeric = (value: string) => value.replace(/[^\d.]/g, '')

export const formatDealValueInput = (rawValue: string): string => {
  if (!rawValue) {
    return ''
  }

  const sanitized = sanitizeNumeric(rawValue)
  if (!sanitized) {
    return ''
  }

  const [rawIntegerPart, rawDecimalPart] = sanitized.split('.')
  const integerPart = (rawIntegerPart ?? '').replace(/^0+(?=\d)/, '')
  const limitedInteger = integerPart.slice(0, MAX_DEAL_VALUE_DIGITS) || (sanitized.startsWith('0') ? '0' : '')
  const decimalPart = rawDecimalPart ? rawDecimalPart.slice(0, 2) : ''

  return decimalPart ? `${limitedInteger}.${decimalPart}` : limitedInteger
}

export const isDealValueWithinLimit = (value: string): boolean => {
  if (!value) {
    return true
  }
  const [integerPart] = value.split('.')
  return (integerPart ?? '').length <= MAX_DEAL_VALUE_DIGITS
}

export const DEAL_VALUE_DIGIT_LIMIT = MAX_DEAL_VALUE_DIGITS


