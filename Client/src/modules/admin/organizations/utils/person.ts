import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  validateEmailFormat,
  validatePasswordLength,
} from '@shared/utils/inputSanitizers'

/** A login being entered: an organization owner, a manager or an agent. */
export interface PersonValues {
  name: string
  email: string
  password: string
  phone: string
  /** Preview of the chosen photo; `photoFile` is what gets uploaded. */
  photo: string | null
  photoFile: File | null
}

export const EMPTY_PERSON: PersonValues = { name: '', email: '', password: '', phone: '', photo: null, photoFile: null }

export const PASSWORD_HINT = `${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`

/** Digits only, at most 10, or 10 after a typed +91. */
export function cleanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  return raw.trim().startsWith('+91') ? `+91${digits.slice(2, 12)}` : digits.slice(0, 10)
}

export function phoneError(phone: string): string | null {
  return /^(\+91)?\d{10}$/.test(phone.trim()) ? null : 'Enter a 10-digit mobile number.'
}

/** The first thing missing from a person, or null when complete. */
export function personError(person: PersonValues, { phone = true } = {}): string | null {
  if (person.name.trim().length < 2) return 'Enter a name of at least 2 letters.'
  const email = person.email.trim()
  if (!email) return 'Enter an email address.'
  return (
    validateEmailFormat(email) ||
    validatePasswordLength(person.password) ||
    (phone ? phoneError(person.phone) : null)
  )
}
